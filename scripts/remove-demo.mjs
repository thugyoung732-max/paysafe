// Remove the seeded sandbox demo roster.
//
// Deletes ONLY the six known demo profiles (all non-admin, all sharing the old
// "sandbox123" password). Real users and admin accounts (@ada, @allgood197 …)
// are untouched. Transactions referencing a removed profile keep their rows;
// only the now-defunct profile id is released to null by the SetNull relation.
//
// Usage: node scripts/remove-demo.mjs  (safe to re-run)

import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

// The demo roster created by scripts/seed.mjs and the (now removed) console seeder.
const DEMO_USERNAMES = ["adaeze", "tunde_b", "mira", "satoshi_fan", "zoe", "peter_o"];

async function main() {
  const users = await prisma.user.findMany({
    where: { username: { in: DEMO_USERNAMES } },
    select: { id: true, username: true, email: true, isAdmin: true },
  });

  if (users.length === 0) {
    console.log("NO_DEMO_ACCOUNTS");
    return;
  }

  const removed = [];
  const skipped = [];

  for (const user of users) {
    if (user.isAdmin) {
      skipped.push(user.username);
      continue;
    }
    await prisma.user.delete({ where: { id: user.id } });
    removed.push(user.username);
  }

  console.log(
    "REMOVED",
    JSON.stringify({ removed, skipped, count: removed.length }),
  );
}

main()
  .catch((error) => {
    console.error("ERROR", error?.message ?? String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
