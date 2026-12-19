import type { z } from "zod";
import type { resolveDisputeSchema } from "./admin.schemas";
import { ApiError } from "../../utils/api-error";

export type Decision = z.infer<typeof resolveDisputeSchema>;
type Charge = { id: string; status: string; amount: unknown; description: string };

export function decideCharges(charges: Charge[], input: Decision) {
  const decisions = new Map(input.resolutions.map((item) => [item.chargeId, item]));
  const disputed = charges.filter((c) => c.status === "DISPUTED");
  if (
    decisions.size !== input.resolutions.length ||
    disputed.length !== decisions.size ||
    disputed.some((c) => !decisions.has(c.id))
  )
    throw new ApiError(
      409,
      "DISPUTE_DECISIONS_INVALID",
      "Hãy quyết định đúng một lần cho từng khoản đang tranh chấp."
    );
  const results = charges.map((charge) => {
    const item = decisions.get(charge.id);
    const original = Number(charge.amount);
    const status = item?.status ?? "CONFIRMED";
    const adjusted = item?.adjustedAmount;
    if (
      status === "RESOLVED"
        ? adjusted === undefined || !Number.isSafeInteger(adjusted) || adjusted <= 0 || adjusted >= original
        : adjusted !== undefined
    )
      throw new ApiError(
        422,
        "DISPUTE_AMOUNT_INVALID",
        "Số tiền sau giảm phải lớn hơn 0 và nhỏ hơn số tiền đề xuất. Chọn miễn phí để đưa về 0."
      );
    const amount = status === "WAIVED" ? 0 : status === "RESOLVED" ? adjusted! : original;
    return {
      chargeId: charge.id,
      description: charge.description,
      disputed: !!item,
      original,
      amount,
      status,
      note: item?.note || input.note
    };
  });
  const contested = results.filter((c) => c.disputed);
  const due = contested.reduce((n, c) => n + c.amount, 0);
  const proposed = contested.reduce((n, c) => n + c.original, 0);
  if (
    proposed > 0 &&
    (input.responsibility === "SHARED"
      ? due <= 0 || due >= proposed
      : input.responsibility === "CUSTOMER"
        ? due <= 0
        : due !== 0)
  )
    throw new ApiError(
      422,
      "DISPUTE_RESPONSIBILITY",
      "Hãy kiểm tra phần khách phải trả. Khi cùng chịu trách nhiệm, khách chỉ trả một phần. Nếu khách không chịu trách nhiệm, hãy miễn toàn bộ khoản tranh chấp."
    );
  return results;
}
