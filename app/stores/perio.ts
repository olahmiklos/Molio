// v2.12b (gyűjtő v2.12 2. pont): parodontális státusz – a felvétel munkapéldánya a Kezelés képernyőn.
// A diktált szöveg mindig teljes egészében újraértelmeződik (perioRun), a diagramon végzett kézi javítás külön rétegben marad.
import { defineStore } from 'pinia'
import { useDataStore } from './data'
import { usePatientStore } from './patient'
import { uid, today } from '~/utils/dates'
import { manualMissing, perioApplyManual, perioCompare, perioLine, perioRun, perioStats, type PerioExam, type PerioManual, type PerioState } from '~/utils/perio'
import { missingTeeth, perioOf } from '~/utils/v212b'

export const usePerioStore = defineStore('perio', () => {
  const data = useDataStore()
  const patients = usePatientStore()
  /** a felvétel aktív (a Kezelés képernyőn a parodontális mód látszik) */
  const active = ref(false)
  const patientId = ref<string | null>(null)
  const text = ref('')
  const manual = ref<PerioManual>({})

  const patient = computed(() => (patientId.value ? patients.byId(patientId.value) : undefined))
  const baseMissing = computed(() => missingTeeth(patient.value))
  const missing = computed(() => manualMissing(baseMissing.value, manual.value))
  const state = computed<PerioState>(() => perioApplyManual(perioRun(text.value, { dentition: 'permanent', missing: missing.value }), manual.value))
  const hasData = computed(() => perioStats(state.value.teeth).sites > 0)
  const history = computed(() => (patientId.value ? perioOf(data.db, patientId.value) : []))
  const previous = computed(() => history.value[history.value.length - 1] || null)
  const compare = computed(() => (previous.value ? perioCompare(previous.value.teeth, state.value.teeth) : {}))
  const line = computed(() => (hasData.value ? perioLine(state.value.teeth) : ''))

  function start(pid: string, initial = '') {
    if (patientId.value !== pid) { text.value = ''; manual.value = {} }
    patientId.value = pid; active.value = true
    if (initial.trim()) append(initial)
  }
  function append(t: string) { text.value = (text.value.trim() ? text.value.trim() + ' ' : '') + t.trim() }
  function setText(t: string) { text.value = t }
  function setPd(n: number, i: number, v: number | null) { manual.value = { ...manual.value, pd: { ...(manual.value.pd || {}), [`${n}:${i}`]: v } } }
  function toggleBop(n: number, i: number) { const cur = !!state.value.teeth[n]?.bop[i]; manual.value = { ...manual.value, bop: { ...(manual.value.bop || {}), [`${n}:${i}`]: !cur } } }
  function setMob(n: number, v: number | null) { manual.value = { ...manual.value, mob: { ...(manual.value.mob || {}), [n]: v } } }
  function toggleMissing(n: number) { const on = missing.value.includes(n); manual.value = { ...manual.value, missing: { ...(manual.value.missing || {}), [n]: !on } } }
  /** elvetés: a munkapéldány törlődik */
  function discard() { active.value = false; text.value = ''; manual.value = {}; patientId.value = null }
  /** a mód bezárása (az adat a mentésig megmarad) */
  function hide() { active.value = false }
  /** mentés a kartonra (a kezelés mentésekor, vagy önállóan) */
  function commit(o: { recordId?: string | null; doctorId?: string | null; date?: string } = {}): PerioExam | null {
    if (!patientId.value || !hasData.value) { discard(); return null }
    const e: PerioExam = { id: uid(), patientId: patientId.value, date: o.date || today(), doctorId: o.doctorId ?? null, recordId: o.recordId ?? null, missing: [...state.value.missing], teeth: JSON.parse(JSON.stringify(state.value.teeth)) }
    data.db.perio = [...(data.db.perio || []), e]
    discard()
    return e
  }
  return { active, patientId, text, manual, state, missing, hasData, history, previous, compare, line, start, append, setText, setPd, toggleBop, setMob, toggleMissing, discard, hide, commit }
})
