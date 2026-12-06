import { PrismaClient } from "@prisma/client";

// Generated from prisma/schema.prisma (run `npx prisma generate` after schema
// changes); the connection string comes from DATABASE_URL in the app env.
// One client is reused across development reloads.

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  globalForPrisma.prisma = prisma;
}
