<template>
  <span v-if="!stage" :class="[badgeClass, paddingClass, 'border-emerald-300 bg-emerald-100 text-emerald-900']">
    Accepted
  </span>
  <template v-else>
    <button
      ref="trigger"
      type="button"
      :class="[badgeClass, paddingClass, 'cursor-help border-amber-400 bg-amber-400 text-slate-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700']"
      :aria-describedby="tooltipId"
      @pointerenter="onPointerEnter"
      @pointerleave="onPointerLeave"
      @focus="onFocus"
      @blur="onBlur"
      @click.stop="onClick"
      @keydown.esc.stop="dismiss"
      @keydown.up="scrollTooltip"
      @keydown.down="scrollTooltip"
    >
      In Progress
    </button>
    <Teleport to="body" :disabled="!isOpen">
      <div
        v-show="isOpen"
        :id="tooltipId"
        ref="tooltip"
        role="tooltip"
        class="rounded-control fixed z-30 max-w-[calc(100%-1rem)] overflow-y-auto overscroll-contain border border-surface-border bg-surface p-2 text-xs text-text-primary shadow-lg"
        :class="applications?.length ? 'w-[280px]' : 'w-36'"
        :style="tooltipPosition"
        @pointerleave="onPointerLeave"
        @click.stop
      >
        <ul v-if="applications?.length" class="space-y-2">
          <li v-for="application in applications" :key="application.id" class="flex items-start justify-between gap-2">
            <span class="min-w-0 break-words py-0.5">{{ application.companyName || 'Unnamed company' }}</span>
            <span :class="[stageBadgeClass, stageClass(application.status)]">{{ application.status }}</span>
          </li>
        </ul>
        <span v-else :class="[stageBadgeClass, stageClass(stage)]">{{ stage }}</span>
      </div>
    </Teleport>
  </template>
</template>

<script setup lang="ts">
import { computed, ref, useId, watch, type CSSProperties } from 'vue'

const props = defineProps<{
  stage?: string
  applications?: { id: number; companyName: string; status: string }[]
  compact?: boolean
}>()

const badgeClass = 'rounded-badge border text-[9px] font-black uppercase tracking-tighter whitespace-nowrap'
const paddingClass = computed(() => props.compact ? 'px-2 py-0.5' : 'px-3 py-1')
const stageBadgeClass = 'rounded-badge inline-block shrink-0 border px-2 py-0.5 font-semibold'
const stageClass = (stage?: string) => {
  switch (stage) {
    case 'Searching':
    case 'Pending':
      return 'border-amber-300 bg-amber-100 text-amber-950'
    case 'Offer':
      return 'border-blue-300 bg-blue-100 text-blue-950'
    case 'Rejected':
    case 'Offer Declined':
      return 'border-red-300 bg-red-100 text-red-950'
    case 'Interview':
      return 'border-purple-300 bg-purple-100 text-purple-950'
    default:
      return 'border-slate-700 bg-slate-900 text-white'
  }
}
const tooltipId = useId()
const trigger = ref<HTMLButtonElement | null>(null)
const tooltip = ref<HTMLElement | null>(null)
const tooltipPosition = ref<CSSProperties>({})
const hovered = ref(false)
const keyboardFocused = ref(false)
const tapped = ref(false)
const dismissed = ref(false)
const isOpen = computed(() => !dismissed.value && (hovered.value || keyboardFocused.value || tapped.value))

// Position outside the table's scroll container so longer lists aren't clipped.
const positionTooltip = () => {
  if (!trigger.value || !tooltip.value) return
  const rect = trigger.value.getBoundingClientRect()
  const { clientWidth, clientHeight } = document.documentElement
  const margin = 8
  if (rect.bottom <= 0 || rect.top >= clientHeight || rect.right <= 0 || rect.left >= clientWidth) {
    dismiss()
    return
  }
  const width = tooltip.value.offsetWidth
  const below = clientHeight - rect.bottom - margin
  const above = rect.top - margin
  const openAbove = below < Math.min(tooltip.value.scrollHeight, 240) && above > below
  tooltipPosition.value = {
    left: `${Math.max(margin, Math.min(rect.left, clientWidth - width - margin))}px`,
    maxHeight: `${Math.max(0, Math.min(240, openAbove ? above : below))}px`,
    ...(openAbove ? { bottom: `${clientHeight - rect.top}px` } : { top: `${rect.bottom}px` })
  }
}

watch(isOpen, (open, _, onCleanup) => {
  if (!open) return
  positionTooltip()
  const onScroll = (event: Event) => {
    if (event.target !== tooltip.value) positionTooltip()
  }
  const onEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape') dismiss()
  }
  window.addEventListener('resize', positionTooltip)
  window.addEventListener('scroll', onScroll, true)
  window.addEventListener('keydown', onEscape)
  onCleanup(() => {
    window.removeEventListener('resize', positionTooltip)
    window.removeEventListener('scroll', onScroll, true)
    window.removeEventListener('keydown', onEscape)
  })
}, { flush: 'post' })

const onPointerEnter = (event: PointerEvent) => {
  if (event.pointerType === 'touch') return
  hovered.value = true
  dismissed.value = false
}

const onPointerLeave = (event: PointerEvent) => {
  const next = event.relatedTarget
  if (next instanceof Node && (trigger.value?.contains(next) || tooltip.value?.contains(next))) return
  hovered.value = false
}

const onFocus = (event: FocusEvent) => {
  keyboardFocused.value = (event.currentTarget as HTMLButtonElement).matches(':focus-visible')
  if (keyboardFocused.value) dismissed.value = false
}

const onBlur = () => {
  keyboardFocused.value = false
  tapped.value = false
}

const dismiss = () => {
  dismissed.value = true
  tapped.value = false
}

const onClick = (event: MouseEvent) => {
  if (tapped.value) {
    dismiss()
    return
  }
  if (!dismissed.value && (hovered.value || (keyboardFocused.value && event.detail === 0))) return
  const button = event.currentTarget as HTMLButtonElement
  button.focus({ preventScroll: true })
  tapped.value = true
  dismissed.value = false
}

const scrollTooltip = (event: KeyboardEvent) => {
  const panel = tooltip.value
  if (!isOpen.value || !panel || panel.scrollHeight <= panel.clientHeight) return
  event.preventDefault()
  panel.scrollTop += event.key === 'ArrowDown' ? 32 : -32
}
</script>
