<template>
  <div class="space-y-5">
      <p v-if="error" role="alert" class="text-sm text-rose-700">{{ error }}</p>
      <form v-if="management?.capabilities.editContact" class="space-y-3 border-t border-surface-border pt-4" @submit.prevent="saveContact">
        <label class="block text-sm font-medium text-text-muted">Student phone number
          <input v-model="phoneNumber" type="tel" maxlength="50" class="rounded-control bg-surface-muted mt-2 w-full border border-surface-control p-2" :disabled="saving">
        </label>
        <label class="block text-sm font-medium text-text-muted">Contact correction reason
          <textarea v-model="contactReason" required maxlength="2000" rows="2" class="rounded-control bg-surface-muted mt-2 w-full border border-surface-control p-2" :disabled="saving" />
        </label>
        <button type="submit" :disabled="saving" class="rounded-control min-h-11 bg-sky-700 hover:bg-sky-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save contact details</button>
      </form>

      <form v-if="management?.capabilities.editProgramme" class="space-y-3 border-t border-surface-border pt-4" @submit.prevent="saveProgramme">
        <label class="block text-sm font-medium text-text-muted">Correct programme (changes INTRA mode for this semester)
          <select v-model.number="programmeId" required :disabled="saving || !management.programmes.length"
            class="rounded-control bg-surface-muted mt-2 w-full border border-surface-control p-2 disabled:opacity-50">
            <option :value="0" disabled>{{ management.programmes.length ? 'Select a programme' : 'No active programmes available' }}</option>
            <option v-for="option in management.programmes" :key="option.id" :value="option.id">
              {{ [option.programme_code, option.programme_short_name, option.level_of_study, `${option.intra_duration_weeks} weeks`].filter(Boolean).join(' · ') }}
            </option>
          </select>
        </label>
        <label class="block text-sm font-medium text-text-muted">Programme correction reason
          <textarea v-model="programmeReason" required maxlength="2000" rows="2" class="rounded-control bg-surface-muted mt-2 w-full border border-surface-control p-2" :disabled="saving" />
        </label>
        <p class="text-xs text-text-muted">Submitted weeks outside a shorter duration cannot be removed. Only this semester's enrollment is updated.</p>
        <button type="submit" :disabled="saving || !programmeId" class="rounded-control min-h-11 bg-slate-900 hover:bg-slate-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Save programme correction</button>
      </form>

      <details v-if="management?.capabilities.correctRecords" class="border-t border-surface-border pt-4">
        <summary class="cursor-pointer text-sm font-semibold">Management history (latest 100 changes)</summary>
        <p v-if="!management.history.length" class="mt-3 text-sm text-text-muted">No management changes recorded.</p>
        <ol class="mt-3 space-y-4">
          <li v-for="change in management.history" :key="change.id" class="text-sm space-y-1 break-words">
            <p class="font-medium">{{ change.action }} · {{ new Date(change.created_at).toLocaleString() }}</p>
            <p class="text-text-muted">Actor: {{ change.actor_id }} · Record: {{ change.target_id }}</p>
            <p class="whitespace-pre-wrap">{{ change.reason }}</p>
            <details><summary class="cursor-pointer text-text-muted">Before and after</summary>
              <pre class="mt-2 overflow-x-auto whitespace-pre-wrap break-all text-xs">{{ JSON.stringify({ before: change.before_value, after: change.after_value }, null, 2) }}</pre>
            </details>
          </li>
        </ol>
      </details>
      <p v-if="success" role="status" class="text-sm text-emerald-700">{{ success }}</p>
  </div>
</template>

<script setup lang="ts">
import type { StudentManagement } from '~/types/student-management'

const props = defineProps<{
  studentId: string
  management: StudentManagement | null
  refresh: (studentId: string, semesterId: number | null) => Promise<void>
}>()
const saving = ref(false)
const error = ref('')
const success = ref('')
const phoneNumber = ref('')
const contactReason = ref('')
const programmeId = ref(0)
const programmeReason = ref('')
const pageCache = usePageCache()
watch(() => props.management, value => { phoneNumber.value = value?.phoneNumber ?? '' }, { immediate: true })

const applyChange = async (semesterId: number | null, request: () => Promise<unknown>, successText: string, resetReason: () => void) => {
  const { studentId } = props
  saving.value = true
  error.value = ''
  success.value = ''
  try {
    await request()
    pageCache.clear()
    await props.refresh(studentId, semesterId)
    success.value = successText
    resetReason()
  } catch (cause: any) {
    // Refresh capabilities after a possible permission change.
    await props.refresh(studentId, semesterId)
    error.value = cause?.data?.statusMessage || 'Unable to save change.'
  } finally {
    saving.value = false
  }
}

const saveContact = async () => {
  const { management } = props
  if (saving.value || !management?.capabilities.editContact) return
  await applyChange(management.semesterId, () => $fetch(`/api/students/${encodeURIComponent(props.studentId)}`, {
    method: 'PUT',
    body: { phone_number: phoneNumber.value, reason: contactReason.value, semester_id: management.semesterId }
  }), 'Change saved with audit history.', () => { contactReason.value = '' })
}

const saveProgramme = async () => {
  const { management } = props
  if (saving.value || !management?.capabilities.editProgramme || !programmeId.value) return
  await applyChange(management.semesterId, () => $fetch(`/api/students/${encodeURIComponent(props.studentId)}/programme`, {
    method: 'PUT',
    body: { programme_id: programmeId.value, reason: programmeReason.value, semester_id: management.semesterId }
  }), 'Programme and INTRA mode updated with audit history.', () => {
    programmeReason.value = ''
    programmeId.value = 0
  })
}
</script>
