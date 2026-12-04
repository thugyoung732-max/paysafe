// Temporary connectivity probe: reports why the app container cannot reach
// the managed PostgreSQL instance. Safe to delete.
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const { Client } = require("pg");

const fs = require("node:fs");

function fromEnvFile(key) {
  try {
    const text = fs.readFileSync(new URL("../.env", import.meta.url), "utf8");
    const line = text.split("\n").find((entry) => entry.trim().startsWith(`${key}=`));
    if (!line) return undefined;
    return line.slice(line.indexOf("=") + 1).trim().replace(/^["']|["']$/g, "");
  } catch {
    return undefined;
  }
}

const url = process.env.DATABASE_URL ?? fromEnvFile("DATABASE_URL");

if (!url) {
  console.log("DATABASE_URL is not set in this process or in .env");
  process.exit(1);
}

const parsed = new URL(url);
console.log("host:", parsed.hostname);
console.log("port:", parsed.port);
console.log("database:", parsed.pathname.replace("/", ""));
console.log("user:", parsed.username);

const client = new Client({ connectionString: url, connectionTimeoutMillis: 5000 });

try {
  await client.connect();
  const result = await client.query("select version()");
  console.log("connected:", result.rows[0].version);
  await client.end();
} catch (error) {
  console.log("error code:", error.code);
  console.log("error message:", error.message);
  process.exit(1);
}
