import { config } from "dotenv";
import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { SEED_COLLEGES } from "@/lib/parser";

config({ path: [".env.local", ".env"] });

type DB = ReturnType<typeof drizzle<typeof schema>>;

/**
 * Seed the institutional config: colleges, departments, per-college parsing
 * vocabulary, and a starter course catalogue (so Phase 1 import can generate
 * enrolments = cohort × courses at that level). Idempotent.
 */
async function main() {
  const sql = neon(process.env.DATABASE_URL!);
  const db: DB = drizzle(sql, { schema });

  for (const college of SEED_COLLEGES) {
    const collegeId = await upsertCollege(db, college.code, college.name);

    for (const dept of college.departments) {
      const deptId = await upsertDepartment(db, collegeId, dept.code, dept.name);
      await upsertConfig(db, deptId, dept.sheetPrefixes, dept.matricCodes, dept.deptAliases);

      // Starter catalogue: 3 first-semester courses per level 100–500.
      for (const level of [100, 200, 300, 400, 500]) {
        for (let i = 1; i <= 3; i++) {
          await upsertCourse(db, {
            departmentId: deptId,
            code: `${dept.code}${level + i}`,
            title: `${dept.name} Course ${level}.${i}`,
            creditUnits: i === 3 ? 2 : 3,
            level,
            semester: "first",
          });
        }
      }
    }
    console.log(`✓ ${college.code}: ${college.departments.length} departments + catalogue`);
  }

  console.log("\n✓ Config seed complete.");
}

async function upsertCollege(db: DB, code: string, name: string) {
  const [existing] = await db.select({ id: schema.colleges.id }).from(schema.colleges).where(eq(schema.colleges.code, code)).limit(1);
  if (existing) return existing.id;
  const [row] = await db.insert(schema.colleges).values({ code, name }).returning({ id: schema.colleges.id });
  return row.id;
}

async function upsertDepartment(
  db: DB,
  collegeId: string,
  code: string,
  name: string,
) {
  const [existing] = await db.select({ id: schema.departments.id }).from(schema.departments).where(eq(schema.departments.code, code)).limit(1);
  if (existing) {
    await db.update(schema.departments).set({ collegeId, name }).where(eq(schema.departments.id, existing.id));
    return existing.id;
  }
  const [row] = await db
    .insert(schema.departments)
    .values({ collegeId, code, name })
    .returning({ id: schema.departments.id });
  return row.id;
}

async function upsertConfig(
  db: DB,
  departmentId: string,
  sheetPrefixes: string[],
  matricCodes: string[],
  deptAliases: string[],
) {
  const [existing] = await db.select({ id: schema.collegeDepartmentConfig.id }).from(schema.collegeDepartmentConfig).where(eq(schema.collegeDepartmentConfig.departmentId, departmentId)).limit(1);
  const values = { departmentId, sheetPrefixes, matricCodes, deptAliases };
  if (existing) {
    await db
      .update(schema.collegeDepartmentConfig)
      .set(values)
      .where(eq(schema.collegeDepartmentConfig.id, existing.id));
  } else {
    await db.insert(schema.collegeDepartmentConfig).values(values);
  }
}

async function upsertCourse(
  db: DB,
  c: {
    departmentId: string;
    code: string;
    title: string;
    creditUnits: number;
    level: number;
    semester: "first" | "second";
  },
) {
  const [existing] = await db.select({ id: schema.courses.id }).from(schema.courses).where(eq(schema.courses.code, c.code)).limit(1);
  if (existing) return existing.id;
  const [row] = await db.insert(schema.courses).values(c).returning({ id: schema.courses.id });
  return row.id;
}

main().catch((e) => {
  console.error("✗ seed-config failed:", e);
  process.exit(1);
});
