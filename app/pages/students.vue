<template>
  <div class="app-surface-ui relative min-h-screen">
    <div class="space-y-6 md:space-y-8 pb-24">
      <div class="space-y-4">
        <PortalPageHeader title="Student Directory" icon="pi-users" description="Manage student placements, milestones, and records.">
          <template #actions>
            <button
              type="button"
              :disabled="isRefreshing"
              class="rounded-control inline-flex h-11 w-11 items-center justify-center text-sm font-semibold text-text-muted hover:bg-surface-hover hover:text-text-primary disabled:opacity-50"
              title="Refresh"
              aria-label="Refresh"
              @click="fetchStudents(true)"
            >
              <i aria-hidden="true" :class="['pi pi-refresh', { 'pi-spin': isRefreshing }]"></i>
            </button>
            <button
              type="button"
              class="rounded-control inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap border border-surface-control bg-surface px-3 sm:px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover"
              title="Export Student Directory"
              @click="generatePDF"
            >
              <i aria-hidden="true" class="pi pi-file-pdf hidden sm:inline-block"></i>
              Export PDF
            </button>
            <button
              type="button"
              :disabled="!canExportCsv"
              class="rounded-control inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap border border-surface-control bg-surface px-3 sm:px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50"
              @click="exportCsv"
            >
              <i aria-hidden="true" class="pi pi-download hidden sm:inline-block"></i>
              Export CSV
            </button>
            <button
              v-if="isSuperCoordinator"
              type="button"
              class="rounded-control inline-flex h-11 items-center justify-center gap-2 whitespace-nowrap bg-sky-700 px-3 sm:px-4 text-sm font-semibold text-white hover:bg-sky-800"
              @click="openAddModal"
            >
              <i aria-hidden="true" class="pi pi-user-plus hidden sm:inline-block"></i>
              Enroll Student
            </button>
          </template>
        </PortalPageHeader>

        <div role="group" aria-label="Student directory filters" class="flex flex-wrap items-center gap-3">
          <div class="relative group min-w-0 basis-full xl:grow xl:basis-72">
            <i aria-hidden="true" class="pi pi-search pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-text-muted group-focus-within:text-sky-700"></i>
            <input
              v-model="searchQuery"
              type="search"
              aria-label="Search students"
              placeholder="Search by name or matric number..."
              class="rounded-control h-11 w-full border border-surface-control bg-surface-muted pl-10 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-sky-700 focus:ring-1 focus:ring-sky-700"
            >
          </div>
          <div class="grid w-full min-w-0 gap-3 sm:w-auto sm:grid-cols-[minmax(0,11rem)_minmax(0,14rem)_minmax(0,10rem)]">
            <select v-model="semesterFilter" aria-label="Filter by semester" class="rounded-control h-11 w-full min-w-0 cursor-pointer border border-surface-control bg-surface-muted px-3 text-sm text-text-primary focus:border-sky-700 focus:ring-1 focus:ring-sky-700" @change="changeSemester">
              <option value="">Active semester</option>
              <option v-for="c in semesters" :key="c.id" :value="c.id">{{ c.name }}</option>
              <option value="all">All semesters</option>
            </select>
            <select v-model="statusFilter" aria-label="Filter by placement status" class="rounded-control h-11 w-full min-w-0 cursor-pointer border border-surface-control bg-surface-muted px-3 text-sm text-text-primary focus:border-sky-700 focus:ring-1 focus:ring-sky-700">
              <option value="all">All statuses</option>
              <option value="Accepted">Accepted</option>
              <option value="in-progress">In Progress</option>
            </select>
            <select v-model="durationFilter" aria-label="Filter by INTRA duration" class="rounded-control h-11 w-full min-w-0 cursor-pointer border border-surface-control bg-surface-muted px-3 text-sm text-text-primary focus:border-sky-700 focus:ring-1 focus:ring-sky-700">
              <option value="all">All durations</option>
              <option value="18">18 weeks</option>
              <option value="24">24 weeks</option>
              <option value="unset">Programme not set</option>
            </select>
          </div>
          <div v-if="missingChecklist" class="basis-full">
            <button
              type="button"
              aria-label="Clear incomplete checklists filter"
              class="inline-flex min-h-11 items-center gap-2 rounded-full border border-surface-control bg-surface-muted px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-700"
              @click="clearChecklistFilter"
            >
              Incomplete checklists
              <i aria-hidden="true" class="pi pi-times text-xs"></i>
            </button>
          </div>
        </div>
      </div>

      <LoadErrorPanel v-if="loadError" title="Couldn't load students" :message="loadError" @retry="fetchStudents(true)" />

      <!-- Mobile Cards -->
      <div v-if="showStudentList" class="block md:hidden space-y-3">
        <div v-if="isLoading" class="py-12 text-center">
          <i class="pi pi-spin pi-spinner text-2xl text-sky-600"></i>
        </div>
        <div v-else-if="filteredStudents.length === 0" class="rounded-card border border-surface-border bg-surface py-12 text-center text-sm font-medium text-text-muted">No matching records found</div>
        <div v-for="student in filteredStudents" :key="student.id" class="rounded-card bg-surface border border-surface-border p-4 cursor-pointer hover:border-sky-700 transition-all" @click="selectStudent(student)">
          <div class="flex items-start justify-between mb-3">
            <div class="flex items-center gap-3 min-w-0 flex-1">
              <div class="rounded-control h-10 w-10 bg-surface-muted border border-surface-border flex items-center justify-center font-black text-text-muted text-xs flex-shrink-0">
                {{ student.full_name.charAt(0) }}
              </div>
              <div class="min-w-0">
                <div class="break-words font-black leading-snug text-slate-800 uppercase tracking-tight text-sm">{{ student.full_name }}</div>
                <div class="mt-0.5 break-words text-[9px] font-bold text-text-muted tabular-nums uppercase">{{ student.student_id || 'NOT_ASSIGNED' }}</div>
              </div>
            </div>
            <button class="rounded-control h-8 w-8 bg-surface-muted text-text-muted hover:bg-surface-hover hover:text-text-primary flex items-center justify-center flex-shrink-0 ml-2" @click.stop="selectStudent(student)">
              <i class="pi pi-chevron-right text-[10px]"></i>
            </button>
          </div>
          <dl class="grid grid-cols-2 gap-3 pb-3 text-xs">
            <div>
              <dt class="text-text-muted">Programme</dt>
              <dd class="break-words font-semibold text-text-primary">{{ programmeLabel(student) }}</dd>
            </div>
            <div>
              <dt class="text-text-muted">Registration</dt>
              <dd class="font-semibold text-text-primary">{{ registrationLabel(student.is_registered) }}</dd>
            </div>
          </dl>
          <div class="flex items-center justify-between pt-3 border-t border-surface-border">
            <div class="flex items-center gap-2">
              <StudentPlacementBadge :stage="placementStage(student.placementStatus)" :applications="student.placementApplications" compact />
              <span class="text-[9px] font-black text-text-muted tabular-nums">{{ student.completionPercent }}%</span>
            </div>
            <div class="flex items-center gap-2">
              <button v-if="isSuperCoordinator" class="rounded-control h-7 w-7 bg-slate-900 text-white flex items-center justify-center" @click.stop="editStudent(student)">
                <i class="pi pi-pencil text-[8px]"></i>
              </button>
              <button v-if="isSuperCoordinator" class="rounded-control h-7 w-7 border border-slate-900 text-slate-800 flex items-center justify-center" @click.stop="openDelete(student)">
                <i class="pi pi-trash text-[8px]"></i>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- Desktop Table -->
      <article v-if="showStudentList" class="rounded-card overflow-hidden hidden md:block bg-surface border border-surface-border shadow-sm relative">
        <div v-if="isLoading" class="rounded-card absolute inset-0 bg-surface/70 backdrop-blur-[2px] z-20 flex items-center justify-center">
          <i class="pi pi-spin pi-spinner text-3xl text-sky-600"></i>
        </div>

        <div class="overflow-x-auto">
          <table class="w-full table-fixed text-left">
            <thead>
              <tr class="app-table-header">
                <th class="w-12 px-3 text-center xl:px-4">#</th>
                <th class="px-4 xl:px-6">Student</th>
                <th class="hidden w-32 px-4 xl:table-cell xl:px-6">Registration</th>
                <th class="w-36 px-4 xl:w-40 xl:px-6">Placement Status</th>
                <th class="w-40 px-4 xl:w-48 xl:px-6">Milestone Progress</th>
                <th class="hidden w-28 px-4 xl:table-cell xl:px-6">Documents</th>
                <th class="w-28 px-4 text-right xl:w-36 xl:px-6">Records</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-surface-border text-sm">
              <tr v-if="filteredStudents.length === 0 && !isLoading" class="text-center">
                <td colspan="7" class="px-6 py-24 text-sm font-medium text-text-muted">No matching records found</td>
              </tr>
              <tr v-for="(student, index) in filteredStudents" :key="student.id" class="group cursor-pointer transition-colors hover:bg-surface-hover" :class="index % 2 ? 'bg-surface-muted' : 'bg-surface'" @click="selectStudent(student)">
                <td class="px-3 py-4 text-center align-middle text-xs font-semibold text-text-muted tabular-nums xl:px-4">{{ String(index + 1).padStart(2, '0') }}</td>
                <td class="px-4 py-4 align-middle xl:px-6">
                  <div class="flex min-w-0 items-center gap-3">
                    <div class="rounded-control flex h-9 w-9 shrink-0 items-center justify-center border border-surface-border bg-surface-muted text-xs font-semibold text-text-muted transition-colors group-hover:bg-slate-900 group-hover:text-white">
                      {{ student.full_name.charAt(0) }}
                    </div>
                    <div class="min-w-0">
                      <div class="whitespace-normal break-words text-sm font-semibold leading-snug text-text-primary group-hover:text-sky-800" :title="student.full_name">{{ student.full_name }}</div>
                      <div class="mt-0.5 break-words text-xs text-text-muted tabular-nums">{{ student.student_id || 'Not assigned' }}</div>
                      <div class="mt-0.5 whitespace-normal break-words text-xs leading-snug text-text-muted" :title="programmeLabel(student)">{{ programmeLabel(student) }}</div>
                    </div>
                  </div>
                </td>
                <td class="hidden px-4 py-4 align-middle text-sm text-text-muted xl:table-cell xl:px-6">{{ registrationLabel(student.is_registered) }}</td>
                <td class="px-4 py-4 align-middle xl:px-6">
                  <StudentPlacementBadge :stage="placementStage(student.placementStatus)" :applications="student.placementApplications" />
                </td>
                <td class="px-4 py-4 align-middle xl:px-6">
                  <div class="flex items-center gap-3">
                    <div class="h-1.5 min-w-[3rem] flex-1 overflow-hidden rounded-full bg-surface-border">
                      <div class="h-full rounded-full bg-sky-600 transition-all duration-1000" :style="{ width: student.completionPercent + '%' }"></div>
                    </div>
                    <span class="w-9 shrink-0 text-right text-xs font-semibold text-text-primary tabular-nums">{{ student.completionPercent }}%</span>
                  </div>
                </td>
                <td class="hidden px-4 py-4 align-middle xl:table-cell xl:px-6">
                  <div class="flex items-center gap-2 text-text-muted">
                    <i class="pi pi-file text-xs" aria-hidden="true"></i>
                    <span class="text-sm tabular-nums">{{ student.documentCount }}</span>
                  </div>
                </td>
                <td class="px-4 py-4 align-middle text-right xl:px-6">
                  <div class="flex items-center justify-end gap-1.5 xl:gap-2" @click.stop>
                    <button v-if="isSuperCoordinator" class="rounded-control flex h-8 w-8 shrink-0 items-center justify-center bg-slate-900 text-white hover:brightness-150" aria-label="Edit student" title="Edit" @click="editStudent(student)">
                      <i class="pi pi-pencil text-[10px]" aria-hidden="true"></i>
                    </button>
                    <button v-if="isSuperCoordinator" class="rounded-control flex h-8 w-8 shrink-0 items-center justify-center border border-slate-900 text-slate-800 hover:bg-slate-900 hover:text-white" aria-label="Delete student" title="Delete" @click="openDelete(student)">
                      <i class="pi pi-trash text-[10px]" aria-hidden="true"></i>
                    </button>
                    <button class="rounded-control flex h-8 w-8 shrink-0 items-center justify-center bg-surface-muted text-text-muted hover:bg-surface-hover hover:text-text-primary" aria-label="View student" title="View" @click="selectStudent(student)">
                      <i class="pi pi-chevron-right text-[10px]" aria-hidden="true"></i>
                    </button>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
    </div>

    <!-- Enrollment Modal -->
    <div v-if="showModal" class="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/90 p-4 sm:p-6">
      <div class="rounded-dialog max-h-[calc(100dvh-2rem)] sm:max-h-[calc(100dvh-3rem)] overflow-y-auto bg-surface w-full max-w-lg p-6 sm:p-12 shadow-2xl relative border border-surface-border mx-4 sm:mx-0">
        <button class="rounded-control absolute top-8 right-8 text-text-muted hover:text-slate-800 transition-colors" @click="closeModal">
          <i class="pi pi-times"></i>
        </button>
        <PortalSectionHeading :title="editingId ? 'Update Record' : 'Enroll Student'" icon="pi-user-plus" class="mb-6 pr-8" />
        <form @submit.prevent="saveStudent" class="space-y-5">
          <div class="space-y-2">
            <label class="text-[9px] font-black text-text-muted uppercase tracking-widest">Full Name</label>
            <input v-model="form.full_name" type="text" required class="rounded-control w-full bg-surface-muted border border-surface-control px-5 py-4 text-text-primary text-xs font-black uppercase focus:border-sky-700 focus:ring-1 focus:ring-sky-700 outline-none transition-all">
          </div>
          <div class="grid gap-5 sm:grid-cols-2">
            <div class="space-y-2">
              <label class="text-[9px] font-black text-text-muted uppercase tracking-widest">Matric Number</label>
              <input v-model="form.student_id" type="text" class="rounded-control w-full bg-surface-muted border border-surface-control px-5 py-4 text-text-primary text-xs font-black uppercase focus:border-sky-700 focus:ring-1 focus:ring-sky-700 outline-none transition-all tabular-nums">
            </div>
            <div class="space-y-2">
              <label class="text-[9px] font-black text-text-muted uppercase tracking-widest">Email Address</label>
              <input v-model="form.email" type="email" required class="rounded-control w-full bg-surface-muted border border-surface-control px-5 py-4 text-text-primary text-xs font-black uppercase focus:border-sky-700 focus:ring-1 focus:ring-sky-700 outline-none transition-all">
            </div>
          </div>
          <div class="space-y-2">
            <label class="text-[9px] font-black text-text-muted uppercase tracking-widest">Phone Number</label>
            <input v-model="form.phone_number" type="text" placeholder="+60 12-345 6789" class="rounded-control w-full bg-surface-muted border border-surface-control px-5 py-4 text-text-primary placeholder:text-text-muted text-xs font-black uppercase focus:border-sky-700 focus:ring-1 focus:ring-sky-700 outline-none transition-all">
          </div>
          <div v-if="!editingId" class="space-y-2">
            <label for="enroll-programme" class="text-[9px] font-black text-text-muted uppercase tracking-widest">Programme</label>
            <select id="enroll-programme" v-model.number="form.programme_id" required :disabled="!programmes.length"
              class="rounded-control w-full bg-surface-muted border border-surface-control px-5 py-4 text-text-primary text-xs font-black uppercase focus:border-sky-700 focus:ring-1 focus:ring-sky-700 outline-none transition-all disabled:opacity-50">
              <option :value="0" disabled>{{ programmes.length ? 'Select a programme' : 'No active programmes available' }}</option>
              <option v-for="programme in programmes" :key="programme.id" :value="programme.id">
                {{ programmeLabelOption(programme) }}
              </option>
            </select>
            <p v-if="selectedProgramme" class="text-xs font-semibold text-text-muted">
              INTRA mode: {{ selectedProgramme.intra_duration_weeks }} weeks
            </p>
          </div>
          <label v-if="editingId" class="block text-sm font-medium text-text-muted">Correction reason
            <textarea v-model="editReason" required maxlength="2000" rows="2" class="rounded-control mt-2 w-full bg-surface-muted border border-surface-control text-text-primary p-3" />
          </label>
          <p v-if="saveError" role="alert" class="rounded-card border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">{{ saveError }}</p>
          <button type="submit" :disabled="isSaving" class="portal-primary-action w-full">
            {{ isSaving ? 'Syncing...' : 'Confirm Enrollment' }}
          </button>
        </form>
      </div>
    </div>

    <!-- Delete Confirmation -->
    <div v-if="deleteTarget" class="fixed inset-0 z-[110] flex items-center justify-center bg-slate-900/90 p-4 sm:p-6" @keydown.esc="closeDelete">
      <div role="dialog" aria-modal="true" aria-labelledby="delete-student-title" aria-describedby="delete-student-description" class="rounded-dialog max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-y-auto border border-surface-border bg-surface p-6 shadow-2xl sm:p-10">
        <h2 id="delete-student-title" class="break-words text-xl font-semibold text-text-primary">Delete {{ deleteTarget.full_name }}?</h2>
        <p class="mt-1 text-sm text-text-muted">{{ deleteTarget.student_id || 'No matric number' }}</p>
        <p id="delete-student-description" class="mt-4 rounded-card border border-rose-200 bg-rose-50 p-4 text-sm font-medium text-rose-800">
          This permanently removes their account, semester enrolments, placement applications and notifications. You can't undo this.
        </p>
        <p v-if="deleteError" role="alert" class="mt-4 text-sm font-medium text-rose-800">{{ deleteError }}</p>
        <div class="mt-6 flex gap-3">
          <button ref="deleteCancel" type="button" :disabled="isDeleting" class="rounded-control min-h-11 flex-1 border border-surface-control px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50" @click="closeDelete">Cancel</button>
          <button type="button" :disabled="isDeleting" class="rounded-control min-h-11 flex-1 bg-rose-700 px-4 text-sm font-semibold text-white hover:bg-rose-800 disabled:opacity-50" @click="confirmDelete">
            {{ isDeleting ? 'Deleting...' : 'Delete student' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useCoordinatorPrivileges } from '~/composables/useCoordinatorPrivileges'
import { serializeCsv } from '~/utils/csv'
import { generateReport } from '~/utils/pdfGenerator'

definePageMeta({
  requiredRole: 'coordinator'
})

import type { Database } from '~/types/supabase'

const { isSuperCoordinator } = useCoordinatorPrivileges()

const supabase = useSupabaseClient<Database>()
const route = useRoute()
const router = useRouter()
const pageCache = usePageCache()
const semesterFilter = ref<number | string>('')
const missingChecklist = computed(() => route.query.checklist === 'missing' && semesterFilter.value !== 'all')
const initialStudentsUrl = missingChecklist.value ? '/api/students?checklist=missing' : '/api/students'
const cachedStudents = pageCache.read<{ students: Array<Record<string, any>> }>(initialStudentsUrl)
const students = ref<Array<Record<string, any>>>(cachedStudents?.students || [])
const loadedStudentsUrl = ref(cachedStudents ? initialStudentsUrl : null)
const semesters = ref<Database['public']['Tables']['semesters']['Row'][]>([])
const isLoading = ref(!cachedStudents)
const isRefreshing = ref(false)
const isSaving = ref(false)
const searchQuery = ref('')
const initialStatus = String(route.query.status)
const statusFilter = ref<'all' | 'Accepted' | 'in-progress'>(
  initialStatus === 'Accepted' ? 'Accepted'
    : ['in-progress', 'unplaced', 'Interview', 'Searching', 'Pending'].includes(initialStatus) ? 'in-progress' : 'all'
)
const editReason = ref('')
const durationFilter = ref<'all' | '18' | '24' | 'unset'>(
  route.query.duration === '18' || route.query.duration === '24' || route.query.duration === 'unset'
    ? route.query.duration : 'all'
)
const programmes = ref<Database['public']['Tables']['academic_programmes']['Row'][]>([])
const selectedProgramme = computed(() => programmes.value.find(p => p.id === form.value.programme_id) || null)
const programmeLabelOption = (programme: Database['public']['Tables']['academic_programmes']['Row']) =>
  [programme.programme_code, programme.programme_short_name, programme.level_of_study, `${programme.intra_duration_weeks} weeks`]
    .filter(Boolean).join(' · ')

const showModal = ref(false)
const editingId = ref<string | null>(null)
const form = ref({ full_name: '', student_id: '', email: '', phone_number: '', programme_id: 0 })

const programmeLabel = (student: Pick<Database['public']['Tables']['users']['Row'], 'programme_code' | 'programme_short_name'> & { duration_weeks?: number | null }) => {
  const programme = [student.programme_code?.trim(), student.programme_short_name?.trim()].filter(Boolean).join(' · ')
  const mode = student.duration_weeks === 18 || student.duration_weeks === 24 ? `${student.duration_weeks} weeks` : null
  if (programme && mode) return `${programme} · ${mode}`
  return programme || (mode ? mode : 'Programme not set')
}

const registrationLabel = (registered: boolean | null | undefined) =>
  semesterFilter.value === 'all' ? 'Select a semester'
    : loadedStudentsUrl.value !== studentsUrl() ? '—'
      : registered === true ? 'Registered'
        : registered === false ? 'Not registered' : 'Not recorded'

const placementStage = (status: string | null | undefined) => {
  switch (status) {
    case 'Accepted':
      return undefined
    case 'Offer':
      return 'Offer'
    case 'Interview':
      return 'Interview'
    case 'Rejected':
    case 'Offer Declined':
      return 'Rejected'
    default:
      return 'Searching'
  }
}

const filteredStudents = computed(() => {
  let list = students.value
  if (statusFilter.value === 'in-progress') list = list.filter(s => s.placementStatus !== 'Accepted')
  else if (statusFilter.value === 'Accepted') list = list.filter(s => s.placementStatus === 'Accepted')
  if (searchQuery.value) {
    const q = searchQuery.value.toLowerCase()
    list = list.filter(s => s.full_name.toLowerCase().includes(q) || (s.student_id && s.student_id.toLowerCase().includes(q)))
  }
  return list
})

const studentsUrl = () => {
  const params = new URLSearchParams()
  if (semesterFilter.value) params.set('semester_id', String(semesterFilter.value))
  if (missingChecklist.value) params.set('checklist', 'missing')
  if (durationFilter.value !== 'all') params.set('duration', durationFilter.value)
  const qs = params.toString()
  return `/api/students${qs ? `?${qs}` : ''}`
}

const loadError = ref('')
// After a failed load, only keep rows that belong to the current filters.
const showStudentList = computed(() => !loadError.value || loadedStudentsUrl.value === studentsUrl())

const canExportCsv = computed(() =>
  !isRefreshing.value && loadedStudentsUrl.value === studentsUrl() && filteredStudents.value.length > 0
)

const clearChecklistFilter = () => router.replace({ query: { ...route.query, checklist: undefined }, hash: route.hash })

const changeSemester = () => {
  if (semesterFilter.value === 'all' && route.query.checklist === 'missing') return clearChecklistFilter()
}

const fetchStudents = async (force = false) => {
  isRefreshing.value = true
  loadError.value = ''
  const url = studentsUrl()
  const cached = pageCache.read<{ students: any[] }>(url)
  if (cached) {
    students.value = cached.students || []
    loadedStudentsUrl.value = url
  }
  isLoading.value = !cached
  try {
    const { students: data } = await pageCache.fetch<{ students: any[] }>(url, { force })
    if (studentsUrl() === url) {
      students.value = data || []
      loadedStudentsUrl.value = url
    }
  } catch (error) {
    if (studentsUrl() === url) loadError.value = requestErrorMessage(error, 'Check your connection and try again.')
  } finally {
    if (studentsUrl() === url) {
      isLoading.value = false
      isRefreshing.value = false
    }
  }
}

const fetchSemesters = async () => {
  const { data } = await supabase.from('semesters').select('*').order('created_at', { ascending: false })
  semesters.value = data || []
}

const fetchProgrammes = async () => {
  try {
    const { programmes: data } = await $fetch<{ programmes: Database['public']['Tables']['academic_programmes']['Row'][] }>('/api/programmes')
    programmes.value = data || []
  } catch {
    programmes.value = []
  }
}

watch(studentsUrl, () => fetchStudents())

const selectStudent = (student: any) => {
  const semester = semesterFilter.value
  navigateTo({ path: '/student', query: { id: student.id, ...(semester && semester !== 'all' ? { semester_id: String(semester) } : {}) } })
}

const saveError = ref('')

const saveStudent = async () => {
  saveError.value = ''
  if (!editingId.value && !form.value.programme_id) {
    saveError.value = 'Select a programme first.'
    return
  }
  isSaving.value = true
  try {
    if (editingId.value) {
      const { programme_id: _ignored, ...profileFields } = form.value
      await $fetch(`/api/students/${editingId.value}`, { method: 'PUT', body: { ...profileFields, reason: editReason.value, ...(semesterFilter.value && semesterFilter.value !== 'all' ? { semester_id: semesterFilter.value } : {}) } })
    } else {
      await $fetch('/api/students', { method: 'POST', body: form.value })
    }
    pageCache.clear()
    await fetchStudents()
    closeModal()
  } catch (error: any) {
    console.error('Save failed:', error)
    saveError.value = requestErrorMessage(error, 'The student wasn\'t saved. Check your connection and try again.')
  } finally {
    isSaving.value = false
  }
}

const editStudent = (student: any) => {
  saveError.value = ''
  editReason.value = ''
  editingId.value = student.id
  form.value = { full_name: student.full_name, student_id: student.student_id || '', email: student.email || '', phone_number: student.phone_number || '' }
  showModal.value = true
}

const deleteTarget = ref<{ id: string; full_name: string; student_id?: string | null } | null>(null)
const deleteError = ref('')
const isDeleting = ref(false)
const deleteCancel = ref<HTMLButtonElement | null>(null)

const openDelete = async (student: any) => {
  deleteError.value = ''
  deleteTarget.value = student
  await nextTick()
  deleteCancel.value?.focus()
}

const closeDelete = () => {
  if (!isDeleting.value) deleteTarget.value = null
}

const confirmDelete = async () => {
  if (!deleteTarget.value || isDeleting.value) return
  isDeleting.value = true
  deleteError.value = ''
  try {
    await $fetch(`/api/students/${deleteTarget.value.id}`, { method: 'DELETE' })
    deleteTarget.value = null
    pageCache.clear()
    await fetchStudents()
  } catch (error) {
    deleteError.value = requestErrorMessage(error, 'The student wasn\'t deleted. Check your connection and try again.')
  } finally {
    isDeleting.value = false
  }
}

const openAddModal = () => {
  saveError.value = ''
  editingId.value = null
  form.value = { full_name: '', student_id: '', email: '', phone_number: '', programme_id: 0 }
  if (!programmes.value.length) void fetchProgrammes()
  showModal.value = true
}

const closeModal = () => {
  showModal.value = false
  editingId.value = null
}

const reportHeaders = ['Student Name', 'Matric Number', 'Placement Status', 'Milestone Progress', 'Document Count']
const reportRows = () =>
  filteredStudents.value.map(s => {
    const stage = placementStage(s.placementStatus)
    return [
      s.full_name,
      s.student_id || 'N/A',
      stage ? `In Progress (${stage})` : 'Accepted',
      s.completionPercent + '%',
      String(s.documentCount)
    ]
  })

const generatePDF = () => {
  generateReport(
    'INTRA Buddy - Student Directory Report',
    ['Student Name', 'ID', 'Placement', 'Progress', 'Documents'],
    reportRows(),
    'INTRA_Student_Directory_Report.pdf',
    { styles: { fontSize: 8 } }
  )
}

const exportCsv = () => {
  if (!canExportCsv.value) return

  const csv = serializeCsv([reportHeaders, ...reportRows()])
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = 'INTRA_Student_Directory_Report.csv'
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

onMounted(async () => {
  await Promise.all([fetchSemesters(), fetchProgrammes(), fetchStudents()])
})
</script>
