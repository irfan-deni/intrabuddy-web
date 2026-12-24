import { assertManagementFields, managementReason, mutateStudentRecord, resolveManagementSemester } from '~~/server/utils/student-management'

export default defineEventHandler(async (event) => {
  const actor = await requireSuperCoordinator(event)

  const studentId = getRouterParam(event, 'id')
  if (!studentId) {
    throw createError({ statusCode: 400, statusMessage: 'Student ID is required' })
  }
  const body = await readBody(event)
  assertManagementFields(body, ['programme_id', 'reason', 'semester_id'])
  const semesterId = await resolveManagementSemester(event, body.semester_id)
  await requireStudentTarget(event, studentId)

  const programmeId = Number(body.programme_id)
  if (!Number.isInteger(programmeId) || programmeId <= 0) {
    throw createError({ statusCode: 400, statusMessage: 'Select an active programme' })
  }

  return mutateStudentRecord(event, actor, studentId, semesterId, 'programme', {
    programme_id: programmeId,
    reason: managementReason(body.reason)
  })
})
