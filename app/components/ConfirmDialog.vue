<template>
  <Teleport v-if="request" to="body">
    <dialog
      ref="dialog"
      aria-labelledby="confirm-dialog-title"
      aria-describedby="confirm-dialog-message"
      class="app-surface-ui rounded-dialog m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto border border-surface-border bg-surface p-6 text-text-primary shadow-2xl backdrop:bg-slate-900/80 sm:p-10"
      @cancel="onCancel"
      @close="onClose"
    >
      <h2 id="confirm-dialog-title" class="break-words text-xl font-semibold text-text-primary">{{ request.title }}</h2>
      <p v-if="request.detail" class="mt-1 break-words text-sm text-text-muted">{{ request.detail }}</p>
      <p
        id="confirm-dialog-message"
        class="mt-4 rounded-card border p-4 text-sm font-medium"
        :class="request.danger ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-surface-border bg-surface-muted text-text-primary'"
      >
        {{ request.message }}
      </p>
      <p v-if="error" role="alert" class="mt-4 text-sm font-medium text-rose-800">{{ error }}</p>
      <div class="mt-6 flex gap-3">
        <button type="button" autofocus :disabled="isBusy" class="rounded-control min-h-11 flex-1 border border-surface-control px-4 text-sm font-semibold text-text-primary hover:bg-surface-hover disabled:opacity-50" @click="dialog?.close()">Cancel</button>
        <button
          type="button"
          :disabled="isBusy"
          class="rounded-control min-h-11 flex-1 px-4 text-sm font-semibold text-white disabled:opacity-50"
          :class="request.danger ? 'bg-rose-700 hover:bg-rose-800' : 'bg-sky-700 hover:bg-sky-800'"
          @click="confirm"
        >
          {{ isBusy ? request.busyLabel : request.confirmLabel }}
        </button>
      </div>
    </dialog>
  </Teleport>
</template>

<script setup lang="ts">
import type { Confirmation } from '~/types/confirmation'

const request = defineModel<Confirmation | null>({ required: true })
const dialog = ref<HTMLDialogElement | null>(null)
const isBusy = ref(false)
const error = ref('')

watch(request, (value) => {
  error.value = ''
  if (value) dialog.value?.showModal()
}, { flush: 'post' })

const onCancel = (event: Event) => {
  if (isBusy.value) event.preventDefault()
}

const onClose = () => {
  // Browsers can force a close on a repeated Escape. Reopen so the result isn't lost.
  if (isBusy.value) dialog.value?.showModal()
  else request.value = null
}

const confirm = async () => {
  if (!request.value || isBusy.value) return
  const { action, errorFallback } = request.value
  isBusy.value = true
  error.value = ''
  try {
    await action()
    isBusy.value = false
    dialog.value?.close()
  } catch (cause) {
    error.value = requestErrorMessage(cause, errorFallback)
  } finally {
    isBusy.value = false
  }
}
</script>
