
import { PrismaClient } from "@prisma/client";

const globalForPrisma = globalThis as unknown as {
  prisma?: PrismaClient;
};

function getDatabaseUrl() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return undefined;

  const url = new URL(connectionString);
  // Supabase Transaction Pooler (port 6543) is shared by serverless
  // invocations. Keep each Prisma instance's pool small and disable
  // prepared statements for PgBouncer transaction mode.
  if (url.port === "6543") {
    url.searchParams.set("pgbouncer", "true");
    url.searchParams.set("connection_limit", "1");
  }
  return url.toString();
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    ...(getDatabaseUrl() ? { datasourceUrl: getDatabaseUrl() } : {}),
    log: process.env.NODE_ENV === "development"
      ? ["warn", "error"]
      : ["error"],
  });

globalForPrisma.prisma = prisma;
