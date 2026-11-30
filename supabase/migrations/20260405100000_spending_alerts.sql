-- 사용금액 앱 내 알림 설정·알림함 (계정별 RLS, 알림 기록은 RPC로만 생성)
-- expenses.date = text (YYYY-MM-DD), expenses.amount = integer

begin;

create table if not exists public.spending_alert_settings (
  user_id uuid primary key references auth.users (id) on delete cascade,
  day_enabled boolean not null default false,
  day_threshold integer not null default 100000,
  week_enabled boolean not null default false,
  week_threshold integer not null default 300000,
  month_enabled boolean not null default false,
  month_threshold integer not null default 1000000,
  card_scope text not null default 'all',
  saved_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint spending_alert_settings_day_threshold_check check (day_threshold > 0),
  constraint spending_alert_settings_week_threshold_check check (week_threshold > 0),
  constraint spending_alert_settings_month_threshold_check check (month_threshold > 0),
  constraint spending_alert_settings_card_scope_check check (
    card_scope = 'all' or card_scope ~ '^[0-9a-f-]{36}$'
  )
);

comment on table public.spending_alert_settings is '사용금액 앱 내 알림 임계값·활성화 (저장 전까지 모두 비활성)';
comment on column public.spending_alert_settings.card_scope is 'all 또는 user_cards.id(uuid)';
comment on column public.spending_alert_settings.saved_at is '사용자가 설정 저장·활성화한 시각 (null이면 알림 미동작)';

create table if not exists public.spending_alert_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  period_kind text not null,
  period_key text not null,
  card_scope text not null default 'all',
  threshold_amount integer not null,
  total_amount bigint not null,
  message text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  constraint spending_alert_notifications_period_kind_check check (
    period_kind in ('day', 'week', 'month')
  ),
  constraint spending_alert_notifications_threshold_check check (threshold_amount > 0)
);

create unique index if not exists spending_alert_notifications_dedup_uidx
  on public.spending_alert_notifications (user_id, period_kind, period_key, card_scope);

comment on table public.spending_alert_notifications is '앱 내 사용금액 알림 (기간·카드 범위당 1건, 스냅샷 보존)';
comment on column public.spending_alert_notifications.total_amount is '알림 발생 당시 합계( bigint, 지출 amount 합)';

-- ── 설정: 본인 RLS + 카드 소유 검증 ──

alter table public.spending_alert_settings enable row level security;

drop policy if exists spending_alert_settings_select_own on public.spending_alert_settings;
create policy spending_alert_settings_select_own
  on public.spending_alert_settings for select
  using (user_id = auth.uid());

drop policy if exists spending_alert_settings_insert_own on public.spending_alert_settings;
create policy spending_alert_settings_insert_own
  on public.spending_alert_settings for insert
  with check (user_id = auth.uid());

drop policy if exists spending_alert_settings_update_own on public.spending_alert_settings;
create policy spending_alert_settings_update_own
  on public.spending_alert_settings for update
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create or replace function public.spending_alert_is_valid_expense_date(p_date text)
returns boolean
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_parsed date;
begin
  if p_date is null or btrim(p_date) = '' then
    return false;
  end if;
  if p_date !~ '^\d{4}-\d{2}-\d{2}$' then
    return false;
  end if;
  v_parsed := to_date(p_date, 'YYYY-MM-DD');
  return to_char(v_parsed, 'YYYY-MM-DD') = p_date;
exception
  when others then
    return false;
end;
$$;

create or replace function public.spending_alert_assert_card_scope(
  p_user_id uuid,
  p_card_scope text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;
  if p_user_id is distinct from v_uid then
    raise exception 'user_id must match authenticated user';
  end if;
  if p_card_scope = 'all' then
    return;
  end if;
  if p_card_scope is null or btrim(p_card_scope) = '' then
    raise exception 'invalid card_scope';
  end if;
  if p_card_scope !~ '^[0-9a-f-]{36}$' then
    raise exception 'invalid card_scope format';
  end if;
  if not exists (
    select 1
    from public.user_cards
    where id = p_card_scope::uuid
      and user_id = p_user_id
  ) then
    raise exception 'card_scope must be a user-owned card';
  end if;
end;
$$;

create or replace function public.spending_alert_scope_has_invalid_expense_dates(
  p_user_id uuid,
  p_card_scope text
)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_card_id uuid;
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;
  if p_user_id is distinct from v_uid then
    raise exception 'user_id must match authenticated user';
  end if;

  perform public.spending_alert_assert_card_scope(p_user_id, p_card_scope);

  if p_card_scope = 'all' then
    return exists (
      select 1
      from public.expenses e
      where e.user_id = p_user_id
        and not public.spending_alert_is_valid_expense_date(e.date)
    );
  end if;

  v_card_id := p_card_scope::uuid;
  return exists (
    select 1
    from public.expenses e
    where e.user_id = p_user_id
      and e.card_id = v_card_id
      and not public.spending_alert_is_valid_expense_date(e.date)
  );
end;
$$;

create or replace function public.spending_alert_settings_validate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'authentication required';
  end if;
  if new.user_id is distinct from auth.uid() then
    raise exception 'user_id must match authenticated user';
  end if;
  perform public.spending_alert_assert_card_scope(new.user_id, new.card_scope);
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists spending_alert_settings_user_trigger on public.spending_alert_settings;
create trigger spending_alert_settings_user_trigger
  before insert or update on public.spending_alert_settings
  for each row
  execute function public.spending_alert_settings_validate();

-- ── 알림: SELECT만 RLS, INSERT/UPDATE/DELETE는 RPC ──

alter table public.spending_alert_notifications enable row level security;

drop policy if exists spending_alert_notifications_select_own on public.spending_alert_notifications;
create policy spending_alert_notifications_select_own
  on public.spending_alert_notifications for select
  using (user_id = auth.uid());

drop policy if exists spending_alert_notifications_insert_own on public.spending_alert_notifications;
drop policy if exists spending_alert_notifications_update_own on public.spending_alert_notifications;
drop policy if exists spending_alert_notifications_delete_own on public.spending_alert_notifications;

-- ── 이 마이그레이션 테이블 권한 (PUBLIC·anon·authenticated 정리) ──

revoke all on table public.spending_alert_settings from public, anon, authenticated;
revoke all on table public.spending_alert_notifications from public, anon, authenticated;

grant select, insert, update on table public.spending_alert_settings to authenticated;
grant select on table public.spending_alert_notifications to authenticated;

create or replace function public.spending_alert_kst_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (timezone('Asia/Seoul', now()))::date;
$$;

create or replace function public.spending_alert_week_bounds(p_anchor date)
returns table (week_start date, week_end date)
language sql
immutable
set search_path = ''
as $$
  select
    p_anchor - ((extract(dow from p_anchor)::int + 6) % 7) as week_start,
    p_anchor - ((extract(dow from p_anchor)::int + 6) % 7) + 6 as week_end;
$$;

create or replace function public.spending_alert_format_won(p_amount bigint)
returns text
language sql
immutable
set search_path = ''
as $$
  select trim(to_char(p_amount, 'FM999,999,999,990')) || '원';
$$;

create or replace function public.spending_alert_sum_expenses(
  p_user_id uuid,
  p_start_ymd text,
  p_end_ymd text,
  p_card_scope text
)
returns bigint
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_sum bigint;
  v_card_id uuid;
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;
  if p_user_id is distinct from v_uid then
    raise exception 'user_id must match authenticated user';
  end if;
  if not public.spending_alert_is_valid_expense_date(p_start_ymd)
     or not public.spending_alert_is_valid_expense_date(p_end_ymd) then
    raise exception 'invalid period bounds';
  end if;
  if p_start_ymd > p_end_ymd then
    raise exception 'invalid period bounds';
  end if;

  perform public.spending_alert_assert_card_scope(p_user_id, p_card_scope);

  if p_card_scope = 'all' then
    select coalesce(sum(e.amount), 0)::bigint
    into v_sum
    from public.expenses e
    where e.user_id = p_user_id
      and public.spending_alert_is_valid_expense_date(e.date)
      and e.date >= p_start_ymd
      and e.date <= p_end_ymd;
  else
    v_card_id := p_card_scope::uuid;
    select coalesce(sum(e.amount), 0)::bigint
    into v_sum
    from public.expenses e
    where e.user_id = p_user_id
      and e.card_id = v_card_id
      and public.spending_alert_is_valid_expense_date(e.date)
      and e.date >= p_start_ymd
      and e.date <= p_end_ymd;
  end if;

  return coalesce(v_sum, 0);
end;
$$;

create or replace function public.insert_spending_alert_if_due(p_period_kind text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid;
  v_today date;
  v_start_ymd text;
  v_end_ymd text;
  v_period_key text;
  v_threshold integer;
  v_enabled boolean;
  v_card_scope text;
  v_saved_at timestamptz;
  v_total bigint;
  v_message text;
  v_label text;
begin
  v_uid := auth.uid();
  if v_uid is null then
    raise exception 'authentication required';
  end if;

  if p_period_kind is null or btrim(p_period_kind) = '' then
    raise exception 'invalid period_kind';
  end if;
  if p_period_kind not in ('day', 'week', 'month') then
    raise exception 'invalid period_kind';
  end if;

  select
    s.saved_at,
    s.card_scope,
    case p_period_kind
      when 'day' then s.day_enabled
      when 'week' then s.week_enabled
      else s.month_enabled
    end,
    case p_period_kind
      when 'day' then s.day_threshold
      when 'week' then s.week_threshold
      else s.month_threshold
    end
  into v_saved_at, v_card_scope, v_enabled, v_threshold
  from public.spending_alert_settings s
  where s.user_id = v_uid;

  if v_saved_at is null or not coalesce(v_enabled, false) then
    return 'not_due';
  end if;

  perform public.spending_alert_assert_card_scope(v_uid, v_card_scope);

  if public.spending_alert_scope_has_invalid_expense_dates(v_uid, v_card_scope) then
    return 'blocked_invalid_dates';
  end if;

  v_today := public.spending_alert_kst_today();

  if p_period_kind = 'day' then
    v_start_ymd := to_char(v_today, 'YYYY-MM-DD');
    v_end_ymd := v_start_ymd;
    v_period_key := v_start_ymd;
    v_label := '오늘';
  elsif p_period_kind = 'week' then
    v_start_ymd := to_char(
      (select week_start from public.spending_alert_week_bounds(v_today)),
      'YYYY-MM-DD'
    );
    v_end_ymd := to_char(
      (select week_end from public.spending_alert_week_bounds(v_today)),
      'YYYY-MM-DD'
    );
    v_period_key := v_start_ymd;
    v_label := '이번 주';
  else
    v_start_ymd := to_char(date_trunc('month', v_today)::date, 'YYYY-MM-DD');
    v_end_ymd := to_char(
      (date_trunc('month', v_today) + interval '1 month' - interval '1 day')::date,
      'YYYY-MM-DD'
    );
    v_period_key := to_char(v_today, 'YYYY-MM');
    v_label := '이번 달';
  end if;

  v_total := public.spending_alert_sum_expenses(v_uid, v_start_ymd, v_end_ymd, v_card_scope);

  if v_total < v_threshold then
    return 'not_due';
  end if;

  if v_total = v_threshold then
    v_message := format(
      '%s 사용금액이 기준 금액에 도달했습니다. 현재 %s입니다.',
      v_label,
      public.spending_alert_format_won(v_total)
    );
  else
    v_message := format(
      '%s 사용금액이 %s을 넘었습니다. 현재 %s입니다.',
      v_label,
      public.spending_alert_format_won(v_threshold::bigint),
      public.spending_alert_format_won(v_total)
    );
  end if;

  insert into public.spending_alert_notifications (
    user_id,
    period_kind,
    period_key,
    card_scope,
    threshold_amount,
    total_amount,
    message
  )
  values (
    v_uid,
    p_period_kind,
    v_period_key,
    v_card_scope,
    v_threshold,
    v_total,
    v_message
  )
  on conflict (user_id, period_kind, period_key, card_scope) do nothing;

  if found then
    return 'inserted';
  end if;
  return 'not_due';
end;
$$;

create or replace function public.mark_spending_alert_read(p_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;
  if p_id is null then
    raise exception 'invalid notification id';
  end if;

  update public.spending_alert_notifications
  set read_at = now()
  where id = p_id
    and user_id = v_uid
    and read_at is null;

  return found;
end;
$$;

create or replace function public.mark_all_spending_alerts_read()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
  v_count integer;
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;

  update public.spending_alert_notifications
  set read_at = now()
  where user_id = v_uid
    and read_at is null;

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ── 이 마이그레이션 함수 실행 권한 (PUBLIC·anon·authenticated 정리) ──

revoke all on function public.spending_alert_is_valid_expense_date(text) from public, anon, authenticated;
revoke all on function public.spending_alert_scope_has_invalid_expense_dates(uuid, text) from public, anon, authenticated;
revoke all on function public.spending_alert_assert_card_scope(uuid, text) from public, anon, authenticated;
revoke all on function public.spending_alert_settings_validate() from public, anon, authenticated;
revoke all on function public.spending_alert_kst_today() from public, anon, authenticated;
revoke all on function public.spending_alert_week_bounds(date) from public, anon, authenticated;
revoke all on function public.spending_alert_format_won(bigint) from public, anon, authenticated;
revoke all on function public.spending_alert_sum_expenses(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.insert_spending_alert_if_due(text) from public, anon, authenticated;
revoke all on function public.mark_spending_alert_read(uuid) from public, anon, authenticated;
revoke all on function public.mark_all_spending_alerts_read() from public, anon, authenticated;

grant execute on function public.insert_spending_alert_if_due(text) to authenticated;
grant execute on function public.mark_spending_alert_read(uuid) to authenticated;
grant execute on function public.mark_all_spending_alerts_read() to authenticated;

comment on function public.insert_spending_alert_if_due is
  'inserted | not_due | blocked_invalid_dates — 카드 범위에 비정상 날짜가 있으면 blocked_invalid_dates 반환, 새 알림 없음';

commit;