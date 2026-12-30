import { classifyByRules } from "@/lib/classify-expense";
import type { UserCategoryRow } from "@/lib/user-categories";

type Option = Pick<UserCategoryRow, "code" | "display_name" | "is_active" | "is_builtin">;
const bath = /사우나|한증막|찜질방|목욕탕|온천탕/;

export function suggestSmsCategory(
  merchant: string,
  note: string,
  options: Option[],
  previousCode?: string | null,
): { code: string; hint?: string } {
  const active = options.filter((option) => option.is_active);
  if (previousCode && active.some(({ code }) => code === previousCode)) {
    return { code: previousCode };
  }

  const text = (merchant + " " + note).toLowerCase().replace(/\s+/g, "");
  const customMatches = active.filter((option) => {
    if (option.is_builtin) return false;
    const label = option.display_name.toLowerCase().replace(/\s+/g, "");
    return (label.length >= 2 && text.includes(label)) || (bath.test(text) && bath.test(label));
  });
  if (customMatches.length === 1) return { code: customMatches[0].code };

  const rule = classifyByRules(merchant, note);
  if (rule && !rule.needsReview && active.some(({ code }) => code === rule.code)) {
    return { code: rule.code };
  }
  return {
    code: "",
    hint: bath.test(text)
      ? "사우나·목욕 이용으로 보입니다. 저장할 분류를 선택해 주세요."
      : "이 가맹점에 맞는 분류를 선택해 주세요.",
  };
}
