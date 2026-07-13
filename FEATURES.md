# Rezultal — Features & Flow (template-driven)

Result Analytics for Oduduwa University (OUI). Rezultal works *with* the
institution's existing per-college semester workbook (the "RACOET" template for
Engineering, "RACONAS" for Science, etc.) rather than forcing staff onto a new
format. Each college releases one workbook per semester; every sheet is a
department-level cohort with a fixed 11-column layout.

Repo: https://github.com/Afeezee/Rezultal

---

## The two-phase flow (the core idea)

```
PHASE 1 — Semester setup (admin / college officer, once per college)
   Upload the college's semester workbook (.xlsx)
        ↓  parse every sheet (tolerant of blank rows, float levels, dept
        ↓  typos, corrupted matrics — flagged, never dropped)
   Per-sheet review: counts, flagged rows, suggested matric fixes
        ↓
   Commit → creates students, cohorts, enrolments in bulk (idempotent)

SETUP — Catalogue & assignment
   Admin maintains the course catalogue
   HOD assigns lecturers to cohort-course score sheets in their department

PHASE 2 — Score return (each lecturer, after exams, per course)
   Open the assigned cohort-course sheet
        ↓  upload the filled template sheet  OR  use the in-app gradebook
   System matches rows to existing enrolments, RECOMPUTES total & grade
   (never trusts the sheet's own total/grade — shows sheet-vs-computed
    mismatches), and shows a review screen; nothing written until confirmed
        ↓
   Commit → scores (validated); corrections to published scores audit-logged

PUBLISH
   Lecturer publishes the cohort-course
        ↓
   GPA/CGPA/classification recomputed for every affected student
   Aggregates recomputed at course / cohort / department / college / university
   Affected AI insights marked stale · result-release emails sent
```

Total = ATT (max 10) + CA (max 20) + EXAM (max 70). Grade boundaries: NUC
5-point (A ≥ 70, B ≥ 60, C ≥ 50, D ≥ 45, E ≥ 40, else F; pass mark 40).

---

## Roles

Three coarse Clerk roles: `student` · `staff` · `admin`. Staff carry a DB
subrole `lecturer` or `hod`. Admin exists at two scopes: **super-admin**
(university-wide) and **college officer** (RLS-scoped to one college — a
Science officer literally cannot touch Engineering data).

| Who | Does |
|---|---|
| Admin / college officer | Owns the course catalogue; uploads the semester workbook (Phase 1) |
| HOD | Assigns lecturers to cohort-course sheets in their own department |
| Lecturer | Returns scores for assigned cohort-courses (Phase 2); never self-assigns |
| Student | Auto-linked to their pre-imported record on sign-up (email match); claim-and-approve is the rare fallback |

No self-service role picker. Every account starts `student`; because identity
data is imported in Phase 1, most students auto-link instantly on sign-up.

---

## Dashboards

- **Student** (`/student`) — GPA/CGPA tiles + classification, GPA/CGPA trend
  chart, encouraging personal AI insight (cached; regenerate is explicit),
  course-by-course breakdown.
- **Lecturer** (`/staff` → course workspace) — per assigned cohort-course:
  grade-distribution chart + mean/pass-rate, course AI insight, **score
  return** (upload filled sheet or gradebook), review screen, **publish**.
- **HOD** — everything a lecturer has, plus `/staff/assignments` to assign
  lecturers in their department.
- **Admin** (`/admin`) — college → department drill-down (super-admin also
  sees a university-wide tier), workbook import, course catalogue, user & role
  management, department at-risk lists, audit log.

---

## What makes the numbers trustworthy

- **GPA/CGPA/classification are pure, unit-tested functions**; the LLM never
  does arithmetic and never sees raw scores.
- **The app recomputes TOTAL and GRADE** and never trusts the spreadsheet's —
  the single change that turns "digitising a broken process" into "fixing it."
- **The parser catches source-data corruption** (malformed/typo'd matrics)
  with exact sheet+row locations and never drops a flagged student.
- **Row-level security in Postgres**, scoped by role AND college — verified by
  a multi-identity isolation test.
- **Every correction to a published score is logged** (old/new, who, when).
- **Insights are cached**, marked stale on data change, regenerated only on
  demand — a slow LLM never blocks a dashboard.

---

## Verification

- Parser: 18 unit tests + validated against the real Engineering workbook
  (14 cohorts, 196 students, none dropped).
- Calculation engine: known-answer tests for the ATT+CA+EXAM component model,
  GPA/CGPA, and classification boundaries.
- Phase 1 import: end-to-end integration test against the real workbook
  (idempotent re-commit, carryover students handled).
- RLS: 16-check isolation test across roles and colleges.
- `npm run build`, `npm test`, `npm run lint`, `tsc` all clean.

## Not yet characterised

The four remaining colleges — Law, Environmental Design & Management (EDM),
Management, and Health Sciences — are now seeded as data (`src/lib/parser/config.ts`)
with **best-guess** department lists (typical Nigerian faculty shapes) so each
college is immediately selectable in workbook import, the course catalogue,
lecturer assignment, and user management. Their sheet-prefixes/matric-codes/
department-aliases have **not** been validated against a real workbook yet —
correct them (still just data, no code change) once each college's actual
workbook is inspected. Whether ATT contributes to the total was confirmed with
the exams office (it does: 10 marks).
