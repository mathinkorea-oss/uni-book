"use client";

type Props = {
  onOpenAlertSettings: () => void;
  onOpenCategoryManage: () => void;
  onAutoClassify: () => void;
  onLogout: () => void;
  onOpenInbox: () => void;
};

export function AllMenuPanel({
  onOpenAlertSettings,
  onOpenCategoryManage,
  onAutoClassify,
  onLogout,
  onOpenInbox,
}: Props) {
  return (
    <div className="min-w-0 pb-2">
      <h2 className="mb-3 text-lg font-bold text-brand-ink">전체</h2>
      <ul className="flex flex-col gap-2">
        <MenuRow label="사용금액 알림 설정" onClick={onOpenAlertSettings} />
        <MenuRow label="알림함" onClick={onOpenInbox} />
        <MenuRow label="분류 관리" onClick={onOpenCategoryManage} />
        <MenuRow label="자동 분류" onClick={onAutoClassify} />
        <MenuRow label="로그아웃" onClick={onLogout} danger />
      </ul>
    </div>
  );
}

function MenuRow({
  label,
  onClick,
  danger,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        className={`flex min-h-11 w-full items-center rounded-[12px] border border-brand-border bg-brand-surface px-4 text-base font-semibold ${
          danger ? "text-[#b3261e]" : "text-brand-ink"
        }`}
      >
        {label}
      </button>
    </li>
  );
}