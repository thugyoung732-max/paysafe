import "server-only";

import { prisma } from "@/lib/prisma";
import type { FeeApplyScope } from "@/lib/validation";

/**
 * Withdrawal fee resolution and admin writes.
 *
 * A withdrawal fee is a flat amount recorded on a WITHDRAWAL request for the
 * customer's information — it is never debited from, held against, or refunded
 * to a wallet. Resolution is a single rule applied identically on the request
 * path and on the pre-submit disclosure:
 *
 *    account override  ->  global default  ->  no fee
 *
 * Admin writes are guarded by `requireAdmin()` in the calling server action;
 * this module never trusts a client-supplied fee, and the request path re-reads
 * the stored fee itself.
 */

export type ResolvedWithdrawalFee = { feeCents: number; feeReason: string };

export type WithdrawalFeeSettingsView = {
  enabled: boolean;
  feeCents: number;
  feeReason: string;
  updatedAt: Date | null;
  updatedByUsername: string | null;
};

export type AccountWithdrawalFeeView = {
  /** The fee this account's next request will carry (override or default). */
  feeCents: number;
  feeReason: string;
  isCustom: boolean;
  customFeeCents: number | null;
  defaultFeeCents: number | null;
  pendingCount: number | null;
  updatedAt: Date | null;
  updatedByUsername: string | null;
};

type FeeSettingsLike = { enabled: boolean; feeCents: number; feeReason: string } | null;
type FeeOverrideLike = { feeCents: number; feeReason: string } | null;

/** The single source of truth for "what fee applies" — shared by reads and writes. */
export function resolveFeeFrom(
  settings: FeeSettingsLike,
  override: FeeOverrideLike,
): ResolvedWithdrawalFee {
  if (override) {
    return {
      feeCents: override.feeCents,
      feeReason: override.feeCents > 0 ? override.feeReason : "",
    };
  }
  if (settings?.enabled) {
    return {
      feeCents: settings.feeCents,
      feeReason: settings.feeCents > 0 ? settings.feeReason : "",
    };
  }
  return { feeCents: 0, feeReason: "" };
}

/** The active global fee for the console. Never null — absence reads as "off". */
export async function getWithdrawalFeeSettings(): Promise<WithdrawalFeeSettingsView> {
  const row = await prisma.withdrawalFeeSettings.findUnique({
    where: { id: "default" },
    include: { updatedBy: { select: { username: true } } },
  });

  if (!row) {
    return {
      enabled: false,
      feeCents: 0,
      feeReason: "",
      updatedAt: null,
      updatedByUsername: null,
    };
  }

  return {
    enabled: row.enabled,
    feeCents: row.feeCents,
    feeReason: row.feeReason,
    updatedAt: row.updatedAt,
    updatedByUsername: row.updatedBy?.username ?? null,
  };
}

/** The fee `requestWithdrawal` will record for THIS customer (override → default). */
export async function getPublicWithdrawalFee(userId: string): Promise<ResolvedWithdrawalFee> {
  if (!userId) return { feeCents: 0, feeReason: "" };

  const [settings, override] = await Promise.all([
    prisma.withdrawalFeeSettings.findUnique({ where: { id: "default" } }),
    prisma.withdrawalAccountFee.findUnique({ where: { userId } }),
  ]);

  return resolveFeeFrom(settings, override);
}

/** One account's effective fee, for the per-account panel. */
export async function getAccountWithdrawalFee(
  userId: string,
): Promise<AccountWithdrawalFeeView | null> {
  if (!userId) return null;

  const [account, settings, override] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { username: true } }),
    prisma.withdrawalFeeSettings.findUnique({ where: { id: "default" } }),
    prisma.withdrawalAccountFee.findUnique({
      where: { userId },
      include: { updatedBy: { select: { username: true } } },
    }),
  ]);

  if (!account) return null;

  const effective = resolveFeeFrom(settings, override);
  const pendingCount = await prisma.transaction.count({
    where: { type: "WITHDRAWAL", status: "PENDING", senderId: userId },
  });

  return {
    feeCents: effective.feeCents,
    feeReason: effective.feeReason,
    isCustom: override !== null,
    customFeeCents: override?.feeCents ?? null,
    defaultFeeCents: settings?.enabled ? settings.feeCents : null,
    pendingCount,
    updatedAt: override?.updatedAt ?? null,
    updatedByUsername: override?.updatedBy?.username ?? null,
  };
}

/**
 * Saves the global fee and, when `applyTo` says so, rewrites pending requests
 * that fall back to the global fee (accounts with their own override are left
 * alone). COMPLETED and FAILED rows are never touched.
 */
export async function setGlobalWithdrawalFee(params: {
  enabled: boolean;
  feeCents: number;
  feeReason: string;
  applyTo: FeeApplyScope;
  actorId: string;
}): Promise<{ updatedPending: number }> {
  const { enabled, feeCents, applyTo, actorId } = params;
  const reason = params.feeReason.trim();
  const effectiveFeeCents = enabled ? feeCents : 0;
  const effectiveReason = effectiveFeeCents > 0 ? reason : "";

  return prisma.$transaction(async (tx) => {
    await tx.withdrawalFeeSettings.upsert({
      where: { id: "default" },
      create: { id: "default", enabled, feeCents, feeReason: reason, updatedById: actorId },
      update: { enabled, feeCents, feeReason: reason, updatedById: actorId },
    });

    let updatedPending = 0;
    if (applyTo === "PENDING" || applyTo === "BOTH") {
      const overrides = await tx.withdrawalAccountFee.findMany({ select: { userId: true } });
      const overrideIds = new Set(overrides.map((row) => row.userId));

      const pending = await tx.transaction.findMany({
        where: { type: "WITHDRAWAL", status: "PENDING", senderId: { not: null } },
        select: { id: true, senderId: true },
      });

      const targetIds = pending
        .filter((row) => row.senderId && !overrideIds.has(row.senderId))
        .map((row) => row.id);

      if (targetIds.length > 0) {
        const result = await tx.transaction.updateMany({
          where: { id: { in: targetIds } },
          data: { feeCents: effectiveFeeCents, feeReason: effectiveReason || null },
        });
        updatedPending = result.count;
      }
    }

    return { updatedPending };
  });
}

/**
 * Saves a flat fee for ONE account. FUTURE writes the override only, PENDING
 * rewrites that account's pending requests, BOTH does both. Every write is
 * scoped to `userId`, so no other account can move.
 */
export async function setAccountWithdrawalFee(params: {
  userId: string;
  feeCents: number;
  feeReason: string;
  applyTo: FeeApplyScope;
  actorId: string;
}): Promise<{ updatedPending: number; username: string }> {
  const { userId, feeCents, applyTo, actorId } = params;
  const reason = params.feeReason.trim();
  const effectiveReason = feeCents > 0 ? reason : "";

  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true },
  });
  if (!target) throw new Error("ACCOUNT_NOT_FOUND");

  const { updatedPending } = await prisma.$transaction(async (tx) => {
    await tx.withdrawalAccountFee.upsert({
      where: { userId },
      create: { userId, feeCents, feeReason: reason, updatedById: actorId },
      update: { feeCents, feeReason: reason, updatedById: actorId },
    });

    let updated = 0;
    if (applyTo === "PENDING" || applyTo === "BOTH") {
      const result = await tx.transaction.updateMany({
        where: { type: "WITHDRAWAL", status: "PENDING", senderId: userId },
        data: { feeCents, feeReason: effectiveReason || null },
      });
      updated = result.count;
    }

    return { updatedPending: updated };
  });

  return { updatedPending, username: target.username };
}

/** Removes an account's override so it returns to the global default. */
export async function removeAccountWithdrawalFee(
  userId: string,
): Promise<{ username: string } | null> {
  const target = await prisma.user.findUnique({
    where: { id: userId },
    select: { username: true },
  });
  if (!target) return null;

  await prisma.withdrawalAccountFee.deleteMany({ where: { userId } });
  return { username: target.username };
}
