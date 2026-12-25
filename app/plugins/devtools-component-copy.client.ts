type ComponentTraceInfo = {
  fullpath?: string
  pos: [string, number, number]
  vnode?: { type?: string | { name?: string; __name?: string } }
  el?: Element
}

type TracerState = {
  isEnabled: boolean
  isVisible: boolean
  isFocused?: boolean
  isAnimated?: boolean
  main?: ComponentTraceInfo
  mainRect?: DOMRect
}

export default defineNuxtPlugin(async () => {
  if (!import.meta.dev || !import.meta.client) return

  let tracerEvents: {
    on: (event: 'click' | 'hover' | 'disabled', cb: (info: ComponentTraceInfo | undefined) => void) => () => void
  }
  let isEnabledRef: { value: boolean }
  let tracerState: TracerState

  try {
    const listeners = await import('vite-plugin-vue-tracer/client/listeners')
    tracerEvents = listeners.events as typeof tracerEvents
    isEnabledRef = listeners.isEnabled as typeof isEnabledRef
  } catch {
    // Inspector can't work if the tracer runtime isn't available.
    console.warn('[devtools-component-copy] vite-plugin-vue-tracer listeners unavailable')
    return
  }

  try {
    const overlay = await import('vite-plugin-vue-tracer/client/overlay')
    tracerState = overlay.state as TracerState
  } catch {
    console.warn('[devtools-component-copy] vite-plugin-vue-tracer overlay unavailable')
    return
  }

  // Nuxt DevTools' inspector shares these events, so only handle picks that were
  // started here. Otherwise this clears the selection its panel relies on.
  let isPicking = false
  tracerEvents.on('disabled', () => {
    // Wait until the click handlers have run: DevTools disables inspect mode first.
    queueMicrotask(() => {
      isPicking = false
      syncButton()
    })
  })

  tracerEvents.on('click', async (info) => {
    if (!info || !isPicking) return
    isPicking = false
    const file = info.fullpath || `${info.pos[0]}:${info.pos[1]}:${info.pos[2]}`
    const type = info.vnode?.type
    const name = typeof type === 'string' ? type : type?.name || type?.__name || ''
    const text = name ? `<${name}> ${file}` : file

    await copyText(text)
    showToast(`Copied component: ${text}`)

    // DevTools, which provides the tracer, turns inspect mode off after a pick and
    // keeps the selection for its panel, so don't clear it here.
    syncButton()
  })

  const toggle = () => {
    const next = !isEnabledRef.value
    setInspectEnabled(next, isEnabledRef, tracerState)
    isPicking = next
    syncButton()
    showToast(next ? 'Inspect mode ON — click a component to copy (Esc to cancel)' : 'Inspect mode OFF')
  }

  window.addEventListener('keydown', (event) => {
    // Toggle: Alt+Shift+C (avoids Nuxt DevTools' Shift+Alt+D).
    if (event.altKey && event.shiftKey && event.code === 'KeyC') {
      if (isEditableTarget(event.target)) return
      event.preventDefault()
      toggle()
      return
    }
    if (event.key === 'Escape' && isEnabledRef.value) {
      setInspectEnabled(false, isEnabledRef, tracerState)
      syncButton()
      showToast('Inspect mode OFF')
    }
  })

  const button = createToggleButton(toggle)
  function syncButton() {
    const on = isPicking && !!isEnabledRef.value
    button.textContent = on ? 'Inspect: ON' : 'Inspect'
    button.style.background = on ? '#0f766e' : '#111827'
    button.style.opacity = on ? '1' : '0.72'
  }
  syncButton()

  console.info('[devtools-component-copy] Ready. Press Alt+Shift+C to toggle component inspect/copy.')
})

function setInspectEnabled(enabled: boolean, isEnabledRef: { value: boolean }, state: TracerState) {
  isEnabledRef.value = enabled
  if (!enabled) {
    state.isVisible = false
    state.main = undefined
    state.mainRect = undefined
  }
}

async function copyText(text: string) {
  try {
    await navigator.clipboard.writeText(text)
    return
  } catch {
    // Fallback for environments where clipboard API is blocked.
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', '')
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    document.execCommand('copy')
    document.body.removeChild(textarea)
  }
}

function isEditableTarget(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  if (!el) return false
  const tag = el.tagName?.toLowerCase()
  return tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable
}

function createToggleButton(onClick: () => void): HTMLButtonElement {
  const id = 'nuxt-devtools-inspect-toggle'
  const existing = document.getElementById(id)
  if (existing) existing.remove()

  const btn = document.createElement('button')
  btn.id = id
  btn.type = 'button'
  btn.title = 'Toggle component inspector (Alt+Shift+C). Click a component to copy its source.'
  Object.assign(btn.style, {
    position: 'fixed',
    left: '16px',
    bottom: '16px',
    zIndex: '2147483647',
    padding: '8px 10px',
    borderRadius: '8px',
    border: '1px solid rgba(255,255,255,0.2)',
    background: '#111827',
    color: '#f9fafb',
    font: '12px/1.2 ui-monospace, SFMono-Regular, Menlo, monospace',
    boxShadow: '0 6px 18px rgba(0,0,0,0.22)',
    cursor: 'pointer',
    opacity: '0.72'
  } as Partial<CSSStyleDeclaration>)
  btn.setAttribute('data-v-inspector-ignore', 'true')
  btn.addEventListener('click', (e) => {
    e.preventDefault()
    e.stopPropagation()
    onClick()
  })
  document.body.appendChild(btn)
  return btn
}

function showToast(text: string) {
  const id = 'nuxt-devtools-copy-toast'
  const existing = document.getElementById(id)
  if (existing) existing.remove()

  const el = document.createElement('div')
  el.id = id
  el.textContent = text
  el.setAttribute('data-v-inspector-ignore', 'true')
  Object.assign(el.style, {
    position: 'fixed',
    right: '16px',
    bottom: '16px',
    zIndex: '2147483647',
    maxWidth: 'min(560px, calc(100vw - 32px))',
    padding: '10px 12px',
    borderRadius: '8px',
    background: '#111827',
    color: '#f9fafb',
    font: '12px/1.4 ui-monospace, SFMono-Regular, Menlo, monospace',
    boxShadow: '0 8px 24px rgba(0,0,0,0.25)',
    whiteSpace: 'pre-wrap',
    wordBreak: 'break-word',
    pointerEvents: 'none',
    opacity: '1',
    transition: 'opacity 150ms ease'
  } as Partial<CSSStyleDeclaration>)

  document.body.appendChild(el)
  setTimeout(() => {
    el.style.opacity = '0'
    setTimeout(() => el.remove(), 180)
  }, 1800)
}
