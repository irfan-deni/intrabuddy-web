# Student academic and internship details: mobile data contract

Use the signed-in student's Supabase session and the existing row-level security
policies. The coordinator web management endpoint is not a student endpoint.
Never put a service-role key in the mobile app.

| Mobile card | Supabase table and filters | Fields to select |
| --- | --- | --- |
| Academic Profile | `users`, where `id` equals the signed-in auth user ID | `institute, programme_code, programme_short_name, level_of_study` |
| My Internship | `student_semesters`, where `student_id` equals the signed-in auth user ID and `semester_id` equals the selected semester | `placement_start_date, placement_end_date, is_registered, duration_weeks` |

`student_semesters.student_id` is the auth UUID, not the matric number. Use the
student's semester enrollments for the selector and `semesters.name` for the
label. Academic Profile does not change with the selected semester. A student
may have no enrollment for a semester or may have an enrollment with no recorded
internship details.

- Present the cards as read-only. Put **My Internship** first, followed by
  **Academic Profile**. Don't offer student edits for any of these fields.
- Show **Registered** for `true`, **Not registered** for `false`, and
  **Not recorded** for `null` or no enrollment. Neither an accepted application
  nor `semesters.registration_open` is the student's registration status.
- Treat placement dates as calendar dates (`YYYY-MM-DD`), not timestamps. Never
  fall back to the semester calendar dates. Use **Not recorded** for missing
  values, including duration. If populated, `duration_weeks` is the official
  duration and should be displayed as stored, not recalculated.

The schema migration does not populate data. Review intake mappings, including
the spreadsheet's `March 2026` and `October 2026` labels, before any import.
