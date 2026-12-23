// Felületi állapot: értesítések (toast), modális ablakok, kapcsolat, frissítés
import { defineStore } from 'pinia'
import { markRaw, type Component } from 'vue'
import { DEV_TOOLS } from '~/utils/meta'
import { readPreview, writePreview } from '~/utils/v212c'

interface ModalEntry { id: number; component: Component; props: Record<string, unknown>; wide?: boolean }
interface ConfirmState { msg: string; yes: string; no: string; danger?: boolean; resolve: (v: boolean) => void }
/** v2.28 1. pont: több választású megerősítés (az alkalmazás saját ablaka); a „Vissza” / Esc / háttér: null */
export interface ChoiceBtn { id: string; label: string; kind?: 'danger' | 'pri' | 'plain'; test?: string }
interface ChoiceState { title: string; msg: string; choices: ChoiceBtn[]; back: string; resolve: (v: string | null) => void }

export const useUiStore = defineStore('ui', () => {
  const toastMsg = ref('')
  const toastAction = ref<{ label: string; fn: () => void } | null>(null)
  let toastTimer: ReturnType<typeof setTimeout> | null = null
  const modals = ref<ModalEntry[]>([])
  const confirmState = ref<ConfirmState | null>(null)
  const choiceState = ref<ChoiceState | null>(null)
  const online = ref(true)
  const updateAvailable = ref(false)
  let updateFn: (() => void) | null = null
  let seq = 0
  /** v2.11c 1. pont 7.: teszt ágon a Fejlesztői részletekben – a Kezelés képernyő a main ági egyszerű felületet mutatja */
  /** v2.12c 9. pont: az állapot megmarad újratöltéskor is (localStorage, csak a teszt ágon) */
  const mainPreview = ref(DEV_TOOLS && typeof localStorage !== 'undefined' ? readPreview(localStorage) : false)
  if (DEV_TOOLS) watch(mainPreview, v => { if (typeof localStorage !== 'undefined') writePreview(localStorage, v) })
  /** v2.12b 3. pont 6.: a teszt ági fejlesztői szövegek (Fejlesztői részletek, labor, minta diktálás, demó-magyarázat) – a main ágon és a „Main-nézet előnézetében” nincsenek */
  const devView = computed(() => DEV_TOOLS && !mainPreview.value)

  function toast(msg: string, action?: { label: string; fn: () => void }) {
    toastMsg.value = msg; toastAction.value = action || null
    if (toastTimer) clearTimeout(toastTimer)
    toastTimer = setTimeout(() => { toastMsg.value = ''; toastAction.value = null }, action ? 9000 : 2800)
  }
  function open(component: Component, props: Record<string, unknown> = {}) {
    modals.value.push({ id: ++seq, component: markRaw(component), props })
  }
  function close() { modals.value.pop() }
  function closeAll() { modals.value = [] }
  function confirm(msg: string, yes = 'Igen', danger = false, no = 'Mégse') {
    return new Promise<boolean>(resolve => { confirmState.value = { msg, yes, no, danger, resolve } })
  }
  function answer(v: boolean) { const c = confirmState.value; confirmState.value = null; c?.resolve(v) }
  function choose(msg: string, choices: ChoiceBtn[], o: { title?: string; back?: string } = {}) {
    return new Promise<string | null>(resolve => { choiceState.value = { title: o.title || 'Megerősítés', msg, choices, back: o.back || 'Vissza', resolve } })
  }
  function pick(v: string | null) { const c = choiceState.value; choiceState.value = null; c?.resolve(v) }
  function setUpdate(fn: () => void) { updateFn = fn; updateAvailable.value = true }
  function applyUpdate() { updateAvailable.value = false; updateFn?.() }

  /** B-069: a toast gombja – előbb eltűnik az értesítés, majd lefut a művelet (a sablonban nem lehet helyi változó: a Vue `_ctx.`-ot írna elé) */
  function runToastAction() {
    const act = toastAction.value
    toastMsg.value = ''; toastAction.value = null
    if (toastTimer) { clearTimeout(toastTimer); toastTimer = null }
    act?.fn()
  }
  return { toastMsg, toastAction, runToastAction, modals, confirmState, choiceState, online, updateAvailable, mainPreview, devView, toast, open, close, closeAll, confirm, answer, choose, pick, setUpdate, applyUpdate }
})
