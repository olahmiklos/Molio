<script setup lang="ts">
// Diktálás-labor – tesztkészlet (gyűjtő v2.9 2. pont; csak a teszt ágon, a labor része – a main buildből a labor kódja kimarad).
// 1. a labor próbája után „Hozzáadás a tesztkészlethez”: hang (WAV), helyes szöveg, elvárt fogászati adatok, címkék, minőségi adatok;
// 2. csak kitalált (Cooldent-demó) diktálás vagy betanító szakasz – valós betegnév / TAJ-szerű szám / dátum esetén a felvétel nem kerül be;
// 3. „Készlet futtatása” Whisperrel (A / B módszer), címke szerinti részfuttatással és előzetes keretbecsléssel; 4. felismerő nélkül a szöveges szimulátoron;
// 5. a futtatások mentése és két futtatás összevetése; 6. ZIP-export / -import (WAV-ok + JSON). A hang helyben, az IndexedDB-ben marad (nincs központi tárolás).
import { useDataStore } from '~/stores/data'
import { useDictStore } from '~/stores/dict'
import { useUiStore } from '~/stores/ui'
import { useVoiceStore } from '~/stores/voice'
import { facts, TRAIN_SECTIONS } from '~/utils/dict/train'
import { buildVocab } from '~/utils/dict/vocab'
import { preprocess } from '~/utils/dict/pipeline'
import { analyzeStatus } from '~/utils/parser'
import { buildInfo, EXPORT_VERSION } from '~/utils/meta'
import { shortUA } from '~/utils/visit'
import { simulate } from '~/utils/v28b'
import { allTags, autoTags, buildZip, compareRuns, emptyFacts, filterByTags, mergeById, parseTags, parseZip, realDataHits, runEstimate, runLabel, runOption, itemQualityText, runSummary, scoreRow, SET_CATS, whisperOnce, DAILY_FREE_NEURONS, NEURONS_PER_CALL, type RunRecognizer, type RunRow, type SetFacts, type SetItem, type SetRun } from '~/utils/labSet'
import { deleteAudio, labPersistent, loadAudio, loadItems, loadRuns, saveAudio, saveItems, saveRuns } from '~/utils/labStore'
import type { LabTrial } from '~/utils/labExport'
import { candidatesCsv, learnCandidates, providerBundle, termList, termsCsv, termsJson, type LearnBatch } from '~/utils/v211b'
import { BASE_ROWS } from '~/utils/dict/base'
import { activeSynonyms } from '~/utils/codesets'
import { genItems } from '~/utils/gen/set'
import { coverage, coverageHeadline, coverageTsv, lfFacts, lfItems, lfMetaOf, lfSummary, lfVerdict, LF_ROWS, LF_VERDICTS, mergeLf, pctOf, type Counts, type LfVerdict } from '~/utils/lfSet'
import { SUM_VERDICTS, SUMMARY_SECTIONS_C, sumCoverage, sumExpectText, sumHeadline, sumVerdict, type SumExpect, type SumVerdict } from '~/utils/v211c'

const props = defineProps<{ prompt: () => string; vad: boolean; fallback: boolean }>()
const ui = useUiStore(), voice = useVoiceStore(), dict = useDictStore()
const db = () => useDataStore().db
const vocab = computed(() => { const d = db(); return buildVocab({ items: d.items, types: d.types, statusDict: d.settings.statusDict }) })
/** a labor mérésével azonos kinyerés (javítások nélkül) + állapot */
function setFacts(text: string): SetFacts {
  if (!text.trim()) return emptyFacts()
  const d = db(), f = facts(text, { items: d.items, types: d.types, vocab: vocab.value })
  const p = preprocess(text, { vocab: vocab.value })
  const st = Object.entries(analyzeStatus(p.text, d.settings.statusDict, 'permanent', { explicitOnly: true }).teeth).map(([n, l]) => `${n}: ${l.join(', ')}`)
  return { ...f, állapot: st }
}
/** a valódi diktálással azonos döntés (személyes javításokkal) – mint a szöveges szimulátorban */
const decFacts = (t: string) => { const d = db(); return facts(t, { items: d.items, types: d.types, vocab: vocab.value, personal: dict.s.personal.filter(p => p.active) }) }

const items = ref<SetItem[]>([])
const runs = ref<SetRun[]>([])
const persistent = ref(true)
onMounted(async () => { items.value = await loadItems(); runs.value = await loadRuns(); persistent.value = labPersistent() })

/* ---------- 1–2. felvétel a készletbe ---------- */
type AddTrial = LabTrial & { source?: string }
const draft = ref<{ trial: AddTrial; ref: string; tags: string; fictional: boolean; wav: Uint8Array | null; kind: SetItem['kind']; sumSec: string; sumText: string; sumKeys: string } | null>(null)
/** a labor Eredmény kártyájáról hívva */
function openAdd(t: AddTrial) {
  const rec = voice.lastRecording()
  // a hang csak akkor tartozik a próbához, ha a felvétel ujjlenyomata egyezik (a szimulációnak nincs hangja)
  const wav = t.source !== 'szimuláció' && rec && (!t.meta?.recId || t.meta.recId === rec.recId) ? rec.wav : null
  const kind: SetItem['kind'] = t.secNo ? 'betanito' : 'sajat'
  draft.value = { trial: t, ref: t.ref || '', tags: '', fictional: kind === 'betanito', wav, kind, sumSec: '', sumText: '', sumKeys: '' }
  nextTick(() => document.querySelector('[data-test="keszlet-felvetel"]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }))
}
defineExpose({ openAdd })
const draftHits = computed(() => (draft.value ? realDataHits(draft.value.ref, db().patients.map(p => p.name)) : []))
const draftExpected = computed(() => (draft.value ? setFacts(draft.value.ref) : emptyFacts()))
const draftAuto = computed(() => (draft.value ? autoTags({ secNo: draft.value.trial.secNo ?? null, device: typeof navigator !== 'undefined' ? shortUA(navigator.userAgent) : '' }) : []))
async function addItem() {
  const d = draft.value; if (!d) return
  if (!d.ref.trim()) { ui.toast('Add meg a helyes (felolvasott) szöveget'); return }
  if (draftHits.value.length) { ui.toast(`Valós adatnak tűnik (${draftHits.value.join(', ')}) – a tesztkészletbe csak kitalált diktálás kerülhet`); return }
  if (!d.fictional) { ui.toast('Erősítsd meg, hogy kitalált (Cooldent-demó) diktálás, valós betegadat nélkül'); return }
  const t = d.trial
  const id = 'k' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  const item: SetItem = { id, createdAt: new Date().toISOString(), ref: d.ref.trim(), kind: d.kind, secNo: t.secNo ?? null, expected: draftExpected.value,
    tags: [...new Set([...draftAuto.value, ...parseTags(d.tags), ...(d.wav ? [] : ['hang nélkül'])])],
    quality: { level: t.level, speechRatio: t.speech, peak: t.peak, seconds: t.seconds, speechDb: t.meta?.levels?.speechDb ?? null, noiseDb: t.meta?.levels?.noiseDb ?? null },
    whisper: t.whisper || '', browser: t.browser || '', hasAudio: !!d.wav, device: t.device || '', version: EXPORT_VERSION,
    // v2.11c 14. pont: az elvárt összefoglaló-sor (nem kötelező)
    ...(d.sumSec && d.sumKeys.trim() ? { sumExp: { section: d.sumSec, text: d.sumText.trim() || d.sumKeys.trim(), keys: d.sumKeys.split(',').map(k => k.trim()).filter(Boolean) } } : {}) }
  if (d.wav) await saveAudio(id, d.wav)
  items.value = [...items.value, item]
  await saveItems(items.value)
  draft.value = null
  ui.toast(`A próba a tesztkészletbe került (${items.value.length} tétel)${item.hasAudio ? '' : ' – hang nélkül, csak a szimulátoron futtatható'}`)
}
async function removeItem(it: SetItem) {
  if (!(await ui.confirm(`Törlöd a tételt a tesztkészletből?<br><i>${it.ref.slice(0, 80)}</i>`, 'Törlés', true))) return
  items.value = items.value.filter(x => x.id !== it.id); await saveItems(items.value); await deleteAudio(it.id)
}
const playUrl = ref(''), playId = ref('')
async function play(it: SetItem) {
  const a = await loadAudio(it.id); if (!a) { ui.toast('Ehhez a tételhez nincs hang'); return }
  if (playUrl.value) URL.revokeObjectURL(playUrl.value)
  playUrl.value = URL.createObjectURL(new Blob([a as unknown as BlobPart], { type: 'audio/wav' })); playId.value = it.id
}
onBeforeUnmount(() => { if (playUrl.value) URL.revokeObjectURL(playUrl.value) })

/* ---------- 3–4. futtatás ---------- */
const tags = computed(() => allTags(items.value))
const pickTags = ref<string[]>([])
const toggleTag = (t: string) => { pickTags.value = pickTags.value.includes(t) ? pickTags.value.filter(x => x !== t) : [...pickTags.value, t] }
const runRec = ref<RunRecognizer>('szimulator'), runMethod = ref<'A' | 'B'>('A')
const sel = computed(() => filterByTags(items.value, pickTags.value))
const est = computed(() => runEstimate(sel.value, runRec.value))
const running = ref(false), progress = ref(0), stopReq = ref(false)
async function runSet() {
  if (running.value) { stopReq.value = true; return }
  const list = sel.value
  if (!list.length) { ui.toast('A kiválasztott címkékkel nincs tétel'); return }
  if (runRec.value === 'whisper') {
    if (!est.value.calls) { ui.toast('A kiválasztott tételek közül egyiknek sincs hangja – futtasd a szimulátoron'); return }
    const ok = await ui.confirm(`A futtatás <b>${est.value.calls}</b> Whisper-hívás (becslés: kb. <b>${est.value.neurons}</b> neuron = a napi ingyenes ${DAILY_FREE_NEURONS} neuron kb. <b>${est.value.pctOfDay}%</b>-a, ${NEURONS_PER_CALL} neuron / hívás).${est.value.skipped ? `<br>${est.value.skipped} hang nélküli tétel kimarad.` : ''}<br>Eszközönként legfeljebb 60 hívás / óra.`, 'Futtatás', false)
    if (!ok) return
  }
  running.value = true; stopReq.value = false; progress.value = 0
  const rows: RunRow[] = []
  try {
    for (const it of list) {
      if (stopReq.value) break
      let w = it.whisper, error: string | undefined
      if (runRec.value === 'whisper') {
        if (!it.hasAudio) { progress.value++; continue }
        const a = await loadAudio(it.id)
        if (!a) { rows.push({ itemId: it.id, whisper: '', text: '', ch: null, data: null, error: 'a hang nem található' }); progress.value++; continue }
        const r = await whisperOnce(a, { prompt: props.prompt(), vad: props.vad, device: dict.s.deviceId })
        w = r.text; error = r.error
      }
      // a felismerés utáni lánc: ugyanaz, mint valódi diktálásnál (szimulátor: A / B választás, tartalék, értelmező)
      const sim = simulate({ whisper: w, browser: it.browser, method: runMethod.value, fallback: props.fallback, facts: decFacts })
      const sc = scoreRow(it, sim.text, setFacts)
      // v2.11c 14. pont: az összefoglaló összevetése az elvárt összefoglaló-sorral (szakasz + kulcsadatok)
      const exp = sumExpOf(it), sv = exp && sim.text.trim() && !error ? sumVerdict(exp, lfSummary(sim.text, lfCtx())).verdict : undefined
      rows.push({ itemId: it.id, whisper: w, text: sim.text, ch: sc.ch, data: sc.data, ...(sv ? { sum: sv } : {}), ...(error ? { error } : {}) })
      progress.value++
    }
  } finally { running.value = false }
  const s = runSummary(rows)
  const run: SetRun = { id: 'f' + Date.now().toString(36), at: new Date().toISOString(), recognizer: runRec.value, method: runMethod.value, version: EXPORT_VERSION, commit: buildInfo().short, tags: [...pickTags.value], rows, ...s }
  runs.value = [run, ...runs.value]; await saveRuns(runs.value)
  cmpA.value = run.id
  const sc = runSumCov(run)
  ui.toast(`Futtatás kész${stopReq.value ? ' (megszakítva)' : ''}: ${s.n} tétel · betű ${s.ch ?? '–'}% · fogászati adat ${s.data ?? '–'}%${sc ? ` · összefoglaló ${sc['✓']} / ${sc.n}` : ''}${s.errors ? ` · ${s.errors} hiba` : ''}`)
}
const pct = (x: number | null | undefined) => (x === null || x === undefined ? '–' : x + '%')
const itemRef = (id: string) => items.value.find(i => i.id === id)?.ref || '(törölt tétel)'
const lastRun = computed(() => runs.value[0] || null)

/* ---------- 5. összevetés ---------- */
const cmpA = ref(''), cmpB = ref('')
const cmp = computed(() => {
  const a = runs.value.find(r => r.id === cmpB.value), b = runs.value.find(r => r.id === cmpA.value)
  return a && b && a.id !== b.id ? { a, b, ...compareRuns(a, b, items.value) } : null
})
const sign = (x: number | null) => (x === null ? '–' : (x > 0 ? '+' : '') + x)
async function removeRun(r: SetRun) {
  if (!(await ui.confirm('Törlöd ezt a futtatást?', 'Törlés', true))) return
  runs.value = runs.value.filter(x => x.id !== r.id); await saveRuns(runs.value)
}

/* ---------- 6. ZIP-export / -import ---------- */
async function exportZip() {
  if (!items.value.length) { ui.toast('A tesztkészlet üres'); return }
  const audio: Record<string, Uint8Array> = {}
  for (const it of items.value) { const a = it.hasAudio ? await loadAudio(it.id) : null; if (a) audio[it.id] = a }
  const z = buildZip(items.value, runs.value, audio, EXPORT_VERSION)
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([z as unknown as BlobPart], { type: 'application/zip' })); a.download = `molio-tesztkeszlet-${new Date().toISOString().slice(0, 10)}.zip`; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
/* ---------- v2.11b 8. pont: felismerőtől független szakszólista és szolgáltató-összevető csomag ---------- */
const dl = (body: BlobPart, name: string, type: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([body], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000) }
const terms = () => { const d = db(); return termList({ items: d.items, types: d.types, statusDict: d.settings.statusDict, base: BASE_ROWS, personal: dict.s.personal, synonyms: activeSynonyms(), corpus: [...items.value.map(i => i.ref), ...LF_ROWS.map(r => r.text)] }) }
function exportTerms(kind: 'csv' | 'json') {
  const l = terms(), day = new Date().toISOString().slice(0, 10)
  if (kind === 'csv') dl(termsCsv(l), `molio-szakszolista-${day}.csv`, 'text/csv;charset=utf-8')
  else dl(termsJson(l, EXPORT_VERSION), `molio-szakszolista-${day}.json`, 'application/json')
}
async function exportProvider() {
  if (!items.value.length) { ui.toast('A tesztkészlet üres'); return }
  const audio: Record<string, Uint8Array> = {}
  for (const it of items.value) { const a = it.hasAudio ? await loadAudio(it.id) : null; if (a) audio[it.id] = a }
  dl(providerBundle(items.value, runs.value, audio, EXPORT_VERSION, terms()) as unknown as BlobPart, `molio-szolgaltato-osszeveto-${new Date().toISOString().slice(0, 10)}.zip`, 'application/zip')
}
/* ---------- v2.11b 6. pont 3.: rendelői szintű alapszótár-jelöltek (a központi naplóból, ha elérhető; különben eszközön belül) ---------- */
async function exportCandidates() {
  const c = await dict.pullLearn(true)
  const batches = (c?.raw as { batches?: LearnBatch[] } | undefined)?.batches || null
  const list = learnCandidates(batches, dict.s.personal)
  if (!list.length) { ui.toast(batches ? 'Még nincs több felhasználónál is előforduló javítás' : 'A központi napló nem érhető el, és ezen az eszközön sincs ismétlődő javítás'); return }
  dl(candidatesCsv(list, EXPORT_VERSION), `molio-alapszotar-jeloltek-${new Date().toISOString().slice(0, 10)}.csv`, 'text/csv;charset=utf-8')
  ui.toast(`${list.length} jelölt (${batches ? 'központi napló' : 'csak ez az eszköz'})`)
}
const fileIn = ref<HTMLInputElement | null>(null)
async function importZip(e: Event) {
  const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return
  try {
    const p = parseZip(new Uint8Array(await f.arrayBuffer()))
    const names = db().patients.map(x => x.name)
    const clean = p.items.filter(i => !realDataHits(i.ref, names).length)
    for (const i of clean) if (p.audio[i.id] && !items.value.some(x => x.id === i.id)) await saveAudio(i.id, p.audio[i.id]!)
    const mi = mergeById(items.value, clean), mr = mergeById(runs.value, p.runs)
    items.value = mi.list; runs.value = mr.list.sort((a, b) => b.at.localeCompare(a.at))
    await saveItems(items.value); await saveRuns(runs.value)
    ui.toast(`Betöltve: ${mi.added} új tétel, ${mr.added} futtatás${p.items.length - clean.length ? ` – ${p.items.length - clean.length} tétel valós adat gyanúja miatt kimaradt` : ''}`)
  } catch (err) { ui.toast('A csomag nem tölthető be: ' + String((err as Error).message || err)) }
  finally { if (fileIn.value) fileIn.value.value = '' }
}
/* ---------- v2.10 2. pont: a diktálási lefedettségi lista (LF-001–LF-028) – egyszeri, idempotens betöltés és lefedettség-összesítő ---------- */
async function loadLf() {
  const m = mergeLf(items.value, lfItems(EXPORT_VERSION))
  // B-045: a már bent lévő LF-tételek elvárt értékei is frissülnek (a lista aktuális sorára)
  const upd = m.updated ? ` – ${m.updated} korábbi tétel elvárt értékei frissítve` : ''
  if (!m.added && !m.updated) { ui.toast(`A ${LF_ROWS.length} lefedettségi mondat már a készletben van – nincs új tétel`); return }
  items.value = m.list; await saveItems(items.value)
  ui.toast(m.added ? `Betöltve: ${m.added} lefedettségi mondat (hang nélkül)${m.skipped ? ` – ${m.skipped} már bent volt` : ''}${upd}` : `Nincs új lefedettségi mondat${upd}`)
}
/* ---------- v2.26 7. pont: a generált mondatkészlet fejlesztési része (a vizsgakészlet nem tölthető be) ---------- */
async function loadGen() {
  const have = new Set(items.value.map(i => i.id))
  const add = genItems(EXPORT_VERSION).filter(i => !have.has(i.id))
  if (!add.length) { ui.toast('A generált mondatok már a készletben vannak'); return }
  items.value = [...items.value, ...add]; await saveItems(items.value)
  ui.toast(`Betöltve: ${add.length} generált mondat (hang nélkül, címke: generált)`)
}
const lfInSet = computed(() => items.value.filter(i => i.lf))
/** v2.11c 14. pont: a tétel elvárt összefoglaló-sora (a korábban betöltött LF-tételnél a lista aktuális sorából) */
const sumExpOf = (it: SetItem): SumExpect | undefined => (it.lf ? lfMetaOf(it)?.sum : undefined) || it.sumExp
const runSumCov = (r: SetRun) => { const v = r.rows.filter(x => x.sum && !x.error).map(x => x.sum!) ; return v.length ? sumCoverage(v) : null }
const sumLive = computed(() => items.value.filter(i => sumExpOf(i)).map(it => { const e = sumExpOf(it)!, v = sumVerdict(e, lfSummary(it.whisper || it.ref, lfCtx())); return { id: it.lf?.id || it.id, text: it.ref, exp: sumExpectText(e), ...v } }))
const sumCov = computed(() => sumCoverage(sumLive.value.map(x => x.verdict)))
const sumCnt = (c: ReturnType<typeof sumCoverage>) => SUM_VERDICTS.map(v => `${v} ${c[v]} (${pctOf(c[v], c.n)}%)`).join(' · ')
const sClass = (v?: SumVerdict) => (v === '✓' ? 'b-green' : v === 'részben' ? 'b-yellow' : v ? 'b-gray' : '')
const lfCtx = () => { const d = db(); return { items: d.items, types: d.types, vocab: vocab.value, statusDict: d.settings.statusDict } }
/** a jelenlegi értelmezővel (a mentett szövegen, Worker-hívás nélkül) – minden értelmező- és szótármódosítás után újraszámolódik */
const lfLive = computed(() => lfInSet.value.map(it => { const m = lfMetaOf(it)!, v = lfVerdict(m.facts, lfFacts(it.whisper || it.ref, lfCtx()), m.absent); return { id: m.id, cat: m.cat, round: m.round, baseline: m.baseline, text: it.ref, ...v } }))
/** az utolsó futtatás végső szövegein (ha voltak benne LF-tételek) */
const lfLastRun = computed(() => {
  const r = lastRun.value; if (!r) return null
  const l = r.rows.map(row => ({ row, it: items.value.find(i => i.id === row.itemId) })).filter(x => x.it?.lf && !x.row.error)
  return l.length ? coverage(l.map(x => { const m = lfMetaOf(x.it!)!; return { cat: m.cat, round: m.round, verdict: lfVerdict(m.facts, lfFacts(x.row.text, lfCtx()), m.absent).verdict } })) : null
})
const lfCov = computed(() => coverage(lfLive.value))
const lfBase = computed(() => coverage(lfInSet.value.map(i => { const m = lfMetaOf(i)!; return { cat: m.cat, round: m.round, verdict: m.baseline } })))
const cnt = (c: Counts) => LF_VERDICTS.map(v => `${v} ${c[v]} (${pctOf(c[v], c.n)}%)`).join(' · ')
const vClass = (v: LfVerdict) => (v === '✓' ? 'b-green' : v === 'részben' ? 'b-yellow' : v === 'téves' ? 'b-red' : 'b-gray')
async function copyLf() {
  const t = coverageTsv(lfLive.value)
  try { await navigator.clipboard.writeText(t); ui.toast('A jelenlegi eredmények a vágólapon (a lista „jelenlegi eredmény” oszlopához)') } catch { ui.toast('A vágólap nem érhető el') }
}
const factsTxt = (f: SetFacts) => SET_CATS.map(c => `${c}: ${(f[c] || []).join(', ') || '–'}`).join(' · ')
const secTitle = (n: number | null) => (n ? TRAIN_SECTIONS[n - 1]?.title || `${n}. szakasz` : 'saját')
</script>

<template>
  <div class="card" data-test="tesztkeszlet">
    <div class="row" style="margin-bottom:6px"><h2 style="margin:0">Tesztkészlet <span class="small muted">– {{ items.length }} tétel (javasolt: 30–50)</span></h2><div class="spacer" />
      <button class="btn sm" data-test="lf-betoltes" title="A diktálási lefedettségi lista példamondatai szöveges tételként (hang nélkül); a már betöltött tétel nem duplikálódik" @click="loadLf">Lefedettségi mondatok betöltése</button>
      <button class="btn sm" data-test="gen-betoltes" title="A lefedettségi sorokhoz generált fejlesztési mondatok (sablon és AI, hang nélkül), külön halmazként, „generált” címkével" @click="loadGen">Generált mondatok betöltése</button>
      <button class="btn sm" data-test="keszlet-export" @click="exportZip">Export (ZIP)</button>
      <button class="btn sm" data-test="szolgaltato-csomag" title="A tesztkészlet hanggal és elvárt szöveggel / adatokkal, szakszólistával – szolgáltatók összeméréséhez" @click="exportProvider">Szolgáltató-összevető csomag</button>
      <button class="btn sm" data-test="szakszolista-csv" title="Felismerőtől független szakszólista: kifejezés, kategória, súly, ismert félrehallott alakok" @click="exportTerms('csv')">Szakszólista letöltése (CSV)</button>
      <button class="btn sm" data-test="szakszolista-json" @click="exportTerms('json')">JSON</button>
      <button class="btn sm" data-test="alapszotar-jeloltek" title="Ugyanaz a javítás több felhasználónál – fogorvosi átnézésre" @click="exportCandidates">Alapszótár-jelöltek (CSV)</button>
      <button class="btn sm" @click="fileIn?.click()">Import (ZIP)</button><input ref="fileIn" type="file" accept=".zip,application/zip" style="display:none" data-test="keszlet-import" @change="importZip">
    </div>
    <p class="small muted" style="margin-top:0">A felvételek és a helyes szövegek állandó, újrafuttatható készlete a felismerők összehasonlításához. A hang <b>csak ebben a böngészőben</b> (IndexedDB) van, központi tárolás nincs – másik gépre a ZIP-exporttal vihető át. Csak betanító szakasz vagy kitalált (Cooldent-demó) diktálás kerülhet bele, valós betegadat nem.<template v-if="!persistent"> <b class="b-red">Ebben a böngészőben az IndexedDB nem érhető el – a készlet a frissítéskor elvész.</b></template></p>

    <div v-if="draft" class="card flush add-box" data-test="keszlet-felvetel">
      <b>Hozzáadás a tesztkészlethez</b> <span class="small muted">({{ draft.kind === 'betanito' ? 'betanító szakasz – a helyes szöveg automatikus' : 'saját diktálás – a helyes szöveget add meg / javítsd' }}; hang: {{ draft.wav ? 'van' : 'nincs – csak a szimulátoron futtatható' }})</span>
      <div class="field" style="margin-top:6px"><label class="f">Helyes (felolvasott) szöveg</label><textarea v-model="draft.ref" class="inp" rows="2" :readonly="draft.kind === 'betanito'" data-test="keszlet-helyes" /></div>
      <div class="small" data-test="keszlet-elvart">Elvárt fogászati adat: {{ factsTxt(draftExpected) }}</div>
      <div class="field" style="margin-top:6px"><label class="f">Címkék (vesszővel; pl. csendes, zajos, hadart)</label><input v-model="draft.tags" class="inp" placeholder="csendes, hadart" data-test="keszlet-cimkek"></div>
      <div class="row small" style="gap:6px;margin-top:6px;flex-wrap:wrap" data-test="keszlet-elvart-osszefoglalo"><span>Elvárt összefoglaló-sor (nem kötelező):</span>
        <select v-model="draft.sumSec" class="inp auto"><option value="">– szakasz –</option><option v-for="x in SUMMARY_SECTIONS_C" :key="x" :value="x">{{ x }}</option></select>
        <input v-model="draft.sumText" class="inp auto" style="min-width:160px" placeholder="tartalom, pl. ibuprofen, napi 3×">
        <input v-model="draft.sumKeys" class="inp auto" style="min-width:160px" placeholder="kulcsadatok vesszővel: ibuprofen, 3"></div>
      <div class="small muted">Automatikus címkék: {{ draftAuto.join(', ') || '–' }} · minőség: <template v-if="!draft.wav">– (hang nélkül)</template><template v-else>{{ draft.trial.level }}, beszéd-arány {{ Math.round(draft.trial.speech * 100) }}%, {{ draft.trial.seconds.toFixed(1) }} s</template><template v-if="draft.wav && draft.trial.meta?.levels"> · beszédszint {{ draft.trial.meta.levels.speechDb ?? '–' }} dB, zaj {{ draft.trial.meta.levels.noiseDb ?? '–' }} dB</template></div>
      <div v-if="draftHits.length" class="warn small" style="margin-top:6px" data-test="keszlet-valos-adat">Valós adatnak tűnik: {{ draftHits.join(', ') }} – ez a tétel nem kerülhet a készletbe.</div>
      <label v-if="draft.kind === 'sajat'" class="row small" style="margin-top:6px;gap:6px"><input v-model="draft.fictional" type="checkbox" data-test="keszlet-kitalalt"> Kitalált (Cooldent-demó) diktálás, valós betegadat nélkül</label>
      <div class="row" style="margin-top:8px;gap:8px"><button class="btn pri sm" data-test="keszlet-hozzaad" @click="addItem">Hozzáadás</button><button class="btn sm ghost" @click="draft = null">Mégse</button></div>
    </div>

    <div v-if="items.length" class="scroll-x" style="max-height:280px;overflow-y:auto"><table class="t ss" data-test="keszlet-tetelek"><thead><tr><th>Helyes szöveg</th><th>Címkék</th><th>Hang</th><th class="hide-m">Minőség</th><th /></tr></thead>
      <tbody><tr v-for="it in items" :key="it.id">
        <td class="small" :title="factsTxt(it.expected) + (it.lf ? ` · elvárt: ${it.lf.expect} · hová kerül: ${it.lf.target}` : '')">{{ it.ref.length > 90 ? it.ref.slice(0, 90) + '…' : it.ref }} <span class="muted">({{ it.lf ? `${it.lf.id} · ${it.lf.cat}` : it.gen ? `${it.gen.lf} · ${it.gen.source === 'AI' ? `AI (${it.gen.model})` : 'sablon'} · ${it.gen.date}` : secTitle(it.secNo) }})</span></td>
        <td class="small">{{ it.tags.join(', ') }}</td>
        <td><button v-if="it.hasAudio" class="btn sm ghost" @click="play(it)">▶</button><span v-else class="small muted">nincs</span>
          <audio v-if="playId === it.id && playUrl" :src="playUrl" controls autoplay style="height:28px;max-width:180px;display:block" /></td>
        <td class="small hide-m">{{ itemQualityText(it) }}</td>
        <td><button class="btn sm ghost" title="Törlés a készletből" @click="removeItem(it)">✕</button></td></tr></tbody></table></div>
    <p v-else class="small muted">Még nincs tétel – a labor egy próbája után az Eredmény kártyán: „Hozzáadás a tesztkészlethez”.</p>

    <div v-if="lfInSet.length" class="card flush lf-box" data-test="lf-osszesito">
      <div class="row" style="gap:8px"><b>Diktálási lefedettség</b> <span class="small muted">({{ lfInSet.length }} mondat, a jelenlegi értelmezővel, Worker-hívás nélkül)</span><div class="spacer" /><button class="btn sm ghost" @click="copyLf">Eredmények másolása (TSV)</button></div>
      <div style="font-size:1.1em;margin:4px 0" data-test="lf-szam"><b>{{ coverageHeadline(lfCov.all) }}</b> <span class="small muted">– a v2.9-ben (a60e217): {{ lfBase.all['✓'] }} / {{ lfBase.all.n }}</span></div>
      <div class="small">{{ cnt(lfCov.all) }}</div>
      <div v-if="lfLastRun" class="small muted" data-test="lf-utolso-futtatas">Az utolsó futtatás végső szövegein: {{ coverageHeadline(lfLastRun.all) }} · {{ cnt(lfLastRun.all) }}</div>
      <!-- v2.11c 14. pont: az összefoglaló alapossága egy számmal (elvárt összefoglaló-sor: szakasz + kulcsadatok) -->
      <div v-if="sumLive.length" style="font-size:1.1em;margin:6px 0 2px" data-test="osszefoglalo-lefedettseg"><b>Összefoglaló-lefedettség: {{ sumHeadline(sumCov) }}</b></div>
      <div v-if="sumLive.length" class="small">{{ sumCnt(sumCov) }}</div>
      <div v-if="lastRun && runSumCov(lastRun)" class="small muted" data-test="osszefoglalo-utolso-futtatas">Az utolsó futtatás végső szövegein: {{ sumHeadline(runSumCov(lastRun)!) }}</div>
      <details class="small" style="margin-top:4px"><summary>Kategóriánként / fejlesztési körönként</summary>
        <div class="scroll-x"><table class="t ss"><thead><tr><th>Kategória</th><th>db</th><th v-for="v in LF_VERDICTS" :key="v">{{ v }}</th></tr></thead>
          <tbody><tr v-for="[k, c] in lfCov.byCat" :key="k"><td>{{ k }}</td><td>{{ c.n }}</td><td v-for="v in LF_VERDICTS" :key="v">{{ c[v] || '' }}</td></tr></tbody></table>
        <table class="t ss" style="margin-top:6px"><thead><tr><th>Fejlesztési kör</th><th>db</th><th v-for="v in LF_VERDICTS" :key="v">{{ v }}</th></tr></thead>
          <tbody><tr v-for="[k, c] in lfCov.byRound" :key="k"><td>{{ k }}</td><td>{{ c.n }}</td><td v-for="v in LF_VERDICTS" :key="v">{{ c[v] || '' }}</td></tr></tbody></table></div>
      </details>
      <details v-if="sumLive.length" class="small"><summary>Összefoglaló mondatonként (elvárt sor ↔ összefoglaló)</summary>
        <div class="scroll-x"><table class="t ss"><thead><tr><th>Azonosító</th><th>Elvárt összefoglaló-sor</th><th>Most</th><th>Összefoglaló (a szakaszban)</th><th>Hiányzó</th></tr></thead>
          <tbody><tr v-for="r in sumLive" :key="r.id"><td>{{ r.id }}</td><td>{{ r.exp }}</td><td><span class="badge" :class="sClass(r.verdict)">{{ r.verdict }}</span></td><td class="muted">{{ r.got || '–' }}</td><td class="muted">{{ r.missing.join(' · ') }}</td></tr></tbody></table></div>
      </details>
      <details class="small"><summary>Mondatonként</summary>
        <div class="scroll-x"><table class="t ss"><thead><tr><th>Azonosító</th><th>Mondat</th><th>Most</th><th>v2.9</th><th>Hiányzó / téves</th></tr></thead>
          <tbody><tr v-for="r in lfLive" :key="r.id"><td>{{ r.id }}</td><td>{{ r.text }}</td><td><span class="badge" :class="vClass(r.verdict)">{{ r.verdict }}</span></td><td class="muted">{{ r.baseline }}</td><td class="muted">{{ [...r.missing.map(m => '– ' + m), ...r.wrong.map(w => '✗ ' + w)].join(' · ') }}</td></tr></tbody></table></div>
      </details>
    </div>

    <h3 style="margin-top:12px">Készlet futtatása</h3>
    <div v-if="tags.length" class="row" style="gap:6px;flex-wrap:wrap" data-test="keszlet-cimke-szuro"><span class="small muted">Részfuttatás címke szerint:</span>
      <span v-for="t in tags" :key="t" class="chip" :class="{ on: pickTags.includes(t) }" style="padding:4px 10px" @click="toggleTag(t)">{{ t }}</span></div>
    <div class="row" style="gap:10px;margin-top:8px">
      <div class="seg"><button :class="{ on: runRec === 'szimulator' }" @click="runRec = 'szimulator'">Szöveges szimulátor (felismerő nélkül)</button><button :class="{ on: runRec === 'whisper' }" data-test="keszlet-whisper" @click="runRec = 'whisper'">Whisper</button></div>
      <select v-model="runMethod" class="inp auto" data-test="keszlet-modszer"><option value="A">A módszer</option><option value="B">B módszer</option></select>
      <button class="btn pri sm" :disabled="!items.length" data-test="keszlet-futtatas" @click="runSet">{{ running ? `Megszakítás (${progress} / ${sel.length})` : 'Készlet futtatása' }}</button>
    </div>
    <div class="small muted" style="margin-top:4px" data-test="keszlet-becsles">{{ sel.length }} tétel<template v-if="pickTags.length"> (címke: {{ pickTags.join(', ') }})</template> ·
      <template v-if="runRec === 'whisper'">becsült keretfogyás: <b>{{ est.calls }} hívás ≈ {{ est.neurons }} neuron</b> (a napi ingyenes keret kb. {{ est.pctOfDay }}%-a; {{ NEURONS_PER_CALL }} neuron / hívás, a Worker könyvelése szerint)<template v-if="est.skipped"> · {{ est.skipped }} hang nélküli tétel kimarad</template></template>
      <template v-else>nincs Worker-hívás, nem fogy keret – a mentett felismert szövegekkel (regressziós ellenőrzés az értelmező módosítása után)</template> · tartalékra váltás: {{ fallback ? 'be' : 'ki' }} (a labor kapcsolója szerint)</div>

    <div v-if="lastRun" style="margin-top:10px" data-test="keszlet-utolso-futtatas">
      <div class="small"><b>Utolsó futtatás:</b> {{ runLabel(lastRun) }} – betű <b>{{ pct(lastRun.ch) }}</b> · fogászati adat <b>{{ pct(lastRun.data) }}</b> · {{ lastRun.n }} tétel<template v-if="runSumCov(lastRun)"> · összefoglaló <b>{{ runSumCov(lastRun)!['✓'] }} / {{ runSumCov(lastRun)!.n }}</b></template><template v-if="lastRun.errors"> · <span class="b-red">{{ lastRun.errors }} hiba</span></template></div>
      <details class="small" style="margin-top:4px"><summary>Tételenként</summary>
        <div class="scroll-x"><table class="t ss"><thead><tr><th>Helyes szöveg</th><th>Végső szöveg</th><th>Betű</th><th>Fogászati adat</th><th>Összefoglaló</th></tr></thead>
          <tbody><tr v-for="r in lastRun.rows" :key="r.itemId"><td>{{ itemRef(r.itemId).slice(0, 70) }}</td><td>{{ r.text || '–' }}<div v-if="r.error" class="b-red">{{ r.error }}</div></td><td>{{ pct(r.ch) }}</td><td>{{ pct(r.data) }}</td><td><span v-if="r.sum" class="badge" :class="sClass(r.sum)" data-test="osszefoglalo-eredmeny">összefoglaló {{ r.sum }}</span><span v-else class="muted">–</span></td></tr></tbody></table></div>
      </details>
    </div>

    <template v-if="runs.length">
      <h3 style="margin-top:12px">Futtatások összevetése</h3>
      <div class="row" style="gap:8px">
        <select v-model="cmpB" class="inp auto" data-test="keszlet-cmp-regi"><option value="">– korábbi futtatás –</option><option v-for="r in runs" :key="r.id" :value="r.id">{{ runOption(r, pct) }}</option></select>
        <span>↔</span>
        <select v-model="cmpA" class="inp auto" data-test="keszlet-cmp-uj"><option value="">– újabb futtatás –</option><option v-for="r in runs" :key="r.id" :value="r.id">{{ runOption(r, pct) }}</option></select>
      </div>
      <div v-if="cmp" class="scroll-x" style="margin-top:6px" data-test="keszlet-osszevetes">
        <div v-if="!cmp.sum.common" class="small warn" data-test="keszlet-cmp-nincs-kozos">Nincs közös tétel – nem összevethető <span class="muted">({{ cmp.a.n }} ↔ {{ cmp.b.n }} tétel)</span></div>
        <div v-else class="small" data-test="keszlet-cmp-osszesito">Közös tételek: <b>{{ cmp.sum.common }}</b><span v-if="cmp.sum.common !== cmp.a.n || cmp.sum.common !== cmp.b.n" class="muted"> (a futtatásokban {{ cmp.a.n }} ↔ {{ cmp.b.n }} tétel)</span> – betű {{ pct(cmp.sum.aCh) }} → {{ pct(cmp.sum.bCh) }} (<b>{{ sign(cmp.dCh) }}</b>) · fogászati adat {{ pct(cmp.sum.aData) }} → {{ pct(cmp.sum.bData) }} (<b>{{ sign(cmp.dData) }}</b>)</div>
        <table class="t ss"><thead><tr><th>Helyes szöveg</th><th>Korábbi</th><th>Újabb</th><th>Δ betű</th><th>Δ adat</th></tr></thead>
          <tbody><tr v-for="r in cmp.rows" :key="r.itemId" :class="{ worse: (r.dData ?? 0) < 0 || (r.dCh ?? 0) < 0 }"><td class="small">{{ r.ref.slice(0, 60) }}</td><td class="small">{{ r.a?.text || '–' }} <span class="muted">({{ pct(r.a?.ch) }} / {{ pct(r.a?.data) }})</span></td><td class="small">{{ r.b?.text || '–' }} <span class="muted">({{ pct(r.b?.ch) }} / {{ pct(r.b?.data) }})</span></td><td>{{ sign(r.dCh) }}</td><td>{{ sign(r.dData) }}</td></tr></tbody></table>
      </div>
      <details class="small" style="margin-top:6px"><summary>Mentett futtatások ({{ runs.length }})</summary>
        <div v-for="r in runs" :key="r.id" class="row" style="padding:2px 0">{{ runLabel(r) }} – betű {{ pct(r.ch) }} · adat {{ pct(r.data) }} · {{ r.n }} tétel <button class="btn sm ghost" @click="removeRun(r)">✕</button></div>
      </details>
    </template>
  </div>
</template>

<style scoped>
.lf-box { padding: 10px 12px; margin: 10px 0; border: 1.5px solid #b9e0c6; background: #f5fbf7 }
.add-box { padding: 10px 12px; margin: 8px 0 12px; border: 1.5px solid #9cc7f0; background: #f4f9ff }
tr.worse td { background: #fdf0f0 }
</style>
