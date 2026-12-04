import fs from "node:fs/promises";
import path from "node:path";
import postgres from "postgres";

try {
  process.loadEnvFile?.(path.resolve(process.cwd(), ".env"));
} catch {
  // .env file is optional when DATABASE_URL is injected by CI/host
}

const databaseUrl = process.env["DATABASE_URL"];
if (!databaseUrl) {
  console.error(
    "Missing DATABASE_URL environment variable. Set it in .env before running db:migrate.",
  );
  process.exit(1);
}

const migrationsDir = path.resolve(process.cwd(), "drizzle", "migrations");
const sql = postgres(databaseUrl, { max: 1 });

try {
  await sql`
    CREATE TABLE IF NOT EXISTS public._tellio_migrations (
      filename text PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    )
  `;
  await sql`ALTER TABLE public._tellio_migrations ENABLE ROW LEVEL SECURITY`;
  await sql`REVOKE ALL ON public._tellio_migrations FROM anon, authenticated`;

  const entries = (await fs.readdir(migrationsDir))
    .filter((file) => file.endsWith(".sql"))
    .sort((a, b) => a.localeCompare(b));

  for (const file of entries) {
    const existing =
      await sql`SELECT filename FROM public._tellio_migrations WHERE filename = ${file}`;
    if (existing.length > 0) {
      console.log(`Skipping already applied migration: ${file}`);
      continue;
    }

    console.log(`Applying migration: ${file}...`);
    const content = await fs.readFile(path.join(migrationsDir, file), "utf8");
    await sql.begin(async (tx) => {
      await tx.unsafe(content);
      await tx`INSERT INTO public._tellio_migrations (filename) VALUES (${file})`;
    });
    console.log(`Applied: ${file}`);
  }

  console.log("All Tellio PostgreSQL migrations are up to date.");
} finally {
  await sql.end();
}
