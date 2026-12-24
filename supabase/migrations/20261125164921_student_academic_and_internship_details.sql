alter table public.users
  add column institute text,
  add column programme_code text,
  add column programme_short_name text,
  add column level_of_study text;

alter table public.student_semesters
  add column placement_start_date date,
  add column placement_end_date date,
  add column is_registered boolean,
  add column duration_weeks integer,
  add constraint student_semesters_placement_dates_order
    check (placement_end_date >= placement_start_date),
  add constraint student_semesters_positive_duration
    check (duration_weeks > 0);

-- The existing authenticated UPDATE grant on users is column-specific.
-- Preserve self-signup, but prevent clients from supplying official profile fields on INSERT.
create policy managed_users_insert_academic_profile
  on public.users as restrictive for insert to authenticated
  with check (
    institute is null and programme_code is null
    and programme_short_name is null and level_of_study is null
  );
