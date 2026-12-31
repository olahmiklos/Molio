<script setup lang="ts">
// Diktálás-labor (spec v2.4 12. pont D–E, 17. pont 3.): CSAK a teszt / fejlesztői buildben létezik (a main buildből a kód kimarad).
// – próbaszöveg: a betanítás szakaszai, saját beírt szöveg, vagy szabad diktálás próbaszöveg nélkül;
// – felolvasás után egymás mellett: a felolvasandó szöveg, a Whisper és a böngésző szövege, a szavas eltérések kiemelve, pontosság felismerőnként (számmal);
// – kapcsolható próbabeállítások: szakszó-szöveg (rövid mondatos / vesszős lista / nincs), beszédészlelés, zajszűrés, átalakítás (régi / új), felismerő;
// – újrafuttatás ugyanazzal a felvétellel más beállítással; hangerő- és minőségjelzés; visszahallgatás és WAV-letöltés (Fejlesztői részletek);
// – próbanapló a KV-ben (hang nélkül, 90 napig) és B-038 óta helyben is (IndexedDB, tartósan), összesítő beállítás-kombinációnként, export (CSV / JSON);
// – v2.9 2. pont: tesztkészlet (LabSet.vue): hang + helyes szöveg + elvárt adatok + címkék, futtatás, összevetés, ZIP;
// – a bizonytalan szavak mérése: találati arány, lefedettség, a jelölt szavak aránya (a ⚠-vé emelés kérdése a mérés utánra halasztva).
import { useDictStore } from '~/stores/dict'
import { useDataStore } from '~/stores/data'
import { useTreatmentStore } from '~/stores/treatment'
import { useUiStore } from '~/stores/ui'
import { useVoiceStore, type DictOpts, type DictResult, type DictDiag } from '~/stores/voice'
import { TRAIN_SECTIONS, facts, wrongTerms } from '~/utils/dict/train'
import { buildVocab } from '~/utils/dict/vocab'
import { buildCsv, catStats, methodSummary, trialDay, trialNeurons, type LabTrial } from '~/utils/labExport'
import { dailyDiff, ESTIMATE_LABEL, PRICING_CHECKED, PRICING_SOURCE, WHISPER_NEURONS_PER_MIN } from '~/utils/labCost'
import { PROMPT_STYLES, type PromptStyle } from '~/utils/dict/prompt'
import { canonTokens, charAccuracy, charRatio, overlapRatio, uncertaintyStats, whisperVerdict, wordAccuracy, wordDiff } from '~/utils/dict/quality'
import { dataAccuracy, MERGE_METHODS, methodLabel, uncertainWords2 as uncertainWords } from '~/utils/v26'
import { correctionPairs } from '~/utils/dict/learn'
import { applyBase, fixQuadrantWords, splitFogNumber } from '~/utils/dict/base'
import { toothConflicts, toothDiffText, toothQuestions, toothSeq, type ToothConflict } from '~/utils/v28'
import { buildResultView, decisionText, diffSegments, headlineText } from '~/utils/labResult'
import { norm } from '~/utils/dates'
import { shortUA } from '~/utils/visit'
import { buildInfo, EXPORT_VERSION, DEV_TOOLS } from '~/utils/meta'
import { isSimulated, simulate, SIM_SOURCE, type SimMethod } from '~/utils/v28b'
import { preprocess } from '~/utils/dict/pipeline'
import { analyzeStatus } from '~/utils/parser'
import { CATS } from '~/utils/dict/train'
import { scrub } from '~/stores/dict'
import DevDiag from './DevDiag.vue'
import LabSet from './LabSet.vue'
import LabFile from './LabFile.vue'
import { mergeTrials } from '~/utils/labSet'
import { buildExport, exportCsv, exportName } from '~/utils/v230'
import { BRANCH_TAG, RELEASE_SHORT } from '~/utils/meta'
import { useAuthStore } from '~/stores/auth'
import { clearLog, labPersistent, loadLog, saveLog } from '~/utils/labStore'

const dict = useDictStore(), voice = useVoiceStore(), tx = useTreatmentStore(), ui = useUiStore()
const dbTypes = computed(() => useDataStore().db.types)
const labVocab = computed(() => { const db = useDataStore().db; return buildVocab({ items: db.items, types: db.types, statusDict: db.settings.statusDict }) })
/** a betanítás mérésével azonos kategóriás kinyerés (fogszám, felszín, művelet, anyag, mennyiség) – javítások nélkül */
const labCtx = () => { const db = useDataStore().db; return { items: db.items, types: db.types, vocab: labVocab.value } }
onMounted(() => dict.init())
onBeforeUnmount(() => { if (voice.recording) voice.stop() })
const mode = ref<'sec' | 'own' | 'free'>('sec')
const secId = ref(TRAIN_SECTIONS[0]!.id)
const own = ref('')
const refText = computed(() => (mode.value === 'sec' ? TRAIN_SECTIONS.find(s => s.id === secId.value)!.text : mode.value === 'own' ? own.value : ''))
const o = reactive<DictOpts>({ noise: dict.s.prefs.noise, resample: 'uj', promptStyle: 'mondat', vad: true, recognizer: 'whisper', method: 'A', fallback: false })
/** v2.6 2. pont 5.: kitalált „tervezett kezelés” a szakszó-szöveg alkalmi részének kiméréséhez */
const planType = ref(''), planTooth = ref<number | null>(null)
/** v2.19a (gyűjtő v2.19 11. pont 4.): a tervezett kezelés a csoportos kezelésválasztóból */
const planPick = ref(false)
const promptFn = (st?: PromptStyle) => tx.promptText(st, planType.value ? { types: [planType.value], teeth: planTooth.value ? [planTooth.value] : [] } : undefined)
const cur = ref('')

/** egy labor-próba: a v2.7 3. pont szerinti exportmezők (LabTrial) + a képernyő mezői */
interface Trial extends LabTrial { opts: DictOpts; /** v2.8 5. pont: a szimuláció futtatásakori eredmény (Átvitel kezelésbe) */ sim?: DictResult; runs?: string[]; unc: string[]; uncStats: ReturnType<typeof uncertaintyStats> | null; rerun: boolean; segments: boolean; /** v2.8 3. pont: a fogszám-eltérések (a laborban ugyanaz a kérdés jelenik meg) */ toothQ?: ToothConflict[]; toothPick?: Record<string, number> }
const trials = ref<Trial[]>([])
const last = computed(() => trials.value[0] || null)
/* B-038: a próbanapló (felvételek és szimulációk) tartósan, helyben (IndexedDB) – frissítés / újranyitás után is megmarad; törlés csak a „Napló törlése” gombbal */
const logReady = ref(false), logPersistent = ref(true)
onMounted(async () => {
  const saved = await loadLog<Trial>()
  trials.value = mergeTrials(trials.value, saved)
  logReady.value = true; logPersistent.value = labPersistent()
})
let persistTimer: ReturnType<typeof setTimeout> | null = null
function persistLog() {
  if (persistTimer) clearTimeout(persistTimer)
  persistTimer = setTimeout(() => { persistTimer = null; void saveLog(trials.value) }, 150)
}
onBeforeUnmount(() => { if (persistTimer) { clearTimeout(persistTimer); void saveLog(trials.value) } })
function addTrial(t: Trial) { trials.value.unshift(t); persistLog() }
async function clearTrialLog() {
  if (!(await ui.confirm('Törlöd a labor helyi próbanaplóját (felvételek és szimulációk)? A tesztkészletet és a központi (KV) naplót ez nem érinti.', 'Napló törlése', true))) return
  trials.value = []; central.value = []
  await clearLog()
  ui.toast('A próbanapló törölve')
}
const setRef = ref<InstanceType<typeof LabSet> | null>(null)

/** ov: a szimulátor saját elvárt szövege, szakasza és beállításai (5. pont) */
function toTrial(r: DictResult, d: DictDiag | null, rerun: boolean, ov?: { ref: string; secNo: number | null; opts: DictOpts }): Trial {
  const ref0 = (ov ? ov.ref : refText.value).trim()
  const w = r.whisper ?? (r.recognizer === 'whisper' ? r.text : '')
  const b = r.browserFinal || r.live || ''
  const acc = (h: string) => (ref0 && h.trim() ? Math.round(wordAccuracy(ref0, h).ratio * 100) : null)
  const unc = uncertainWords(w, b)
  const ctx = labCtx(), refF = ref0 ? facts(ref0, ctx) : null
  const cs = (h: string | undefined) => (refF && h?.trim() ? catStats(refF, facts(h, ctx)) : null)
  const csU = cs(r.text), csM = r.methodOut !== undefined ? cs(r.methodOut) : null
  // v2.8 3. pont: fogszám-eltérés a két felismerő között; v2.8 2. pont: a szóhatár-javítás (tördelt „fog” + számnév, kvadráns-szavak) a labor oszlopában
  const td = toothConflicts(w, b, ctx)
  const sp = splitFogNumber(norm(r.text)), qd = fixQuadrantWords(sp.text)
  const splitHits = [...sp.hits.map(h => `${h.from} → ${h.to}${h.unsure ? ' (bizonytalan, nem javítva)' : ''}`), ...qd.hits.map(h => `${h.from} → ${h.to}`)]
  const vd = w ? whisperVerdict(w, b, r.seconds) : null
  const pc = (x: number | null) => (x === null ? null : Math.round(x * 100))
  const ch = (h: string | undefined) => (ref0 && h?.trim() ? (() => { const x = charAccuracy(ref0, h); return x === null ? null : Math.round(x * 100) })() : null)
  return { id: Math.random().toString(36).slice(2, 9), at: new Date().toISOString(), ref: ref0, opts: { ...(ov?.opts || d?.opts || o) }, text: r.text, whisper: w, browser: b, used: r.recognizer, fallback: r.fallback, reason: d?.fallbackReason || '', accW: acc(w), accB: acc(b), accUsed: acc(r.text),
    garbage: !!w && !whisperVerdict(w, b, r.seconds).usable, level: d?.audio?.level || 'ok', speech: d?.audio?.speechRatio ?? 0, peak: d?.audio?.peak ?? 0, seconds: r.seconds, unc, uncStats: ref0 && w ? uncertaintyStats(ref0, w, unc) : null, rerun, segments: !!d?.worker?.segments,
    dataUsed: ref0 && r.text.trim() ? (() => { const x = dataAccuracy(ref0, r.text); return x === null ? null : Math.round(x * 100) })() : null, plan: planType.value ? `${planType.value}${planTooth.value ? ' ' + planTooth.value : ''}` : '', pick: r.pick || d?.pick || '',
    methodOut: r.methodOut ?? '', accMethod: r.methodOut !== undefined ? acc(r.methodOut) : null, dataMethod: ref0 && r.methodOut?.trim() ? (() => { const x = dataAccuracy(ref0, r.methodOut!); return x === null ? null : Math.round(x * 100) })() : null,
    runs: r.runs || [], wouldFallback: !!r.wouldFallback, overridden: !!r.overridden,
    chW: ch(w), chB: ch(b), chMethod: ch(r.methodOut), chUsed: ch(r.text), split: splitHits, toothDiff: toothDiffText(td), toothQ: td.conflicts, toothPick: {}, toothAns: '',
    secNo: ov ? ov.secNo : mode.value === 'sec' ? TRAIN_SECTIONS.findIndex(s => s.id === secId.value) + 1 : null, normalized: applyBase(norm(r.text)).text, garbageWhy: vd && !vd.usable ? vd.reason : '', fromBrowser: r.fromBrowser ?? null,
    agreeWord: w && b ? pc(overlapRatio(w, b)) : null, agreeChar: w && b ? pc(charRatio(w, b)) : null,
    wrongWords: ref0 && r.text.trim() ? wrongTerms(ref0, r.text).map(x => `${x.said} → ${x.heard}`) : [],
    cats: csU?.byCat, catPct: csU?.pct ?? null, catPctMethod: csM?.pct ?? null,
    device: typeof navigator !== 'undefined' ? shortUA(navigator.userAgent) : '', version: EXPORT_VERSION, commit: buildInfo().short, branch: buildInfo().branch, meta: r.meta }
}
async function record() {
  if (voice.recording) { voice.stop(); return }
  if (voice.processing) return
  cur.value = ''
  await voice.start({ get: () => cur.value, set: v => { cur.value = v } }, { prompt: promptFn, opts: { ...o }, onDone: r => { const t = toTrial(r, voice.diag, false); addTrial(t); void saveTrial(t) } })
}
async function rerun() {
  const res = await voice.rerun({ ...o }, promptFn)
  if (!res) { ui.toast('Előbb készíts felvételt'); return }
  const t = toTrial(res.res, res.diag, true); addTrial(t); void saveTrial(t)
}
const quality = (t: Trial) => (t.level === 'none' || t.peak < 0.01 ? 'nincs hang' : t.level === 'quiet' ? 'halk' : t.level === 'loud' || t.peak > 0.98 ? 'túlvezérelt' : 'megfelelő')
const pctTxt = (x: number | null) => (x === null ? '–' : x + '%')
const optTxt = (x: DictOpts) => `${x.recognizer} · ${PROMPT_STYLES[x.promptStyle]} · vad ${x.vad ? 'be' : 'ki'} · zajszűrés ${x.noise ? 'be' : 'ki'} · átalakítás ${x.resample} · módszer ${methodLabel(x.method)} · tartalék ${x.fallback === false ? 'ki' : 'be'}`

/* ---------- próbanapló (KV, csak teszt) ---------- */
const central = ref<(Trial & { key?: string })[]>([])
const loading = ref(false)
async function saveTrial(t: Trial) {
  // v2.8 5. pont: a szimuláció nem hív Workert (a próbanaplóba csak helyben, ebben a munkamenetben kerül, onnan az exportba)
  if (isSimulated(t)) return
  try {
    await fetch('/api/diktalas/proba', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ...t, ref: scrub(t.ref), text: scrub(t.text), whisper: scrub(t.whisper), browser: scrub(t.browser), methodOut: scrub(t.methodOut || ''), runs: (t.runs || []).map(scrub), device: shortUA(navigator.userAgent), branch: buildInfo().branch, commit: buildInfo().short }) })
  } catch { /* a próbanapló hibája nem zavarja a labort */ }
}
async function load() {
  loading.value = true
  try { const r = await fetch('/api/diktalas/proba'); const j = await r.json() as { trials?: Trial[] }; central.value = (j.trials || []).filter(x => x && x.opts) } catch { ui.toast('A próbanapló nem érhető el (KV-kötés a teszt ágon?)') } finally { loading.value = false }
}
/** B-038: a teljes napló = a helyi, tartós napló (felvételek és szimulációk) + a központi naplóból a helyben nem szereplő próbák (azonosító szerint, kettőzés nélkül) */
const all = computed(() => mergeTrials(trials.value, central.value))
/** v2.8 5. pont 6.: az összesítő átlagaiba csak a valódi (felvételes) próbák számítanak */
const real = computed(() => all.value.filter(t => !isSimulated(t)))
const summary = computed(() => {
  const g = new Map<string, Trial[]>()
  real.value.forEach(t => { const k = optTxt(t.opts); g.set(k, [...(g.get(k) || []), t]) })
  const avg = (l: (number | null)[]) => { const v = l.filter((x): x is number => x !== null); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null }
  return [...g.entries()].map(([k, l]) => ({ k, n: l.length, w: avg(l.map(t => t.accW)), b: avg(l.map(t => t.accB)), u: avg(l.map(t => t.accUsed)), dat: avg(l.map(t => t.dataUsed ?? null)), garbage: Math.round(l.filter(t => t.garbage).length / l.length * 100), fb: l.filter(t => t.fallback).length,
    unc: (() => { const s = l.map(t => t.uncStats).filter((x): x is NonNullable<typeof x> => !!x); const p = s.map(x => x.precision).filter((x): x is number => x !== null), c = s.map(x => x.coverage).filter((x): x is number => x !== null); return { p: p.length ? Math.round(p.reduce((a, b) => a + b, 0) / p.length * 100) : null, c: c.length ? Math.round(c.reduce((a, b) => a + b, 0) / c.length * 100) : null, share: s.length ? Math.round(s.reduce((a, x) => a + x.share, 0) / s.length * 100) : null } })() })).sort((a, b) => (b.w ?? -1) - (a.w ?? -1))
})
const topWrong = computed(() => {
  const m = new Map<string, number>()
  real.value.forEach(t => { if (!t.ref) return; wordDiff(t.ref, t.whisper).filter(d => !d.ok).forEach(d => m.set(d.word, (m.get(d.word) || 0) + 1)) })
  return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 15)
})
function exportData(kind: 'csv' | 'json') {
  const rows = all.value
  // v2.7 3. pont (B-025): egyetlen széles CSV (egy sor = egy próba); a JSON a nyers adat
  const body = kind === 'json' ? JSON.stringify(rows, null, 1) : buildCsv(rows)
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type: kind === 'csv' ? 'text/csv;charset=utf-8' : 'application/json' })); a.download = `molio-proba-naplo.${kind}`; a.click()
}
/** v2.7 3. pont: módszerenkénti összesítő (átlag ± szórás), a v2.6 3. pont döntési feltételeivel */
const methodRows = computed(() => methodSummary(all.value))
/** napi összevetés (kézi bevitel): a Cloudflare felületén látott napi neuron-összeg és a becsült napi összeg; a böngészőben őrzött */
const CMP_KEY = 'molio.labor.napiOsszevetes'
const todayStr = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Budapest' }).format(new Date())
const cmpDay = ref(todayStr), cmpCf = ref<number | null>(null)
const cmpSaved = ref<{ day: string; cf: number; est: number }[]>([])
onMounted(() => { try { cmpSaved.value = JSON.parse(localStorage.getItem(CMP_KEY) || '[]') } catch { cmpSaved.value = [] } })
const estFor = (day: string) => Math.round(real.value.filter(t => trialDay(t) === day).reduce((a, t) => a + (trialNeurons(t) ?? 0), 0) * 10) / 10
const cmpEst = computed(() => estFor(cmpDay.value))
const cmpD = computed(() => dailyDiff(cmpEst.value, Number(cmpCf.value) || 0))
const cmpHist = computed(() => cmpSaved.value.slice(0, 7))
function saveCmp() {
  if (cmpCf.value === null || !Number.isFinite(Number(cmpCf.value))) { ui.toast('Írd be a Cloudflare napi neuron-összegét'); return }
  cmpSaved.value = [{ day: cmpDay.value, cf: Number(cmpCf.value), est: cmpEst.value }, ...cmpSaved.value.filter(x => x.day !== cmpDay.value)].sort((a, b) => b.day.localeCompare(a.day))
  try { localStorage.setItem(CMP_KEY, JSON.stringify(cmpSaved.value)) } catch { /* a mentés hibája nem zavar */ }
  ui.toast('Napi összevetés elmentve')
}
const ms = (x: { mean: number | null; sd: number | null }, unit = '') => (x.mean === null ? '–' : `${x.mean}${unit} ± ${x.sd}`)
/* a labor javaslatai a betanítás mintájára jóváhagyhatók (nem lesznek automatikusan tanult szabályok) */
const props2 = computed(() => (last.value?.ref && last.value.whisper && !isSimulated(last.value) ? correctionPairs(last.value.whisper, last.value.ref).filter(([a, b]) => canonTokens(a).join() !== canonTokens(b).join()) : []))
function approve(a: string, b: string) { if (last.value && isSimulated(last.value)) return; dict.addPersonal(a, b, 'betanitas', 'whisper'); ui.toast(`Javítás jóváhagyva: „${a}” → „${b}”`) }
/** v2.8 2. pont: a szóhatár-javítás jóváhagyása – személyes szabályként megmarad (v2.4 6. pont) */
const splitProps = computed(() => {
  const t = last.value; if (!t?.text || isSimulated(t)) return [] as [string, string][]
  const sp = splitFogNumber(norm(t.text)), qd = fixQuadrantWords(sp.text)
  return [...sp.hits.filter(h => !h.unsure), ...qd.hits].map(h => [h.from, h.to] as [string, string])
})
/** v2.8 3. pont: a laborban ugyanaz a fogszám-kérdés – a válasz a próbához kerül (export: „fogszám-kérdés válasza”) */
function labAnswer(t: Trial, c: ToothConflict, n: number) {
  t.toothPick = { ...(t.toothPick || {}), [c.key]: n }
  t.toothAns = (t.toothQ || []).map(x => (t.toothPick![x.key] ? `${x.whisper} / ${x.browser} → ${t.toothPick![x.key]}` : '')).filter(Boolean).join(' | ')
  persistLog()
  // v2.8 5. pont 7.: a szimuláció a valódi tanulási adatokat (javítási napló) nem módosítja
  if (isSimulated(t)) return
  dict.addLog({ source: 'auto', kind: 'fogszam-elteres', pattern: `fog:${c.whisper}`, outcome: String(n), raw: t.whisper, interpreted: t.browser, final: `Labor – melyik fog: ${c.whisper} (Whisper) vagy ${c.browser} (böngésző)? → ${n}`, recognizer: 'labor' })
}

/* ---------- v2.9 3. pont: az Eredmény kártya – végeredmény, elvárt ↔ kinyert, szövegek egymás alatt, döntés ---------- */
/** az állapot-értelmezés eredménye listában („36: szuvas, hiányzik”) – az elvárt és a kinyert szövegre ugyanúgy */
const statusList = (text: string): string[] => {
  if (!text.trim()) return []
  const p = preprocess(text, { vocab: labVocab.value })
  return Object.entries(analyzeStatus(p.text, useDataStore().db.settings.statusDict, 'permanent', { explicitOnly: true }).teeth).map(([n, l]) => `${n}: ${l.join(', ')}`)
}
const catLists = (text: string) => ({ ...facts(text, labCtx()), állapot: statusList(text) }) as unknown as Record<string, string[]>
const resView = computed(() => {
  const t = last.value; if (!t) return null
  const qs = toothQuestions(t.toothQ || [], toothSeq(t.text, labCtx()))
  return buildResultView(t.ref.trim() ? catLists(t.ref) : null, t.text.trim() ? catLists(t.text) : {}, qs, t.toothPick)
})
const resHead = computed(() => (last.value && resView.value ? headlineText(resView.value, !!last.value.ref.trim()) : ''))
const resDecision = computed(() => (last.value && resView.value ? decisionText({ ...last.value, method: last.value.opts.method }, resView.value.openQuestions) : null))
const stateIcon: Record<string, string> = { ok: '✓ egyezik', missing: '✗ hiányzik', wrong: '⚠ téves', both: '✗ hiányzik · ⚠ téves', open: '? nyitott kérdés', info: '' }
/** a szövegek egymás alatt: címke, szöveg (szóköz és írásjel változatlanul), betű % */
const textRows = computed(() => {
  const t = last.value; if (!t) return []
  const ref0 = t.ref.trim()
  const rows: { label: string; text: string; ch: number | null; segs: ReturnType<typeof diffSegments>; ref?: boolean; final?: boolean }[] = []
  if (ref0) rows.push({ label: 'Felolvasott (elvárt)', text: ref0, ch: null, segs: [{ text: ref0, word: false, ok: true, unc: false }], ref: true })
  rows.push({ label: 'Whisper', text: t.whisper, ch: t.chW ?? null, segs: diffSegments(ref0 || t.browser, t.whisper, t.unc) })
  rows.push({ label: 'Böngésző', text: t.browser, ch: t.chB ?? null, segs: diffSegments(ref0 || t.whisper, t.browser) })
  rows.push({ label: 'Végső (amit a program feldolgozott)', text: t.text, ch: t.chUsed ?? null, segs: diffSegments(ref0 || t.whisper || t.browser, t.text), final: true })
  return rows
})
const simOptTxt = (x: DictOpts) => `módszer ${methodLabel(x.method)} · tartalék ${x.fallback === false ? 'ki' : 'be'}`

/* ---------- v2.8 5. pont: szöveges diktálás-szimulátor (mikrofon és Worker-hívás nélkül) ---------- */
const SIM_SECTIONS = TRAIN_SECTIONS.slice(0, 8)
const sim = reactive({ secId: SIM_SECTIONS[0]!.id as string, own: false, ref: SIM_SECTIONS[0]!.text, whisper: '', browser: '', method: 'A' as SimMethod })
watch(() => [sim.secId, sim.own] as const, ([id, own]) => { if (!own) sim.ref = SIM_SECTIONS.find(x => x.id === id)?.text || '' })
const simRefFacts = computed(() => (sim.ref.trim() ? facts(sim.ref, labCtx()) : null))
const factsTxt = (f: ReturnType<typeof facts> | null) => (f ? CATS.map(c => `${c}: ${f[c].join(', ') || '–'}`).join(' · ') : '–')
/** a valódi diktálással azonos értelmezés (a személyes javításokkal együtt) – a választás alapja */
const simFacts = (t: string) => { const db = useDataStore().db; return facts(t, { items: db.items, types: db.types, vocab: labVocab.value, personal: dict.s.personal.filter(p => p.active) }) }
function runSim() {
  if (!sim.whisper.trim() && !sim.browser.trim()) { ui.toast('Írd be legalább az egyik felismerő szövegét'); return }
  const r = simulate({ whisper: sim.whisper, browser: sim.browser, method: sim.method, fallback: o.fallback !== false, facts: simFacts })
  const res: DictResult = { ...r }
  const t = toTrial(res, null, false, { ref: sim.ref, secNo: sim.own ? null : SIM_SECTIONS.findIndex(x => x.id === sim.secId) + 1, opts: { ...o, recognizer: 'whisper', method: sim.method } })
  t.source = SIM_SOURCE; t.sim = res
  addTrial(t)
}
/** a próba feldolgozási lépései és kinyert adatai (a kezelés értelmezési láncával: előfeldolgozás + értelmező) */
const lastSteps = computed(() => {
  const t = last.value; if (!t?.text) return null
  const db = useDataStore().db
  const p = preprocess(t.text, { vocab: labVocab.value, personal: dict.s.personal.filter(x => x.active) })
  const f = facts(t.text, { items: db.items, types: db.types, vocab: labVocab.value, personal: dict.s.personal.filter(x => x.active) })
  const st = analyzeStatus(p.text, db.settings.statusDict, 'permanent', { explicitOnly: true })
  const status = Object.entries(st.teeth).map(([n, l]) => `${n}: ${l.join(', ')}`).join('; ')
  return { steps: p.steps.map(x => `${x.kind}: „${x.from}” → „${x.to || '(törölve)'}”`), facts: f, status, parsed: p.text }
})
/* 7a. Átvitel kezelésbe (csak a teszt ágon – ugyanaz az ágfelismerés, mint a laboré: DEV_TOOLS) */
const simPatient = ref('')
const patients = computed(() => useDataStore().db.patients.slice(0, 50))
async function toTreatment(t: Trial) {
  if (!DEV_TOOLS || !t.sim) return
  const pid = simPatient.value || patients.value[0]?.id
  if (!pid) { ui.toast('Nincs próbabeteg'); return }
  tx.startNew(pid)
  tx.setText(t.sim.text, 0)
  tx.finishDictation(t.sim)
  ui.toast('A szimulált diktálás a próbabeteg kezelési alkalmának előnézetébe került')
  await navigateTo('/kezeles')
}
/* ---------- v2.30 3. pont: a tanult javítások exportja (egyetlen, éles importra kész fájl; JSON + ugyanaz CSV-ben) ---------- */
const learnExp = ref<{ rows: number; central: boolean; name: string } | null>(null), learnBusy = ref(false)
async function exportLearned() {
  learnBusy.value = true
  try {
    const central = await dict.fetchCentral()
    const f = buildExport({ personal: dict.s.personal, interp: dict.s.interp, answers: dict.s.answers || [], central, branch: BRANCH_TAG(), device: dict.s.deviceId, user: useAuthStore().user?.name || 'demó', demoVersion: RELEASE_SHORT })
    const dl = (body: string, type: string, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click() }
    dl(JSON.stringify(f, null, 1), 'application/json', exportName(f, 'json'))
    dl(exportCsv(f), 'text/csv;charset=utf-8', exportName(f, 'csv'))
    learnExp.value = { rows: f.sorok, central: !!central, name: exportName(f, 'json') }
    ui.toast(central ? `${f.sorok} tanult szabály letöltve (helyi + központi, ágak szerint).` : `${f.sorok} tanult szabály letöltve – a központi tároló nem érhető el, a fájl csak a helyi szabályokat tartalmazza.`)
  } finally { learnBusy.value = false }
}
</script>

<template>
  <div>
    <div class="hint"><b>Diktálás-labor (csak a teszt ágon).</b> Próbadiktálás a hibakereséshez: a felvétel a munkamenet alatt visszahallgatható és letölthető, a próba eredménye (szöveg és beállítások, hang nélkül) a próbanaplóba kerül. A labor próbái nem lesznek automatikusan tanult szabályok.</div>
    <LabFile />
    <div class="card">
      <h2>Próba</h2>
      <div class="row" style="margin-bottom:8px">
        <div class="seg"><button :class="{ on: mode === 'sec' }" @click="mode = 'sec'">Betanító szakasz</button><button :class="{ on: mode === 'own' }" @click="mode = 'own'">Saját szöveg</button><button :class="{ on: mode === 'free' }" @click="mode = 'free'">Szabad diktálás</button></div>
        <select v-if="mode === 'sec'" v-model="secId" class="inp auto"><option v-for="s in TRAIN_SECTIONS" :key="s.id" :value="s.id">{{ s.title }}</option></select>
      </div>
      <textarea v-if="mode === 'own'" v-model="own" class="inp" rows="2" placeholder="A felolvasandó próbaszöveg" />
      <div v-else-if="mode === 'sec'" class="train-text" style="font-size:17px">{{ refText }}</div>
      <div class="grid3" style="margin-top:10px">
        <div class="field"><label class="f">Felismerő</label><select v-model="o.recognizer" class="inp"><option value="whisper">Whisper (szerver)</option><option value="browser">böngésző</option></select></div>
        <div class="field"><label class="f">Szakszó-szöveg</label><select v-model="o.promptStyle" class="inp"><option v-for="(l, k) in PROMPT_STYLES" :key="k" :value="k">{{ l }}</option></select></div>
        <div class="field"><label class="f">Átalakítás</label><select v-model="o.resample" class="inp"><option value="uj">új (szűrt)</option><option value="regi">régi (lineáris)</option></select></div>
      </div>
      <div class="grid3">
        <div class="field"><label class="f">Módszer</label><select v-model="o.method" class="inp" data-test="labor-modszer"><option v-for="(l, k) in MERGE_METHODS" :key="k" :value="k">{{ l }}</option></select></div>
                <div class="field"><label class="f">Tervezett kezelés (kitalált, 2. pont)</label><div class="row" style="gap:6px;flex-wrap:nowrap"><button type="button" class="btn sm pick-btn" style="flex:1;justify-content:flex-start" data-test="labor-tervezett" @click="planPick = true"><AppIcon name="list" :size="15" />{{ dbTypes.find(t => t.id === planType)?.name || '– nincs –' }}</button><button v-if="planType" type="button" class="btn sm ghost" aria-label="Tervezett kezelés törlése" @click="planType = ''">×</button></div>
          <TypePicker v-if="planPick" :multi="false" :tooth="planTooth" title="Tervezett kezelés" :preselected="planType ? [planType] : []" @pick="ids => { planType = ids[0] || ''; planPick = false }" @close="planPick = false" /></div>
        <div v-if="planType" class="field"><label class="f">Tervezett fog</label><input v-model.number="planTooth" class="inp" type="number" min="11" max="85" placeholder="pl. 36"></div>
      </div>
      <div class="row" style="gap:10px 20px">
        <label class="switch" :class="{ on: o.vad }" @click.prevent="o.vad = !o.vad"><i />Beszédészlelés (vad)</label>
        <label class="switch" :class="{ on: o.noise }" @click.prevent="o.noise = !o.noise"><i />Zajszűrés</label>
        <label class="switch" :class="{ on: o.fallback }" data-test="labor-tartalek" title="Kikapcsolva (mérés) a módszer kimenete lesz a végső szöveg; a próba jelzi, ha tartalékkal a böngészőé lett volna" @click.prevent="o.fallback = !o.fallback"><i />Tartalékra váltás</label>
        <div class="spacer" />
        <button class="mic" :class="{ rec: voice.recording }" :disabled="voice.processing" data-test="labor-felvetel" @click="record"><AppIcon :name="voice.recording ? 'stop' : 'mic'" :size="16" />{{ voice.recording ? `Leállítás (${voice.remaining} s)` : 'Felolvasás' }}</button>
        <button class="btn" :disabled="voice.processing || voice.recording || !voice.hasRecording()" title="Ugyanaz a felvétel, a fenti beállításokkal (a zajszűrés a mikrofon-beállítást nem változtatja meg, csak az előkészítést)" @click="rerun">Újrafuttatás ugyanazzal a felvétellel</button>
      </div>
      <DictBar />
    </div>

    <div class="card" data-test="labor-szimulacio">
      <h2>Szöveges szimuláció <span class="small muted">– az értelmező kipróbálása mikrofon nélkül (v2.8 5. pont)</span></h2>
      <p class="small muted" style="margin-top:0">A két felismerő szövegét beírva pontosan ugyanaz a feldolgozás fut, mint valódi diktálásnál (szóhatár-javítás, szinonimaszótár, A / B választás, értelmező, fogszám-összevetés). <b>Nincs Worker-hívás, nem fogy a Workers AI keret.</b> A szimulált próba a próbanaplóba és az exportba „forrás: szimuláció” jelöléssel kerül, az összesítő átlagaiba nem számít bele, és személyes javítási szabály nem lesz belőle.</p>
      <div class="row" style="margin-bottom:8px">
        <div class="seg"><button :class="{ on: !sim.own }" @click="sim.own = false">Betanító szakasz</button><button :class="{ on: sim.own }" @click="sim.own = true">Saját szöveg</button></div>
        <select v-if="!sim.own" v-model="sim.secId" class="inp auto" data-test="szim-szakasz"><option v-for="x in SIM_SECTIONS" :key="x.id" :value="x.id">{{ x.title }}</option></select>
        <div class="field" style="margin:0"><select v-model="sim.method" class="inp auto" data-test="szim-modszer"><option value="A">{{ MERGE_METHODS.A }}</option><option value="B">{{ MERGE_METHODS.B }}</option></select></div>
      </div>
      <div class="field"><label class="f">Elvárt (felolvasott) szöveg{{ sim.own ? ' – üresen is hagyható' : '' }}</label>
        <textarea v-if="sim.own" v-model="sim.ref" class="inp" rows="2" placeholder="Az elvárt szöveg (nem kötelező)" />
        <div v-else class="train-text">{{ sim.ref }}</div>
        <div class="small muted" data-test="szim-elvart-adat">Elvárt fogászati adat: {{ factsTxt(simRefFacts) }}</div></div>
      <div class="grid2">
        <div class="field"><label class="f">Whisper szövege</label><textarea v-model="sim.whisper" class="inp" rows="3" placeholder="pl. Fogar minns hat, fogar minns hatos…" data-test="szim-whisper" /></div>
        <div class="field"><label class="f">Böngésző szövege</label><textarea v-model="sim.browser" class="inp" rows="3" placeholder="pl. Fok 36 fok, 36-os fok…" data-test="szim-bongeszo" /></div>
      </div>
      <div class="row"><span class="small muted">Tartalékra váltás: {{ o.fallback ? 'be' : 'ki' }} (a fenti kapcsoló szerint)</span><div class="spacer" /><button class="btn pri" data-test="szim-feldolgozas" @click="runSim">Feldolgozás</button></div>
    </div>

    <div v-if="last" class="card" data-test="labor-eredmeny">
      <h2>Eredmény <span class="small muted">{{ isSimulated(last) ? simOptTxt(last.opts) : optTxt(last.opts) }}{{ last.rerun ? ' · újrafuttatás' : '' }}</span></h2>
      <div v-if="resView" class="res-head" :class="'res-' + resView.color" data-test="labor-vegeredmeny">
        <template v-if="resView.pct !== null"><span class="res-pct">Fogászati adat: {{ resView.pct }}%</span><span class="res-txt"> – {{ resHead }}</span></template>
        <template v-else><span class="res-pct">Kinyert adatok</span><span class="res-txt">{{ resView.rows.length ? ': ' + resView.rows.map(r => r.cat + ' ' + r.shown.join(', ')).join(' · ') : ': nincs' }}</span></template>
      </div>
      <div class="row small" style="margin:6px 0 10px">
        <span v-if="isSimulated(last)" class="badge b-blue" data-test="labor-forras-szimulacio">Szimuláció – nincs hangfelvétel</span>
        <template v-else>
          <span class="badge" :class="quality(last) === 'megfelelő' ? 'b-green' : 'b-yellow'">hangerő: {{ quality(last) }}</span>
          <span class="badge b-gray">beszéd-arány: {{ Math.round(last.speech * 100) }}%</span><span class="badge b-gray">csúcs: {{ last.peak.toFixed(2) }}</span><span class="badge b-gray">{{ last.seconds.toFixed(1) }} s</span>
          <span class="badge b-gray">megbízhatósági adat a modelltől: {{ last.segments ? 'van (szakaszonként)' : 'nincs' }}</span>
        </template>
        <span class="badge" :class="last.garbage ? 'b-red' : 'b-green'">{{ last.garbage ? 'Whisper: értelmetlen' : 'Whisper: használható' }}</span>
        <span v-if="last.fallback" class="badge b-yellow">tartalék: {{ last.reason }}</span>
        <span v-else-if="last.wouldFallback" class="badge b-yellow" data-test="labor-tartalek-lett-volna">tartalék lett volna (kikapcsolva)</span>
        <span v-if="last.overridden" class="badge b-red">a tartalék felülírta a módszert</span>
      </div>
      <table v-if="resView && resView.rows.length" class="t ss res-table" data-test="labor-osszevetes">
        <thead><tr><th>Kategória</th><th>Elvárt</th><th>Kinyert</th><th>Eredmény</th></tr></thead>
        <tbody><tr v-for="r in resView.rows" :key="r.cat" :class="'rs-' + r.state">
          <td><b>{{ r.cat }}</b></td><td>{{ r.exp.join(', ') || '–' }}</td><td>{{ r.shown.join(', ') || '–' }}</td>
          <td>{{ stateIcon[r.state] }}<template v-if="r.missing.length"> <span class="small">({{ r.missing.join(', ') }})</span></template><template v-if="r.wrong.length"> <span class="small">({{ r.wrong.join(', ') }})</span></template></td></tr></tbody>
      </table>
      <div class="res-texts" data-test="labor-szovegek">
        <div v-for="x in textRows" :key="x.label" class="res-text">
          <div class="f"><span>{{ x.label }}</span><span v-if="x.ch !== null" class="res-ch">betű {{ x.ch }}%</span></div>
          <div class="res-body"><template v-for="(g, i) in x.segs" :key="i"><span v-if="g.word && ((last.ref && !g.ok && !x.ref) || g.unc)" :class="{ 'wdiff-bad': last.ref && !g.ok && !x.ref, 'wdiff-unc': g.unc }">{{ g.text }}</span><template v-else>{{ g.text }}</template></template><span v-if="!x.text" class="muted">–</span></div>
        </div>
      </div>
      <div v-if="resDecision" class="res-decision" data-test="labor-dontes">A program <b>{{ resDecision.who }}</b> használta, mert {{ resDecision.why }}</div>
      <div v-for="c in last.toothQ || []" :key="c.key" class="toothq-lab" data-test="labor-fogszam-kerdes">
        <b>Fogszám-eltérés – melyik fog: {{ c.whisper }} vagy {{ c.browser }}?</b> <span class="small muted">(Whisper: {{ c.whisper }}, böngésző: {{ c.browser }})</span>
        <div class="row" style="gap:8px;margin-top:6px">
          <button v-for="n in [c.whisper, c.browser]" :key="n" class="btn" :class="{ go: last.toothPick?.[c.key] === n }" type="button" style="min-height:44px;min-width:64px" @click="labAnswer(last, c, n)">{{ n }}</button>
          <span v-if="last.toothPick?.[c.key]" class="small">Válasz: <b>{{ last.toothPick[c.key] }}</b></span>
        </div>
      </div>
      <template v-if="splitProps.length">
        <h3>Szóhatár-javítás (jóváhagyva személyes szabály lesz)</h3>
        <div v-for="([a, b], i) in splitProps" :key="'sp' + i" class="row small" style="padding:3px 0">„{{ a }}” → „<b>{{ b }}</b>” <button class="btn sm" @click="approve(a, b)">Jóváhagyom</button></div>
      </template>
      <div v-if="last.toothDiff" class="small muted" data-test="labor-fogszam-elteres">fogszám-eltérés (Whisper → böngésző): {{ last.toothDiff }}</div>
      <details class="res-dev" data-test="labor-fejlesztoi-reszletek" style="margin-top:10px">
        <summary class="small"><b>Fejlesztői részletek</b> <span class="muted">(feldolgozási lépések, normalizált szöveg, módszer kimenete, bizonytalan-jelölés)</span></summary>
        <div v-if="lastSteps" class="small" style="margin-top:6px" data-test="labor-kinyert">
          <div><b>Feldolgozási lépések:</b> {{ lastSteps.steps.length ? lastSteps.steps.join(' · ') : 'nincs javítás' }}<span class="muted"> → „{{ lastSteps.parsed }}”</span></div>
          <div><b>Kinyert adatok (személyes javításokkal):</b> {{ factsTxt(lastSteps.facts) }} · állapot: {{ lastSteps.status || '–' }}</div>
        </div>
        <div v-if="last.normalized" class="small" style="margin-top:4px"><b>Normalizált szöveg:</b> {{ last.normalized }}</div>
        <div v-if="last.methodOut !== undefined" class="small" style="margin-top:4px" data-test="labor-modszer-kimenet"><b>Módszer kimenete ({{ methodLabel(last.opts.method) }})</b> – szó {{ pctTxt(last.accMethod ?? null) }} · betű {{ pctTxt(last.chMethod ?? null) }} · fogászati adat {{ pctTxt(last.dataMethod ?? null) }}: {{ last.methodOut || '–' }}</div>
        <div v-if="last.pick" class="small" style="margin-top:4px"><b>Választás oka:</b> {{ last.pick }}</div>
        <div class="small" style="margin-top:4px"><b>Szó / betű %:</b> Whisper {{ pctTxt(last.accW) }} / {{ pctTxt(last.chW ?? null) }} · böngésző {{ pctTxt(last.accB) }} / {{ pctTxt(last.chB ?? null) }} · végső {{ pctTxt(last.accUsed) }} / {{ pctTxt(last.chUsed ?? null) }} · fogászati szavak {{ pctTxt(last.dataUsed ?? null) }}</div>
        <div class="small muted" style="margin-top:6px">Piros: eltér a felolvasott szövegtől · sárga, szaggatott: bizonytalan (a két felismerő eltér). <template v-if="last.uncStats">Bizonytalan-jelölés: találati arány {{ last.uncStats.precision === null ? '–' : Math.round(last.uncStats.precision * 100) + '%' }}, lefedettség {{ last.uncStats.coverage === null ? '–' : Math.round(last.uncStats.coverage * 100) + '%' }}, jelölt arány {{ Math.round(last.uncStats.share * 100) }}%.</template></div>
      </details>
      <template v-if="props2.length">
        <h3>Javaslatok (egyenként jóváhagyhatók)</h3>
        <div v-for="([a, b], i) in props2" :key="i" class="row small" style="padding:3px 0">„{{ a }}” → „<b>{{ b }}</b>” <button class="btn sm" @click="approve(a, b)">Jóváhagyom</button></div>
      </template>
      <div v-if="DEV_TOOLS && isSimulated(last) && last.sim" class="row" style="gap:8px;margin-top:10px" data-test="szim-atvitel">
        <select v-model="simPatient" class="inp auto"><option value="">{{ patients[0]?.name || '–' }} (alap)</option><option v-for="pt in patients" :key="pt.id" :value="pt.id">{{ pt.name }}</option></select>
        <button class="btn" title="A szimulált eredmény a próbabeteg új kezelési alkalmának diktálás-előnézetébe kerül (fogszám-kérdés, mentés-tiltás kipróbálása mikrofon nélkül)" @click="toTreatment(last)">Átvitel kezelésbe</button>
        <span class="small muted">csak a teszt ágon</span>
      </div>
      <div class="row" style="gap:8px;margin-top:10px"><button class="btn sm" data-test="keszlet-hozzaadas" title="A próba (hang, helyes szöveg, elvárt adatok, címkék) a tesztkészletbe kerül" @click="setRef?.openAdd(last)">Hozzáadás a tesztkészlethez</button></div>
      <DevDiag title="labor" :extra="{ proba: last }" />
    </div>

    <LabSet ref="setRef" :prompt="() => promptFn()" :vad="o.vad" :fallback="o.fallback !== false" />

    <div class="card">
      <div class="row" style="margin-bottom:8px"><h2 style="margin:0">Próbanapló és összesítő</h2><div class="spacer" />
        <button class="btn sm" :disabled="loading" @click="load">{{ loading ? 'Betöltés…' : 'Központi napló betöltése' }}</button>
        <button class="btn sm" @click="exportData('csv')">Export CSV</button><button class="btn sm" @click="exportData('json')">Export JSON</button>
        <button class="btn sm ghost" data-test="naplo-torles" @click="clearTrialLog">Napló törlése</button></div>
      <p class="small muted" style="margin-top:0" data-test="naplo-allapot">{{ all.length }} próba a naplóban: {{ trials.length }} helyben őrzött ({{ logPersistent ? 'ebben a böngészőben, frissítés után is megmarad' : 'az IndexedDB nem érhető el – a frissítéskor elvész' }}; szimuláció: {{ trials.filter(isSimulated).length }}){{ central.length ? ` + ${all.length - trials.length} csak a központi naplóban (90 napig őrizzük)` : ' – a központi napló a gombbal tölthető be' }}. Az export a teljes naplót tartalmazza; törlés csak a „Napló törlése” gombbal. A main ágra csak olyan beállítás kerülhet, amely itt és a kiadás előtti tesztfelvételen nem rosszabb az előző változatnál.</p>
      <div class="scroll-x"><table class="t ss"><thead><tr><th>Beállítás</th><th>Próbák</th><th>Whisper</th><th>Böngésző</th><th>Végső</th><th>Fogászati adat</th><th>Értelmetlen Whisper</th><th>Tartalékra váltás</th><th class="hide-m">Bizonytalan: találat / lefedettség / arány</th></tr></thead>
        <tbody><tr v-for="r in summary" :key="r.k"><td class="small">{{ r.k }}</td><td>{{ r.n }}</td><td><b>{{ pctTxt(r.w) }}</b></td><td>{{ pctTxt(r.b) }}</td><td><b>{{ pctTxt(r.u) }}</b></td><td>{{ pctTxt(r.dat) }}</td><td>{{ r.garbage }}%</td><td>{{ r.fb }}</td><td class="small hide-m">{{ pctTxt(r.unc.p) }} / {{ pctTxt(r.unc.c) }} / {{ pctTxt(r.unc.share) }}</td></tr>
          <tr v-if="!summary.length"><td colspan="7" class="muted">Még nincs próba.</td></tr></tbody></table></div>
      <h3 style="margin-top:14px">Módszerenkénti összesítő (v2.6 3. pont döntési feltételei)</h3>
      <div class="scroll-x"><table class="t ss" data-test="labor-modszer-osszesito"><thead><tr><th>Módszer</th><th>Próbák</th><th>Pontosság (szó)</th><th>Betűszinten</th><th>Fogászati adat</th><th>Teljes idő</th><th>× az A-hoz</th><th>Keret / próba (becslés)</th><th class="hide-m">Worker könyvelt</th><th>Próba / nap az ingyenes keretből</th></tr></thead>
        <tbody><tr v-for="r in methodRows" :key="r.method"><td><b>{{ methodLabel(r.method) }}</b></td><td>{{ r.n }}</td><td>{{ ms(r.acc, '%') }}</td><td>{{ ms(r.ch, '%') }}</td><td :class="{ 'b-green': r.bestData }">{{ ms(r.data, '%') }}{{ r.bestData ? ' · legtöbb' : '' }}</td><td>{{ ms(r.ms, ' ms') }}</td><td :class="{ 'b-red': r.msOk === false }">{{ r.msVsA ?? '–' }}{{ r.msOk === false ? ' (> 1,5)' : '' }}</td><td>{{ ms(r.neurons) }}</td><td class="hide-m muted">{{ ms(r.workerNeurons) }}</td><td>{{ r.perDay ?? '–' }}</td></tr>
          <tr v-if="!methodRows.length"><td colspan="10" class="muted">Még nincs próba.</td></tr></tbody></table></div>
      <p class="small muted" data-test="labor-keret-megjegyzes">A keret <b>{{ ESTIMATE_LABEL }}</b>: a felvétel hossza × {{ WHISPER_NEURONS_PER_MIN }} neuron / hangperc (Whisper large-v3-turbo, Cloudflare díjszabás: {{ PRICING_SOURCE }}, ellenőrizve: {{ PRICING_CHECKED }} – a díjszabás változhat, a Cloudflare oldalán érdemes újra ellenőrizni). A „Worker könyvelt” oszlop a Worker saját számlálója (55 / hívás) – csak összevetésre; a Workers AI hívásonként pontos értéket nem ad vissza.</p>
      <div class="card flush" style="padding:10px;margin-top:8px" data-test="labor-napi-osszevetes">
        <b>Napi összevetés a Cloudflare felületével</b>
        <p class="small muted" style="margin:4px 0 8px">Automatikusan nem megoldható (a Cloudflare adatai a demóban API-kulcs nélkül nem kérdezhetők le), ezért kézzel: naponta egyszer írd be a Cloudflare felületén (Workers AI → Usage) látott napi neuron-összeget; a labor kiírja az eltérést a próbanapló becsült összegéhez képest. A becslés csak a labor próbáit tartalmazza (a diktálás-értelmezés és más hívások nincsenek benne), ezért a Cloudflare összeg általában nagyobb.</p>
        <div class="row" style="gap:10px"><input v-model="cmpDay" type="date" class="inp auto"><input v-model.number="cmpCf" type="number" min="0" step="1" class="inp auto" placeholder="Cloudflare napi neuron" data-test="labor-cf-nap"><button class="btn sm" @click="saveCmp">Mentés</button></div>
        <div class="small" style="margin-top:6px" data-test="labor-napi-eltérés">Becsült nap ({{ cmpDay || '–' }}): <b>{{ cmpEst }}</b> neuron<template v-if="typeof cmpCf === 'number'"> · Cloudflare: <b>{{ cmpCf }}</b> · eltérés: <b>{{ cmpD.diff > 0 ? '+' : '' }}{{ cmpD.diff }}</b><template v-if="cmpD.pct !== null"> ({{ cmpD.pct > 0 ? '+' : '' }}{{ cmpD.pct }}%)</template></template></div>
        <div v-if="cmpHist.length" class="small muted" style="margin-top:4px">Korábbi összevetések: <span v-for="h in cmpHist" :key="h.day">{{ h.day }}: becslés {{ h.est }} / Cloudflare {{ h.cf }} ({{ dailyDiff(h.est, h.cf).diff > 0 ? '+' : '' }}{{ dailyDiff(h.est, h.cf).diff }}) · </span></div>
      </div>
      <div class="card flush" style="padding:10px;margin-top:8px" data-test="labor-tanult-export">
        <b>Tanult javítások exportja (éles importhoz)</b>
        <p class="small muted" style="margin:4px 0 8px">Egy fájl az összes tanult szabállyal és javaslattal (szó-, értelmezési szabály, kérdésre adott tanult válasz): a helyi és a központi (KV) szabályok ismétlődés nélkül, a teszt és a main ág sorai ágjelöléssel külön. JSON (verziózott séma) és ugyanaz CSV-ben (pontosvessző, UTF-8 BOM). Csak a javított részlet kerül bele (hallott és helyes alak), a teljes mondat és a hang nem. A szakszólista-export (Beállítások → Diktálás) változatlan.</p>
        <div class="row" style="gap:10px"><button class="btn sm" type="button" :disabled="learnBusy" data-test="labor-tanult-export-gomb" @click="exportLearned">Tanult javítások letöltése (JSON + CSV)</button>
          <span v-if="learnExp" class="small" data-test="labor-tanult-export-uzenet">{{ learnExp.rows }} sor · {{ learnExp.name }}{{ learnExp.central ? ' · helyi + központi' : ' · a központi tároló nem érhető el: csak a helyi szabályok' }}</span></div>
      </div>
      <div v-if="topWrong.length" class="small" style="margin-top:8px"><b>Leggyakrabban rosszul felismert (Whisper):</b> {{ topWrong.map(([w, n]) => `${w} (${n})`).join(', ') }}</div>
    </div>
  </div>
</template>

<style scoped>
.toothq-lab { border: 1.5px solid #f0cf7a; background: #fffaf0; border-radius: 10px; padding: 10px 12px; margin: 8px 0 }
.res-head { border-radius: 10px; padding: 10px 14px; font-size: 18px; line-height: 1.4; border: 1.5px solid #ddd }
.res-head .res-pct { font-size: 22px; font-weight: 800 }
.res-green { background: #e8f6ec; border-color: #7cc794 }
.res-yellow { background: #fff6d9; border-color: #e5c04e }
.res-red { background: #fde8e8; border-color: #e58a8a }
.res-gray { background: #f3f4f6 }
.res-table td, .res-table th { vertical-align: top }
.rs-missing td:last-child, .rs-both td:last-child { color: #b3261e; font-weight: 600 }
.rs-wrong td:last-child { color: #9a6200; font-weight: 600 }
.rs-ok td:last-child { color: #1d7a3a; font-weight: 600 }
.rs-open td:last-child { color: #9a6200; font-weight: 600 }
.res-texts { margin-top: 12px }
.res-text { margin-bottom: 10px }
.res-text .f { display: flex; justify-content: space-between; gap: 12px }
.res-ch { font-weight: 600 }
.res-body { white-space: pre-wrap; overflow-wrap: anywhere; line-height: 1.7 }
.res-decision { margin: 8px 0; padding: 8px 12px; background: #f3f6fb; border-radius: 8px }
</style>
