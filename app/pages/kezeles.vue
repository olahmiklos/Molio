<script setup lang="ts">
// Kezelési felület (spec 2.2.5): felül a páciens neve és a diktálás, középen a fogtérkép,
// alatta lenyitható csoportok. Diktálás → szabályalapú értelmezés → ellenőrzés → jóváhagyás.
import { useDataStore } from '~/stores/data'
import { useTreatmentStore } from '~/stores/treatment'
import { useVoiceStore } from '~/stores/voice'
import { useUiStore } from '~/stores/ui'
import { useAppointmentStore } from '~/stores/appointment'
import { esc, fmtFt, fmtLong, today } from '~/utils/dates'
import type { Surface } from '~/utils/types'
import { recordForAppt, typeNames } from '~/utils/logic'
import { URGENCY } from '~/utils/suggest'
import { DEMO_LABEL, DICTATION_LIMIT_S } from '~/utils/meta'
import { matchType, NO_TYPE_MSG, takeAiNotice } from '~/utils/v213'
import { AI_TIP, approvalLog } from '~/utils/v213c'
import { approvalUnits, viewBadge } from '~/utils/v214b'
import ProSummaryEdit from '~/components/sum/ProSummaryEdit.vue'
import AiNoticeModal from '~/components/modals/AiNoticeModal.vue'
import { selectTeeth } from '~/utils/teeth'
import { surfaceStr, teethStr, toothLabel, toothSuffix } from '~/utils/teeth'
import { ATT_ACCEPT, DOC_TYPES, STATUS_STYLE } from '~/utils/defaults'
import AttachmentViewer from '~/components/modals/AttachmentViewer.vue'
import ApproveResultModal from '~/components/modals/ApproveResultModal.vue'
import StatusToothModal from '~/components/modals/StatusToothModal.vue'
import ConsentModal from '~/components/modals/ConsentModal.vue'
import { useOfficeStore } from '~/stores/office'
import { fmtDate, fmtPrice } from '~/utils/dates'
import { useDictStore } from '~/stores/dict'
import type { DictResult } from '~/stores/voice'
import NoSaidModal from '~/components/modals/NoSaidModal.vue'
import MacroModal from '~/components/modals/MacroModal.vue'
import PlannedSaveModal from '~/components/modals/PlannedSaveModal.vue'
import LotAskModal from '~/components/modals/LotAskModal.vue'
import ReceiptModal from '~/components/modals/ReceiptModal.vue'
import type { LotAsk } from '~/utils/stock'
import ClosingModal from '~/components/modals/ClosingModal.vue'
import ProWaitModal from '~/components/modals/ProWaitModal.vue'
import type { ClosingPick } from '~/utils/v212'
import { spokenToothAnswer } from '~/utils/v28'
import { spokenAmbAnswer } from '~/utils/v211'
import { SERVER_FALLBACK_NOTE, SERVER_NO_TEXT_MSG } from '~/utils/v29b'
import { usePerioStore } from '~/stores/perio'
import PerioChart from '~/components/PerioChart.vue'
import { perioStats, trendCounts } from '~/utils/perio'
import { perioOn } from '~/utils/v212b'
import { classifySentence, matsOfType, recBadge, splitSentences, toothHistory } from '~/utils/v212c'
import { liveDrafts } from '~/utils/v22'
import { toothMats } from '~/utils/v217'
import { resolveForTooth } from '~/utils/v219'
import TypePicker from '~/components/TypePicker.vue'

const data = useDataStore()
const tx = useTreatmentStore()
const voice = useVoiceStore()
const ui = useUiStore()
const ap = useAppointmentStore()
const office = useOfficeStore()
const dict = useDictStore()
const pe = usePerioStore()
const db = computed(() => data.db)
const s = computed(() => tx.s)
const p = computed(() => tx.patient)
onMounted(() => { voice.detect(); dict.init() })
/** a diktálás végén (a Whisper szövegének megérkezése után) azonnal feldolgozunk: az előnézet (fogak, tételek, anyagok) azonnal kész, csak a ⚠ sorokat kell megerősíteni (spec v2.2, 4. pont; v2.3, 7. pont) */
function dictDone(r: DictResult) {
  if (s.value?.mode === 'status') return
  // v2.12b 2. pont: parodontális mód – a diktált szöveg a parodontális felvételbe kerül (a sorrend szerint magától továbblép)
  // v2.12c 11. pont: kilépés szóban („paro kész”, „vissza a kezeléshez”) vagy magától, ha egyértelmű kezelési mondat jön – az a kezelési diktálásba kerül
  if (perioMode.value) {
    if (r.netFail || r.noSpeech) { ui.toast(r.netFail ? 'A kapcsolat megszakadt – mondja újra.' : 'Nem sikerült megérteni – mondja újra.'); return }
    const rt = tx.routeTail(r.text, true)
    if (rt?.treat) { tx.finishDictation(r); open.dict = true; open.type = true }
    return
  }
  if (r.netFail) { ui.toast('A kapcsolat megszakadt – a diktálás nem készült el, mondja újra.'); return }
  if (r.noSpeech) { ui.toast(r.serverFail ? SERVER_NO_TEXT_MSG : 'Nem sikerült megérteni – kérjük, mondja újra.'); return }
  // B-039: a Whisper-hívás elbukott, a böngésző felismerése ment tovább – rövid jelzés (a hangos fogszám-válasznál is)
  const note = r.serverFail ? ` (${SERVER_FALLBACK_NOTE.replace(/\.$/, '').toLowerCase()})` : ''
  // v2.8 3. pont 6.: hangos válasz a fogszám-kérdésre – a rövid diktálás („huszonöt”, „25-ös”) a kérdésre adott válasz, nem új szöveg
  const q = tx.pendingToothQs[0]
  if (q && r.text.trim()) {
    const n = spokenToothAnswer(r.text, { items: db.value.items, types: db.value.types })
    if (n !== null) {
      const cur = s.value?.text || '', tail = r.text.trim()
      const at = cur.lastIndexOf(tail)
      if (at >= 0) tx.setText((cur.slice(0, at) + cur.slice(at + tail.length)).replace(/\s+$/, ''), 0)
      tx.answerTooth(q.key, n)
      ui.toast(`Fogszám-kérdés megválaszolva hangon: ${n}${note}`)
      return
    }
  }
  // v2.11 7. pont 2.: hangos válasz a kétértelműségi kérdésre („az első”, „harminchatos”) – a rövid diktálás a válasz, nem új szöveg
  const aq = tx.ambQuestions[0]
  if (aq && r.text.trim()) {
    const c = spokenAmbAnswer(r.text, aq)
    if (c) {
      const cur = s.value?.text || '', tail = r.text.trim(), at = cur.lastIndexOf(tail)
      if (at >= 0) tx.setText((cur.slice(0, at) + cur.slice(at + tail.length)).replace(/\s+$/, ''), 0)
      tx.answerAmb(aq.key, c)
      ui.toast(`Kérdés megválaszolva hangon: ${aq.cands.find(v => v.id === c)?.label || c}${note}`)
      return
    }
  }
  // v2.12c 11. pont: egy diktálás, három fajta tartalom – a parodontális rész (szóbeli jelzésre vagy egyértelmű mérésnél) magától a diagramra kerül
  const rt = r.text.trim() ? tx.routeTail(r.text, false) : null
  if (rt?.entered || rt?.endPerio) showPerio()
  if (rt && !rt.treat) { if (rt.ask.length) open.dict = true; return }
  tx.finishDictation(r)
  open.dict = true; open.type = true
  if (tx.toReview) { open.mats = true }
  ui.toast((tx.toReview ? `Az eredmény elkészült – ${tx.toReview} ellenőrizendő sor vár megerősítésre` : 'Az eredmény elkészült – nézd át, majd mentsd') + note)
}
onBeforeUnmount(() => voice.stop())

const SAMPLES = [
  ['Tömés két fogon', '36-os és 37-es fog, kompozit tömés. Érzéstelenítés két ampulla artikainnal. Kérek öt tampont. A tömést két rétegben építem fel, aztán még egy tampont kérek. Polírozás.'],
  ['Bővítés kezelés közben', 'A 26-os fogon meziális tömés. A rágófelszínen is tömünk, okkluzálisan bővítem. Érzéstelenítés egy ampulla lidokainnal.'],
  ['Szóbeli fogjelölés', 'Jobb alsó hatos, mezio-okkluzo-disztális tömés. Mepivakain két ampulla. Három tampont kérek.'],
  ['Gyökérkezelés', '46-os fog gyökérkezelése. Érzéstelenítés. Trepanálás után a csatornákat négy reszelővel tágítom. Húsz milliliter öblítő oldattal öblítem. Kérek három tampont. Négy guttapercha csúccsal gyökértöltés, ideiglenes tömőanyaggal zárom.'],
  ['Fogkő-eltávolítás', 'Fogkő-eltávolítás ultrahanggal mindkét fogíven. Kérek hat tampont. Polírozás, kérek négy adag polírpasztát.'],
]
const STATUS_SAMPLE = '18-as és 28-as hiányzik, 16-os korona, 36-os tömött, 46-os gyökérkezelt és koronás, 13-tól 23-ig ép, a többi ép.'
const STATUS_SAMPLE_PRIMARY = '55-ös szuvas, 64-es tömött, jobb alsó római négyes tömött, a többi ép.'

const open = reactive({ perio: true, dict: true, type: true, stc: true, sug: true, mats: true, att: false, sum: false, status: true, ster: false, consent: false, ksum: false })
/* v2.6 8. pont: az összefoglaló szerkesztése; megnyitáskor az AI megfogalmazza az eltérés-mondatokat (ha az AI-értelmezés be van kapcsolva) */
const sumEditing = ref(''), sumDraft = ref('')
// v2.10 3. pont: az eltérések mellett a szabad szövegű közlések is az AI-hoz mennek (ha be van kapcsolva); a még el nem küldött mondatoknál újra
/** v2.13 3. pont: az első AI-összefoglalónál egyszeri tájékoztató (helyben tárolva, többé nem jelenik meg) */
const aiNoticeNow = () => takeAiNotice(typeof localStorage !== 'undefined' ? localStorage : null, new Date().toISOString())
function onSumToggle(o: boolean) {
  open.ksum = o
  if (!o || !s.value) return
  const need = (tx.sumNeedsAi && s.value.sumAi?.state !== 'run') || tx.proNeedsAi
  if (need && aiNoticeNow()) ui.open(AiNoticeModal)
  if (tx.sumNeedsAi && s.value.sumAi?.state !== 'run') void tx.runSumAi()
  // v2.13 9. pont: az AI által írt szakmai összefoglaló
  if (tx.proNeedsAi) void tx.runProSum()
}
// v2.13 2. pont: az AI-mondat egységes, kis jelölése; rámutatva „AI-javaslat”
const MARK_TIP: Record<string, string> = { ai: AI_TIP, raw: 'nem feldolgozott diktálás', doubt: 'Megjegyzés-jelölt', event: 'rendkívüli esemény', corr: 'pontosítva (későbbi diktálás)' }
const MARK_LABEL: Record<string, string> = { ai: '✦ AI-javaslat', raw: 'nem feldolgozott diktálás', doubt: 'Megjegyzés-jelölt', event: '⚠ rendkívüli esemény', corr: '✦ pontosítva (későbbi diktálás)' }
/* v2.11c 1. pont: a main ágon (és a teszt ágon a „Main-nézet előnézete” kapcsolóval) egyszerű felület – kész szöveg szakaszcímekkel, jelölt mondatnál csak ✦ és ✕ */
const simpleSum = computed(() => !ui.devView)
const sumSections = computed(() => {
  const out: { section: string; lines: typeof tx.summaryLines }[] = []
  tx.summaryLines.forEach(l => { const g = out.find(x => x.section === l.section); if (g) g.lines.push(l); else out.push({ section: l.section, lines: [l] }) })
  return out
})
const sumMarked = computed(() => tx.summaryLines.filter(l => l.ai).length)
/** v2.13 2. pont: a mentéskor rögzülő jóváhagyási napló előnézete (az AI-szövegek eredetije és jelenlegi alakja) */
const pendingApproval = computed(() => {
  const x = s.value; if (!x) return []
  const ids = [...new Set([...Object.keys(x.sumAi?.lines || {}), ...Object.keys(x.sumAi?.free || {})])]
  const aiOf = (id: string) => (id.startsWith('dev:') ? x.sumAi?.lines[id] : tx.freeLines.find(l => l.id === id && l.mark === 'ai') ? x.sumAi?.free?.[id]?.text : undefined)
  return approvalLog('', [
    ...(x.pro?.ai ? [{ id: 'pro', kind: 'pro' as const, ai: x.pro.ai, final: x.pro.text?.trim() || null }] : []),
    ...ids.map(id => ({ id, kind: 'line' as const, ai: aiOf(id), final: (x.sumDel || []).includes(id) ? null : tx.summaryLines.find(l => l.id === id)?.text ?? null })),
  ]).items
})
function sumSave(id: string) { if (sumEditing.value === id) { tx.sumAct(id, 'edit', sumDraft.value); sumEditing.value = '' } }
const confTitle = (h: { drug: string; group: string; warning: string }) => `${h.drug} (${h.group}) ↔ „${h.warning}” – csak jelzés (szemléltető lista), a döntés az orvosé`
/* v2.11b 9. pont: a hiányzó adat pótlása (beírás vagy diktálás: „Fog 36, fogszín A2”) */
const reqEditing = ref(''), reqDraft = ref('')
function reqSubmit(m: { key: string; tooth: number | null; typeId: string; field: string; label: string }) { tx.fillReq(m as never, reqDraft.value); reqEditing.value = ''; reqDraft.value = '' }
function startSumEdit(l: { id: string; text: string }) { sumEditing.value = l.id; sumDraft.value = l.text }
const SumDiag = __MOLIO_DEV__ ? defineAsyncComponent(() => import('~/components/dev/DevDiag.vue')) : null
/** v2.24 1. pont: betöltött hangfelvétel (csak a teszt ágon) */
const FilePanel = __MOLIO_DEV__ ? defineAsyncComponent(() => import('~/components/dev/FilePanel.vue')) : null
const dtText = computed({ get: () => s.value?.text || '', set: v => tx.setText(v) })
const stText = computed({ get: () => s.value?.statusText || '', set: v => tx.setStatusText(v) })

/* v2.12b 2. pont: parodontális státusz – külön diktálási mód (a Beállításokban kikapcsolható) */
const perioMode = computed(() => !!(pe.active && s.value?.mode === 'treat' && p.value && pe.patientId === p.value.id && perioOn(db.value)))
const perioCmp = ref(true)
const perioSt = computed(() => perioStats(pe.state.teeth))
const perioTrend = computed(() => trendCounts(pe.compare))
/** v2.12c 11. pont: a (szóban vagy magától indult) parodontális felvétel megjelenítése – a mikrofon nem áll le */
function showPerio() { open.perio = true; nextTick(() => document.querySelector('[data-test="paro"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })) }
function askPerio(i: number, yes: boolean) { tx.answerPerioAsk(i, yes); if (yes) showPerio() }
/** 5. alpont: kis jelvény – mit rögzít a program épp (a felvétel közben az utolsó mondat fajtája; parodontális módban a következő mérés helye) */
const recKind = computed(() => {
  if (!s.value || s.value.mode !== 'treat' || perioMode.value || !(voice.recording || voice.processing)) return null
  const last = splitSentences(s.value.text).at(-1)
  // v2.15 1–2. pont: státusz-nézetben a fogszám melletti állapotszó fogállapot; a kezelési mondatnál a jelvény „Kezelés”
  return last ? classifySentence(last, { types: db.value.types, items: db.value.items, statusDict: db.value.settings.statusDict }, false, { status: s.value.view === 'status' }) : null
})
const recLabel = computed(() => (s.value?.mode !== 'treat' ? '' : recBadge(recKind.value, perioMode.value ? pe.state.cur : null)))
/** v2.14 8. pont: az aktuális nézet (kiindulás a tervezett kezelésből, a diktálás átváltja) – a jelvény felvétel nélkül is mutatja („Kezelés” is) */
const curView = computed(() => (perioMode.value ? 'perio' : s.value?.view || 'treat'))
const viewLabel = computed(() => (s.value?.mode !== 'treat' || s.value?.recordId ? '' : viewBadge(curView.value)))
function startPerio(initial = '') { if (!p.value) return; voice.stop(); pe.start(p.value.id, initial); open.perio = true; nextTick(() => document.querySelector('[data-test="paro"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })) }
function endPerio() { voice.stop(); pe.hide() }
async function discardPerio() { voice.stop(); if (!pe.hasData || await ui.confirm('Elveted a parodontális felvételt?', 'Elvetés', true)) pe.discard() }
const peText = computed({ get: () => pe.text, set: v => pe.setText(v) })
async function toggleMic() {
  if (voice.recording) { voice.stop(); return }
  if (voice.processing) return
  // v2.4 18. pont: hálózat nélkül a diktálás nem érhető el
  if (!ui.online) { ui.toast('Nincs hálózati kapcsolat – a diktálás most nem érhető el. A kezelést kézzel is rögzítheti.'); return }
  // v2.13 3. pont: az első diktálás előtt egyszeri AI-tájékoztató; az „Értem” után a diktálás indul
  if (aiNoticeNow()) { ui.open(AiNoticeModal, { onOk: () => { void toggleMic() } }); return }
  // az első diktálásnál (és időnként, amíg nincs betanítás) felajánljuk a betanítást; kihagyható
  if (s.value?.mode !== 'status' && !perioMode.value && dict.shouldOffer() && await ui.confirm('Javasoljuk a <b>diktálás betanítását</b> (kb. 2 perc): megmutatja, hol téveszt a felismerő ezen az eszközön, és személyes javításokat készít. Kihagyható, és a Beállításokban bármikor elindítható.', 'Betanítás indítása', false, 'Most kihagyom')) { navigateTo('/beallitasok?tab=train'); return }
  const ctx = { prompt: () => tx.promptText(), onDone: dictDone }
  if (perioMode.value) { open.perio = true; await voice.start({ get: () => pe.text, set: v => pe.setText(v) }, { prompt: () => 'Parodontális státusz. Tizenhat bukkális: három kettő három, vérzik.', onDone: dictDone }); return }
  if (s.value?.mode === 'status') { open.status = true; await voice.start({ get: () => s.value?.statusText || '', set: v => tx.setStatusText(v, 200) }, ctx) }
  else { open.dict = true; await voice.start({ get: () => s.value?.text || '', set: v => tx.setText(v, 200) }, ctx) }
}
function insertSample(t: string) { tx.setText((s.value?.text ? s.value.text.trim() + ' ' : '') + t, 0); open.dict = true }
function chartClick(n: number) {
  const x = s.value; if (!x) return
  if (x.mode === 'status') { ui.open(StatusToothModal, { n }); return }
  if (!x.teeth.includes(n)) tx.toggleTooth(n)
  else if (x.focusTooth !== n) tx.focus(n)
  else tx.toggleTooth(n)
}
const words = computed(() => (s.value?.text.trim() ? s.value.text.trim().split(/\s+/).length : 0))
const live = computed(() => { const t = (s.value?.mode === 'status' ? s.value.statusText : s.value?.text) || ''; return t.length > 140 ? '…' + t.slice(-140) : t })
const flags = computed(() => {
  const f: Record<string, string> = {}
  if (s.value?.mode === 'status') return tx.statusConflicts
  tx.missingSurface.forEach(n => { f[n] = 'tömésnél a felszín megadása kötelező' })
  tx.offDentition.forEach(n => { f[n] = 'nem a beállított fogazathoz tartozik' })
  return f
})
const planned = computed(() => s.value?.planned)
/** v2.8 3. pont: a fogszám-kérdés mindkét foga halványan kiemelve a fogtérképen */
const askTeeth = computed(() => [...new Set(tx.pendingToothQs.flatMap(q => [q.heard, q.alt]))])
const hl = ref<number | null>(null)
const marks = computed(() => {
  const m: Record<number, 'planned' | 'added' | 'postponed'> = {}
  tx.items.forEach(i => { if (i.tooth && i.state !== 'notdone') m[i.tooth] = i.state === 'postponed' ? 'postponed' : i.origin === 'planned' ? 'planned' : m[i.tooth] === 'planned' ? 'planned' : 'added' })
  return m
})
const tname = (id: string) => db.value.types.find(x => x.id === id)?.name || id
const addTooth = ref<number | ''>(''), addType = ref('')
/* v2.12c 7. pont 2.: a művelet gépeléssel szűrhető (datalist); a név → azonosító (pontos név, vagy egyetlen részleges egyezés) */
const addTypeQ = ref(''), fpTypeQ = ref('')
/** v2.13 8. pont (B-068): ugyanaz az illesztés, mint a diktálásnál – kódtábla neve + kulcsszavak + szinonimák + hasonlóság */
const matchQ = (q: string) => matchType(q, db.value.types, db.value.settings.synonyms)
const typeOfQ = (q: string) => matchQ(q).id
/** a mező elhagyásakor / Enter-nél: egyértelmű találatnál a hivatalos névre vált */
const settle = (q: string) => { const m = matchQ(q); return m.state === 'one' ? m.candidates[0]!.name : q }
const typeOpts = (q: string) => { const m = matchQ(q); return m.candidates.length && m.state !== 'exact' ? m.candidates : db.value.types }
const typeNote = (q: string) => (matchQ(q).state === 'none' ? NO_TYPE_MSG : '')
watch(addTypeQ, q => { addType.value = typeOfQ(q) })
/** 7. pont 3.: törlés megerősítő ablak nélkül – rövid értesítés „Visszavonás” lehetőséggel */
function delItem(key: string) { if (tx.removeItem(key)) ui.toast(`Törölve: ${tx.lastRemoved?.label || 'tétel'}`, { label: 'Visszavonás', fn: () => { tx.undoRemove() } }) }
/** 7. pont 2.: az űrlap a fókuszban lévő / kijelölt foggal nyílik */
function toggleAdd() { addOpen.value = !addOpen.value; if (addOpen.value && focus.value && !addTooth.value) addTooth.value = focus.value }
/* v2.12b 3. pont E5–E8: a ritkán használt űrlapok „+” gomb mögött; a nyilatkozat csak akkor kiemelt, ha a kezelés igényli és nincs aláírva */
const addOpen = ref(false), matOpen = ref(false), sugOpen = ref(false)
const CONSENT_TYPES = ['tomes', 'gyoker', 'huzas', 'korona', 'implant']
const consentDue = computed(() => !tx.consents.length && !!s.value?.types.some(t => CONSENT_TYPES.includes(t)))
const lotTip = (r: { id: string; qty: number; checked: boolean }) => (r.checked ? tx.lotPreview(r.id, r.qty).map(l => `LOT ${l.lot} · lejár: ${l.expiry ? fmtDate(l.expiry) : '–'}${tx.lotPreview(r.id, r.qty).length > 1 ? ` (${l.qty})` : ''}`).join('\n') : '') || (db.value.items.find(i => i.id === r.id)?.group || '')
const sugTooth = ref<number | ''>(''), sugType = ref('')
const teethList = computed(() => selectTeeth(p.value?.dentition || 'permanent'))
function addItem() {
  if (!addType.value) return
  const bound = db.value.types.find(x => x.id === addType.value)?.toothBound
  if (bound && !addTooth.value) { ui.toast('Ehhez a művelethez fogszám kell.'); return }
  tx.addItem(bound ? Number(addTooth.value) : null, resolveForTooth(db.value.types, addType.value, bound ? Number(addTooth.value) : null)); addType.value = ''; addTypeQ.value = ''
}
/* v2.19a (gyűjtő v2.19 11. pont 4.): csoportos kezelésválasztó a tétel hozzáadásához (a tétellistánál és a Fog-panelen); több tétel egyszerre,
   foghoz kötött tételnél a kiválasztott foggal (tejfognál a foghúzás „Tejfog eltávolítása”) */
const pickerAt = ref<'' | 'add' | 'fp'>('')
const pickerTooth = computed(() => (pickerAt.value === 'fp' ? focus.value : addTooth.value ? Number(addTooth.value) : focus.value) || null)
function onPick(ids: string[]) {
  const tooth = pickerTooth.value
  const miss = ids.filter(id => db.value.types.find(x => x.id === id)?.toothBound && !tooth)
  if (miss.length) { ui.toast('Ehhez a művelethez fogszám kell.'); return }
  ids.forEach(id => { const bound = db.value.types.find(x => x.id === id)?.toothBound; tx.addItem(bound ? tooth : null, resolveForTooth(db.value.types, id, bound ? tooth : null)) })
  pickerAt.value = ''; addOpen.value = false; fpOpen.value = false
}
function addSug() {
  if (!sugType.value) return
  tx.addSuggestion(sugTooth.value ? Number(sugTooth.value) : null, sugType.value); sugType.value = ''; sugTooth.value = ''
}
/* v2.12c 6. pont (a): Fog-panel – a fókuszban lévő fog mai tételei, „+ Hozzáad”, anyagok, előzmény (a store-függvényeket hívja: addItem / removeItem / setItemState) */
const fpOpen = ref(false), fpType = ref('')
watch(fpTypeQ, q => { fpType.value = typeOfQ(q) })
const fpItems = computed(() => (focus.value ? tx.items.filter(i => i.tooth === focus.value) : []))
const fpToggle = (i: { key: string; state: string; origin: string }) => tx.setItemState(i.key, i.state === 'done' ? (i.origin === 'planned' ? 'planned' : 'postponed') : 'done')
function fpAddItem() {
  if (!focus.value || !fpType.value) return
  fpType.value = resolveForTooth(db.value.types, fpType.value, focus.value) // v2.19a: tejfognál „Tejfog eltávolítása”
  tx.addItem(focus.value, fpType.value); fpType.value = ''; fpTypeQ.value = ''; fpOpen.value = false
}
/** B-087: a fog tételkártyájának 📦 sora – a ténylegesen levonásra kerülő mennyiséggel (v217.ts: toothMats) */
const fpMats = computed(() => toothMats(db.value.types, db.value.items, tx.items, fpItems.value, tx.rows, tx.matShade))
const fpHist = computed(() => (focus.value && p.value ? toothHistory(db.value.records, p.value.id, focus.value, s.value?.date) : []))
/** 6. pont (b): a tétel sorára mutatva a hozzá tartozó anyagsorok kiemelődnek (és fordítva) */
const hlKey = ref<string | null>(null), hlMat = ref<string | null>(null)
const hlMats = computed(() => { const i = tx.items.find(x => x.key === hlKey.value); return new Set(i ? matsOfType(db.value.types, i.typeId) : hlMat.value ? [hlMat.value] : []) })
const hlTypes = computed(() => new Set(hlMat.value ? db.value.types.filter(t => t.mats.some(m => m.item === hlMat.value)).map(t => t.id) : []))
/** 8. pont: a Mai páciensek listában a megkezdett (piszkozatos) kezelés „Folytatás” jelöléssel */
const hasDraft = (a: { id: string; patientId: string }) => liveDrafts(db.value).some(d => d.patientId === a.patientId && d.appointmentId === a.id)
const ORIGIN = { planned: ['b-blue', 'tervezett'], added: ['b-yellow', 'kezelés közben hozzáadva'], manual: ['b-gray', 'rögzített'] } as const
const dueIn = computed(() => (d: string | null) => (d ? fmtDate(d) : 'nincs határidő'))
const slotOf = (g: Parameters<typeof tx.sugSlot>[0]) => tx.sugSlot(g)
const focus = computed(() => s.value?.focusTooth ?? null)
const typeSum = computed(() => (s.value?.types.length ? typeNames(db.value, s.value.types) : 'nincs kiválasztva'))
const matSum = computed(() => { const n = tx.rows.filter(r => r.checked && r.qty > 0).length; return `${n} anyag${tx.toReview ? `, ${tx.toReview} ellenőrizendő` : ''}` })
const present = computed(() => new Set(tx.rows.map(r => r.id)))
const groups = computed(() => [...new Set(db.value.items.map(i => i.group))])

// csatolmányok
const attType = ref('rtg_pa')
const attNote = ref('')
const drag = ref(false)
async function upload(files: FileList | File[] | null) {
  if (!files || !files.length) return
  const r = await tx.upload(files, attType.value, attNote.value.trim())
  attNote.value = ''
  ui.toast(r.memOnly ? 'Feltöltve, de ez a böngésző csak bezárásig őrzi meg a fájlt' : `${r.count} fájl feltöltve`)
}
async function removeAtt(id: string) {
  const a = db.value.attachments.find(x => x.id === id); if (!a) return
  if (!(await ui.confirm(`Törlöd ezt a csatolmányt: <b>${esc(a.name)}</b>?`, 'Törlés', true))) return
  db.value.attachments = db.value.attachments.filter(x => x.id !== id)
}

async function cancel() {
  voice.stop()
  if (tx.hasUnsaved && !(await ui.confirm('A kezelés még nincs mentve. A diktált szöveg <b>piszkozatként 7 napig megmarad</b> (a készlet nem változik), a csatolmányok és az aláírt nyilatkozatok viszont elvesznek. Kilépsz?', 'Kilépés', true))) return
  const pid = s.value?.patientId
  if (pe.patientId === pid) pe.discard()
  tx.cancel()
  if (pid) navigateTo(`/paciensek/${pid}`)
}
// v2.7d (6. pont): a tervezett tételek kártyái, a mentéskori összesítő kérdés
const planCards = computed(() => tx.items.filter(i => i.origin === 'planned'))
const otherItems = computed(() => tx.items.filter(i => i.origin !== 'planned'))
const PSTATE: Record<string, [string, string]> = { planned: ['b-blue', 'tervezett – megerősítésre vár'], done: ['b-green', '✓ elvégezve'], notdone: ['b-gray', 'nem történt meg'], postponed: ['b-gray', 'elhalasztva'] }
function swapPlanTooth(from: number, to: string) { if (to && Number(to) !== from) tx.swapTooth(from, Number(to)) }
/** v2.12 1. pont: a Mentés a záró összesítőt nyitja meg (az ellenőrzések után); a „Lezárás” futtatja a bepipált lépéseket.
 * A lezárt kezelés utólagos szerkesztése a korábbi módon, összesítő nélkül mentődik. */
async function approve(choice?: 'done' | 'notdone') {
  if (voice.fileOn) { ui.toast('A betöltött felvétel feldolgozása még tart.'); return }
  voice.stop()
  if (s.value && !s.value.recordId) {
    const pre = tx.precheck(choice)
    if (pre) { handlePre(pre, choice); return }
    // v2.18 (B-090): ha az összefoglaló még készül, vagy a 3 mp-es késleltetés még nem telt le, vagy nem a mostani adatokhoz készült:
    // azonnal indul, és a Mentés megvárja (felugró ablak, magától továbblép; túl hosszú várakozásnál hibaág – az AI-bekezdés üres)
    if (tx.proPending || tx.proNeedsAi) {
      let closed = false, done = false
      ui.open(ProWaitModal, { onClose: () => { if (!done) closed = true } })
      await tx.flushPro()
      done = true
      if (closed) return
      ui.close()
    }
    const c = tx.closing()
    // v2.13 9. pont: ha a szakmai összefoglaló még nem készült el, most indul (a záró összesítőben látszik és szerkeszthető; AI nélkül a tételes kerül a kartonba)
    if (c && tx.proNeedsAi) void tx.runProSum()
    if (c) tx.setInfoEdit(undefined)
    if (c) { ui.open(ClosingModal, { rows: c.rows, preview: c.preview, previewFor: c.previewFor, onClose: (pick: ClosingPick) => finish(choice, pick) }); return }
  }
  finish(choice)
}
/** v2.24 3. pont 7.: csak lejárt tétel van – „Igen, ezt” / „Nem, új tétel” (bevételezés; a kezelés nyitva marad) */
function askLot(q: LotAsk, go: () => void) {
  ui.open(LotAskModal, { q, onYes: () => { tx.confirmExpired(q.item); go() }, onNew: () => ui.open(ReceiptModal, { itemId: q.item }) })
}
function handlePre(res: NonNullable<ReturnType<typeof tx.precheck>>, choice?: 'done' | 'notdone') {
  if ('error' in res) {
    ui.toast(res.error!)
    if ('scroll' in res && res.scroll) { open.dict = true; nextTick(() => document.querySelector(`[data-test="${res.scroll}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })) }
    return
  }
  if ('lotAsk' in res) { askLot(res.lotAsk, () => approve(choice)); return }
  ui.open(PlannedSaveModal, { q: res.ask, onPick: (c: 'done' | 'one' | 'notdone') => { if (c === 'one') { open.type = true; nextTick(() => document.querySelector('[data-test="terv-kartyak"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })) } else approve(c) } })
}
function finish(choice?: 'done' | 'notdone', pick?: ClosingPick) {
  const res = tx.approve(choice, pick)
  if (!res) return
  if ('error' in res) {
    ui.toast(res.error!)
    // v2.8 3. pont: a megválaszolatlan fogszám-kérdéshez görget
    if ('scroll' in res && res.scroll) { open.dict = true; nextTick(() => document.querySelector(`[data-test="${res.scroll}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })) }
    return
  }
  if ('lotAsk' in res) { askLot(res.lotAsk!, () => approve(choice)); return }
  if ('ask' in res) { ui.open(PlannedSaveModal, { q: res.ask, onPick: (c: 'done' | 'one' | 'notdone') => { if (c === 'one') { open.type = true; nextTick(() => document.querySelector('[data-test="terv-kartyak"]')?.scrollIntoView({ behavior: 'smooth', block: 'start' })) } else approve(c) } }); return }
  ui.toast((res.stockSkipped ? 'Kezelés lezárva' : 'Kezelés lezárva, anyagok levonva') + (res.statusChanged ? `, ${res.statusChanged} fogállapot rögzítve` : '') + (res.suggested ? `, ${res.suggested} javaslat a teendők között` : '') + (res.booked ? `, ${res.booked} időpont lefoglalva` : '') + (res.kept ? `, ${res.kept} meglévő időpont megtartva` : '') + (res.infoQueued ? ', a tájékoztató az orvos jóváhagyására vár a Teendők között' : '') + (res.infoSent?.length ? `, tájékoztató elküldve (${res.infoSent.join(', ')}; demó: szimulált)` : '') + (res.stockSkipped ? ', készletlevonás kihagyva (a kartonon jelölve)' : ''))
  // v2.4 15. pont: frissítési javaslat / rövidítés ajánlása (halvány, egy koppintással elfogadható)
  const mn = res.macroNotes?.[0]
  if (mn) setTimeout(() => ui.toast(mn.text, mn.kind === 'recommend'
    ? { label: 'Rövidítést készítek', fn: () => ui.open(MacroModal, { preset: mn.data }) }
    : mn.kind === 'pkg' ? { label: 'Frissítem', fn: () => { if (tx.acceptPkg(mn.data as { typeId: string; item: string; qty: number })) ui.toast('A kezelési csomag alapértéke frissítve') } }
    : { label: 'Frissítem', fn: () => { const d = mn.data as { macroId: string; item: string; qty: number }; const m = dict.s.macros.find(x => x.id === d.macroId); const l = m?.lines.find(x => x.kind === 'mat' && x.id === d.item); if (m && l) { l.qty = d.qty; m.mods = {}; ui.toast('A rövidítés alapértéke frissítve') } } }), 3000)
  if (res.warns.length || Object.keys(res.statusOffer).length || res.hasInfo) ui.open(ApproveResultModal, { warns: res.warns, statusOffer: res.statusOffer, patientId: res.patientId, recordId: res.recordId, hasInfo: res.hasInfo })
  navigateTo(`/paciensek/${res.patientId}`)
}
function startStatus() { voice.stop(); tx.setMode('status'); open.status = true }
function approveStatus() { voice.stop(); if (tx.approveStatus()) ui.toast('Fogazati státusz mentve'); else ui.toast('Nincs felismert fogállapot') }
function discardStatus() { voice.stop(); tx.discardStatus() }

// nincs aktív kezelés: a mai időpontok
const todays = computed(() => db.value.appointments.filter(a => a.date === today() && !recordForAppt(db.value, a.id) && a.status !== 'noshow').sort((a, b) => a.start.localeCompare(b.start)))
const pname = (pid: string) => db.value.patients.find(x => x.id === pid)?.name || ''
function startAppt(id: string) { tx.startFromAppointment(id) }
const restQuiet = computed(() => tx.statusChanges.filter(c => c.rest && !c.warn))
/** v2.18 (B-088): a kimondott, a korábbival egyező fogállapot is rögzül – „(változatlan)” jelöléssel */
const sameSt = (c: { from: string[]; to: string[] }) => !!c.from.length && [...c.from].sort().join() === [...c.to].sort().join()
const stLabel = (st: string[]) => st.map(x => STATUS_STYLE[x]?.label || x).join(', ')
</script>

<template>
  <div v-if="!s || !p">
    <div class="pagehead"><h1>Kezelés</h1></div>
    <!-- v2.12c 8. pont: tömör, középre igazított „Mai páciensek” kártya; az egész sor kattintható -->
    <div class="card today-card" data-test="mai-paciensek">
      <h2>Mai páciensek <InfoTip>A kezelést a naptárban egy időpontra kattintva, vagy a páciens kartonjáról az „Új kezelés” gombbal is indíthatod.</InfoTip></h2>
      <template v-if="todays.length">
        <div v-for="a in todays" :key="a.id" class="today-row" role="button" tabindex="0" data-test="mai-sor" @click="startAppt(a.id)" @keydown.enter="startAppt(a.id)">
          <span class="t-time">{{ a.start }}</span><span class="t-name">{{ pname(a.patientId) }}</span><span class="t-type">{{ typeNames(db, a.typeIds) }}</span>
          <button class="btn go sm" type="button" title="Kezelés indítása" data-test="inditas" @click.stop="startAppt(a.id)">{{ hasDraft(a) ? 'Folytatás' : 'Indítás' }}</button>
        </div>
      </template>
      <div v-else class="small muted" style="text-align:center;margin:10px 0" data-test="nincs-mai">Ma nincs időpont.</div>
      <div class="row" style="margin-top:12px;justify-content:center"><NuxtLink to="/" class="btn">Naptár</NuxtLink><NuxtLink to="/paciensek" class="btn">Páciensek</NuxtLink></div>
    </div>
  </div>

  <div v-else>
    <!-- fejléc: páciens -->
    <div class="tx-head" :style="s.mode === 'status' ? 'border-top-color:var(--purple)' : ''">
      <div>
        <div class="small muted" style="font-weight:700;letter-spacing:.08em;text-transform:uppercase">{{ s.mode === 'status' ? 'Fogazati státusz felvétele' : s.recordId ? 'Kezelés szerkesztése' : 'Kezelés' }} · {{ fmtLong(s.date) }}, {{ s.time }}</div>
        <h1>{{ p.name }}</h1>
      </div>
      <HealthWarning :text="p.healthWarning" />
      <div class="spacer" />
      <select v-model="s.doctorId" class="inp auto" aria-label="Orvos"><option v-for="d in db.doctors" :key="d.id" :value="d.id">{{ d.name }}</option></select>
      <!-- v2.12c 11. pont 6.: kisebb, másodlagos gombok a kézi rögzítéshez – a diktáláshoz nem kell őket megnyomni -->
      <button v-if="s.mode === 'treat'" class="btn sm ghost" data-test="statusz-gomb" title="Kézi státuszrögzítés – diktáláshoz nem kell megnyomni (a program a diktálásból felismeri)" @click="startStatus">🦷 Státuszfelvétel</button>
      <button v-if="s.mode === 'treat' && perioOn(db) && !perioMode" class="btn sm ghost" data-test="paro-gomb" title="Parodontális státusz – tasakmélység, vérzés, mozgathatóság (diktálással vagy kézzel)" @click="startPerio()">Paro-státusz</button>
    </div>
    <!-- v2.4 8. pont: a legfelső (rögzített) sáv – „Mai feladat” rövid összefoglaló a diktálás gomb mellett -->
    <div class="task-bar th-mai">
      <div class="tb-row" style="align-items:flex-start">
        <TaskBar v-if="s.mode === 'treat' && !s.recordId" />
        <div v-else class="small muted" style="flex:1">{{ s.mode === 'status' ? 'Fogazati státusz' : 'Lezárt kezelés szerkesztése' }}</div>
        <span v-if="recLabel" class="badge b-purple rec-badge" data-test="rogzites-jelveny">{{ recLabel }}</span>
        <span v-else-if="viewLabel" class="badge b-purple rec-badge" data-test="nezet-jelveny" title="Mit rögzít a program éppen – a tervezett kezelésből indul, a diktálás mondatonként átváltja (gombnyomás nélkül)">{{ viewLabel }}</span>
        <button class="mic" :class="{ rec: voice.recording, status: s.mode === 'status' && !voice.recording }" :disabled="!voice.supported || voice.processing || voice.fileOn || !ui.online" :title="!ui.online ? 'Nincs hálózati kapcsolat – a diktálás most nem érhető el' : ''" data-test="diktalas-gomb" @click="toggleMic">
          <AppIcon :name="voice.recording ? 'stop' : 'mic'" :size="18" />{{ voice.recording ? `Leállítás (${voice.remaining} s)` : voice.processing ? 'Feldolgozás…' : s.mode === 'status' ? 'Státusz diktálása' : perioMode ? 'Paro diktálás' : 'Diktálás' }}
        </button>
      </div>
    </div>
    <!-- v2.12b 3. pont E2: a demó-magyarázó bekezdés csak a teszt ágon (a Main-nézet előnézetében sem) -->
    <div v-if="ui.devView" class="ai-note">
      <b>{{ DEMO_LABEL }} (teszt):</b> a diktálást a <b>Whisper</b> hangfelismerő alakítja szöveggé a Cloudflare szerverén (rövid mondatos szakszó-szöveggel); a böngésző felismerője a háttérben fut – ha a Whisper szövege értelmetlen vagy nem érhető el, magától erre vált. A mezőket szabályok töltik ki, az AI-értelmezés alapból bekapcsolt.
      Egy felvétel legfeljebb {{ DICTATION_LIMIT_S }} másodperc lehet. A hang nem tárolódik; az élő előnézethez a böngésző szolgáltatója (Apple / Google) is kaphatja. Csak kitalált adatot diktálj.
      <span v-if="!voice.supported"><br><b>Ez a böngésző nem támogatja a diktálást</b> – gépeld be a szöveget (Chrome, Edge vagy Safari ajánlott).</span>
    </div>
    <div v-else-if="!voice.supported" class="small muted" style="margin:4px 2px 0" data-test="bemutato-jelzes">Ez a böngésző nem támogatja a diktálást – a szöveg begépelhető.</div>
    <div v-if="tx.restored && s?.text" class="small" style="margin:4px 2px 0" title="Mentetlen diktálási piszkozat visszaállítva (7 napig őrizzük, a készletet nem érinti). Mentés után a piszkozat törlődik.">↺ Piszkozat visszaállítva</div>
    <DictBar />
    <component :is="FilePanel" v-if="FilePanel && ui.devView && s.mode === 'treat'" :on-done="dictDone" />
    <!-- v2.24 4. pont 5.: a tervezett kezelés anyagából csak lejárt tétel van -->
    <div v-for="q in tx.startExpired" :key="q.item" class="warn small row" style="margin:6px 0" data-test="indulas-lejart"><span>Csak lejárt tétel van: <b>{{ q.name }}</b></span><div class="spacer" /><button class="btn sm" type="button" @click="ui.open(ReceiptModal, { itemId: q.item })">Bevételezés</button></div>
    <!-- v2.12c 11. pont 2.: kétértelmű mondat – lehet parodontális mérés: egy koppintásos megerősítés -->
    <div v-for="(q, i) in (s.mode === 'treat' ? s.perioAsk || [] : [])" :key="i + q" class="hint row paro-ask" data-test="paro-kerdes">
      <span>Paro? „{{ q }}”</span><div class="spacer" />
      <button class="btn sm pri" type="button" data-test="paro-kerdes-igen" @click="askPerio(i, true)">Paro</button>
      <button class="btn sm" type="button" data-test="paro-kerdes-nem" @click="askPerio(i, false)">Kezelés</button>
    </div>
    <!-- v2.15 3. pont (B-078): a fog nélkül tervezett tétel – több diktált fognál egy koppintásos kérdés, melyik a tervezett -->
    <div v-for="q in (s.mode === 'treat' ? tx.planAsks : [])" :key="q.key" class="hint row paro-ask" data-test="terv-fog-kerdes">
      <span>{{ q.text }}</span><div class="spacer" />
      <button v-for="(n, k) in q.cands" :key="n" class="btn sm" :class="{ pri: k === 0 }" type="button" data-test="terv-fog-valasz" @click="tx.answerPlanAsk(q.key, n)">{{ k === 0 ? `Igen (${n})` : `Nem, a ${n}-${toothSuffix(n)}` }}</button>
      <button class="btn sm ghost" type="button" data-test="terv-fog-egyik-sem" @click="tx.answerPlanAsk(q.key, 0)">Egyik sem</button>
    </div>
    <!-- B-083: a fogszám nélküli fogszín több fogszínt igénylő tételnél – egy koppintásos kérdés, melyik foghoz -->
    <div v-for="q in (s.mode === 'treat' ? tx.shadeAsks : [])" :key="q.key" class="hint row paro-ask" data-test="fogszin-kerdes">
      <span>{{ q.shade }} fogszín – melyik foghoz?</span><div class="spacer" />
      <button v-for="(n, k) in q.cands" :key="n" class="btn sm" :class="{ pri: k === q.cands.length - 1 }" type="button" data-test="fogszin-valasz" @click="tx.answerShadeAsk(q.key, n)">{{ n }}</button>
      <button class="btn sm ghost" type="button" data-test="fogszin-egyik-sem" @click="tx.answerShadeAsk(q.key, 0)">Egyik sem</button>
    </div>
    <!-- v2.11c 12. pont 2.: gyógyszer – egészségügyi figyelmeztetés ütközés: piros jelzés (nem blokkol, nem kerül a páciensnek küldött változatba) -->
    <div v-for="h in (s.mode === 'treat' ? tx.conflicts : [])" :key="h.key" class="conf-red" data-test="utkozes">
      <b>⚠ Lehetséges ütközés:</b> {{ h.drug }} <span class="small">({{ h.group }})</span> ↔ egészségügyi figyelmeztetés: <b>„{{ h.warning }}”</b>
      <span class="small conf-note">– csak jelzés{{ ui.devView ? ' (demó: szemléltető lista)' : '' }}, a döntés az orvosé; a mentést nem akadályozza.</span>
    </div>

    <!-- v2.12b 2. pont: parodontális státusz (külön diktálási mód; kézzel a diagramon is) -->
    <details v-if="perioMode" class="grp th-paro" :class="{ flag: pe.state.warns.length }" :open="open.perio" data-test="paro" @toggle="open.perio = ($event.target as HTMLDetailsElement).open">
      <summary><span class="gi" style="background:#8b4fe0">🦷</span><span class="gt">Parodontális státusz</span>
        <span class="gs">{{ perioSt.measured }} fog<template v-if="perioSt.deep.length"> · ≥4 mm: {{ perioSt.deep.length }}</template><template v-if="perioSt.bopSites"> · <span style="color:#e8344e">●</span> {{ perioSt.bopSites }}</template><template v-if="pe.state.cur"> · ▸ {{ pe.state.cur.tooth }}</template></span>
        <span v-if="pe.state.warns.length" class="flagdot">{{ pe.state.warns.length }}</span>
        <span class="sum-info" title="Diktálás: „tizenhat bukkális: három kettő három, vérzik” vagy „tizenhat: három kettő három, négy három három”. Utána csak a számokat kell mondani – a program kvadránsonként, előbb a bukkális, majd a lingvális oldalon magától továbblép; a hiányzó fog kimarad. Javítás: „vissza”, „tizenhat újra”. Mozgathatóság: „mozgathatóság kettő”. Kézzel: a diagram cellájába írva." @click.stop.prevent>ⓘ</span><span class="chev">▾</span></summary>
      <div class="gb">
        <div v-if="pe.state.cur" class="small" style="margin-bottom:6px" data-test="paro-kovetkezo">▸ <b>{{ pe.state.cur.tooth }}</b> {{ pe.state.cur.side ? 'lingvális' : 'bukkális' }}</div>
        <PerioChart :teeth="pe.state.teeth" :missing="pe.missing" :cur="pe.state.cur" :compare="perioCmp && pe.previous ? pe.compare : undefined" editable
          @pd="(n, i, v) => pe.setPd(n, i, v)" @bop="(n, i) => pe.toggleBop(n, i)" @mob="n => pe.setMob(n, ((pe.state.teeth[n]?.mob ?? 0) + 1) % 4)" @miss="n => pe.toggleMissing(n)" />
        <div v-for="w in pe.state.warns" :key="w" class="warn" style="margin:6px 0 0" data-test="paro-jelzes">⚠ {{ w }}</div>
        <textarea v-model="peText" class="dt" style="min-height:56px;margin-top:8px" placeholder="tizenhat bukkális: három kettő három, vérzik…" data-test="paro-szoveg" />
        <div class="row" style="margin-top:8px">
          <label v-if="pe.previous" class="switch" :class="{ on: perioCmp }" :title="`Összevetés: ${fmtDate(pe.previous.date)}`" data-test="paro-osszevetes" @click.prevent="perioCmp = !perioCmp"><i />{{ fmtDate(pe.previous.date) }}<span v-if="perioCmp" class="small" style="margin-left:6px"><span style="color:#1f7a3c">▲ {{ perioTrend.better }}</span> <span style="color:#a1241a">▼ {{ perioTrend.worse }}</span></span></label>
          <div class="spacer" />
          <button class="btn sm ghost" type="button" title="Elvetés" @click="discardPerio">🗑</button>
          <button class="btn sm pri" type="button" data-test="paro-kesz" @click="endPerio">Kész</button>
        </div>
      </div>
    </details>
    <div v-else-if="pe.hasData && pe.patientId === p.id && s.mode === 'treat'" class="row small" style="margin:6px 0" data-test="paro-felveve">
      <span class="badge b-purple" :title="pe.line">🦷 Paro ✓</span><button class="btn sm ghost" type="button" @click="startPerio()">✎</button>
    </div>

    <!-- fogtérkép (státuszfelvétel) -->
    <div v-if="s.mode === 'status'" class="tx-chart">
      <ChartPanel :patient-id="p.id" :sess-key="s.key" :selected="[]" :focus="null" :hl="hl" @hover="hl = $event" :draft="Object.keys(tx.statusDraft).length ? tx.statusDraft : null" :flags="flags" clickable @tooth="chartClick" />
    </div>

    <!-- státuszfelvétel -->
    <details v-if="s.mode === 'status'" class="grp" :class="{ flag: Object.keys(tx.statusConflicts).length || tx.statusParsed.unparsed.length }" :open="open.status" @toggle="open.status = ($event.target as HTMLDetailsElement).open">
      <summary><span class="gi" style="background:var(--purple)">🦷</span><span class="gt">Fogazati státusz diktálással</span><span class="gs">{{ Object.keys(tx.statusDraft).length }} fog felismerve</span><span class="chev">▾</span></summary>
      <div class="gb">
        <InfoTip>Mondd fogról fogra az állapotot: „16-os hiányzik, 26-os korona, 36-os tömött, 13-tól 23-ig ép, a többi ép”. Ebben az üzemmódban a kimondott állapot nem jelöl ki kezelést, és anyagot sem von le. A felismert státusz vázlat: a fogra kattintva javítható, és csak jóváhagyás után mentődik.</InfoTip>
        <div class="row" style="margin-bottom:8px">
          <button v-if="ui.devView" class="btn sm" @click="tx.setStatusText((s.statusText ? s.statusText.trim() + ' ' : '') + (p.dentition === 'primary' ? STATUS_SAMPLE_PRIMARY : STATUS_SAMPLE), 0)">Minta beszúrása</button>
          <InfoTip>Állapotok: {{ db.settings.statusDict.map(d => d.name).join(', ') }} (a szótár a Beállításokban bővíthető)</InfoTip>
        </div>
        <textarea v-model="stText" class="dt" placeholder="Pl.: 18-as és 28-as hiányzik, 16-os korona, a többi ép." />
        <div v-if="tx.statusParsed.unparsed.length" class="warn" style="margin-top:8px">Nem értelmezett rész (a jegyzetben marad): {{ tx.statusParsed.unparsed.join(' · ') }}</div>
        <div v-for="(m, n) in tx.statusConflicts" :key="n" class="warn">⚠ {{ m }}</div>
        <div v-if="Object.keys(tx.statusDraft).length" class="small" style="margin-top:8px;line-height:1.7">
          <b>Vázlat:</b>
          <span v-for="(st, n) in tx.statusDraft" :key="n" style="margin-right:10px">{{ n }}: {{ stLabel(st) }}</span>
        </div>
        <div class="row" style="margin-top:12px">
          <button class="btn" @click="discardStatus">Vissza a kezeléshez</button>
          <div class="spacer" />
          <button class="btn pri" :disabled="!Object.keys(tx.statusDraft).length" @click="approveStatus"><AppIcon name="check" :size="16" />Státusz jóváhagyása</button>
        </div>
      </div>
    </details>

    <template v-if="s.mode === 'treat'">
      <!-- diktálás és jegyzet; v2.4 13. pont: az ellenőrzés a kártya része, a „Nem ezt mondtam” gomb a fejléc jobb oldalán -->
      <details class="grp th-dikt" :class="{ flag: tx.pendingFlags.length }" :open="open.dict" @toggle="open.dict = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:var(--pink)"><AppIcon name="mic" :size="18" /></span><span class="gt">Diktálás és jegyzet</span><span class="gs">{{ words ? `${words} szó` : 'még üres' }}{{ s.teeth.length ? ` · fogak: ${s.teeth.join(', ')}` : '' }}</span><span v-if="tx.pendingFlags.length" class="flagdot">{{ tx.pendingFlags.length }}</span>
          <button class="btn sm" style="margin-left:auto" type="button" data-test="nem-ezt" :disabled="!s.text.trim()" @click.stop.prevent="ui.open(NoSaidModal)">Nem ezt mondtam</button><span class="chev">▾</span></summary>
        <div class="gb">
          <div class="row" style="margin-bottom:8px">
            <span v-if="voice.message" class="small muted">{{ voice.message }}</span>
            <div class="spacer" />
            <button v-if="!s.recordId && (tx.items.length || tx.rows.length)" class="btn sm" type="button" data-test="mentes-roviditeskent" @click="ui.open(MacroModal, { fromResult: true })">Mentés rövidítésként</button>
            <select v-if="ui.devView" class="inp auto" @change="insertSample(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = ''">
              <option value="">Minta diktálás beszúrása…</option>
              <option v-for="[l, t] in SAMPLES" :key="l" :value="t">{{ l }}</option>
            </select>
          </div>
          <textarea v-model="dtText" class="dt" placeholder="Pl.: 36-os fog, meziális és rágófelszíni kompozit tömés. Érzéstelenítés két ampullával, kérek öt tampont…" />
          <div v-if="tx.pipe.contentRemoved.length" class="small muted" style="margin-top:6px" title="Nem rendeléshez kapcsolódó szakasz. Ha valami kimaradt, a „Nem ezt mondtam” gombbal vagy kézzel pótolhatod." data-test="kiszurve">{{ tx.pipe.contentRemoved.length }} szakasz kiszűrve</div>
          <div v-if="tx.parsed.orphanSurfaces.length && !s.teeth.length" class="warn" style="margin-top:8px">Felszín hangzott el ({{ tx.parsed.orphanSurfaces.join(', ') }}), de fog nem – jelöld ki a fogat.</div>
          <DictReview />
        </div>
      </details>

      <!-- kezelési tételek: fogtérkép (v2.4 14. pont: a diktálás kártyája alatt) -->
      <!-- v2.14 8. pont: státusz-nézet (a tervezett státuszfelvételből vagy a diktálásból) – a fogtérképen a diktált fogállapot vázlata -->
      <div v-if="s.mode === 'treat' && !s.recordId && curView === 'status'" class="hint small" data-test="statusz-nezet">🦷 <b>Státusz-nézet:</b> mondd fogról fogra az állapotot (pl. „18-as hiányzik, 16-os korona, a többi ép”). Kezelési mondatra a nézet magától átvált – gombot nem kell nyomni.</div>
      <div class="tx-chart">
        <ChartPanel :patient-id="p.id" :sess-key="s.key" :selected="s.teeth" :focus="focus"
          :current="tx.surfaces" :marks="marks" :hl="hl" @hover="hl = $event" :draft="tx.statusSketch" :flags="flags" :ask="askTeeth" clickable @tooth="chartClick" />
        <template v-if="true">
          <div v-if="s.teeth.length || planned?.teeth.length || tx.extendedTeeth.length" class="row" style="margin-top:12px">
            <b class="small" style="text-transform:uppercase;letter-spacing:.1em;color:var(--slate)">Fogak:</b>
            <span v-for="n in s.teeth" :key="n" class="tchip" style="cursor:pointer;font-size:12.5px;padding:4px 9px" :style="focus === n ? 'box-shadow:0 0 0 2px #fff,0 0 0 4px var(--pink)' : ''" @click="tx.focus(n)">
              {{ surfaceStr(n, tx.surfaces[n]) }} <span style="opacity:.8" title="Levétel" @click.stop="tx.toggleTooth(n)">×</span>
            </span>
            <template v-if="planned?.teeth.length"><span class="small muted">· tervezett:</span><span v-for="t in planned.teeth" :key="'p' + t" class="tchip plan">{{ teethStr([t], planned.surfaces) }}</span></template>
            <span v-if="tx.extendedTeeth.length" class="badge b-yellow" title="kezelés közben bővítve">＋ {{ tx.extendedTeeth.map(n => surfaceStr(n, tx.surfaces[n])).join(', ') }}</span>
          </div>
          <!-- v2.12c 6. pont (a): „Fog-panel” – balra a kisebb felszín-négyzet, jobbra a kijelölt fog mai tételei (a store-függvényeket hívja), alatta anyagok és előzmény -->
          <div v-if="focus && s.teeth.includes(focus)" class="fogpanel" data-test="fog-panel">
            <SurfacePicker compact :n="focus" :value="tx.surfaces[focus] || []" :planned="planned?.surfaces[focus] as Surface[] | undefined" @toggle="tx.toggleSurface(focus!, $event)" />
            <div>
              <div v-for="i in fpItems" :key="i.key" class="fp-row" data-test="fog-tetel" :style="i.state === 'postponed' ? 'opacity:.6' : ''">
                <span class="fp-name">{{ tname(i.typeId) }}<span v-if="tx.itemShade[i.key]" class="small muted" data-test="fog-fogszin"> · {{ tx.itemShade[i.key] }} fogszín</span></span>
                <span class="small muted">{{ surfaceStr(i.tooth!, i.surfaces).replace(String(i.tooth), '').trim() || '–' }}</span>
                <span class="fp-fee small">{{ i.state === 'done' ? fmtFt(i.fee) : '–' }}</span>
                <button class="fp-ok" :class="{ done: i.state === 'done' }" type="button" :title="i.state === 'done' ? 'Elvégezve – koppints a visszavonáshoz' : 'Elvégezve'" data-test="fog-kesz" @click="fpToggle(i)">✓</button>
                <button class="btn sm ghost del" type="button" title="Tétel törlése" data-test="fog-torol" @click="delItem(i.key)">🗑</button>
              </div>
              <div v-if="!fpItems.length" class="small muted" style="padding:6px 0">Ehhez a foghoz még nincs tétel.</div>
              <div class="add-row">
                <template v-if="fpOpen">
                  <input v-model="fpTypeQ" class="inp auto" list="muvelet-lista-fp" placeholder="művelet…" data-test="fog-muvelet" @change="fpTypeQ = settle(fpTypeQ)" @keydown.enter="fpTypeQ = settle(fpTypeQ)">
                  <span v-if="typeNote(fpTypeQ)" class="small muted" data-test="fog-muvelet-jelzes">{{ typeNote(fpTypeQ) }}</span>
                  <button class="btn sm pick-btn" type="button" title="Csoportos kezelésválasztó" data-test="fog-valaszto" @click="pickerAt = 'fp'"><AppIcon name="list" :size="15" /></button>
                  <datalist id="muvelet-lista-fp"><option v-for="t in typeOpts(fpTypeQ)" :key="t.id" :value="t.name" /></datalist>
                  <button class="btn sm pri" type="button" :disabled="!fpType" data-test="fog-hozzaadas" @click="fpAddItem">Hozzáadás</button>
                </template>
                <AddButton class="add-end" data-test="fog-hozzaad" @click="fpOpen = !fpOpen" />
              </div>
              <div v-if="fpMats.length" class="fp-sub" data-test="fog-anyagok">📦 <span v-for="m in fpMats" :key="m.id" class="fp-mat" :class="{ diff: tx.rowAsk.has(m.id) }" style="margin-right:10px">{{ m.name }}<template v-if="m.qty !== null"> {{ m.qty }} {{ m.unit }}</template></span></div>
              <div v-if="fpHist.length" class="fp-sub muted" data-test="fog-elozmeny" :title="fpHist.map(h => fmtDate(h.date) + ': ' + h.typeIds.map(tname).join(', ')).join('\n')">Legutóbb: {{ fpHist[0]!.typeIds.map(tname).join(', ') || 'kezelés' }} · {{ fmtDate(fpHist[0]!.date) }}</div>
            </div>
          </div>
          <div v-for="(msg, n) in flags" :key="n" class="warn" style="margin:8px 0 0">{{ toothLabel(Number(n)) }}: {{ msg }}</div>
        </template>
      </div>

      <!-- oldal és fogszám ellentmondása (4. pont) -->
      <div v-for="c in tx.sideConflicts" :key="c.key" class="warn" style="margin:8px 0;display:flex;gap:10px;flex-wrap:wrap;align-items:center">
        <span>⚠ „{{ c.said }}” – a(z) {{ toothLabel(c.n) }} {{ c.expected }} található. Melyik fogra gondolt?</span>
        <button class="btn sm" @click="tx.confirmConflict(c.key)">Maradjon: {{ toothLabel(c.n) }}</button>
      </div>

      <!-- v2.12c 6. pont (b): Kezelési tételek és Felhasznált anyagok két oszlopban (széles képernyőn); keskenyen egymás alatt -->
      <div class="tx-cols" data-test="tetel-anyag-oszlopok">
      <details class="grp th-tetel" :class="{ flag: !tx.items.length }" :open="open.type" @toggle="open.type = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:var(--blue)"><AppIcon name="clipboard" :size="18" /></span><span class="gt">Kezelési tételek</span><span class="gs">{{ tx.items.length ? `${tx.items.length} tétel` : 'nincs kiválasztva' }} · {{ fmtFt(tx.fee) }}</span><span class="chev">▾</span></summary>
        <div class="gb">
          <!-- v2.8 4. pont: a felső művelet-gombsor kikerült (nem volt hatása); a tétel diktálással vagy a „Tétel hozzáadása kezelés közben” sorral kerül be, a kezelés típusa az időpontból / a tervezett tételekből jön -->
          <div v-if="planCards.length" class="plan-cards" data-test="terv-kartyak">
            <div v-for="i in planCards" :key="i.key" class="plan-card" :class="['pc-' + i.state, { mhl: hlTypes.has(i.typeId) }]" data-test="terv-kartya" @mouseenter="hlKey = i.key" @mouseleave="hlKey = null">
              <div class="pc-head">
                <b>{{ i.tooth ? surfaceStr(i.tooth, i.surfaces) : '–' }}</b>
                <span>{{ tname(i.typeId) }}<template v-if="tx.itemShade[i.key]"> · {{ tx.itemShade[i.key] }} fogszín</template></span>
                <span class="badge" :class="PSTATE[i.state]?.[0]">{{ PSTATE[i.state]?.[1] }}</span>
                <span class="pc-fee">{{ i.state === 'done' ? fmtFt(i.fee) : fmtFt(i.fee) + ' (terv)' }}</span>
              </div>
              <div v-if="i.note" class="small muted">{{ i.note }}</div>
              <div class="pc-acts">
                <button v-if="i.state !== 'done'" class="btn go pc-btn" type="button" data-test="elvegezve" @click="tx.setItemState(i.key, 'done')">✓ Elvégezve</button>
                <button v-if="i.state !== 'notdone'" class="btn pc-btn" type="button" data-test="nem-tortent-meg" @click="tx.setNotDone(i.key, '')">Nem történt meg</button>
                <button v-if="i.state !== 'planned'" class="btn ghost pc-btn" type="button" @click="tx.setItemState(i.key, 'planned')">Visszavonás</button>
                <select v-if="i.tooth" class="inp auto" :value="i.tooth" title="Fog módosítása" @change="swapPlanTooth(i.tooth!, ($event.target as HTMLSelectElement).value)"><option v-for="n in teethList" :key="n" :value="n">{{ n }}</option></select>
                <button v-if="i.tooth" class="btn sm ghost" type="button" title="Felszín szerkesztése a fogtérképen" @click="tx.focus(i.tooth!)">Felszín</button>
                <button v-if="i.state !== 'done'" class="btn sm ghost" type="button" title="Halasztás" @click="tx.setItemState(i.key, 'postponed')">Elhalasztva</button>
                <!-- v2.12c 7. pont 3.: törlés a tervből is (téves tervezés); ha csak most nem történik meg: „Nem történt meg” / „Elhalasztva” -->
                <button class="btn sm ghost del" type="button" title="Törlés (a tervből is)" data-test="terv-torol" @click="delItem(i.key)">🗑</button>
              </div>
            </div>
          </div>
          <div v-if="otherItems.length" class="scroll-x" style="margin-top:10px">
            <table class="t ss">
              <thead><tr><th>Fog</th><th>Művelet</th><th class="hide-m">Eredet</th><th>Állapot</th><th class="r">Díj</th><th /></tr></thead>
              <tbody>
                <tr v-for="i in otherItems" :key="i.key" :class="{ off: i.state === 'postponed', mhl: hlTypes.has(i.typeId) }" :style="hl && hl === i.tooth ? 'background:#fff1f6' : ''" @mouseenter="hl = i.tooth; hlKey = i.key" @mouseleave="hl = null; hlKey = null">
                  <td><b>{{ i.tooth ? surfaceStr(i.tooth, i.surfaces) : '–' }}</b></td>
                  <td>{{ tname(i.typeId) }}<template v-if="tx.itemShade[i.key]"> · {{ tx.itemShade[i.key] }} fogszín</template><div v-if="i.note" class="small muted">{{ i.note }}</div></td>
                  <td class="hide-m"><span class="badge" :class="ORIGIN[i.origin][0]">{{ ORIGIN[i.origin][1] }}</span><span v-if="tx.macroOf(i.tooth, i.typeId)" class="badge b-gray" style="margin-left:4px">rövidítésből: {{ tx.macroOf(i.tooth, i.typeId) }}</span></td>
                  <td><select class="inp auto" :value="i.state" @change="tx.setItemState(i.key, ($event.target as HTMLSelectElement).value as 'done' | 'postponed')"><option value="done">elvégezve</option><option value="postponed">elhalasztva</option></select></td>
                  <td class="r">{{ i.state === 'done' ? fmtFt(i.fee) : '–' }}</td>
                  <td><button class="btn sm ghost del" type="button" title="Tétel törlése" data-test="tetel-torol" @click="delItem(i.key)">🗑</button></td>
                </tr>
              </tbody>
              <tfoot v-if="tx.items.length"><tr><td colspan="4"><b>Összesen</b></td><td class="r"><b>{{ fmtFt(tx.itemTotal) }}</b></td><td /></tr></tfoot>
            </table>
          </div>
          <!-- v2.19b (gyűjtő v2.19 3. pont 7.): a tagadott művelet / anyag áthúzva, „nem történt” jelzéssel – a mentett tételek közé nem kerül, anyag nem vonódik le -->
          <div v-if="tx.negatedView.length" class="neg-list" data-test="nem-tortent">
            <div v-for="n in tx.negatedView" :key="n.key" class="small neg-row" data-test="nem-tortent-sor"><s>{{ n.label }}</s> <span class="badge b-gray">nem történt</span><span class="muted"> · {{ n.kind === 'anyag' ? 'anyag, nem vonódik le' : 'tétel, nem kerül be' }}</span></div>
          </div>
          <!-- v2.12b 3. pont E5: a „Tétel hozzáadása” űrlap egy „+” gomb mögött; a javaslat felvétele is innen (üresen a javaslatok szakasza rejtett) -->
          <div class="add-row">
            <template v-if="addOpen">
              <select v-model="addTooth" class="inp auto" data-test="tetel-fog" @change="addTooth && tx.focus(Number(addTooth))"><option value="">fog…</option><option v-for="n in teethList" :key="n" :value="n">{{ n }}</option></select>
              <input v-model="addTypeQ" class="inp auto" list="muvelet-lista" placeholder="művelet…" data-test="tetel-muvelet" @change="addTypeQ = settle(addTypeQ)" @keydown.enter="addTypeQ = settle(addTypeQ)">
              <span v-if="typeNote(addTypeQ)" class="small muted" data-test="tetel-muvelet-jelzes">{{ typeNote(addTypeQ) }}</span>
              <button class="btn sm pick-btn" type="button" title="Csoportos kezelésválasztó" data-test="tetel-valaszto" @click="pickerAt = 'add'"><AppIcon name="list" :size="15" />Lista</button>
              <button class="btn sm pri" type="button" :disabled="!addType" data-test="tetel-hozzaadas" @click="addItem">Hozzáadás</button>
              <button class="btn sm ghost" type="button" :disabled="!addType" title="Javasolt kezelésként (az asszisztens kapja meg)" @click="addTooth && (sugTooth = addTooth); sugType = addType; addSug(); addType = ''; addTypeQ = ''">Javaslat</button>
            </template>
            <!-- v2.12c 7. pont 1.: jól látható „+ Hozzáad” a tétellista sorának végén (a felszín a fogtérképen / a felszín-négyzeten) -->
            <AddButton class="add-end" title="Tétel hozzáadása kezelés közben" data-test="tetel-plusz" @click="toggleAdd" />
            <datalist id="muvelet-lista"><option v-for="t in typeOpts(addTypeQ)" :key="t.id" :value="t.name" /></datalist>
          </div>
        </div>
      </details>

      <!-- felhasznált anyagok (v2.4 14. pont: közvetlenül a kezelési tételek alatt) -->
      <details class="grp th-anyag" :class="{ flag: tx.toReview }" :open="open.mats" @toggle="open.mats = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:var(--teal)"><AppIcon name="box" :size="18" /></span><span class="gt">Felhasznált anyagok</span><span class="gs">{{ matSum }}</span><span v-if="tx.toReview" class="flagdot">{{ tx.toReview }}</span><span class="chev">▾</span></summary>
        <div class="gb">
          <div v-if="tx.pkgSug.length" class="hint row" style="gap:8px" data-test="csomag-javaslat">
            <span title="A csomagból nem hangzott el – csak javaslat, hozzáadás nélkül nem vonódik le.">Nem hangzott el: <b>{{ tx.pkgSug.map(r => db.items.find(i => i.id === r.id)?.name.split(' (')[0]).join(', ') }}</b></span>
            <button v-if="tx.pkgSug.length > 1" class="btn sm" type="button" data-test="mind-hozzaadasa" @click="tx.addAllPkg()">Mind hozzáadása</button>
          </div>
          <div class="scroll-x">
            <table class="t ss">
              <thead><tr><th style="width:30px" /><th>Anyag</th><th>Mennyiség</th><th /></tr></thead>
              <tbody>
                <tr v-for="r in tx.rows" :key="r.id" :class="[tx.rowAsk.has(r.id) ? 'st-diff' : '', { off: !r.checked, 'mat-hl': hlMats.has(r.id) }]" @mouseenter="hlMat = r.id" @mouseleave="hlMat = null">
                  <td><input type="checkbox" :checked="r.checked" @change="tx.setChecked(r.id, ($event.target as HTMLInputElement).checked)"></td>
                  <!-- v2.12b 3. pont E6: soronként csak anyag + mennyiség; LOT és lejárat rámutatásra (a lejárt LOT kiemelve) -->
                  <td><b :title="lotTip(r)">{{ db.items.find(i => i.id === r.id)?.name }}</b> <span v-if="db.items.find(i => i.id === r.id)?.incomplete" class="badge b-yellow" title="Készletlevonás csak az adatok pótlása után">adatai hiányosak</span>
                    <div v-for="l in (r.checked ? [...tx.lotPreview(r.id, r.qty).filter(x => x.expired), ...(tx.lotAsks.find(q => q.item === r.id)?.lots || [])] : [])" :key="l.lot" class="small" style="color:var(--red);font-weight:700">LOT {{ l.lot }} – LEJÁRT!</div></td>
                  <td class="nowrap"><input class="q" type="number" min="0" step="1" :value="r.qty" @change="tx.setQty(r.id, Number(($event.target as HTMLInputElement).value))"> {{ db.items.find(i => i.id === r.id)?.unit }}
                    <button v-if="r.manual" class="reset" :title="`Vissza a javasolt értékre (${r.auto})`" @click="tx.resetQty(r.id)">↺</button>
                    <button v-if="tx.aiSoft[r.id] !== undefined" class="ai-soft" type="button" :title="`AI szerint: ${tx.aiSoft[r.id]} ${db.items.find(i => i.id === r.id)?.unit} – koppints az átvételhez`" data-test="ai-halvany" @click="tx.takeAiSoft(r.id)">AI: {{ tx.aiSoft[r.id] }}</button></td>
                  <td>
                    <template v-if="r.rmWarn">
                      <span class="badge b-yellow" title="A törölt tétel csomagjában volt – a diktált / átírt mennyiség nem változott, ellenőrizd" data-test="torles-jelzes">⚠</span>
                      <button class="btn sm" style="margin-left:4px" @click="tx.confirmRow(r.id)">Megerősítem</button>
                    </template>
                    <template v-else-if="tx.rowAsk.has(r.id)">
                      <span class="badge b-yellow" title="Bizonytalan név vagy szokatlan mennyiség">⚠</span>
                      <button class="btn sm" style="margin-left:4px" @click="tx.confirmRow(r.id)">Megerősítem</button>
                    </template>
                    <template v-else-if="r.sug">
                      <button class="btn sm" type="button" title="A kezelési csomagban szerepel, de nem hangzott el" data-test="hozzaadom" @click="tx.addPkg(r.id)">Hozzáadom</button>
                      <button v-if="tx.pkgOfferMute(r.id)" class="btn sm ghost" style="margin-left:4px" type="button" title="Ezt a javaslatot már 5-ször elvetetted ennél a kezelésnél – ne javasolja többé" @click="tx.mutePkg(r.id)">✕</button>
                    </template>
                  </td>
                </tr>
                <tr v-if="!tx.rows.length"><td colspan="4" class="muted">–</td></tr>
              </tbody>
            </table>
          </div>
          <div class="add-row">
            <InfoTip>Sárga ⚠ = bizonytalan név vagy szokatlan mennyiség. Az anyag nevére mutatva: LOT és lejárat. Jóváhagyáskor a tételek levonódnak a raktárból.</InfoTip>
            <select v-if="matOpen" class="inp auto" @change="($event.target as HTMLSelectElement).value && tx.addMaterial(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = ''">
              <option value="">Anyag a raktárlistából…</option>
              <optgroup v-for="g in groups" :key="g" :label="g"><option v-for="i in db.items.filter(x => x.group === g && !present.has(x.id))" :key="i.id" :value="i.id">{{ i.name }} ({{ i.unit }})</option></optgroup>
            </select>
            <AddButton class="add-end" label="Anyag" title="Anyag hozzáadása" data-test="anyag-plusz" @click="matOpen = !matOpen" />
          </div>
        </div>
      </details>

      </div>

      <!-- fogállapot-változás a diktálásból -->
      <details v-if="tx.statusChanges.length" class="grp flag" :open="open.stc" @toggle="open.stc = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:var(--purple)">🦷</span><span class="gt">Diktált fogállapot-változás</span><span class="gs">{{ tx.statusChanges.length }} fog · vázlat</span><span class="chev">▾</span></summary>
        <div class="gb">
          <InfoTip>A diktálásban kimondott állapot a jóváhagyáskor a fogtérképre és a státusz előzményeibe is bekerül (a kezelés napjával). Itt még javíthatod vagy elvetheted.</InfoTip>
          <!-- v2.12c 11. pont 3.: „a többi ép” egy sorban (vázlat); az ellentmondó korábbi státuszú fog külön, ⚠ jellel -->
          <div v-if="restQuiet.length" class="row" style="padding:6px 0;border-bottom:1px solid #eef1f3" data-test="statusz-tobbi">
            <b style="width:60px">többi</b><span class="muted">{{ restQuiet.length }} fog</span><span>→</span><b>{{ stLabel(restQuiet[0]!.to) }}</b>
            <div class="spacer" />
            <button class="btn sm" type="button" @click="tx.dropRest()">Elvet</button>
          </div>
          <div v-for="c in tx.statusChanges.filter(v => !v.rest || v.warn)" :key="c.tooth" class="row" style="padding:6px 0;border-bottom:1px solid #eef1f3" :data-test="c.warn ? 'statusz-ellentmondas' : undefined">
            <b style="width:60px">{{ c.tooth }}<span v-if="c.warn" class="badge b-yellow" style="margin-left:4px" title="A korábbi státusz ellentmond – ellenőrizd">⚠</span></b>
            <template v-if="sameSt(c)"><b>{{ stLabel(c.to) }}</b><span class="muted" data-test="statusz-valtozatlan">(változatlan)</span></template>
            <template v-else><span class="muted">{{ c.from.length ? stLabel(c.from) : 'nincs adat' }}</span><span>→</span><b>{{ stLabel(c.to) }}</b></template>
            <div class="spacer" />
            <select class="inp auto" :value="c.to[0]" @change="tx.setStatusChange(c.tooth, [($event.target as HTMLSelectElement).value])"><option v-for="d in db.settings.statusDict" :key="d.id" :value="d.id">{{ d.name }}</option></select>
            <button class="btn sm" @click="tx.setStatusChange(c.tooth, null)">Elvet</button>
          </div>
        </div>
      </details>

      <!-- javasolt további kezelések -->
      <!-- v2.12b 3. pont E7: üresen rejtett; a magyarázat ⓘ, az űrlap „+” mögött -->
      <details v-if="tx.suggestList.length" class="grp" :open="open.sug" @toggle="open.sug = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:var(--orange)"><AppIcon name="clipboard" :size="18" /></span><span class="gt">Javasolt további kezelések</span><span class="gs">{{ tx.suggestList.length }}</span>
          <span class="sum-info" title="A „szükséges”, „javasolt”, „kell” jelzésű diktált kezelés nem számít elvégzettnek: javaslatként a Teendők listára kerül, és az asszisztens időpontot egyeztet rá." @click.stop.prevent>ⓘ</span><span class="chev">▾</span></summary>
        <div class="gb">
          <div v-for="g in tx.suggestList" :key="g.key" class="row" style="padding:6px 0;border-bottom:1px solid #eef1f3">
            <b style="width:60px">{{ g.tooth ?? '–' }}</b><span style="min-width:120px">{{ tname(g.typeId) }}<span v-if="tx.isNextStep(g)" class="badge b-blue" style="margin-left:6px" data-test="kovetkezo-teendo">következő teendő</span></span>
            <select class="inp auto" :value="g.urgency" @change="tx.setSuggestion(g.key, { urgency: ($event.target as HTMLSelectElement).value as 'urgent' | 'recommended' | 'later' })"><option v-for="(u, k) in URGENCY" :key="k" :value="k">{{ u.label }}</option></select>
            <input type="date" class="inp auto" :value="g.due || ''" :title="dueIn(g.due)" @change="tx.setSuggestion(g.key, { due: ($event.target as HTMLInputElement).value || null })">
            <input class="inp" style="flex:1;min-width:140px" placeholder="Megjegyzés" :value="g.note" @change="tx.setSuggestion(g.key, { note: ($event.target as HTMLInputElement).value })">
            <button class="btn sm" @click="tx.removeSuggestion(g.key)">×</button>
            <!-- v2.11 2. pont (c): időpont-javaslat a megadott időtávra – a program nem foglal, a foglalás a Teendők között kattintásra történik -->
            <div v-if="tx.isNextStep(g) && (g.book || slotOf(g))" class="small muted" style="width:100%;padding-left:60px" data-test="idopont-javaslat"><template v-if="g.book">Időpont: {{ fmtDate(g.book.date) }} {{ g.book.time }} – elfogadva (az összefoglalóban), mentéskor lefoglalódik.</template><template v-else>Időpont-javaslat: {{ fmtDate(slotOf(g)!.date) }} {{ slotOf(g)!.time }} – az összefoglalóban elfogadható, vagy mentés után a Teendők között egy kattintással foglalható.</template></div>
          </div>
          <div class="add-row">
            <template v-if="sugOpen">
              <select v-model="sugTooth" class="inp auto"><option value="">fog…</option><option v-for="n in teethList" :key="n" :value="n">{{ n }}</option></select>
              <select v-model="sugType" class="inp auto"><option value="">javasolt művelet…</option><option v-for="t in db.types" :key="t.id" :value="t.id">{{ t.name }}</option></select>
              <button class="btn sm pri" @click="addSug">Felvétel</button>
            </template>
            <AddButton class="add-end" label="Javaslat" title="Javaslat felvétele" data-test="javaslat-plusz" @click="sugOpen = !sugOpen" />
          </div>
        </div>
      </details>

      <!-- v2.12b 3. pont E8: sterilizált csomag, nyilatkozat, csatolmányok – rendben / üres állapotban egy ikonsor; csak a teendőt igénylő kiemelve -->
      <div class="row ic-row" data-test="ikonsor">
        <button class="ic-chip" :class="{ warn: !s.sterBatch || !office.bdToday, on: open.ster }" type="button" :title="(s.sterBatch ? 'Sterilizált műszercsomag: ' + s.sterBatch : 'Sterilizált műszercsomag: nincs kiválasztva') + (office.bdToday ? '' : ' · ma még nincs Bowie–Dick-teszt')" data-test="ikon-ster" @click="open.ster = !open.ster">♨ Sterilizált műszercsomag <span class="ic-st">{{ s.sterBatch && office.bdToday ? '✓' : '⚠' }}</span></button>
        <button class="ic-chip" :class="{ warn: consentDue, on: open.consent }" type="button" :title="tx.consents.length ? `Beleegyező nyilatkozat: ${tx.consents.length} aláírva` : consentDue ? 'Beleegyező nyilatkozat: aláíratásra vár' : 'Beleegyező nyilatkozat'" data-test="ikon-nyilatkozat" @click="open.consent = !open.consent">✍ Nyilatkozat <span v-if="tx.consents.length || consentDue" class="ic-st">{{ tx.consents.length ? '✓' : '⚠' }}</span></button>
        <button class="ic-chip" :class="{ on: open.att }" type="button" :title="`Csatolmányok: ${tx.attachments.length} db`" data-test="ikon-csatolmany" @click="open.att = !open.att">📎 Csatolmány <span v-if="tx.attachments.length" class="ic-st">{{ tx.attachments.length }}</span></button>
      </div>

      <!-- műszercsomag (sterilizálás) -->
      <details v-if="open.ster" class="grp" :class="{ flag: !s.sterBatch }" :open="open.ster" @toggle="open.ster = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:#64748b">♨</span><span class="gt">Sterilizált műszercsomag</span><span class="gs">{{ s.sterBatch ? 'tétel: ' + s.sterBatch : 'nincs kiválasztva' }}</span><span class="chev">▾</span></summary>
        <div class="gb">
          <div v-if="!office.bdToday" class="warn" style="margin-top:0">Ma még nincs rögzítve Bowie–Dick-teszt a sterilizációs naplóban. <NuxtLink to="/sterilizalas">Napló megnyitása</NuxtLink></div>
          <div class="row">
            <select v-model="s.sterBatch" class="inp auto" style="min-width:280px">
              <option :value="null">– nincs megadva –</option>
              <option v-for="c in office.batches" :key="c.id" :value="c.batch">{{ c.batch }} · {{ fmtDate(c.date) }} {{ c.time }} · {{ c.program.split('·')[0] }}</option>
            </select>
            <InfoTip>A kezeléshez használt műszercsomag sterilizálási tétele kerül a kartonba; sikertelen ciklusnál így visszakereshető, kiknél használták.</InfoTip>
          </div>
        </div>
      </details>

      <!-- beleegyező nyilatkozat -->
      <details v-if="open.consent" class="grp" :open="open.consent" @toggle="open.consent = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:var(--gold)">✍</span><span class="gt">Beleegyező nyilatkozat</span><span class="gs">{{ tx.consents.length ? `${tx.consents.length} aláírva` : 'nincs aláírva' }}</span><span class="chev">▾</span></summary>
        <div class="gb">
          <div v-for="c in tx.consents" :key="c.id" class="row small" style="padding:6px 0;border-bottom:1px solid #eef1f3">
            <span class="badge b-green">✓ aláírva</span><b>{{ c.title }}</b><span class="muted">{{ new Date(c.signedAt).toLocaleString('hu-HU') }}</span>
            <div class="spacer" /><button class="btn sm" @click="ui.open(AttachmentViewer, { id: c.attachmentId })">PDF megnyitása</button>
          </div>
          <div class="row" style="margin-top:8px">
            <button class="btn pri" :disabled="!s.types.length" @click="ui.open(ConsentModal, { patientId: p.id, sessKey: s.key, recordId: s.recordId, typeIds: [...s.types], teeth: [...s.teeth], doctorId: s.doctorId })">✍ Nyilatkozat aláíratása tableten</button>
            <InfoTip>{{ s.types.length ? 'A szöveget a program a kiválasztott kezelésből és fogakból készíti elő.' : 'Előbb válaszd ki vagy diktáld a kezelést.' }}</InfoTip>
          </div>
        </div>
      </details>

      <!-- csatolmányok -->
      <details v-if="open.att" class="grp" :open="open.att" @toggle="open.att = ($event.target as HTMLDetailsElement).open">
        <summary><span class="gi" style="background:var(--orange)"><AppIcon name="image" :size="18" /></span><span class="gt">Csatolmányok</span><span class="gs">{{ tx.attachments.length ? `${tx.attachments.length} db` : 'nincs' }}</span><span class="chev">▾</span></summary>
        <div class="gb">
          <div class="att-up" :class="{ drag }" @dragover.prevent="drag = true" @dragleave="drag = false" @drop.prevent="drag = false; upload($event.dataTransfer?.files || null)">
            <div class="row">
              <div><label class="f">Dokumentum típusa</label><select v-model="attType" class="inp auto"><option v-for="[k, n] in DOC_TYPES" :key="k" :value="k">{{ n }}</option></select></div>
              <div style="flex:1;min-width:200px"><label class="f">Megjegyzés</label><input v-model="attNote" class="inp" placeholder="pl. 46-os fog, kezelés előtt"></div>
              <div><label class="f">&nbsp;</label><label class="btn pri">⬆ Fájl feltöltése<input type="file" multiple style="display:none" :accept="ATT_ACCEPT" @change="upload(($event.target as HTMLInputElement).files); ($event.target as HTMLInputElement).value = ''"></label></div>
            </div>
            <InfoTip>Vagy húzd ide a fájlokat. Kép (JPG, PNG), PDF, 3D modell (STL, PLY, OBJ), DICOM és ZIP. Demó: a fájl csak ebben a böngészőben tárolódik. A röntgenkép (periapikális, szárnyas, OPG) a fogtérkép helyére váltható.</InfoTip>
          </div>
          <div class="att-list">
            <AttachmentCard v-for="a in tx.attachments" :key="a.id" :a="a" removable @open="ui.open(AttachmentViewer, { id: a.id })" @remove="removeAtt(a.id)" />
          </div>
        </div>
      </details>

      <!-- v2.6 8. pont: kötött szerkezetű kezelési összefoglaló (tervezet) -->
      <details v-if="tx.summaryLines.length" class="grp th-osszef" :class="{ flag: tx.summaryLines.some(l => l.ai) }" :open="open.ksum" @toggle="onSumToggle(($event.target as HTMLDetailsElement).open)" data-test="kezelesi-osszefoglalo">
        <summary><span class="gi" style="background:var(--blue)"><AppIcon name="sparkle" :size="18" /></span><span class="gt">Kezelési összefoglaló{{ simpleSum ? '' : ' (tervezet)' }}</span><span class="gs">{{ simpleSum ? (sumMarked ? `${sumMarked} ✦` : 'kész') : tx.summaryLines.some(l => l.ai) ? '✦ AI-javaslat – ellenőrizd' : 'a jóváhagyott tételekből' }}</span>
          <span v-if="simpleSum" class="sum-info" title="A ✦ jelű mondat AI-javaslat vagy nem feldolgozott diktálás. Kattints a mondatra az átíráshoz; a ✕ töröl (néhány másodpercig visszavonható). Mentéskor a megmaradt mondatok elfogadottak." @click.stop.prevent>ⓘ</span><span class="chev">▾</span></summary>
        <div class="gb">
          <!-- v2.13 9. pont: az AI által írt szakmai összefoglaló felül (folyó szöveg); alatta a tételes rész változatlanul, ellenőrzésre -->
          <ProSummaryEdit />
          <!-- v2.11c 1. pont: egyszerű felület (main ág / Main-nézet előnézete) -->
          <div v-if="simpleSum" class="sum-doc" data-test="osszefoglalo-egyszeru">
            <div v-for="g in sumSections" :key="g.section" class="sum-blk">
              <div class="sum-h">{{ g.section }}</div>
              <div v-for="l in g.lines" :key="l.id" class="sum-p" :class="{ cand: l.ai, conf: tx.lineConf(l.text).length }" :data-test="l.id.startsWith('free:') ? 'osszefoglalo-szabad' : 'osszefoglalo-mondat'">
                <template v-if="sumEditing === l.id">
                  <textarea v-model="sumDraft" class="inp sum-ed" rows="2" data-test="osszefoglalo-szerkeszt" @keydown.enter.prevent="sumSave(l.id)" @blur="sumSave(l.id)" />
                </template>
                <template v-else>
                  <span v-if="l.ai" class="sum-star" :title="MARK_TIP[l.mark || 'ai']" data-test="osszefoglalo-csillag">✦</span>
                  <span class="sum-t" title="Kattints az átíráshoz" @click="startSumEdit(l)">{{ l.text }}</span>
                  <span v-for="h in tx.lineConf(l.text)" :key="h.key" class="badge b-red" :title="confTitle(h)" data-test="utkozes-mondat">⚠ {{ h.drug }}</span>
                  <button v-if="l.ai" class="sum-x" type="button" title="Törlés (visszavonható)" data-test="osszefoglalo-torol" @click="tx.sumAct(l.id, 'del')">✕</button>
                </template>
              </div>
            </div>
          </div>
          <template v-else>
          <div class="small muted" style="margin-bottom:6px">A tényrész (fog, felszín, kezelés, anyag, lelet, javaslat) a jóváhagyott tételekből készül, sablonmondatokkal. A jelölt sorok: „✦ AI-javaslat” (eltérés vagy szabad közlés AI-megfogalmazása), „nem feldolgozott diktálás” (szó szerint, AI nélkül), „Megjegyzés-jelölt” (nem biztos, hogy a rendeléshez tartozik). Egyenként elfogadni nem kell: a mentéskor a nem törölt jelölt sorok elfogadottnak számítanak, a jelölés eltűnik. Átíráshoz kattints a mondatra; a ✕ azonnal töröl (néhány másodpercig visszavonható).</div>
          <div v-for="l in tx.summaryLines" :key="l.id" class="sum-line" :class="{ ai: l.ai }" :data-test="l.id.startsWith('free:') ? 'osszefoglalo-szabad' : undefined">
            <span class="small muted sum-sec">{{ l.section }}</span>
            <template v-if="sumEditing === l.id">
              <input v-model="sumDraft" class="inp" style="flex:1" @keydown.enter="tx.sumAct(l.id, 'edit', sumDraft); sumEditing = ''">
              <button class="btn sm" type="button" @click="tx.sumAct(l.id, 'edit', sumDraft); sumEditing = ''">Kész</button>
            </template>
            <template v-else>
              <span style="flex:1;cursor:text" title="Kattints az átíráshoz" @click="startSumEdit(l)"><span v-if="l.ai" class="badge" :class="l.mark === 'raw' ? 'b-gray' : l.mark === 'doubt' ? 'b-purple' : l.mark === 'event' ? 'b-red' : 'b-yellow'" data-test="osszefoglalo-jeloles">{{ MARK_LABEL[l.mark || 'ai'] }}</span> {{ l.text }} <span v-for="h in tx.lineConf(l.text)" :key="h.key" class="badge b-red" :title="confTitle(h)" data-test="utkozes-mondat">⚠ ütközés: {{ h.drug }}</span></span>
              <button v-if="l.ai" class="btn sm" type="button" data-test="osszefoglalo-elfogad" @click="tx.sumAct(l.id, 'ok')">Elfogad</button>
              <button class="btn sm ghost" type="button" @click="startSumEdit(l)">Átír</button>
              <button class="btn sm ghost" type="button" title="Töröl (megerősítés nélkül, visszavonható)" data-test="osszefoglalo-torol" @click="tx.sumAct(l.id, 'del')">✕ Töröl</button>
            </template>
          </div>
          </template>
          <!-- v2.11c 10. pont 3.: a következő teendő időpont-javaslata innen is elfogadható (mentéskor lefoglalódik) -->
          <div v-for="v in tx.nextSlots" :key="v.g.key" class="sum-line small" style="gap:6px" data-test="osszefoglalo-idopont">
            <span>Időpont-javaslat ({{ tname(v.g.typeId) }}{{ v.g.tooth ? ', ' + v.g.tooth : '' }}): <b>{{ fmtDate(v.slot.date) }} {{ v.slot.time }}</b></span>
            <template v-if="v.g.book"><span class="badge b-green">✓ elfogadva – mentéskor lefoglalódik</span><button class="btn sm ghost" type="button" @click="tx.acceptSlot(v.g.key, false)">Visszavon</button></template>
            <button v-else class="btn sm" type="button" data-test="idopont-elfogad" @click="tx.acceptSlot(v.g.key)">Elfogadom</button>
          </div>
          <!-- v2.11b 9. pont 3–4.: egyetlen sor az összefoglaló alján; kattintásra / diktálásra pótolható, „nem releváns” egy koppintással; a mentést nem akadályozza -->
          <div v-if="tx.reqLine" class="sum-line small" style="flex-wrap:wrap;gap:6px" data-test="hianyzik">
            <b>Hiányzik:</b>
            <template v-for="m in tx.reqMissing" :key="m.key">
              <span v-if="reqEditing === m.key" class="row" style="gap:4px">
                <span class="muted">{{ m.tooth ? `Fog ${m.tooth}, ` : '' }}{{ m.label.replace(/ \(\d+\)$/, '') }}</span>
                <input v-model="reqDraft" class="inp auto" style="width:110px" :placeholder="m.field === 'fogszin' ? 'pl. A2' : m.field === 'munkahossz' ? 'pl. 21 mm' : ''" data-test="hianyzik-potlas" @keydown.enter="reqSubmit(m)">
                <button class="btn sm" type="button" @click="reqSubmit(m)">Kész</button>
              </span>
              <span v-else class="badge b-yellow" style="cursor:pointer" :title="`Pótlás: kattints, vagy diktáld (pl. „${m.tooth ? `a ${m.tooth}-es ` : ''}${m.label.replace(/ \(\d+\)$/, '')} …”)`" data-test="hianyzik-elem" @click="reqEditing = m.key; reqDraft = ''">{{ m.label }}
                <button class="btn sm ghost" type="button" style="padding:0 4px" title="Nem releváns – ennél a kezelésnél nem kell (ha rendszeresen elveted, a program nem kéri)" data-test="hianyzik-elvet" @click.stop="tx.dismissReq(m)">✕</button>
              </span>
            </template>
          </div>
          <div v-if="tx.sumUndo" class="row small" style="gap:8px;margin-top:6px" data-test="osszefoglalo-visszavonas">Törölve: <i>{{ tx.sumUndo.text.slice(0, 60) }}</i><button class="btn sm" type="button" @click="tx.sumUndoDel()">Visszavonás</button></div>
          <!-- v2.11c 1. pont 6.: a laikus változat a main ágon csak kiküldéskor (előnézetben) látszik; a teszt ágon marad a részletes felület -->
          <label v-if="!simpleSum" class="switch" style="margin-top:8px" :class="{ on: s.sumLayDev }" @click.prevent="tx.setSumLayDev(!s.sumLayDev)"><i />Az eltérés-mondatok a páciensnek küldött változatba is kerüljenek</label>
          <template v-if="tx.layFree.length && !simpleSum">
            <label class="switch" style="margin-top:6px" :class="{ on: s.sumLayFree }" data-test="osszefoglalo-laikus-kapcsolo" @click.prevent="tx.setSumLayFree(!s.sumLayFree)"><i />A lefolyás / megjegyzés / egyéb sor a páciensnek küldött változatba is kerüljön</label>
            <div class="small" style="margin-top:6px" data-test="osszefoglalo-laikus"><b>Páciensnek küldött változat – szabad mondatok</b> <span class="muted">(a tanács alapból bekerül; kiküldés csak orvosi jóváhagyás után)</span>
              <div v-for="l in tx.layFree" :key="l.id" class="row" style="gap:6px;padding:2px 0">
                <span :class="l.included ? '' : 'muted'">{{ l.included ? '✓' : '–' }} {{ l.text }}</span>
                <span v-if="l.flag.length && !l.forced" class="badge b-yellow">szakszó: {{ l.flag.join(', ') }} – átnézendő</span>
                <button v-if="!l.included" class="btn sm ghost" type="button" @click="tx.forceLay(l.id)">Mégis bekerüljön</button>
                <button v-else-if="l.forced" class="btn sm ghost" type="button" @click="tx.forceLay(l.id, false)">Kivesz</button>
              </div>
            </div>
          </template>
          <component :is="SumDiag" v-if="SumDiag && ui.devView" title="kezelési összefoglaló" :extra="tx.sumDiag">
            <label class="switch" style="margin:4px 0 8px" :class="{ on: ui.mainPreview }" data-test="main-nezet-elonezet" @click.prevent="ui.mainPreview = !ui.mainPreview"><i />Main-nézet előnézete (a main ági egyszerű összefoglaló)</label>
            <!-- v2.18 (B-090): az AI-összefoglaló újragenerálásának késleltetése (teszt ág, élő méréshez) -->
            <label class="row small" style="gap:6px;margin:0 0 8px" data-test="szakmai-keslelt">Újragenerálás késleltetése a tétel- / anyagmódosítás után (ms):
              <input class="inp auto" type="number" min="0" max="60000" step="500" style="width:100px" :value="tx.proDelay" @change="tx.setProDelay(Number(($event.target as HTMLInputElement).value))"></label>
          </component>
          <div v-if="s.sumAi?.state === 'run'" class="small muted">AI-megfogalmazás folyamatban…</div>
          <!-- v2.13 2. pont: lenyitható „Jóváhagyás” sor – mentéskor (a Mentés egyben jóváhagyás) rögzül, ki, mikor hagyta jóvá, mit írt át -->
          <details v-if="pendingApproval.length" class="small" style="margin-top:6px" data-test="jovahagyas-sor">
            <summary style="cursor:pointer">Jóváhagyás: mentéskor ({{ approvalUnits(pendingApproval) }})</summary>
            <div v-for="i in pendingApproval.filter(x => x.edited)" :key="i.id" class="muted" style="border-left:2px solid #e2e8f0;padding:2px 8px;margin:4px 0">AI eredeti: {{ i.ai }}<br>{{ i.final === null ? 'törölve' : 'átírva: ' + i.final }}</div>
          </details>
        </div>
      </details>

      <!-- v2.12b 3. pont E9: a Betegösszefoglaló a Kezelés képernyőről kikerült (a karton Gyors összefoglalója tartalmazza; a figyelmeztetés a fejlécben) -->
      <div class="card row txbar">
        <button class="btn" @click="cancel">Mégse</button>
        <div class="spacer" />
        <span v-if="tx.toReview" class="badge b-yellow">⚠ {{ tx.toReview }} sor megerősítésre vár</span>
        <span class="small muted" :title="'Anyagköltség átlagáron: ' + fmtPrice(tx.cost)">anyag: {{ fmtFt(tx.cost) }}</span>
        <span class="fee">{{ fmtFt(tx.fee) }}</span>
        <button class="btn go" @click="approve()"><AppIcon name="check" :size="16" />Mentés</button>
      </div>
    </template>
    <TypePicker v-if="pickerAt" :tooth="pickerTooth" @pick="onPick" @close="pickerAt = ''" />
  </div>
</template>

<style scoped>
.neg-list { margin-top: 8px; padding: 6px 8px; border: 1px dashed var(--line, #d7dde3); border-radius: 8px; }
.neg-row { margin: 2px 0; }
.neg-row s { color: var(--muted, #6b7785); }
.sum-line { display: flex; gap: 6px; align-items: center; padding: 5px 0; border-bottom: 1px solid #eef1f3; flex-wrap: wrap }
.sum-line.ai { background: #fffaf0 }
.sum-sec { width: 150px; flex: none }
/* v2.11c 1. pont: egyszerű (main ági) összefoglaló – kész szöveg szakaszcímekkel */
.sum-doc { line-height: 1.55 }
.sum-blk + .sum-blk { margin-top: 8px }
.sum-h { font-size: 12px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--slate) }
.sum-p { display: flex; gap: 6px; align-items: flex-start; padding: 2px 0; flex-wrap: wrap }
.sum-t { flex: 1; min-width: 0; cursor: text; border-radius: 4px; padding: 2px 4px; margin-left: -4px }
.sum-t:hover { background: #f3f6f8 }
.sum-star { color: #c8a24a; opacity: .7; flex: none; padding-top: 2px }
.sum-x { flex: none; border: 0; background: transparent; color: var(--slate); min-width: 36px; min-height: 32px; border-radius: 6px; cursor: pointer; font-size: 15px }
.sum-x:hover { background: #f1e4e4; color: #a1241a }
.sum-p.conf .sum-t { color: #a1241a }
.sum-ed { flex: 1; min-width: 0; font-size: 14px }
.sum-info { margin-left: 6px; color: var(--slate); cursor: help; font-size: 15px }
.ic-row { gap: 8px; margin: 10px 0 }
.conf-red { margin: 8px 0; padding: 8px 12px; border-radius: 8px; background: #fde6ea; border-left: 6px solid #e8344e; color: #8f1325 }
.conf-note { color: #8f1325; opacity: .85 }
@media (max-width: 700px) { .sum-x { min-width: 44px; min-height: 40px } .sum-t { padding: 6px 4px } }
</style>
