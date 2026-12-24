# INTRA 18/24-Week Modes — Agent Implementation Handoff

Date: 2026-12-22
Companion design: `docs/design/2026-12-22-intra-duration-modes-design.md`
Shared backend: Supabase project used by both the Flutter mobile app and Nuxt
web dashboard (separate repos).

**How to use this file:** give this to the web agent and/or the mobile agent.
Both must follow the shared database contract below; do not implement a second
source of truth in one client. The full design doc covers rationale and edge
cases.

## The problem in one paragraph

INTRA students starting in the same intake (e.g. Semester March 2027) can be in
either an 18-week or 24-week mode depending on their academic programme. Both
modes start on the **same date**; the 18-week mode simply ends six weeks earlier.
The shared database already has partial academic-profile fields, but both apps
still behave as if every student has one 14-week logbook. We need one semester
record containing both modes, with duration stored per student enrollment and
all week dates derived from it.

## Non-negotiable shared rules

- **One `semesters` row per intake.** Do not create separate March-2027 rows for
  18-week and 24-week. Existing single-active/single-registration-open rules
  stay unchanged.
- **Duration is per enrollment:** `student_semesters.duration_weeks` is `18` or
  `24`, derived from the student's programme, never from the semester.
- **Programme → duration mapping:**

  | Mode | Programmes |
  |---|---|
  | 24 weeks (ETAC) | BNS, BCE |
  | 18 weeks (Non-ETAC) | BSE, BCM, BCSS, BIMD, BCA, BIOT, BGD, DIT, DIM, DIA, DCNET |

- **Dates:** both modes start at `semesters.start_date`. Week *N* (1-based) ends
  `start_date + 7 × N` days. 18-week last week ends at `+126 days`; 24-week at
  `+168 days`. For a 2027-03-01 start: 18-week ends **2027-07-05**; 24-week ends
  **2027-08-16**. `semesters.end_date` is the overall intake end (the 24-week
  end when both modes run).
- **Server owns logbook week generation.** Applying a programme creates rows
  `1..duration_weeks` in `weekly_logbook_tracking` with
  `week_end_date = semesters.start_date + 7 × week_number`. Existing rows are
  never overwritten (`on conflict do nothing`); adding weeks only tops up missing
  rows and preserves submissions. The mobile app must stop creating weeks.
- **Students cannot self-change a programme.** It is chosen at signup/onboarding
  and is one-time; a Super Coordinator can correct it with an audited reason.
- **Checklist templates stay shared** across modes for this change. Do not add
  per-mode template logic unless a later task explicitly asks for it.
- **Existing test data is not authoritative:** live demo accounts use "Demo
  Institute" programmes that are not in `academic_programmes`, and some rows
  have `duration_weeks = 15`. Do not treat those as valid modes.

## Current shared database state

Already present in the live Supabase project (some applied migrations are not
in the local repos; repo migration histories drift — **do not run
`supabase db push`**):

- `public.academic_programmes`: 9 active rows currently (short names BCA1, BCT,
  BGD, BIMD1, BSE2, DIA, DIM, DIT, DNET), columns include institute,
  `programme_code`, `programme_short_name`, `level_of_study`, `is_active`.
  Missing several programmes from the mapping list, including BNS/BCE.
- `public.users`: academic columns `institute`, `programme_code`,
  `programme_short_name`, `level_of_study`. Students have no direct UPDATE
  privilege on these columns; only profile columns are writable directly.
- `public.student_semesters`: `duration_weeks` (nullable, check > 0),
  `placement_start_date`, `placement_end_date`, `is_registered`, unique
  `(student_id, semester_id)`.
- `public.weekly_logbook_tracking`: unique
  `(student_id, semester_id, week_number)`; existing students have 14 rows.
- `public.get_academic_options()`: pre-auth/authenticated RPC returning active
  programme fields. `public.complete_academic_profile(p_programme_id)`:
  authenticated RPC that currently only fills empty academic fields.
- `private.handle_new_user()`: hardened signup trigger; forces `student` role,
  enrolls in the newest eligible registration-open semester, and does not yet
  read programme data.

**Pre-migration data task (catalogue owner):** confirm official codes/levels and
active status for the missing programmes (BNS, BCE, BCM, BIOT, BCSS, etc.) and
confirm the existing 9 rows/names. All existing 9 rows are expected to be
18-week because none is BNS/BCE. Do not invent programme codes or guess
equivalences between old/new short names.

## Shared backend work (apply once, before either client ships)

1. Add `academic_programmes.intra_duration_weeks integer not null
   check (intra_duration_weeks in (18, 24))` after reconciling/seeding the
   catalogue. Keep inactive rows valid too.
2. Update `get_academic_options()` to return `intra_duration_weeks`; keep execute
   for `anon` and `authenticated`.
3. Add one internal (`private`, not PostgREST-exposed) helper that applies a
   programme to a student + target enrollment:
   - validate active programme;
   - write canonical academic fields to `users`;
   - set `student_semesters.duration_weeks`;
   - populate `placement_start_date` / `placement_end_date` as derived copies
     (`semester.start_date`, `start_date + 7 × duration_weeks`) — these are not
     an independent input;
   - top up missing `weekly_logbook_tracking` rows `1..duration_weeks`;
   - if new duration is shorter and an existing row above the new duration is
     **submitted**, reject the change; only unsubmitted extra rows are deleted;
   - preserve all existing row states/timestamps (`on conflict do nothing`).
4. Update `complete_academic_profile(p_programme_id)`:
   - only student/authenticated; active programme required;
   - first time: fill academic fields + apply helper;
   - already set to same programme: **re-run the helper** to repair missing
     duration/week rows (idempotent);
   - already set to a different programme: reject and tell the student to
     contact a coordinator.
5. Update `private.handle_new_user()`:
   - accept optional `programme_id` from `raw_user_meta_data` (from mobile
     signup and web Add Student);
   - treat metadata as untrusted: look up active programme by id, never copy
     programme names/codes from metadata;
   - if valid, write canonical academic fields and apply the helper after the
     enrollment exists; if missing/invalid, still create the account/enrollment
     with no duration (do not fail signup);
   - preserve existing hardening (`search_path=''`, role forced to `student`,
     eligible registration-open semester only, `on conflict` safety).
6. Extend `manage_student_record` (service-role audited path used by web) with
   a programme-correction action: super-coordinator only, required reason,
   snapshot before/after (academic fields + `duration_weeks`), apply helper for
   the **selected semester's** enrollment only, insert audit row. Keep existing
   management authorization intact.
7. Backfill existing matched real-programme students in **active or
   registration-open** semesters: set duration from programme and top up rows.
   Do not touch closed historical semesters. Leave unmatched demo accounts
   unset/reset. Do not delete submitted weeks.
8. Keep existing `weekly_logbook_tracking` client INSERT grants/policies for now
   so old app versions can still seed during rollout; the new mobile app simply
   stops using them. Revoking is a later cleanup.

Apply the SQL migration as one recorded migration to the shared live project and
commit the same SQL file to both repos so neither drifts.

## Web agent tasks (Nuxt repo: `intrabuddy-web`)

Files are paths in the web repo.

1. **Regenerate/update types** (`app/types/supabase.ts`) for the new/changed
   columns and RPC behavior.
2. **Semester management** (`server/api/semesters.get.ts`,
   `app/pages/semesters.vue`):
   - keep one semester row; no two-semester model;
   - include enrolled-student counts by duration: 18-week, 24-week, unset;
   - show the breakdown on the semester cards/list;
   - optionally show computed 18/24-week end dates from the start date; remember
     semester end date is the overall (24-week) end.
3. **Add Student** (`server/api/students.post.ts`, `app/pages/students.vue`):
   - provide active programme choices (admin endpoint or existing server client
     against `academic_programmes`);
   - make `programme_id` required; validate active programme;
   - pass `programme_id` in `serviceRole.auth.admin.createUser({ user_metadata:
     { ..., programme_id } })` so the trigger sets academic fields, duration,
     and weeks atomically;
   - remove/verify any fixed-week assumptions; ensure rollback paths still clean
     up auth/user if creation fails.
4. **Student directory** (`server/api/students.get.ts`,
   `app/pages/students.vue`):
   - return/display programme and `duration_weeks` (mode, e.g. 18 weeks / 24
     weeks; "Programme not set" when null);
   - add duration filter: All / 18 weeks / 24 weeks;
   - keep existing placement/checklist filters working.
5. **Student profile and management**
   (`server/api/students/[id]/management.get.ts`, `student.vue`,
   `StudentManagementPanel.vue`, `server/api/students/[id].put.ts`,
   `server/utils/student-management.ts`):
   - show programme and mode/duration in the student profile;
   - super coordinator can edit programme through the audited programme action
     with a required reason; regular coordinators remain read-only;
   - update the selected semester's enrollment only;
   - surface the "submitted weeks outside new duration" rejection clearly.
6. **Logbook compliance** (`server/api/logbooks.get.ts`,
   `app/pages/logbooks.vue`):
   - include programme/duration context and add an optional duration filter;
   - stay row-driven: weeks 1–18 align by date for both modes; weeks 19–24 exist
     only for 24-week students. Do not compute a single fixed week total or mark
     18-week students overdue for weeks they do not have.
   - `summary.get.ts`, reminders and review queue can keep counting rows;
     verify the tail behavior.
7. **Dashboard** (`get_coordinator_dashboard()` RPC migration, dashboard API/UI
   `server/api/dashboard.get.ts`, `app/pages/index.vue`, types):
   - keep row-based metrics; add active-semester duration breakdown (18/24/unset);
   - keep the date-grouped trend behavior: weeks 1–18 cover both cohorts, weeks
     19–24 taper to 24-week students;
   - update types/tests for optional breakdown fields.
8. **Checklists** (`server/api/checklists.get.ts`, `app/pages/checklists.vue`):
   - templates remain shared per semester; Student Progress should still work
     for both cohorts. No per-mode template schema unless separately requested.
9. **Tests/verification**: run `npm test` (Vitest), plus relevant integration
   tests; add coverage for semester counts, Add Student requiring programme,
   student directory mode filter, audited programme correction permissions,
   mixed-cohort logbook/dashboard totals, and 18-week tail behavior.

## Mobile agent tasks (Flutter repo: `intra_buddy_mobile_v2`)

1. **Signup programme step**
   - Load active options from `get_academic_options()` (now includes
     `intra_duration_weeks`); present institute/programme/level selection.
   - Show the selected mode and computed end date from the open semester start
     (e.g. "24 weeks — ends 16 Aug 2027" for 2027-03-01 start).
   - Current signup has 2 steps; add a programme step (3 steps total), update
     step indicator, validation, and tests.
   - Send `programme_id` inside `AuthService.signUpStudent` `user_metadata`
     (plumb through datasource/repository/controller).
   - If options fail to load, show retryable error and do not submit without a
     choice.
2. **Academic-profile gate for already authenticated accounts**
   - After auth/enrollment gate, if the student's academic fields or
     enrollment `duration_weeks` are missing, show a programme selection screen
     before the dashboard shell.
   - Call `complete_academic_profile(programmeId)`; on success refresh the
     current user + enrollment and continue. Retry the same programme is safe
     (server repairs missing weeks); different programme must show the
     contact-coordinator error.
   - Keep the existing no-enrollment gate unchanged and ordered before this.
3. **Enrollment model/data access**
   - `Enrollment` entity: add `durationWeeks` and derived placement end
     (`startDate + 7 × durationWeeks`).
   - `EnrollmentRemoteDataSource.fetchCurrentEnrollment`: select/map
     `student_semesters.duration_weeks` alongside semester data; keep
     `get_open_semester()` for the signup preview.
4. **Logbook loading**
   - `logbook_remote_datasource.dart`: remove the `List.generate(14, ...)`
     seeding branch entirely; `loadWeeks` becomes read-only from server-created
     rows. Do not create weeks in the client.
   - Verify reminder planning (weeks 1–24 are inside existing allowed range),
     summary totals, current/late/upcoming states, and labels use actual rows
     (18 or 24) rather than 14.
5. **Journey**
   - `journey_provider.dart`: build journey using the student's derived
     placement end for the "after" chapter/locking, not the semester overall
     end (24-week end).
   - `build_journey.dart` / `home_view.dart` / `logbook_week_info.dart`:
     confirm every count/label comes from rows/chapter (`WEEK n OF 18/24`); no
     hardcoded 14s or 1..14 assumptions. 18-week students should move to the
     "after" chapter after their last week ends.
   - Profile/INTRA Session card: optionally show programme and mode/duration
     (add fields to profile read model if displayed).
6. **Cleanup and tests**
   - Update all tests/fixtures that assume 14 weeks; add tests for date formulas
     (start 2027-03-01: 18-week end 2027-07-05, 24-week end 2027-08-16),
     signup programme step, metadata passing, profile gate behavior, dynamic
     journey/logbook labels, and reminder bounds for week 18/24.
   - Run `flutter test` and `dart analyze`.

## Rollout and compatibility

1. Resolve the programme catalogue data task; then apply the shared migration
   (one recorded migration; coordinate with both repos; do not `db push`).
2. Ship the mobile app and web dashboard. Backend/trigger changes support both.
3. Old mobile clients may still seed 14 rows for accounts without a programme;
   the server helper later tops up weeks while preserving submitted rows. Once
   the old apps are retired, client week-seeding permissions can be cleaned up.

## Quick acceptance checklist

- [ ] March 2027 is one semester row; both modes share its start date.
- [ ] ETAC BNS/BCE students get 24 weeks; all other listed programmes get 18.
- [ ] 18-week student has rows 1–18, last ends start + 126 days, enters after
      chapter on time, no week 19+ rows or reminders.
- [ ] 24-week student has rows 1–24, last ends start + 168 days.
- [ ] Adding/correcting programme tops up missing weeks, preserves submissions,
      and rejects unsafe 24 → 18 changes.
- [ ] Students cannot self-change programme; coordinator correction is audited
      and limited to super coordinators/selected semester.
- [ ] Web directory/profiles/logbooks/dashboard/semester cards show and filter
      modes; Add Student requires a programme.
- [ ] Mobile signup collects programme and passes `programme_id`; legacy/missing
      profile gets the gate and repair path.
- [ ] No active code path seeds or assumes exactly 14 weeks.
