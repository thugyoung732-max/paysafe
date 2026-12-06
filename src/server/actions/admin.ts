"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";

import { requireAdmin } from "@/lib/auth";
import { formatUSD as formatUsd } from "@/lib/money";
import {
  clearTransactions,
  creditSandboxMoney,
  deleteTransaction,
  resetSandboxBalance,
  resolveWithdrawal,
} from "@/lib/ledger";
import { prisma } from "@/lib/prisma";
import {
  accountWithdrawalFeeSchema,
  adminCodeSchema,
  adminCreditSchema,
  clearTransactionsSchema,
  firstIssue,
  withdrawalFeeSchema,
  type FeeApplyScope,
} from "@/lib/validation";
import {
  removeAccountWithdrawalFee,
  setAccountWithdrawalFee,
  setGlobalWithdrawalFee,
} from "@/lib/withdrawal-fee";

/** Each console action reports the outcome the operator sees as a toast. */
export type AdminActionResult = { ok: boolean; message: string };

function revalidateAdmin(): void {
  revalidatePath("/admin");
  revalidatePath("/app");
  revalidatePath("/app/activity");
  revalidatePath("/app/deposit");
  revalidatePath("/app/withdraw");
}

export async function adminCreditAction(input: {
  userId: string;
  amountCents: number;
  note?: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();

  const parsed = adminCreditSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const target = await prisma.user.findUnique({
    where: { id: parsed.data.userId },
    select: { username: true },
  });
  if (!target) return { ok: false, message: "That profile no longer exists." };

  const { balanceCents } = await creditSandboxMoney({
    userId: parsed.data.userId,
    amountCents: parsed.data.amountCents,
    type: "ADMIN_CREDIT",
    note: parsed.data.note || `Balance adjustment by @${admin.username}`,
  });

  revalidateAdmin();

  return {
    ok: true,
    message: `Adjusted @${target.username} — new balance ${(balanceCents / 100).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    })}.`,
  };
}

export async function adminResetBalanceAction(userId: string): Promise<AdminActionResult> {
  const admin = await requireAdmin();

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true },
  });
  if (!target) return { ok: false, message: "That profile no longer exists." };

  const { clearedCents } = await resetSandboxBalance({ userId, actorId: admin.id });

  revalidateAdmin();

  return {
    ok: true,
    message: `Reset @${target.username}, clearing ${(clearedCents / 100).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    })}.`,
  };
}

// ---------------------------------------------------------------------------
// Deposit codes
// ---------------------------------------------------------------------------

export async function createDepositCodeAction(input: {
  code: string;
  creditCents: number;
  label?: string;
  singleUse: boolean;
  maxUses: number | null;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();

  const parsed = adminCodeSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const { code, creditCents, label, singleUse } = parsed.data;
  // Single-use codes are simply a cap of one redemption.
  const maxUses = singleUse ? 1 : (parsed.data.maxUses ?? null);

  try {
    await prisma.depositCode.create({
      data: {
        code,
        creditCents,
        label: label || null,
        singleUse,
        maxUses,
        createdById: admin.id,
      },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { ok: false, message: `Code ${code} already exists.` };
    }
    throw error;
  }

  revalidateAdmin();

  return {
    ok: true,
    message: `Code ${code} created — credits ${(creditCents / 100).toLocaleString("en-US", {
      style: "currency",
      currency: "USD",
    })}${maxUses === null ? " (unlimited uses)" : ` (${maxUses} use${maxUses === 1 ? "" : "s"})`}.`,
  };
}

export async function setDepositCodeActiveAction(
  codeId: string,
  active: boolean,
): Promise<AdminActionResult> {
  await requireAdmin();

  const code = await prisma.depositCode.findUnique({
    where: { id: codeId },
    select: { code: true },
  });
  if (!code) return { ok: false, message: "That code no longer exists." };

  await prisma.depositCode.update({ where: { id: codeId }, data: { active } });
  revalidateAdmin();

  return { ok: true, message: `${code.code} ${active ? "re-activated" : "deactivated"}.` };
}

export async function deleteDepositCodeAction(codeId: string): Promise<AdminActionResult> {
  await requireAdmin();

  const code = await prisma.depositCode.findUnique({
    where: { id: codeId },
    select: { code: true, _count: { select: { transactions: true } } },
  });
  if (!code) return { ok: false, message: "That code no longer exists." };

  // Codes that funded a deposit stay in the ledger for audit; deactivate instead.
  if (code._count.transactions > 0) {
    await prisma.depositCode.update({ where: { id: codeId }, data: { active: false } });
    revalidateAdmin();
    return {
      ok: true,
      message: `${code.code} has ${code._count.transactions} redemption(s) on record, so it was deactivated instead of deleted.`,
    };
  }

  await prisma.depositCode.delete({ where: { id: codeId } });
  revalidateAdmin();

  return { ok: true, message: `${code.code} deleted.` };
}

export async function seedDepositCodesAction(): Promise<AdminActionResult> {
  const admin = await requireAdmin();

  const samples = [
    { code: "ABC123", creditCents: 50_000, label: "Welcome deposit", singleUse: true, maxUses: 1 },
    { code: "TESTER25", creditCents: 2_500, label: "QA allowance", singleUse: false, maxUses: 10 },
    { code: "PAYDAY500", creditCents: 50_000, label: "Campaign top-up", singleUse: false, maxUses: 5 },
  ];

  let created = 0;
  for (const sample of samples) {
    const exists = await prisma.depositCode.findUnique({
      where: { code: sample.code },
      select: { id: true },
    });
    if (exists) continue;
    await prisma.depositCode.create({ data: { ...sample, createdById: admin.id } });
    created += 1;
  }

  revalidateAdmin();

  return created > 0
    ? { ok: true, message: `Created ${created} sample deposit code${created === 1 ? "" : "s"}.` }
    : { ok: true, message: "Sample deposit codes already exist." };
}

// ---------------------------------------------------------------------------
// Simulated withdrawals
// ---------------------------------------------------------------------------

export async function resolveWithdrawalAction(input: {
  transactionId: string;
  outcome: "COMPLETED" | "FAILED";
  reason?: string;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();

  const result = await resolveWithdrawal({
    transactionId: input.transactionId,
    outcome: input.outcome,
    actorId: admin.id,
    reason: input.reason,
  });

  if (!result.ok) return { ok: false, message: result.message };

  revalidateAdmin();

  return {
    ok: true,
    message:
      input.outcome === "COMPLETED"
        ? "Withdrawal marked completed."
        : result.refundedCents > 0
          ? "Withdrawal failed and the hold was released back to the balance."
          : "Withdrawal failed.",
  };
}

// ---------------------------------------------------------------------------
// Withdrawal fee
// ---------------------------------------------------------------------------

const SCOPE_SENTENCE: Record<FeeApplyScope, string> = {
  FUTURE: "new requests only",
  PENDING: "pending requests only",
  BOTH: "pending requests and new requests",
};

/**
 * Saves the global flat withdrawal fee and chooses where it applies. Completed
 * and declined withdrawals are never rewritten by any scope.
 */
export async function updateWithdrawalFeeAction(input: {
  enabled: boolean;
  feeCents: number;
  feeReason: string;
  applyTo: FeeApplyScope;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();

  const parsed = withdrawalFeeSchema.safeParse({
    enabled: Boolean(input.enabled),
    feeCents: Math.round(Number(input.feeCents)),
    feeReason: input.feeReason ?? "",
    applyTo: input.applyTo,
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const { updatedPending } = await setGlobalWithdrawalFee({
    enabled: parsed.data.enabled,
    feeCents: parsed.data.feeCents,
    feeReason: parsed.data.feeReason,
    applyTo: parsed.data.applyTo,
    actorId: admin.id,
  });

  revalidateAdmin();

  const amount = formatUsd(parsed.data.feeCents);
  const reason = parsed.data.feeReason ? ` — “${parsed.data.feeReason}”` : "";
  const state = !parsed.data.enabled
    ? "disabled"
    : parsed.data.feeCents === 0
      ? "set to no fee"
      : `set to ${amount}`;

  const applied =
    parsed.data.applyTo === "FUTURE"
      ? ""
      : parsed.data.applyTo === "PENDING"
        ? ` ${updatedPending} pending request${updatedPending === 1 ? "" : "s"} updated.`
        : ` ${updatedPending} pending request${updatedPending === 1 ? "" : "s"} updated as well.`;

  return {
    ok: true,
    message: `Withdrawal fee ${state}${reason} for ${SCOPE_SENTENCE[parsed.data.applyTo]}.${applied}`,
  };
}

/**
 * Saves a flat fee for ONE account, scoped to that account only.
 */
export async function updateAccountWithdrawalFeeAction(input: {
  userId: string;
  feeCents: number;
  feeReason: string;
  applyTo: FeeApplyScope;
}): Promise<AdminActionResult> {
  const admin = await requireAdmin();

  const parsed = accountWithdrawalFeeSchema.safeParse({
    userId: input.userId ?? "",
    feeCents: Math.round(Number(input.feeCents)),
    feeReason: input.feeReason ?? "",
    applyTo: input.applyTo,
  });
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  let result;
  try {
    result = await setAccountWithdrawalFee({
      userId: parsed.data.userId,
      feeCents: parsed.data.feeCents,
      feeReason: parsed.data.feeReason,
      applyTo: parsed.data.applyTo,
      actorId: admin.id,
    });
  } catch (error) {
    if (error instanceof Error && error.message === "ACCOUNT_NOT_FOUND") {
      return { ok: false, message: "That account no longer exists. Search for it again." };
    }
    throw error;
  }

  revalidateAdmin();

  const amount = formatUsd(parsed.data.feeCents);
  const reason = parsed.data.feeReason ? ` — “${parsed.data.feeReason}”` : "";

  const applied =
    parsed.data.applyTo === "FUTURE"
      ? ""
      : parsed.data.applyTo === "PENDING"
        ? ` ${result.updatedPending} pending request${result.updatedPending === 1 ? "" : "s"} updated.`
        : ` ${result.updatedPending} pending request${result.updatedPending === 1 ? "" : "s"} updated as well.`;

  return {
    ok: true,
    message: `Fee for @${result.username} set to ${amount}${reason} for ${
      SCOPE_SENTENCE[parsed.data.applyTo]
    }.${applied} No other account was changed.`,
  };
}

/** Removes an account's custom fee so it returns to the global default. */
export async function removeAccountWithdrawalFeeAction(
  userId: string,
): Promise<AdminActionResult> {
  await requireAdmin();

  const result = await removeAccountWithdrawalFee(userId);
  if (!result) return { ok: false, message: "That account no longer exists." };

  revalidateAdmin();

  return {
    ok: true,
    message: `Removed @${result.username}'s custom fee — they now use the global default.`,
  };
}

// ---------------------------------------------------------------------------
// Ledger maintenance
// ---------------------------------------------------------------------------

/**
 * Deletes one ledger row. Settled rows are pure history, so removing them never
 * moves money; a pending withdrawal releases its hold first so the user's money
 * is never stranded behind a record that no longer exists.
 */
export async function deleteTransactionAction(transactionId: string): Promise<AdminActionResult> {
  await requireAdmin();

  if (!transactionId) return { ok: false, message: "That transaction no longer exists." };

  const result = await deleteTransaction(transactionId);
  if (!result.ok) return { ok: false, message: result.message };

  revalidateAdmin();

  return {
    ok: true,
    message:
      result.releasedCents > 0
        ? `${result.reference} deleted — ${formatUsd(result.releasedCents)} released back to the user.`
        : `${result.reference} deleted from the ledger.`,
  };
}

/**
 * Empties the ledger: every completed and failed row, or everything including
 * requests still awaiting review (whose holds are released first).
 */
export async function clearTransactionsAction(input: {
  scope: "ALL" | "SETTLED";
}): Promise<AdminActionResult> {
  await requireAdmin();

  const parsed = clearTransactionsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: firstIssue(parsed.error) };

  const result = await clearTransactions(parsed.data.scope);
  revalidateAdmin();

  if (result.deletedCount === 0) return { ok: true, message: "There was nothing to clear." };

  const parts = [
    `${result.deletedCount} ledger row${result.deletedCount === 1 ? "" : "s"} deleted`,
  ];
  if (result.releasedCents > 0) {
    parts.push(`${formatUsd(result.releasedCents)} of pending holds released`);
  }
  if (result.freedCodes > 0) {
    parts.push(
      `${result.freedCodes} deposit code${result.freedCodes === 1 ? "" : "s"} freed up`,
    );
  }

  return { ok: true, message: `${parts.join(" · ")}.` };
}
