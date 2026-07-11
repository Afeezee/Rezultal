# Rezultal

Intelligent academic results processing and analytics portal for Oduduwa
University — GPA/CGPA computation, role-based dashboards, spreadsheet + manual
score entry, and LLM-generated plain-language insights over pre-computed
aggregates (the LLM never sees raw scores or does arithmetic).

## Stack

Next.js (App Router, TypeScript) · Tailwind CSS · Neon Postgres · Drizzle ORM
· Clerk (auth) · Postgres RLS (Neon RLS) · Groq (LLM insights) ·
Postmark (email) · Recharts.

## Setup

1. `npm install`
2. Copy `.env.example` → `.env.local` and fill in real values (Neon, Clerk,
   Groq, Postmark). See that file for what each key is for.
3. Apply the schema + RLS to your Neon database:
   ```
   npm run db:migrate
   npm run db:bootstrap-rls
   ```
4. **Clerk dashboard** → Sessions page → "Customize session token". The
   claims editor is a raw JSON textarea (not a name/value form) — replace its
   `{}` placeholder with:
   ```json
   { "role": "{{user.public_metadata.role}}" }
   ```
   Flat top-level claim, not nested under `metadata` — Clerk recommends
   individual fields over the whole `public_metadata` object, to stay under
   the session token's size budget. This is how the app reads a user's role
   from the JWT.
5. **Neon console** → your project → sidebar → **Data API** → uncheck **"Use
   Neon Auth"** (that's Neon's own competing auth product — you want to bring
   your own provider, Clerk, instead) → leave **"Grant public schema
   access"** checked → **Enable Data API**. Then add Clerk as a provider
   (paste its JWKS URL — found in the Clerk dashboard → Configure →
   Developers → API Keys → "Show JWT Public Key").
   - If you ran `db:bootstrap-rls` locally first (for offline RLS testing
     before this project had a real Neon RLS connection), its local shim
     objects will collide with Neon's real provisioning by name:
     `anonymous role already exists` → `npm run db:teardown-shim`.
     `authenticated role already exists` → `npm run db:free-authenticated-name`.
     `auth schema already exist` → `npm run db:free-auth-schema-name`. Each of
     these **renames** (never drops) the colliding shim object, which is
     transparent to every RLS policy/grant (Postgres binds those by OID, not
     name) — verified safe via `pg_shdepend`/`pg_depend` checks baked into the
     scripts. Retry adding the provider after each fix; you may hit more than
     one of these in sequence.
   - Once "Add provider" succeeds, run `npm run db:adopt-neon-role` — this
     re-points every RLS policy and the `app.*` helper functions from the
     shim objects onto Neon's real `authenticated` role and `auth` schema,
     then cleans up the shims.
   - Until all of this is done, `src/lib/auth/context.ts` enforces access in
     application code via the owner client instead of real RLS — the app
     still works, just without Postgres-level enforcement yet.
6. Optional: seed demo data (a faculty, department, course, 5 students, a
   lecturer + HOD, two published semesters, and one open semester ready for
   you to test the upload/gradebook flow against):
   ```
   npm run db:seed
   ```
7. Assign yourself a role — don't bother with Clerk's dashboard for this:
   ```
   npx tsx scripts/set-clerk-role.ts you@example.com admin
   ```
   (or `staff`/`student`). Sign out and back in for the new role claim to
   take effect. For staff/student roles, also visit `/admin/link` (once
   signed in as an admin) to connect the Clerk account to a seeded
   student/staff record.
8. `npm run dev` and sign in.

> Verified end-to-end against a real Neon project and Clerk app on
> 2026-07-11 — including working through three separate local-shim/Neon
> naming collisions live. If Clerk's or Neon's UI has moved again by the time
> you read this, double-check against their live docs rather than trusting
> this verbatim.

## Scripts

| Command | Purpose |
|---|---|
| `npm run dev` / `build` / `start` | Next.js app |
| `npm test` | Unit tests (grading engine, ingest pipeline, aggregation, at-risk) |
| `npm run typecheck` / `lint` | Static checks |
| `npm run db:generate` / `db:migrate` | Drizzle schema migrations |
| `npm run db:bootstrap-rls` | Provision `authenticated` role, grants, and RLS identity helpers (local/CI JWT shim, only needed before Neon RLS is connected) |
| `npm run db:teardown-shim` | Drop the unused local `anonymous` role |
| `npm run db:free-authenticated-name` | Rename local shim role out of the way for Neon's real `authenticated` |
| `npm run db:free-auth-schema-name` | Rename local shim schema out of the way for Neon's real `auth` |
| `npm run db:adopt-neon-role` | Re-point all RLS policies/helpers onto Neon's real role+schema, clean up shims |
| `npm run db:set-clerk-role -- <email> <role>` | Set a Clerk user's role directly via the Backend API (no dashboard needed) |
| `npm run db:test-rls` | Two-user RLS isolation test against Neon (rolls back) |
| `npm run db:test-pipeline` | End-to-end ingest→publish→GPA→aggregate test against Neon (rolls back) |
| `npm run db:seed` | Insert persistent demo data |
| `npm run db:inspect` | Dump tables/enums/policies currently in Neon |
| `npm run db:check` | Verify `DATABASE_URL` connects |

## How roles work

- **First sign-up** → every new account is auto-assigned the `student` role
  (logged in the audit trail) and lands on the student dashboard.
- **Students link themselves**: enter your matric number on the dashboard.
  If the email on your student record (pre-loaded by the registry) matches
  your account, you're linked **instantly** — results appear immediately.
  Otherwise the claim goes to **Admin → Users** for one-click approval.
- **Lecturers / HODs / other staff** use the dismissible **"Request staff
  access"** prompt. The request appears in **Admin → Users** under *Needs
  attention*, where an admin approves it with a department + lecturer/HOD
  subrole (or declines it).
- **Admins** can change anyone's role at any time from **Admin → Users**,
  and manage who teaches what (plus cohort enrolment) from
  **Admin → Courses**. Every assignment, approval, rejection, and change is
  recorded in **Admin → Audit log**.

## Architecture notes

- **Grading is deterministic**: `src/lib/grading/` — pure, unit-tested
  functions for grade/GPA/CGPA/classification. The LLM never computes these.
- **RLS**: every student-data table has Postgres RLS policies
  (`src/db/schema/*.ts`, applied via `db:migrate`), split per verb. Tested
  with distinct simulated identities in `scripts/rls-test.ts`.
- **Score ingestion**: `src/lib/ingest/` implements the spreadsheet pipeline
  (parse → rule-based column mapping with an LLM fallback → row
  matching/validation → review → commit) and the manual gradebook, both
  converging on the same `scores` table and `score_audit_log` for corrections
  to published results.
- **LLM insights**: `src/lib/llm/` builds per-scope prompts from
  pre-computed `aggregates` rows only, caches results in `llm_insights`, and
  marks them stale (not regenerated) when the underlying aggregate changes.
  Generation is always an explicit action (button), never inline on page
  render.
- **Known limitation**: the npm `xlsx` package pinned here (0.18.5) has
  known advisories; parsing is server-only with size/row caps and defensive
  cell handling as mitigation, but a patched SheetJS CDN build should replace
  it before production use.
