<template>
  <section class="app-surface-ui space-y-6 md:space-y-8">
    <PortalPageHeader title="Logbooks" icon="pi-file" description="Track weekly submissions and follow up with students.">
      <template #actions>
        <select
          v-model="semesterFilter"
          aria-label="Filter by semester"
          :disabled="isLoadingSemesters || !otherSemesters.length"
          class="rounded-control h-11 min-w-0 flex-1 cursor-pointer truncate border border-surface-control bg-surface px-3 text-sm font-semibold text-text-primary focus:border-sky-700 focus:ring-1 focus:ring-sky-700 disabled:cursor-default sm:w-52 sm:flex-none"
          @change="changeSemester"
        >
          <option value="">{{ activeSemesterLabel }}</option>
          <option v-for="semester in otherSemesters" :key="semester.id" :value="String(semester.id)">{{ semester.name }}</option>
        </select>
        <button
          type="button"
          ref="actionsButton"
          aria-label="More logbook actions"
          aria-haspopup="dialog"
          :aria-expanded="actionsOpen"
          class="rounded-control inline-flex h-11 w-11 shrink-0 items-center justify-center border border-surface-control bg-surface text-text-muted hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-sky-700"
          @click="actionsPopover?.toggle($event)"
        >
          <i aria-hidden="true" class="pi pi-ellipsis-h"></i>
        </button>
        <Popover
          ref="actionsPopover"
          aria-label="Logbook actions"
          @show="actionsOpen = true"
          @hide="actionsOpen = false"
          :pt="{
            root: { class: 'rounded-card border border-surface-border bg-surface shadow-lg' },
            content: { class: 'grid w-44 gap-0.5 p-1' }
          }"
        >
          <button type="button" :autofocus="!isLoading && !errorMessage" :disabled="isLoading || !!errorMessage" class="rounded-control flex min-h-10 items-center gap-2 px-3 text-left text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50" @click="runPageAction(generatePDF)">
            <i class="pi pi-file-pdf text-text-muted" aria-hidden="true"></i> Export PDF
          </button>
          <button type="button" :autofocus="!!errorMessage && !isRefreshing && !isLoadingSemesters" :disabled="isRefreshing || isLoadingSemesters" class="rounded-control flex min-h-10 items-center gap-2 px-3 text-left text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50" @click="runPageAction(refreshLogbooks)">
            <i class="pi pi-refresh text-text-muted" aria-hidden="true"></i> Refresh
          </button>
        </Popover>
      </template>
    </PortalPageHeader>

    <p v-if="semesterError" role="status" class="text-sm text-rose-700">{{ semesterError }}</p>

    <article ref="logbookPanel" aria-label="Logbook work queue" class="rounded-card overflow-hidden border border-surface-border bg-surface shadow-sm">
      <div role="group" aria-label="Logbook queues" class="flex flex-wrap gap-1.5 border-b border-surface-border bg-surface-muted p-3 sm:px-5">
        <button type="button" :aria-pressed="inAllStudentsQueue" class="logbook-queue-button" @click="statusFilter = 'all'">
          <i class="pi pi-users text-xs" aria-hidden="true"></i>
          All students
        </button>
        <button type="button" :aria-pressed="statusFilter === 'Late'" class="logbook-queue-button" @click="statusFilter = 'Late'">
          <i class="pi pi-clock text-xs" aria-hidden="true"></i>
          Overdue
          <span v-if="overdueCount !== undefined" class="rounded-full px-2 py-0.5 text-xs tabular-nums" :class="overdueCount ? 'bg-amber-100 text-amber-900' : 'bg-slate-100 text-text-muted'">
            {{ overdueCount }} {{ overdueCount === 1 ? 'week' : 'weeks' }}
          </span>
        </button>
        <button v-if="isSuperCoordinator" type="button" :aria-pressed="statusFilter === 'awaiting'" class="logbook-queue-button" @click="statusFilter = 'awaiting'">
          <i class="pi pi-inbox text-xs" aria-hidden="true"></i>
          Awaiting review
          <span v-if="reviewCount !== undefined" class="rounded-full bg-sky-100 px-2 py-0.5 text-xs tabular-nums text-sky-900">
            {{ reviewCount }} {{ reviewCount === 1 ? 'week' : 'weeks' }}
          </span>
        </button>
      </div>

      <div role="group" aria-label="Logbook filters" class="flex flex-wrap items-center gap-2.5 border-b border-surface-border px-3 py-3 sm:px-5">
        <div class="group relative min-w-0 basis-full sm:max-w-md sm:flex-1">
          <i aria-hidden="true" class="pi pi-search pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-text-muted group-focus-within:text-sky-700"></i>
          <input
            v-model="searchQuery"
            type="search"
            aria-label="Search by student name or matric number"
            placeholder="Search by name or matric number"
            class="rounded-control h-11 w-full border border-surface-control bg-surface pl-10 pr-3 text-sm text-text-primary placeholder:text-text-muted focus:border-sky-700 focus:ring-1 focus:ring-sky-700"
          >
        </div>
        <select
          v-if="inAllStudentsQueue"
          v-model="statusFilter"
          aria-label="Filter by status"
          class="rounded-control h-11 max-w-full cursor-pointer border border-surface-control bg-surface px-2.5 text-sm text-text-primary focus:border-sky-700 focus:ring-1 focus:ring-sky-700 sm:px-3"
        >
          <option value="all">All statuses</option>
          <option value="Submitted">Submitted</option>
          <option value="Not Submitted">Not submitted</option>
        </select>
        <select
          v-model="durationFilter"
          aria-label="Filter by INTRA duration"
          class="rounded-control h-11 max-w-full cursor-pointer border border-surface-control bg-surface px-2.5 text-sm text-text-primary focus:border-sky-700 focus:ring-1 focus:ring-sky-700 sm:px-3"
        >
          <option value="all">All durations</option>
          <option value="18">18 weeks</option>
          <option value="24">24 weeks</option>
          <option value="unset">Duration not set</option>
        </select>
        <button
          v-if="isActiveSemester && statusFilter !== 'awaiting'"
          type="button"
          :disabled="isLoading || !!errorMessage"
          :aria-disabled="isRemindingAll || undefined"
          class="rounded-control inline-flex min-h-11 items-center gap-1.5 border border-sky-800 bg-sky-800 px-2.5 text-sm font-semibold text-white hover:bg-sky-900 focus-visible:ring-2 focus-visible:ring-sky-700 focus-visible:ring-offset-2 disabled:opacity-50 aria-disabled:opacity-50 sm:ml-auto sm:px-3"
          @click="openReminderDialog"
        >
          <i class="pi pi-bell text-xs" aria-hidden="true"></i>
          {{ isRemindingAll ? 'Sending reminders…' : 'Send reminders' }}
        </button>
      </div>

      <p
        role="status"
        :class="reminderFeedback ? ['border-b border-surface-border px-3 py-3 text-sm sm:px-5', reminderFeedback.error ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-800'] : 'sr-only'"
      >{{ reminderFeedback?.text }}</p>
      <div v-if="weekEnding" class="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-sky-100 bg-sky-50 px-3 py-2 text-sm text-sky-900 sm:px-5">
        <i class="pi pi-calendar text-xs" aria-hidden="true"></i>
        <span>Week ending {{ weekEnding }}</span>
        <button type="button" class="font-semibold text-sky-700 underline" @click="weekEnding = ''">Show all weeks</button>
      </div>

      <p v-if="errorMessage" role="alert" class="bg-rose-50 px-4 py-6 text-center text-sm font-medium text-rose-800">
        {{ errorMessage }}
      </p>
      <div v-else-if="isLoading" role="status" class="py-12 md:py-16 text-center text-text-muted">
        <i class="pi pi-spin pi-spinner text-xl text-sky-600 mr-2" aria-hidden="true" />
        <span class="text-sm font-medium">Loading logbooks...</span>
      </div>

      <div v-else-if="filteredStudents.length === 0" class="px-4 py-12 md:py-16 text-center text-text-muted">
        <span class="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-full bg-surface-muted text-sky-700">
          <i class="pi pi-inbox text-lg" aria-hidden="true"></i>
        </span>
        <span class="text-sm font-medium">{{ emptyMessage }}</span>
      </div>

      <template v-else>
        <ul class="divide-y divide-surface-border md:hidden">
          <li v-for="student in paginatedStudents" :key="student.id" class="px-3 py-3.5 sm:px-5">
            <div class="flex items-center justify-between gap-2">
              <div class="min-w-0 break-words">
                <div class="text-sm font-semibold text-text-primary">{{ student.name }}</div>
                <div class="mt-0.5 text-xs text-text-muted">{{ student.matric || 'No ID' }}</div>
                <div class="mt-0.5 text-xs text-text-muted">{{ studentContext(student) }}</div>
              </div>
              <button type="button" class="logbook-view-button" aria-label="View logbooks" aria-haspopup="dialog" @click="openStudent(student.id, $event)">
                View <i class="pi pi-arrow-right text-xs" aria-hidden="true"></i>
              </button>
            </div>
            <div v-if="statusFilter === 'awaiting'" class="mt-2 text-sm text-text-muted">{{ student.entries.length }} awaiting review</div>
            <div v-else class="mt-2 flex items-end justify-between gap-3">
              <div class="min-w-0 flex-1">
                <p class="text-xs text-text-muted tabular-nums"><strong class="font-semibold text-text-primary">{{ student.submitted }} of {{ student.entries.length }}</strong> submitted</p>
                <div class="logbook-progress-track" aria-hidden="true">
                  <div :class="student.submitted === student.entries.length ? 'bg-emerald-600' : 'bg-teal-600'" :style="{ width: `${student.submitted / student.entries.length * 100}%` }"></div>
                </div>
              </div>
              <div class="text-right">
                <span v-if="student.overdue" class="logbook-overdue-badge">{{ student.overdue }} overdue</span>
                <span v-else class="text-xs text-text-muted">No overdue weeks</span>
                <p v-if="student.outstanding > student.overdue" class="mt-0.5 text-xs text-text-muted">{{ student.outstanding - student.overdue }} not yet overdue</p>
              </div>
            </div>
          </li>
        </ul>

        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-left">
            <thead>
              <tr class="app-table-header logbook-table-header">
                <th scope="col" class="w-5/12 px-5">Student</th>
                <th scope="col" class="px-5">{{ statusFilter === 'awaiting' ? 'Awaiting review' : 'Submission progress' }}</th>
                <th v-if="statusFilter !== 'awaiting'" scope="col" class="px-5">Overdue</th>
                <th scope="col" class="w-28 px-5 text-right"><span class="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody class="text-sm divide-y divide-surface-border">
              <tr v-for="student in paginatedStudents" :key="student.id" class="transition-colors hover:bg-surface-hover">
                <th scope="row" class="px-5 py-3.5 text-left">
                  <div class="break-words font-semibold text-text-primary">{{ student.name }}</div>
                  <div class="mt-0.5 text-xs font-normal text-text-muted">{{ student.matric || 'No ID' }}</div>
                  <div class="mt-0.5 text-xs font-normal text-text-muted">{{ studentContext(student) }}</div>
                </th>
                <td class="px-5 py-3.5">
                  <p v-if="statusFilter === 'awaiting'" class="font-semibold tabular-nums text-text-primary">{{ student.entries.length }} {{ student.entries.length === 1 ? 'week' : 'weeks' }}</p>
                  <div v-else>
                    <p class="text-xs text-text-muted tabular-nums"><strong class="font-semibold text-text-primary">{{ student.submitted }} of {{ student.entries.length }}</strong> submitted</p>
                    <div class="logbook-progress-track" aria-hidden="true">
                      <div :class="student.submitted === student.entries.length ? 'bg-emerald-600' : 'bg-teal-600'" :style="{ width: `${student.submitted / student.entries.length * 100}%` }"></div>
                    </div>
                  </div>
                </td>
                <td v-if="statusFilter !== 'awaiting'" class="px-5 py-3.5">
                  <span v-if="student.overdue" class="logbook-overdue-badge">{{ student.overdue }} {{ student.overdue === 1 ? 'week' : 'weeks' }}</span>
                  <span v-else class="text-xs text-text-muted">None</span>
                  <p v-if="student.outstanding > student.overdue" class="mt-0.5 text-xs text-text-muted">{{ student.outstanding - student.overdue }} not yet overdue</p>
                </td>
                <td class="px-5 py-3.5 text-right">
                  <button type="button" class="logbook-view-button" aria-label="View logbooks" aria-haspopup="dialog" @click="openStudent(student.id, $event)">
                    View <i class="pi pi-arrow-right text-xs" aria-hidden="true"></i>
                  </button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-surface-border bg-surface-muted p-4 md:px-6">
          <p class="text-xs font-medium text-text-muted tabular-nums">
            Showing {{ visibleStart }}–{{ visibleEnd }} of {{ filteredStudents.length }} students
          </p>
          <div class="flex items-center justify-between sm:justify-end gap-3 md:gap-5">
            <label class="flex items-center gap-2 text-xs font-medium text-text-muted">
              <span class="hidden xs:inline">Rows</span>
              <select
                v-model.number="pageSize"
                aria-label="Rows per page"
                class="rounded-control text-xs font-medium border border-surface-control px-2 py-1.5 bg-surface-muted outline-none focus:border-sky-700 focus:ring-1 focus:ring-sky-700 transition-all cursor-pointer tabular-nums"
              >
                <option v-for="size in pageSizeOptions" :key="size" :value="size">{{ size }}</option>
              </select>
            </label>
            <div class="flex items-center gap-2">
              <button
                type="button"
                aria-label="Previous page"
                :disabled="currentPage === 1"
                class="rounded-control h-8 w-8 border border-surface-control bg-surface text-text-muted hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center"
                @click="goToPage(currentPage - 1)"
              >
                <i class="pi pi-chevron-left text-[9px]" />
              </button>
              <span class="text-xs font-medium text-text-muted tabular-nums" aria-live="polite">
                Page {{ currentPage }} of {{ totalPages }}
              </span>
              <button
                type="button"
                aria-label="Next page"
                :disabled="currentPage === totalPages"
                class="rounded-control h-8 w-8 border border-surface-control bg-surface text-text-muted hover:bg-surface-hover disabled:opacity-30 disabled:cursor-not-allowed transition-all flex items-center justify-center"
                @click="goToPage(currentPage + 1)"
              >
                <i class="pi pi-chevron-right text-[9px]" />
              </button>
            </div>
          </div>
        </div>
      </template>
    </article>
    <dialog
      ref="reminderDialog"
      aria-labelledby="logbook-reminder-title"
      aria-describedby="logbook-reminder-description"
      class="rounded-card m-auto w-[calc(100%_-_2rem)] max-w-md border border-surface-border bg-surface p-5 text-text-primary shadow-xl backdrop:bg-slate-900/50 sm:p-6"
    >
      <h2 id="logbook-reminder-title" class="text-lg font-bold">Send semester reminders?</h2>
      <p id="logbook-reminder-description" class="mt-2 text-sm leading-relaxed text-text-muted">
        This sends reminders to students with unsubmitted logbooks in <strong class="text-text-primary">{{ activeSemester?.name }}</strong>.
        Search, status, duration, and week filters do not limit who receives them.
      </p>
      <form method="dialog" class="mt-5 flex flex-wrap justify-end gap-2">
        <button autofocus class="rounded-control min-h-11 border border-surface-control bg-surface px-3 text-sm font-semibold hover:bg-surface-hover">Cancel</button>
        <button type="button" class="rounded-control min-h-11 bg-sky-800 px-3 text-sm font-semibold text-white hover:bg-sky-900" @click="remindAll">Send reminders</button>
      </form>
    </dialog>
    <Drawer
      v-model:visible="drawerVisible"
      position="right"
      modal
      dismissable
      block-scroll
      :show-close-icon="false"
      :style="{ width: 'min(100vw, 32rem)' }"
      :pt="{
        mask: { class: 'logbook-drawer-mask bg-slate-900/50' },
        root: { class: 'logbook-drawer h-full flex flex-col bg-surface shadow-2xl' },
        header: { class: 'shrink-0 border-b border-surface-border bg-surface px-4 py-4 sm:px-6' },
        content: { class: 'flex-1 min-h-0 overflow-y-auto px-4 py-4 sm:px-6' }
      }"
      aria-label="Student weekly logbooks"
      @after-hide="restoreDrawerFocus"
    >
      <template #header>
        <div class="flex w-full items-start justify-between gap-4">
          <div v-if="selectedStudent" class="min-w-0">
            <p class="text-xs font-semibold text-text-muted">Student logbooks</p>
            <h2 class="mt-0.5 break-words text-xl font-bold tracking-tight text-text-primary sm:text-2xl">{{ selectedStudent.name }}</h2>
            <p class="mt-1 break-words text-xs text-text-muted">
              {{ selectedStudent.matric || 'No ID' }}<template v-if="selectedSemester"> · {{ selectedSemester.name }}</template>
            </p>
            <p class="mt-0.5 break-words text-xs text-text-muted">{{ studentContext(selectedStudent) }}</p>
          </div>
          <button type="button" autofocus aria-label="Close student logbooks" class="rounded-control flex h-11 w-11 shrink-0 items-center justify-center border border-surface-control bg-surface text-text-muted hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-sky-700" @click="drawerVisible = false">
            <i class="pi pi-times" aria-hidden="true" />
          </button>
        </div>
      </template>
      <template v-if="selectedStudent">
        <div v-if="weekEnding" class="mb-3 flex items-center gap-2 text-xs font-medium text-text-muted">
          <i class="pi pi-calendar" aria-hidden="true" />
          <span>Showing only the week ending <time :datetime="weekEnding">{{ formatWeekDate(weekEnding) }}</time></span>
        </div>
        <section v-if="statusFilter === 'awaiting'" aria-labelledby="logbook-review-summary" class="rounded-card border border-surface-border bg-surface-muted p-3.5 sm:p-4">
          <h3 id="logbook-review-summary" class="text-sm font-semibold text-text-primary">
            {{ selectedStudent.entries.length }} {{ selectedStudent.entries.length === 1 ? 'week' : 'weeks' }} awaiting review
          </h3>
          <NuxtLink :to="studentReviewsTarget(selectedStudent.id)" class="portal-primary-action mt-3 w-full text-sm sm:w-auto">
            Open student reviews <i class="pi pi-arrow-right text-xs" aria-hidden="true" />
          </NuxtLink>
        </section>
        <section v-else aria-labelledby="logbook-submission-progress" class="rounded-card border border-surface-border bg-surface-muted p-3.5 sm:p-4">
          <div class="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h3 id="logbook-submission-progress" class="text-sm font-semibold text-text-primary">Submission progress</h3>
            <p class="text-sm text-text-muted tabular-nums">
              <span class="font-semibold text-text-primary">{{ selectedStudent.submitted }} of {{ selectedStudent.entries.length }}</span> submitted
            </p>
          </div>
          <div
            role="progressbar"
            aria-labelledby="logbook-submission-progress"
            aria-valuemin="0"
            :aria-valuenow="selectedStudent.submitted"
            :aria-valuemax="selectedStudent.entries.length"
            :aria-valuetext="`${selectedStudent.submitted} of ${selectedStudent.entries.length} weeks submitted`"
            class="mt-2.5 h-1.5 overflow-hidden rounded-full bg-slate-200"
          >
            <div
              class="h-full rounded-full"
               :class="selectedStudent.submitted === selectedStudent.entries.length ? 'bg-emerald-600' : 'bg-teal-600'"
              :style="{ width: `${(selectedStudent.submitted / selectedStudent.entries.length) * 100}%` }"
            ></div>
          </div>
          <div class="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <span v-if="selectedStudent.overdue" class="logbook-overdue-badge">{{ selectedStudent.overdue }} overdue</span>
            <span v-else class="text-xs text-text-muted">No overdue weeks</span>
            <span v-if="selectedStudent.outstanding > selectedStudent.overdue" class="text-xs text-text-muted">{{ selectedStudent.outstanding - selectedStudent.overdue }} not yet overdue</span>
          </div>
          <div v-if="isActiveSemester && selectedStudent.outstanding > 0" class="mt-3 border-t border-surface-border pt-3">
            <button type="button" aria-describedby="student-reminder-scope" class="rounded-control inline-flex min-h-11 items-center gap-2 border border-surface-control bg-surface px-3 text-sm font-semibold text-text-primary hover:bg-surface-hover focus-visible:ring-2 focus-visible:ring-sky-700 aria-disabled:opacity-50" :aria-disabled="isRemindingStudent || undefined" @click="sendStudentReminder(selectedStudent.id)">
              <i class="pi pi-bell" aria-hidden="true" /> {{ isRemindingStudent ? 'Sending reminder…' : 'Remind student' }}
            </button>
            <p id="student-reminder-scope" class="mt-1.5 text-xs text-text-muted">Covers all unsubmitted weeks in the active semester.</p>
          </div>
          <p :class="studentReminderMessage ? ['mt-2 text-sm', studentReminderError ? 'text-rose-700' : 'text-emerald-700'] : 'sr-only'" role="status">{{ studentReminderMessage }}</p>
        </section>
        <div class="mb-2 mt-5 flex flex-wrap items-center justify-between gap-x-3">
          <h3 id="logbook-weekly-heading" tabindex="-1" class="font-semibold text-text-primary">{{ statusFilter === 'awaiting' ? 'Weeks to review' : 'Weekly logbooks' }}</h3>
          <NuxtLink v-if="statusFilter !== 'awaiting'" :to="studentReviewsTarget(selectedStudent.id)" class="inline-flex min-h-11 items-center gap-2 rounded-control text-sm font-semibold text-sky-700 underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-sky-700">
            Open student reviews <i class="pi pi-arrow-right text-xs" aria-hidden="true" />
          </NuxtLink>
        </div>
        <div v-if="statusFilter !== 'awaiting'" role="tablist" aria-labelledby="logbook-weekly-heading" class="mb-3 flex flex-wrap gap-1">
          <button
            v-for="group in weeklyLogbookGroups"
            :id="`logbook-tab-${group.key}`"
            :key="group.key"
            type="button"
            role="tab"
            :aria-controls="`logbook-panel-${group.key}`"
            :aria-selected="activeWeekGroup?.key === group.key"
            :tabindex="activeWeekGroup?.key === group.key ? 0 : -1"
            class="rounded-control inline-flex min-h-11 items-center gap-1 border px-2 text-xs font-semibold focus-visible:ring-2 focus-visible:ring-sky-700 sm:gap-1.5 sm:px-2.5"
            :class="activeWeekGroup?.key === group.key ? group.tabTone : 'border-transparent text-text-muted hover:bg-surface-hover hover:text-text-primary'"
            @click="selectWeekGroup(group.key)"
            @keydown="handleWeekTabKey($event, group.key)"
          >
            {{ group.label }}
            <span
              class="min-w-5 rounded-full px-1 py-0.5 text-center text-[10px] leading-none tabular-nums"
              :class="activeWeekGroup?.key === group.key ? group.countTone : 'bg-surface-muted'"
            >{{ group.entries.length }}</span>
          </button>
        </div>
        <p role="status" aria-label="Week updates" :class="weekUpdate ? ['mb-2 rounded-control px-3 py-2 text-xs font-medium', weekUpdate.error ? 'bg-rose-50 text-rose-800' : 'bg-emerald-50 text-emerald-900'] : 'sr-only'">
          {{ weekUpdate?.text }}
        </p>
        <div
          v-for="group in weeklyLogbookGroups"
          v-show="activeWeekGroup?.key === group.key"
          :id="`logbook-panel-${group.key}`"
          :key="group.key"
          :role="statusFilter === 'awaiting' ? 'region' : 'tabpanel'"
          :aria-labelledby="statusFilter === 'awaiting' ? 'logbook-weekly-heading' : `logbook-tab-${group.key}`"
          tabindex="0"
          class="rounded-card overflow-hidden border border-surface-border focus-visible:ring-2 focus-visible:ring-sky-700"
        >
          <template v-if="activeWeekGroup?.key === group.key">
            <ul role="list" class="divide-y divide-surface-border">
              <li
                v-for="entry in visibleWeeks"
                :id="`logbook-week-${entry.id}`"
                :key="entry.id"
                tabindex="-1"
                :title="entry.isStale ? 'Stale: no submission more than 7 days after the week ended.' : undefined"
                class="flex items-center justify-between gap-2 bg-surface px-3 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-700 sm:px-4"
              >
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-text-primary">Week {{ entry.weekNumber }}</p>
                  <p class="mt-1 text-xs leading-relaxed text-text-muted">Ends <time :datetime="entry.weekEndDate">{{ formatWeekDate(entry.weekEndDate) }}</time></p>
                  <p v-if="entry.submittedAt" class="text-xs leading-relaxed text-text-muted">Submitted {{ formatDate(entry.submittedAt) }}</p>
                  <p v-else-if="entry.reminderSent && !entry.isSubmitted" class="mt-1 flex items-center gap-1.5 text-xs text-text-muted"><i class="pi pi-bell text-[10px]" aria-hidden="true" /> Reminder sent</p>
                  <span v-if="entry.isStale" class="sr-only">Stale record</span>
                </div>
                <template v-if="statusFilter !== 'awaiting' && isActiveSemester && !entry.isSubmitted && isSuperCoordinator">
                  <button
                    type="button"
                    :popovertarget="`logbook-week-actions-${entry.id}`"
                    :aria-label="entry.isSubmitting ? `Saving week ${entry.weekNumber}` : `Actions for week ${entry.weekNumber}`"
                    :disabled="entry.isSubmitting"
                    class="rounded-control inline-flex h-11 w-11 shrink-0 items-center justify-center text-text-muted hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-sky-700 disabled:opacity-50"
                  >
                    <i class="pi pi-ellipsis-h text-sm" aria-hidden="true" />
                  </button>
                  <div
                    :id="`logbook-week-actions-${entry.id}`"
                    popover
                    class="logbook-week-actions rounded-control border border-surface-border bg-surface p-1 shadow-lg"
                    @keydown.esc.stop.prevent="closeWeekActions($event)"
                  >
                    <button type="button" autofocus class="rounded-control flex min-h-11 w-full items-center gap-2 px-3 text-sm font-medium text-text-primary hover:bg-surface-hover focus-visible:bg-surface-hover" @click="submitFromWeekActions(entry, $event)">
                      <i class="pi pi-check text-xs" aria-hidden="true" /> Mark as submitted
                    </button>
                  </div>
                </template>
              </li>
            </ul>
            <div v-if="weekPageCount > 1" role="group" aria-label="Weekly logbook pages" class="flex flex-wrap items-center justify-between gap-1 border-t border-surface-border bg-surface-muted px-2 py-1.5 sm:px-3">
               <button type="button" class="rounded-control min-h-11 px-2 text-xs font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-40" :disabled="currentWeekPage === 1" @click="goToWeekPage(currentWeekPage - 1)">
                Previous
              </button>
              <p class="text-xs text-text-muted tabular-nums" aria-live="polite">Page {{ currentWeekPage }} of {{ weekPageCount }}</p>
               <button type="button" class="rounded-control min-h-11 px-2 text-xs font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-40" :disabled="currentWeekPage === weekPageCount" @click="goToWeekPage(currentWeekPage + 1)">
                Next
              </button>
            </div>
          </template>
        </div>
      </template>
      <p v-else class="text-sm text-text-muted">This student's logbooks are no longer available.</p>
    </Drawer>
  </section>
</template>

<script setup lang="ts">
definePageMeta({
  requiredRole: 'coordinator'
})

import Drawer from 'primevue/drawer'
import Popover from 'primevue/popover'

import { useCoordinatorPrivileges } from '~/composables/useCoordinatorPrivileges'
import { formatIntraDurationLabel } from '~~/shared/utils/intra-duration'
import { generateReport } from '~/utils/pdfGenerator'
import type { Database } from '~/types/supabase'

type SemesterOption = Pick<Database['public']['Tables']['semesters']['Row'], 'id' | 'name' | 'is_active'>

type LogbookEntry = {
  id: number
  studentId: string
  studentName: string
  studentMatric: string
  programmeCode?: string | null
  programmeShortName?: string | null
  durationWeeks?: number | null
  weekNumber: number
  weekEndDate: string
  isSubmitted: boolean
  submittedAt: string | null
  statusLabel: string
  isStale: boolean
  reminderSent: boolean
  isSendingReminder?: boolean
  isSubmitting?: boolean
}

const { isSuperCoordinator } = useCoordinatorPrivileges()

const route = useRoute()
const supabase = useSupabaseClient<Database>()
const semesters = ref<SemesterOption[]>([])
const semesterFilter = ref('')
const isLoadingSemesters = ref(true)
const semesterError = ref('')
const activeSemester = computed(() => semesters.value.find(semester => semester.is_active))
const otherSemesters = computed(() => semesters.value.filter(semester => !semester.is_active))
const selectedSemester = computed(() => semesterFilter.value
  ? semesters.value.find(semester => String(semester.id) === semesterFilter.value)
  : activeSemester.value)
const isActiveSemester = computed(() => !semesterFilter.value && !!activeSemester.value && !semesterError.value)
const activeSemesterLabel = computed(() => activeSemester.value
  ? `${activeSemester.value.name} (active)`
  : isLoadingSemesters.value || semesterError.value ? 'Active semester' : 'No active semester')
const statusFilter = ref(route.query.review === 'awaiting' ? 'awaiting' : route.query.status === 'Late' ? 'Late' : 'all')
const inAllStudentsQueue = computed(() => statusFilter.value !== 'Late' && statusFilter.value !== 'awaiting')
const weekEnding = ref(typeof route.query.week_end === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(route.query.week_end) ? route.query.week_end : '')
const durationFilter = ref<'all' | '18' | '24' | 'unset'>(
  route.query.duration === '18' || route.query.duration === '24' || route.query.duration === 'unset'
    ? route.query.duration : 'all'
)
const queueUrl = (awaitingReview: boolean) => {
  const params = new URLSearchParams()
  if (semesterFilter.value) params.set('semester_id', semesterFilter.value)
  if (awaitingReview) params.set('review', 'awaiting')
  if (weekEnding.value) params.set('week_end', weekEnding.value)
  if (durationFilter.value !== 'all') params.set('duration', durationFilter.value)
  return params.size ? `/api/logbooks?${params}` : '/api/logbooks'
}
const logbooksUrl = () => queueUrl(statusFilter.value === 'awaiting')
const alternateQueueUrl = computed(() => isSuperCoordinator.value ? queueUrl(statusFilter.value !== 'awaiting') : null)
const pageCache = usePageCache()
const cachedLogbooks = pageCache.read<LogbookEntry[]>(logbooksUrl())
const logbooks = ref<LogbookEntry[]>(cachedLogbooks || [])
const isLoading = ref(!cachedLogbooks)
const isRefreshing = ref(false)
const isRemindingAll = ref(false)
const errorMessage = ref('')
const reminderDialog = ref<HTMLDialogElement | null>(null)
const reminderFeedback = ref<{ text: string; error?: boolean } | null>(null)
const actionsPopover = ref<InstanceType<typeof Popover> | null>(null)
const actionsButton = ref<HTMLButtonElement | null>(null)
const actionsOpen = ref(false)

const runPageAction = (action: () => void | Promise<void>) => {
  actionsPopover.value?.hide()
  actionsButton.value?.focus()
  void action()
}

const searchQuery = ref('')
const studentContext = (student: Pick<LogbookEntry, 'programmeCode' | 'programmeShortName' | 'durationWeeks'> & { entries?: LogbookEntry[] }) => {
  const sample = student.entries?.[0]
  const code = student.programmeCode ?? sample?.programmeCode ?? null
  const shortName = student.programmeShortName ?? sample?.programmeShortName ?? null
  const programme = [code?.trim(), shortName?.trim()].filter(Boolean).join(' · ')
  const mode = formatIntraDurationLabel(student.durationWeeks ?? sample?.durationWeeks)
  return programme ? `${programme} · ${mode}` : mode
}

const emptyMessage = computed(() => {
  if (searchQuery.value.trim() || durationFilter.value !== 'all' || (inAllStudentsQueue.value && statusFilter.value !== 'all')) return 'No logbook records match your filters.'
  if (statusFilter.value === 'Late') return 'No overdue logbooks in this view.'
  if (statusFilter.value === 'awaiting') return 'No logbooks are awaiting review in this view.'
  if (weekEnding.value) return 'No logbook records match your filters.'
  if (!selectedSemester.value && !semesterFilter.value && !isLoadingSemesters.value && !semesterError.value) {
    return otherSemesters.value.length ? 'No semester is currently active. Select another semester to view its logbooks.' : 'No semesters are available.'
  }
  return selectedSemester.value
    ? `No logbook records found for ${selectedSemester.value.name}.`
    : 'No logbook records found for the selected semester.'
})
const pageSize = ref(15)
const pageSizeOptions = [10, 15, 20, 50]
const currentPage = ref(1)
const logbookPanel = ref<HTMLElement | null>(null)
const drawerVisible = ref(false)
const selectedStudentId = ref<string | null>(null)
const drawerTrigger = ref<HTMLElement | null>(null)
const isRemindingStudent = ref(false)
const studentReminderMessage = ref('')
const studentReminderError = ref(false)
const weekUpdate = ref<{ text: string; error?: boolean } | null>(null)
const selectedWeekGroupKey = ref<string | null>(null)
const weekPageSize = 5
const weekPage = ref(1)

const openStudent = (id: string, event: MouseEvent) => {
  drawerTrigger.value = event.currentTarget as HTMLElement
  selectedStudentId.value = id
  studentReminderMessage.value = ''
  studentReminderError.value = false
  weekUpdate.value = null
  selectedWeekGroupKey.value = null
  weekPage.value = 1
  drawerVisible.value = true
}

const restoreDrawerFocus = () => {
  if (drawerTrigger.value?.isConnected) drawerTrigger.value.focus()
  else logbookPanel.value?.querySelector<HTMLButtonElement>('.logbook-queue-button[aria-pressed="true"]')?.focus()
}

const studentReviewsTarget = (id: string) => ({
  path: '/student',
  query: { id, ...(semesterFilter.value ? { semester_id: semesterFilter.value } : {}) },
  hash: '#weekly-logbooks'
})

watch([statusFilter, searchQuery, weekEnding, durationFilter], () => {
  currentPage.value = 1
})
watch(logbooksUrl, () => { void loadLogbooks(true) })
watch(alternateQueueUrl, () => { void loadAlternateQueue() })

watch(pageSize, () => {
  currentPage.value = 1
})

const changeSemester = () => {
  currentPage.value = 1
  weekEnding.value = ''
  drawerVisible.value = false
}

const loadSemesters = async () => {
  isLoadingSemesters.value = true
  semesterError.value = ''
  try {
    const { data, error } = await supabase
      .from('semesters')
      .select('id, name, is_active')
      .order('start_date', { ascending: false })
      .order('id', { ascending: false })
    if (error) throw error
    semesters.value = data || []
    if (semesterFilter.value && !otherSemesters.value.some(semester => String(semester.id) === semesterFilter.value)) {
      semesterFilter.value = ''
      changeSemester()
    }
  } catch {
    semesterError.value = 'Unable to load semester options. Use Refresh to try again.'
  } finally {
    isLoadingSemesters.value = false
  }
}

const refreshLogbooks = async () => {
  await Promise.all([loadSemesters(), loadLogbooks(true), loadAlternateQueue(true)])
}

const loadAlternateQueue = async (force = false) => {
  const url = alternateQueueUrl.value
  if (!url) return
  try {
    await pageCache.fetch<LogbookEntry[]>(url, { force })
  } catch {
    // A missing preview count shouldn't block the selected queue.
  }
}

const loadLogbooks = async (force = false) => {
  isRefreshing.value = true
  const url = logbooksUrl()
  const cached = pageCache.read<LogbookEntry[]>(url)
  logbooks.value = cached || []
  isLoading.value = !cached
  errorMessage.value = ''

  try {
    const data = await pageCache.fetch<LogbookEntry[]>(url, { force })
    if (logbooksUrl() === url) logbooks.value = data || []
  } catch (error: unknown) {
    if (logbooksUrl() === url) errorMessage.value = error instanceof Error ? error.message : 'Unable to load logbooks.'
  } finally {
    if (logbooksUrl() === url) {
      isLoading.value = false
      isRefreshing.value = false
    }
  }
}

const sendStudentReminder = async (studentId: string) => {
  if (!isActiveSemester.value || isRemindingStudent.value) return
  const url = logbooksUrl()
  isRemindingStudent.value = true
  studentReminderMessage.value = ''
  studentReminderError.value = false
  try {
    const result = await $fetch<{ entryIds: number[] }>(`/api/logbooks/student/${encodeURIComponent(studentId)}/reminder`, { method: 'POST' })
    pageCache.invalidate(['/api/logbooks', url])
    if (logbooksUrl() !== url) return
    for (const entry of logbooks.value) {
      if (result.entryIds.includes(entry.id)) entry.reminderSent = true
    }
    if (selectedStudentId.value === studentId) studentReminderMessage.value = 'Reminder sent.'
  } catch (error: any) {
    if (logbooksUrl() === url && selectedStudentId.value === studentId) {
      studentReminderError.value = true
      studentReminderMessage.value = error?.data?.statusMessage || 'Failed to send reminder.'
    }
  } finally {
    isRemindingStudent.value = false
  }
}

const markSubmitted = async (entry: LogbookEntry) => {
  if (!isActiveSemester.value || !isSuperCoordinator.value || entry.isSubmitted || entry.isSubmitting) return false
  entry.isSubmitting = true
  const url = logbooksUrl()
  const reviewUrl = queueUrl(true)
  try {
    await $fetch(`/api/logbooks/${entry.id}/submit`, { method: 'POST' })
    pageCache.invalidate(['/api/logbooks', url, '/api/logbooks?review=awaiting', reviewUrl, '/api/dashboard'])
    entry.isSubmitted = true
    entry.submittedAt = new Date().toISOString()
    entry.statusLabel = 'Submitted'
    void loadAlternateQueue(true)
    return true
  } catch {
    return false
  } finally {
    entry.isSubmitting = false
  }
}

const closeWeekActions = (event: KeyboardEvent) => {
  const popover = event.currentTarget as HTMLElement
  const trigger = popover.previousElementSibling as HTMLButtonElement | null
  popover.hidePopover()
  trigger?.focus()
}

const submitFromWeekActions = async (entry: LogbookEntry, event: MouseEvent) => {
  const button = event.currentTarget as HTMLButtonElement
  const row = button.closest('li')
  const group = activeWeekGroup.value
  const index = group?.entries.findIndex(week => week.id === entry.id) ?? 0
  button.closest<HTMLElement>('[popover]')?.hidePopover()
  row?.focus({ preventScroll: true })
  weekUpdate.value = null
  const submitted = await markSubmitted(entry)
  if (!drawerVisible.value || selectedStudentId.value !== entry.studentId) return

  weekUpdate.value = submitted
    ? { text: `Week ${entry.weekNumber} marked as submitted.` }
    : { text: `Could not mark week ${entry.weekNumber} as submitted. Try again.`, error: true }
  if (!submitted) return
  await nextTick()
  if (row && !row.isConnected && document.activeElement === document.body) {
    const active = activeWeekGroup.value
    const neighbor = active && active.key === group?.key
      ? active.entries[Math.min(index, active.entries.length - 1)]
      : undefined
    const target = (neighbor && document.getElementById(`logbook-week-${neighbor.id}`))
      || document.getElementById(active ? `logbook-tab-${active.key}` : 'logbook-weekly-heading')
    target?.focus({ preventScroll: true })
    target?.scrollIntoView({ block: 'nearest' })
  }
}

const canSendReminders = () => isActiveSemester.value && statusFilter.value !== 'awaiting' && !isLoading.value && !errorMessage.value && !isRemindingAll.value

const openReminderDialog = () => {
  if (canSendReminders()) reminderDialog.value?.showModal()
}

const remindAll = async () => {
  reminderDialog.value?.close()
  if (!canSendReminders()) return
  const url = logbooksUrl()
  isRemindingAll.value = true
  reminderFeedback.value = null
  try {
    const result = await $fetch<{ reminded: number }>('/api/logbooks/remind-all', { method: 'POST' })
    pageCache.invalidate(['/api/logbooks', url])
    reminderFeedback.value = {
      text: result.reminded === 0
        ? 'No reminders were needed.'
        : `${result.reminded} ${result.reminded === 1 ? 'reminder' : 'reminders'} sent.`
    }
    if (logbooksUrl() === url) await loadLogbooks()
  } catch {
    reminderFeedback.value = { text: 'Unable to send reminders. Please try again.', error: true }
  } finally {
    isRemindingAll.value = false
  }
}

const searchedLogbooks = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  return !query ? logbooks.value : logbooks.value.filter(entry =>
    entry.studentName.toLowerCase().includes(query) || (entry.studentMatric || '').toLowerCase().includes(query)
  )
})

const filteredLogbooks = computed(() => searchedLogbooks.value.filter(entry => {
  const matchesStatus = ['all', 'awaiting'].includes(statusFilter.value) || entry.statusLabel === statusFilter.value
  return matchesStatus && (!weekEnding.value || entry.weekEndDate === weekEnding.value)
}))

const currentQueueEntries = computed(() => isLoading.value || errorMessage.value ? undefined : logbooks.value)
const alternateQueueEntries = computed(() => alternateQueueUrl.value ? pageCache.read<LogbookEntry[]>(alternateQueueUrl.value) : undefined)
const overdueCount = computed(() => {
  const entries = statusFilter.value === 'awaiting' ? alternateQueueEntries.value : currentQueueEntries.value
  return entries?.filter(entry => entry.statusLabel === 'Late').length
})
const reviewCount = computed(() => (statusFilter.value === 'awaiting' ? currentQueueEntries.value : alternateQueueEntries.value)?.length)

const students = computed(() => {
  const grouped = new Map<string, {
    id: string
    name: string
    matric: string
    programmeCode: string | null | undefined
    programmeShortName: string | null | undefined
    durationWeeks: number | null | undefined
    entries: LogbookEntry[]
    submitted: number
    outstanding: number
    overdue: number
  }>()
  for (const entry of logbooks.value) {
    if (weekEnding.value && entry.weekEndDate !== weekEnding.value) continue
    let student = grouped.get(entry.studentId)
    if (!student) {
      student = {
        id: entry.studentId,
        name: entry.studentName,
        matric: entry.studentMatric,
        programmeCode: entry.programmeCode,
        programmeShortName: entry.programmeShortName,
        durationWeeks: entry.durationWeeks,
        entries: [],
        submitted: 0,
        outstanding: 0,
        overdue: 0
      }
      grouped.set(entry.studentId, student)
    }
    student.entries.push(entry)
    if (entry.statusLabel === 'Submitted') student.submitted++
    if (entry.statusLabel === 'Late' || entry.statusLabel === 'Not Submitted') student.outstanding++
    if (entry.statusLabel === 'Late') student.overdue++
  }
  return Array.from(grouped.values()).map(student => ({ ...student, entries: student.entries.sort((a, b) => a.weekNumber - b.weekNumber) }))
})
const filteredStudents = computed(() => {
  const matchingIds = new Set(filteredLogbooks.value.map(entry => entry.studentId))
  const matching = students.value.filter(student => matchingIds.has(student.id))
  return statusFilter.value === 'Late' ? matching.sort((a, b) => b.overdue - a.overdue) : matching
})
const selectedStudent = computed(() => students.value.find(student => student.id === selectedStudentId.value))
const weeklyLogbookGroups = computed(() => {
  const entries = selectedStudent.value?.entries ?? []
  if (statusFilter.value === 'awaiting') {
    return [{ key: 'review', label: 'Awaiting review', tabTone: '', countTone: '', entries }]
  }
  return [
    { key: 'overdue', status: 'Late', label: 'Overdue', tabTone: 'border-amber-300 bg-amber-100 text-amber-900', countTone: 'bg-amber-300' },
    { key: 'outstanding', status: 'Not Submitted', label: 'Not submitted', tabTone: 'border-blue-300 bg-blue-100 text-blue-900', countTone: 'bg-blue-200' },
    { key: 'submitted', status: 'Submitted', label: 'Submitted', tabTone: 'border-emerald-300 bg-emerald-100 text-emerald-900', countTone: 'bg-emerald-200' }
  ].map(group => ({
    ...group,
    entries: entries.filter(entry => entry.statusLabel === group.status)
  })).filter(group => group.entries.length > 0)
})

const activeWeekGroup = computed(() => {
  const groups = weeklyLogbookGroups.value
  return groups.find(group => group.key === selectedWeekGroupKey.value) ?? groups[0]
})
const weekPageCount = computed(() => Math.max(1, Math.ceil((activeWeekGroup.value?.entries.length ?? 0) / weekPageSize)))
const currentWeekPage = computed(() => Math.min(weekPage.value, weekPageCount.value))
const visibleWeeks = computed(() => {
  const start = (currentWeekPage.value - 1) * weekPageSize
  return activeWeekGroup.value?.entries.slice(start, start + weekPageSize) ?? []
})

watch(() => activeWeekGroup.value?.key, () => { weekPage.value = 1 })
watch(weekPageCount, count => { weekPage.value = Math.min(weekPage.value, count) })

const selectWeekGroup = (key: string) => {
  selectedWeekGroupKey.value = key
}

const handleWeekTabKey = (event: KeyboardEvent, key: string) => {
  const groups = weeklyLogbookGroups.value
  const index = groups.findIndex(group => group.key === key)
  let next: number
  switch (event.key) {
    case 'ArrowRight': next = (index + 1) % groups.length; break
    case 'ArrowLeft': next = (index + groups.length - 1) % groups.length; break
    case 'Home': next = 0; break
    case 'End': next = groups.length - 1; break
    default: return
  }
  event.preventDefault()
  const group = groups[next]
  if (!group) return
  selectWeekGroup(group.key)
  document.getElementById(`logbook-tab-${group.key}`)?.focus()
}

const goToWeekPage = async (page: number) => {
  const key = activeWeekGroup.value?.key
  if (!key || page < 1 || page > weekPageCount.value) return
  weekPage.value = page
  await nextTick()
  const panel = document.getElementById(`logbook-panel-${key}`)
  panel?.focus({ preventScroll: true })
  panel?.scrollIntoView({ block: 'start' })
}

const totalPages = computed(() => Math.max(1, Math.ceil(filteredStudents.value.length / pageSize.value)))
const visibleStart = computed(() =>
  filteredStudents.value.length === 0 ? 0 : (currentPage.value - 1) * pageSize.value + 1
)
const visibleEnd = computed(() => Math.min(currentPage.value * pageSize.value, filteredStudents.value.length))
const paginatedStudents = computed(() => {
  const start = (currentPage.value - 1) * pageSize.value
  return filteredStudents.value.slice(start, start + pageSize.value)
})

watch(totalPages, (pages) => {
  if (currentPage.value > pages) currentPage.value = pages
})

const goToPage = (page: number) => {
  const nextPage = Math.min(Math.max(page, 1), totalPages.value)
  if (nextPage === currentPage.value) return

  currentPage.value = nextPage
  nextTick(() => {
    logbookPanel.value?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  })
}

const formatDate = (value: string) => {
  return new Date(value).toLocaleString('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short'
  })
}

const weekDateFormatter = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeZone: 'UTC' })
const formatWeekDate = (value: string) => {
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? value : weekDateFormatter.format(date)
}

const generatePDF = () => {
  const tableData = filteredLogbooks.value.map(entry => [
    entry.studentName,
    entry.studentMatric || 'N/A',
    'Week ' + entry.weekNumber,
    entry.weekEndDate,
    entry.statusLabel
  ])

  generateReport(
    'INTRA Buddy - Weekly Logbook Compliance Report',
    ['Student Name', 'ID', 'Week', 'End Date', 'Status'],
    tableData,
    'INTRA_Compliance_Report.pdf',
    { subtitle: selectedSemester.value?.name, styles: { fontSize: 8 } }
  )
}

onMounted(() => {
  void Promise.all([loadSemesters(), loadLogbooks(), loadAlternateQueue()])
})
</script>

<style scoped>
.logbook-queue-button {
  @apply rounded-control inline-flex min-h-11 items-center gap-2 border border-transparent px-2.5 text-sm font-semibold text-text-muted hover:bg-surface-hover hover:text-text-primary focus-visible:ring-2 focus-visible:ring-sky-700 sm:px-3;
}

.logbook-queue-button[aria-pressed='true'] {
  @apply border-sky-200 bg-sky-50 text-sky-900;
}

.logbook-table-header > th {
  @apply py-3 text-xs;
}

.logbook-progress-track {
  @apply mt-1.5 h-1.5 max-w-40 overflow-hidden rounded-full bg-slate-200;
}

.logbook-progress-track > div {
  @apply h-full rounded-full;
}

.logbook-overdue-badge {
  @apply inline-flex whitespace-nowrap rounded-full bg-amber-100 px-2 py-1 text-xs font-semibold tabular-nums text-amber-900;
}

.logbook-view-button {
  @apply rounded-control inline-flex min-h-11 shrink-0 items-center gap-2 whitespace-nowrap px-2 text-sm font-semibold text-sky-700 hover:bg-sky-50 hover:text-sky-900 focus-visible:ring-2 focus-visible:ring-sky-700 md:min-h-9;
}
</style>

<style>
@supports (position-area: block-end span-inline-start) {
  .logbook-week-actions {
    inset: auto;
    margin: 0;
    position-area: block-end span-inline-start;
    position-try-fallbacks: flip-block;
    justify-self: end;
  }
}

.logbook-drawer.p-drawer-enter-active,
.logbook-drawer.p-drawer-leave-active {
  transition: transform 250ms ease;
}

.logbook-drawer.p-drawer-enter-from,
.logbook-drawer.p-drawer-leave-to {
  transform: translateX(100%);
}

.logbook-drawer-mask {
  animation: logbook-backdrop-in 250ms ease both;
}

.logbook-drawer-mask:has(.p-drawer-leave-active) {
  animation: logbook-backdrop-out 250ms ease both;
}

@keyframes logbook-backdrop-in {
  from { background-color: transparent; }
  to { background-color: rgb(15 23 42 / 50%); }
}

@keyframes logbook-backdrop-out {
  from { background-color: rgb(15 23 42 / 50%); }
  to { background-color: transparent; }
}

@media (prefers-reduced-motion: reduce) {
  .logbook-drawer.p-drawer-enter-active,
  .logbook-drawer.p-drawer-leave-active {
    transition-duration: 0.01ms;
  }

  .logbook-drawer-mask,
  .logbook-drawer-mask:has(.p-drawer-leave-active) {
    animation-duration: 0.01ms;
  }
}
</style>
