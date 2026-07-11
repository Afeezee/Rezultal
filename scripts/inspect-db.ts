import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";

config({ path: [".env.local", ".env"] });

async function main() {
  const sql = neon(process.env.DATABASE_URL!);

  const roles = await sql`select rolname from pg_roles order by rolname`;
  console.log("ROLES:", roles.map((r) => r.rolname).join(", "));

  const schemas = await sql`select schema_name from information_schema.schemata order by schema_name`;
  console.log("SCHEMAS:", schemas.map((s) => s.schema_name).join(", "));

  const authFns = await sql`
    select n.nspname as schema, p.proname as fn
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('auth','neon_auth')
    order by 1,2`;
  console.log("AUTH FUNCTIONS:", authFns.length ? authFns.map((f) => `${f.schema}.${f.fn}()`).join(", ") : "(none)");

  const exts = await sql`select extname from pg_extension order by extname`;
  console.log("EXTENSIONS:", exts.map((e) => e.extname).join(", "));

  const tables = await sql`
    select table_name from information_schema.tables
    where table_schema='public' order by table_name`;
  console.log(`\nTABLES (${tables.length}):`, tables.map((t) => t.table_name).join(", "));

  const enums = await sql`select typname from pg_type where typtype='e' order by typname`;
  console.log(`ENUMS (${enums.length}):`, enums.map((e) => e.typname).join(", "));

  const policies = await sql`
    select tablename, policyname, cmd from pg_policies
    where schemaname='public' order by tablename, cmd, policyname`;
  console.log(`\nRLS POLICIES (${policies.length}):`);
  for (const p of policies) console.log(`  ${p.tablename} [${p.cmd}] ${p.policyname}`);
}

main().catch((e) => {
  console.error("inspect failed:", e.message);
  process.exit(1);
});
