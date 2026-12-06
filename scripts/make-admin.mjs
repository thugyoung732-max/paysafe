// One-off admin grant: promote a user by email.
// Usage: node scripts/make-admin.mjs <email>
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const raw = process.argv[2] ?? "";
  const email = raw.trim().toLowerCase();
  if (!email) {
    console.log("NO_EMAIL");
    return;
  }

  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) {
    console.log("NOT_FOUND", email);
    return;
  }

  const updated = await prisma.user.update({
    where: { id: user.id },
    data: { isAdmin: true },
  });
  console.log(
    "ADMIN_SET",
    JSON.stringify({
      username: updated.username,
      email: updated.email,
      isAdmin: updated.isAdmin,
    }),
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
