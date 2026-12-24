<template>
  <div class="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:gap-8">
    <section aria-labelledby="academic-profile-heading" class="rounded-card border border-surface-border bg-surface p-4 shadow-sm md:p-6">
      <div id="academic-profile-heading">
        <PortalSectionHeading title="Academic Profile" icon="pi-graduation-cap" class="mb-5" />
      </div>
      <dl class="space-y-3 text-sm">
        <div v-for="[label, value] in academicFields" :key="label" class="grid grid-cols-2 gap-3">
          <dt class="text-text-muted">{{ label }}</dt>
          <dd class="break-words font-semibold text-text-primary">{{ value }}</dd>
        </div>
      </dl>
    </section>
    <section aria-labelledby="internship-details-heading" class="rounded-card border border-surface-border bg-surface p-4 shadow-sm md:p-6">
      <div id="internship-details-heading">
        <PortalSectionHeading title="Internship Details" icon="pi-calendar" tone="teal" class="mb-5" />
      </div>
      <dl class="space-y-3 text-sm">
        <div v-for="[label, value] in internshipFields" :key="label" class="grid grid-cols-2 gap-3">
          <dt class="text-text-muted">{{ label }}</dt>
          <dd class="break-words font-semibold text-text-primary">{{ value }}</dd>
        </div>
        <div class="grid grid-cols-2 items-center gap-3">
          <dt class="text-text-muted">Registration</dt>
          <dd>
            <span class="rounded-badge inline-block px-2 py-1 font-semibold" :class="registrationStyle">{{ registrationLabel }}</span>
          </dd>
        </div>
      </dl>
    </section>
  </div>
</template>

<script setup lang="ts">
import type { StudentAcademicProfile, StudentInternshipDetails } from '~/types/student-management'

const props = defineProps<{
  academicProfile: StudentAcademicProfile
  internshipDetails: StudentInternshipDetails | null
  semesterName: string | null
}>()

const notRecorded = 'Not recorded'
const dateFormatter = new Intl.DateTimeFormat('en-GB', {
  year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC'
})
const displayDate = (value?: string | null) => {
  const date = value ? new Date(`${value}T00:00:00Z`) : null
  return date && Number.isFinite(date.getTime()) ? dateFormatter.format(date) : notRecorded
}

const academicFields = computed(() => {
  const weeks = props.internshipDetails?.duration_weeks
  const mode = weeks === 24 ? '24 weeks (ETAC)' : weeks === 18 ? '18 weeks (Non-ETAC)' : 'Programme not set'
  return [
    ['Institute', props.academicProfile.institute?.trim() || notRecorded],
    ['Programme', [props.academicProfile.programme_code?.trim(), props.academicProfile.programme_short_name?.trim()]
      .filter(Boolean).join(' · ') || notRecorded],
    ['INTRA mode', mode],
    ['Level of study', props.academicProfile.level_of_study?.trim() || notRecorded],
  ]
})

const internshipFields = computed(() => {
  const details = props.internshipDetails
  const weeks = details?.duration_weeks
  return [
    ['Semester', props.semesterName || notRecorded],
    ['Start date', displayDate(details?.placement_start_date)],
    ['End date', displayDate(details?.placement_end_date)],
    ['Duration', weeks == null ? notRecorded : `${weeks} ${weeks === 1 ? 'week' : 'weeks'}`],
  ]
})

const registration = computed(() => props.internshipDetails?.is_registered)
const registrationLabel = computed(() => registration.value === true ? 'Registered'
  : registration.value === false ? 'Not registered' : notRecorded)
const registrationStyle = computed(() => registration.value === true ? 'bg-emerald-100 text-emerald-900'
  : registration.value === false ? 'bg-amber-100 text-amber-900' : 'bg-surface-muted text-text-muted')
</script>
