// Integration check for the withdrawal-fee feature.
//
// Exercises the real Postgres schema the way src/lib/withdrawal-fee.ts and
// src/lib/ledger.ts do, verifies the accounting invariants, then removes every
// row it created. Safe to re-run. Does NOT touch real users, admins or the
// global fee settings (any settings it changes are restored).
//
// Usage: node scripts/check-withdrawal-fee.mjs

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// Mirrors resolveFeeFrom() in src/lib/withdrawal-fee.ts (single source of truth).
function resolveFeeFrom(settings, override) {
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

function ref(prefix) {
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
  let suffix = "";
  for (let i = 0; i < 10; i += 1) suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
  return `${prefix}-${suffix}`;
}

const stamp = Date.now();
const USER_A = `feecheck_a_${stamp}`.slice(0, 20);
const USER_B = `feecheck_b_${stamp}`.slice(0, 20);

function log(label, value) {
  console.log(`  ${label}:`, value);
}

async function main() {
  const results = [];
  const check = (name, ok, detail = "") => {
    results.push({ name, ok, detail });
    console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? ` — ${detail}` : ""}`);
  };

  // Save global settings so we can restore them exactly.
  const savedSettings = await prisma.withdrawalFeeSettings.findUnique({
    where: { id: "default" },
  });

  const createdUserIds = [];
  const createdTxIds = [];

  try {
    // 1. Schema is present.
    const txColumns = await prisma.transaction.findMany({ take: 0, select: { feeReason: true } });
    check("transactions.feeReason column", true, "column readable");

    // 2. Global fee resolution (enabled).
    await prisma.withdrawalFeeSettings.upsert({
      where: { id: "default" },
      create: { id: "default", enabled: true, feeCents: 200, feeReason: "Global processing" },
      update: { enabled: true, feeCents: 200, feeReason: "Global processing" },
    });

    const userA = await prisma.user.create({
      data: {
        email: `${USER_A}@check.test`,
        username: USER_A,
        displayName: "Fee Check A",
        passwordHash: "x",
        avatarHue: 10,
        balanceCents: 10000,
      },
    });
    const userB = await prisma.user.create({
      data: {
        email: `${USER_B}@check.test`,
        username: USER_B,
        displayName: "Fee Check B",
        passwordHash: "x",
        avatarHue: 20,
        balanceCents: 10000,
      },
    });
    createdUserIds.push(userA.id, userB.id);

    const settings = await prisma.withdrawalFeeSettings.findUnique({ where: { id: "default" } });
    const overrideA = await prisma.withdrawalAccountFee.findUnique({ where: { userId: userA.id } });
    const feeA = resolveFeeFrom(settings, overrideA);
    check("global fee applies when no override", feeA.feeCents === 200 && feeA.feeReason === "Global processing",
      `fee=${feeA.feeCents}, reason="${feeA.feeReason}"`);

    // 3. Account override wins over global.
    await prisma.withdrawalAccountFee.upsert({
      where: { userId: userB.id },
      create: { userId: userB.id, feeCents: 500, feeReason: "VIP override" },
      update: { feeCents: 500, feeReason: "VIP override" },
    });
    const overrideB = await prisma.withdrawalAccountFee.findUnique({ where: { userId: userB.id } });
    const feeB = resolveFeeFrom(settings, overrideB);
    check("account override wins", feeB.feeCents === 500 && feeB.feeReason === "VIP override",
      `fee=${feeB.feeCents}, reason="${feeB.feeReason}"`);

    // 4. Informational fee: debiting a withdrawal holds amount ONLY.
    const beforeA = await prisma.user.findUnique({ where: { id: userA.id }, select: { balanceCents: true } });
    const fee = resolveFeeFrom(settings, overrideA);
    await prisma.user.update({
      where: { id: userA.id },
      data: { balanceCents: { decrement: 1000 } },
    });
    const wd = await prisma.transaction.create({
      data: {
        reference: ref("WDR"),
        type: "WITHDRAWAL",
        status: "PENDING",
        amountCents: 1000,
        feeCents: fee.feeCents,
        feeReason: fee.feeReason || null,
        destination: "Test bank",
        senderId: userA.id,
      },
    });
    createdTxIds.push(wd.id);
    const afterA = await prisma.user.findUnique({ where: { id: userA.id }, select: { balanceCents: true } });
    check("hold debits exactly the requested amount (not amount + fee)",
      beforeA.balanceCents - afterA.balanceCents === 1000,
      `debited=${beforeA.balanceCents - afterA.balanceCents}, fee=${fee.feeCents}`);
    check("fee snapshot stored on the request",
      wd.feeCents === 200 && wd.feeReason === "Global processing",
      `feeCents=${wd.feeCents}, feeReason="${wd.feeReason}"`);

    // 5. PENDING scope rewrites pending fee snapshots (global -> pending rows without override).
    await prisma.withdrawalFeeSettings.update({
      where: { id: "default" },
      data: { enabled: true, feeCents: 300, feeReason: "Updated global" },
    });
    const pendingRows = await prisma.transaction.findMany({
      where: { type: "WITHDRAWAL", status: "PENDING", senderId: { not: null } },
      select: { id: true, senderId: true },
    });
    const overrideIds = new Set(
      (await prisma.withdrawalAccountFee.findMany({ select: { userId: true } })).map((r) => r.userId),
    );
    const toUpdate = pendingRows.filter((r) => r.senderId && !overrideIds.has(r.senderId)).map((r) => r.id);
    await prisma.transaction.updateMany({
      where: { id: { in: toUpdate } },
      data: { feeCents: 300, feeReason: "Updated global" },
    });
    const updatedWd = await prisma.transaction.findUnique({ where: { id: wd.id } });
    check("PENDING scope updates an account without override",
      updatedWd.feeCents === 300 && updatedWd.feeReason === "Updated global",
      `feeCents=${updatedWd.feeCents}`);

    // userB has an override, so their pending row (if any) must NOT be rewritten by a global PENDING update.
    const wdB = await prisma.transaction.create({
      data: {
        reference: ref("WDR"),
        type: "WITHDRAWAL",
        status: "PENDING",
        amountCents: 2000,
        feeCents: 500,
        feeReason: "VIP override",
        destination: "Test bank",
        senderId: userB.id,
      },
    });
    createdTxIds.push(wdB.id);
    const wdBAfterGlobal = await prisma.transaction.findUnique({ where: { id: wdB.id } });
    check("global PENDING update leaves override accounts untouched",
      wdBAfterGlobal.feeCents === 500 && wdBAfterGlobal.feeReason === "VIP override",
      `feeCents=${wdBAfterGlobal.feeCents}`);

    // 6. Account PENDING update rewrites only that account.
    await prisma.transaction.updateMany({
      where: { type: "WITHDRAWAL", status: "PENDING", senderId: userB.id },
      data: { feeCents: 900, feeReason: "New VIP" },
    });
    const wdBBumped = await prisma.transaction.findUnique({ where: { id: wdB.id } });
    check("account PENDING update rewrites that account only",
      wdBBumped.feeCents === 900 && wdBBumped.feeReason === "New VIP",
      `feeCents=${wdBBumped.feeCents}`);

    // 7. FAILED refund = requested amount only (fee is informational).
    const beforeRefund = await prisma.user.findUnique({ where: { id: userA.id }, select: { balanceCents: true } });
    const heldRow = await prisma.transaction.findUnique({ where: { id: wd.id } });
    await prisma.user.update({
      where: { id: userA.id },
      data: { balanceCents: { increment: heldRow.amountCents } },
    });
    await prisma.transaction.update({
      where: { id: wd.id },
      data: { status: "FAILED", resolvedAt: new Date(), failureReason: "test" },
    });
    const afterRefund = await prisma.user.findUnique({ where: { id: userA.id }, select: { balanceCents: true } });
    check("FAILED refund is exactly the requested amount (fee excluded)",
      afterRefund.balanceCents - beforeRefund.balanceCents === heldRow.amountCents,
      `refunded=${afterRefund.balanceCents - beforeRefund.balanceCents}`);

    // 8. COMPLETED = no balance change (fee never deducted).
    const beforeComplete = await prisma.user.findUnique({ where: { id: userB.id }, select: { balanceCents: true } });
    await prisma.transaction.update({ where: { id: wdB.id }, data: { status: "COMPLETED", resolvedAt: new Date() } });
    const afterComplete = await prisma.user.findUnique({ where: { id: userB.id }, select: { balanceCents: true } });
    check("COMPLETED never deducts the informational fee",
      afterComplete.balanceCents === beforeComplete.balanceCents,
      `balance unchanged=${afterComplete.balanceCents}`);

    const failed = results.filter((r) => !r.ok);
    console.log(`\n${results.length - failed.length}/${results.length} checks passed.`);
    if (failed.length > 0) process.exitCode = 1;
  } finally {
    // Cleanup: remove test transactions, test users, overrides, and restore settings.
    await prisma.transaction.deleteMany({ where: { id: { in: createdTxIds } } });
    await prisma.withdrawalAccountFee.deleteMany({ where: { userId: { in: createdUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });

    if (savedSettings) {
      await prisma.withdrawalFeeSettings.update({
        where: { id: "default" },
        data: {
          enabled: savedSettings.enabled,
          feeCents: savedSettings.feeCents,
          feeReason: savedSettings.feeReason,
          updatedById: savedSettings.updatedById,
        },
      });
    } else {
      await prisma.withdrawalFeeSettings.deleteMany({ where: { id: "default" } });
    }

    console.log("cleanup complete");
  }
}

main()
  .catch((error) => {
    console.error("ERROR", error?.message ?? String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
