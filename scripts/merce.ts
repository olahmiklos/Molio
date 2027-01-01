// @ts-nocheck – Node-szkript (vite-node), a típusellenőrzés a felületi kódra vonatkozik
// Mérce (gyűjtő v2.25, 5. pont 5. alpont): generált diktálások a kezelés teljes láncán (a valódi store-ral, AI nélkül).
// Futtatás: npx vite-node --config vitest.config.ts scripts/merce.ts -- fejl|vizsga [--uj-vizsga|--uj-fejl|--csoport] [--regi-szamolas] [--ment=fájl.json] [--hibak]   (a --hibak csak a fejlesztői készletekre engedett)
// Ugyanaz a meghatározás a régi és az új kódra; a régi kódnál a ⚠ sorok és kérdések, az újnál a kérdésblokk és a „Nem értettem” sor a jelzés.
//   szótlan veszteség: a kimondott elem (művelet a fogán / anyag) nincs az eredményben, és egyetlen látható jelzés sem említi
//   jelzett hiány: nincs az eredményben, de kérdés vagy „Nem értettem” sor mutatja (a fog nélkül mondott műveletnél és az új anyagnál ez a helyes viselkedés)
//   téves tétel: az eredményben lévő, ki nem mondott művelet (vagy rossz fogon lévő), illetve ki nem mondott, a diktálásból vett anyag
//   felesleges kérdés: olyan kérdés (v2.27: vagy biztonsági háló sor), amely egyetlen hiányzó elemre sem vonatkozik
//   koppintás: ennyi koppintás kell az összes kérdés lezárásához (előre kijelölt válaszoknál egy közös „Rendben”, a többinél kérdésenként egy)
import { writeFileSync } from 'node:fs'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { build } from './merce/gen'
import { devSentences, examCases } from './merce/uj-vizsga'
import { CAUSES, doneWanted, opOk, silentCause, typeOk } from './merce/score'
import { groupCases } from './merce/csoportok'

Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
setActivePinia(createPinia())
// v2.27 2. pont: a biztonsági háló 2. alpontja (anyag kezelés nélkül) kikapcsolható – a mérés összevetéséhez
if (process.argv.includes('--halo-anyag-nelkul')) globalThis.__molioNetMats = false
const { useDataStore } = await import('../app/stores/data')
const { useTreatmentStore } = await import('../app/stores/treatment')
const { fitsToothScope, toothScopeOf } = await import('../app/utils/toothScope')
const { selectTeeth } = await import('../app/utils/teeth')
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
// v2.26 7. pont: az új, elkülönített vizsgakészlet (generált mondatok) csak a külön --uj-vizsga kapcsolóval fut
const uj = process.argv.includes('--uj-vizsga')
// v2.27 1. pont: az új, generált fejlesztési készlet (soronként 3 sablonos + 3 AI); a régi számolás a --regi-szamolas kapcsolóval (összevetéshez)
const ujFejl = process.argv.includes('--uj-fejl')
const fix = !process.argv.includes('--regi-szamolas')
// v2.30b (2. pont, eldöntött kérdés): az új mércecsoportok (előjegyzés, két diktálás, ismétlődő válasz) a --csoport kapcsolóval (fejl | vizsga)
const csop = process.argv.includes('--csoport')
const set0 = uj ? 'uj-vizsga' : ujFejl ? 'uj-fejl' : process.argv.includes('vizsga') ? 'vizsga' : 'fejl'
const set = csop ? 'csoport-' + set0 : set0
const data = useDataStore(); await data.load()
const db = data.db
// külön próbapáciens, rögzített fogállapot nélkül – a fogtérkép jelzései ne keveredjenek a méréshez
db.patients.push({ ...db.patients[2], id: 'merce', name: 'Mérce Próba', birth: '1985-01-01', healthWarning: '' })
const tx = useTreatmentStore()
const flat = s => norm(s).replace(/[^a-z0-9]+/g, ' ').trim()

/** a látható jelzések: kérdések (válaszra várnak) és csak mutatott sorok */
function signals() {
  if (tx.askBlock) {
    const b = tx.askBlock
    // v2.27 2. pont: a biztonsági háló sorai kérdésként számítanak (a felesleges kérdés mérése), koppintás nélkül; a fog-előtag szerint is lefedik az elemet
    const net = new Set(tx.netLines || [])
    return { qs: [...b.questions.map(q => ({ text: [q.title, q.heard, ...(q.choices || []).map(c => c.label)].join(' '), pre: q.suggested !== undefined, sug: q.suggested, offer: q.pick === 'tooth' ? [...(q.choices || []).map(c => Number(c.id)).filter(n => n > 10), ...(q.teeth || selectTeeth(db.patients.find(p => p.id === 'merce')?.dentition || 'permanent'))] : null, fog: q.pick === 'tooth' })), ...[...net].map(t => ({ text: t, pre: false, net: true, teeth: (t.match(/^((?:\d\d, )*\d\d)\. fog: /)?.[1] || '').split(', ').filter(Boolean).map(Number) }))], shown: [...b.notUnderstood.filter(t => !net.has(t)), ...b.rest.map(q => q.title + ' ' + (q.heard || ''))] }
  }
  const qs = []
  const add = t => qs.push({ text: t, pre: false })
  tx.pendingFlags.filter(f => f.kind !== 'learn').forEach(f => add([f.title, f.detail, ...f.choices.map(c => c.label)].join(' ')))
  tx.pendingToothQs.forEach(q => add('melyik fog ' + q.what))
  tx.ambQuestions.forEach(q => add(q.phrase))
  tx.lifeOpen.forEach(n => add(n.text))
  tx.sideConflicts.forEach(c => add(`${c.said} ${c.n}`))
  tx.planAsks.forEach(a => add(a.text))
  tx.shadeAsks.forEach(a => add('fogszin'))
  return { qs, shown: [] }
}
const cases = csop ? groupCases(set0 === 'vizsga' ? 'vizsga' : 'fejl') : uj ? examCases() : ujFejl ? examCases(devSentences()) : build(set)
const { useDictStore } = await import('../app/stores/dict')
const dictS = useDictStore()
/** a csoportos eset előkészítése: korábbi kezelések (válaszokkal), előjegyzés, korábbi diktálás – a mért állapot az utolsó diktálás utáni */
function answerAll(ans = {}) {
  for (let k = 0; k < 6; k++) {
    const q = tx.askBlock.questions.find(v => ans[v.key.split(':')[0]] !== undefined || v.suggested !== undefined)
    if (!q) break
    tx.answerAsk(q.key, ans[q.key.split(':')[0]] ?? q.suggested)
  }
}
function dictate(text) { tx.s.askN = 0; tx.s.askLater = {}; tx.setText(text, 0); tx.applyParse() }
function prep(c) {
  dictS.s.answers = []; db.drafts = []
  ;(c.hist || []).forEach(h => { tx.startNew('merce', { fresh: true }); dictate(h.text); answerAll(h.ans); db.drafts = [] })
  if (c.plan) { const id = 'merce-appt-' + c.id; db.appointments = db.appointments.filter(a => a.id !== id); db.appointments.push({ id, patientId: 'merce', doctorId: db.doctors[0].id, roomId: db.rooms?.[0]?.id || 'r', date: '2027-01-01', start: '09:00', dur: 30, buffer: 0, typeIds: [...new Set(c.plan.map(i => i.typeId))], note: '', remind: 'none', created: '', items: c.plan.map(i => ({ ...i, surfaces: [] })) }); tx.startFromAppointment(id) }
  else tx.startNew('merce', { fresh: true })
  let t = ''
  ;(c.prev || []).forEach(p => { t = (t + ' ' + p).trim(); dictate(t); answerAll(c.prevAns || {}) })
  const full = (t + ' ' + c.text).trim(); dictate(full)
  return full
}
const R = { elem: 0, jo: 0, jelzett: 0, szotlan: 0, teves: 0, kerdes: 0, felesleges: 0, koppintas: 0, n: cases.length, hibatlan: 0, szotlanDiktalas: 0, tevesDiktalas: 0, halo: 0, haloTalalt: 0, feleslegesUj: 0, eloreJo: 0, felHalo: 0, felSor: 0, kinalatHiba: 0, kinalatKerdes: 0, tevesKov: 0, kovetkeztetve: 0 }
const kinalatHibak = [], by = {}, worst = [], distQ = {}, causes = Object.fromEntries(CAUSES.map(k => [k, 0]))
const tag = (k, v, f) => { const g = (by[k] ||= {}), o = (g[v] ||= { elem: 0, szotlan: 0, teves: 0, kerdes: 0, n: 0, tevesKov: 0, felesleges: 0, koppintas: 0 }); Object.entries(f).forEach(([a, b]) => { o[a] += b }) }
for (const c of cases) {
  if (csop) c.text = prep(c); else { tx.startNew('merce'); tx.setText(c.text, 0); tx.applyParse() }
  const done = tx.doneItems.map(i => ({ tooth: i.tooth, type: i.typeId, used: false }))
  const sug = tx.suggestList.map(g => ({ tooth: g.tooth, type: g.typeId }))
  const mats = Object.keys(tx.parsed.qty)
  const tm = tx.parsed.typeMat || [], later = tx.parsed.nextMats || []
  const base = id => db.types.find(t => t.id === id)?.variantOf || id
  const sc = { fix, base, isVariant: id => !!db.types.find(t => t.id === id)?.variantOf }
  const sig = signals(), rowQ = tx.askBlock ? 0 : tx.rowsReview
  const sigQ = sig.qs.map(q => ({ ...q, t: flat(q.text), hit: false })), sigS = sig.shown.map(flat)
  let lost = 0, flagged = 0, okN = 0
  const silent = []
  for (const w of c.want) {
    R.elem++
    const words = flat(w.said).split(' ').filter(x => x.length >= 4 && !/^(ampull|felhaszn|ragaszt|alabel|cemente|eltavol|zaras|paszta|milliliter)/.test(x)).map(x => x.slice(0, 5))
    const tn = w.k === 'op' ? flat(db.types.find(t => t.id === w.type)?.name).slice(0, 7) : ''
    const cover = t => words.some(x => t.includes(x)) || (!!tn && t.includes(tn))
    let ok = false
    if (w.k === 'op') ok = opOk(sc, c, w, done, sug)
    else if (w.k === 'mat') ok = mats.includes(w.item) || tm.includes(w.item) || later.includes(w.item)
    if (ok) { okN++; R.jo++; continue }
    const q = sigQ.filter(x => cover(x.t) || (w.k === 'op' && w.tooth !== null && x.teeth?.includes(w.tooth)))
    // félrehallott szó: a jelzés az elhangzott (torzított) alakot mutatja – az érintett szövegrész bármely, a mondatban torzított szava
    const garbled = () => { const t = flat(c.text).split(' '); const near = t.filter(x => words.some(y => x.length >= 4 && lev(x.slice(0, 5), y) <= 2)).map(x => x); return near }
    const g = q.length || sigS.some(cover) ? [] : garbled()
    const q2 = q.length ? q : sigQ.filter(x => g.some(y => x.t.includes(y)))
    q2.forEach(x => { x.hit = true; (x.ws ||= []).push(w) })
    if (q2.length || sigS.some(cover) || sigS.some(t => g.some(y => t.includes(y)))) { flagged++; R.jelzett++ } else { lost++; R.szotlan++; causes[silentCause(sc, w, done, sug)]++; silent.push(`${w.k}:${w.tooth ?? ''}:${w.type || w.item || w.name}`) }
  }
  const ops = c.want.filter(w => w.k === 'op')
  const wrong = [
    ...done.filter(d => !doneWanted(sc, ops, d) && !allowed(d, c)).map(d => `${d.tooth}:${d.type}`),
    ...sug.filter(d => !ops.some(w => w.next && w.tooth === d.tooth && typeOk(sc, d.type, w.type)) && !(d.tooth === null) && !/kontroll/.test(d.type)).map(d => `köv ${d.tooth}:${d.type}`),
    ...mats.filter(m => !c.want.some(w => w.k === 'mat' && w.item === m) && !matAllowed(m, c)).map(m => `anyag:${m}`),
  ]
  const realQ = sigQ.filter(x => !x.net)
  const nq = realQ.length + rowQ, extra = sigQ.filter(x => !x.hit).length + rowQ
  const tapN = realQ.filter(x => !x.pre).length + (realQ.some(x => x.pre) ? 1 : 0) + rowQ
  // v2.30 2. pont 1.: felesleges kérdés (új meghatározás) = a régi (egyetlen hiányzó elemre sem vonatkozó kérdés, háló-sor) + az a kérdés, amelyre a helyes válasz
  // az előre kijelölt érték volt, vagy a meglévő adatokból egyértelműen következett (a fogkérdés egyetlen felajánlott, illő foga a helyes)
  const answerOf = w => (w.k === 'op' ? (w.tooth != null ? String(w.tooth) : null) : w.k === 'mat' ? w.item : null)
  const redundant = realQ.filter(x => x.hit && (x.ws || []).some(w => { const a = answerOf(w); if (a == null) return false; if (x.sug !== undefined && x.sug === a) return true; return !!x.fog && Array.isArray(x.offer) && new Set(x.offer).size === 1 && String(x.offer[0]) === a }))
  R.feleslegesUj += extra + redundant.length; R.eloreJo += redundant.length; R.felHalo += sigQ.filter(x => !x.hit && x.net).length; R.felSor += rowQ
  // v2.30 1. pont 4. (B-169): a fogválasztó kínálata – a fog nélkül maradt, érvényességi adattal bíró kezelés kérdése csak illő fogat kínálhat
  realQ.filter(x => x.fog && x.offer && (x.ws || []).some(w => w.k === 'op' && w.tooth == null && toothScopeOf(db.types, w.type))).forEach(x => {
    R.kinalatKerdes++; const sc = (x.ws || []).map(w => toothScopeOf(db.types, w.type)).find(Boolean)
    if (!x.offer.length || x.offer.some(n => !fitsToothScope(sc, n))) { R.kinalatHiba++; kinalatHibak.push(`${c.text} → ${x.offer.join(',')}`) }
  })
  R.halo += sigQ.length - realQ.length; R.haloTalalt += sigQ.filter(x => x.net && x.hit).length
  // v2.30b: a téves következtetés – a „következtetve” jelölésű (kérdés nélkül bekerült) érték hibás tételt adott
  const inf = new Set((tx.inferredMarks || []).flatMap(m => m.pairs || []).map(k => k.replace(/^null:/, 'null:')))
  const wrongInf = done.filter(d => inf.has(`${d.tooth}:${d.type}`) && !doneWanted(sc, ops, d)).length + sug.filter(d => inf.has(`next:${d.tooth}:${d.type}`) && !ops.some(w => w.next && w.tooth === d.tooth && typeOk(sc, d.type, w.type))).length
  R.tevesKov += wrongInf; R.kovetkeztetve += (tx.inferredMarks || []).length
  R.teves += wrong.length; R.kerdes += nq; R.felesleges += extra; R.koppintas += tapN
  distQ[nq] = (distQ[nq] || 0) + 1
  if (!lost && !wrong.length) R.hibatlan++
  if (lost) R.szotlanDiktalas++
  if (wrong.length) R.tevesDiktalas++
  Object.entries(c.tags).forEach(([k, v]) => tag(k, v, { elem: c.want.length, szotlan: lost, teves: wrong.length, kerdes: nq, n: 1, tevesKov: wrongInf, felesleges: extra + redundant.length, koppintas: tapN }))
  if (lost || wrong.length || extra || (csop && sigQ.length)) worst.push({ id: c.id, text: c.text, szotlan: silent, teves: wrong, kerdes: sigQ.map(x => (x.hit ? '' : '! ') + x.text.slice(0, 90)), mutat: sig.shown, ...(csop ? { kovetkeztetve: (tx.inferredMarks || []).map(m => `${m.src}: ${m.label}`) } : {}) })
}
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length] }
/** a mondatban mellékesen kimondott, nem várt elemként listázott művelet (polírozás, kontroll; a kalcium-hidroxid betét díjtétele; a felületi kezelés) */
function allowed(d, c) { const t = norm(c.text); return (d.type === 'kontroll' && /kontroll/.test(t)) || (d.type === 'gy04' && /kalcium/.test(t)) || (d.type === 'im06' && /bio-?oss/i.test(c.text)) || (d.type === 'fluoridalas' && /fluorid/.test(t)) || (d.type === 'cementezes' && /ragasztocement|cementez/.test(t)) || (d.type === 'to04' && /alabelel/.test(t)) }
/** a művelet nevében mellékesen kimondott anyag (implantátum, kompozit, lenyomat, varrat, ideiglenes tömőanyag, tű) */
function matAllowed(m, c) { const t = norm(c.text); return (/^impl/.test(m) && /implant/.test(t)) || (m === 'leny' && /lenyomat/.test(t)) || (m === 'ideig' && /ideiglenes/.test(t)) || (/^komp3?$/.test(m) && /kompozit/.test(t)) || (m === 'cement' && /cement/.test(t)) || (m === 'obl' && /oblit/.test(t)) || (m === 'polir' && /poliroz/.test(t)) || (m === 'gutta' && /gyokertom/.test(t)) }
const p1 = (a, b) => Math.round(a / Math.max(1, b) * 1000) / 10, p2 = (a, b) => Math.round(a / Math.max(1, b) * 100) / 100
const out = { keszlet: set, szamolas: fix ? 'javított (v2.27)' : 'régi', diktalas: R.n, kimondottElem: R.elem, helyes: `${R.jo} (${p1(R.jo, R.elem)}%)`, jelzett: `${R.jelzett} (${p1(R.jelzett, R.elem)}%)`, szotlanVeszteseg: `${R.szotlan} (${p1(R.szotlan, R.elem)}%)`, szotlanDiktalas: `${R.szotlanDiktalas} (${p1(R.szotlanDiktalas, R.n)}%)`, tevesTetel: R.teves, tevesDiktalas: `${R.tevesDiktalas} (${p1(R.tevesDiktalas, R.n)}%)`,
  feleslegesKerdes: R.felesleges, feleslegesPerDiktalas: p2(R.felesleges, R.n), feleslegesUj: R.feleslegesUj, feleslegesUjPerDiktalas: p2(R.feleslegesUj, R.n), eloreKijeloltJo: R.eloreJo, feleslegesBontas: { haloSorTalalatNelkul: R.felHalo, sorAtnezes: R.felSor, kerdesTalalatNelkul: R.felesleges - R.felHalo - R.felSor, eloreKijeloltJo: R.eloreJo }, kinalat: `${R.kinalatKerdes - R.kinalatHiba}/${R.kinalatKerdes} illő`, szotlanOkok: causes, haloSor: R.halo, haloTalalt: R.haloTalalt, kerdesPerDiktalas: p2(R.kerdes, R.n), koppintasPerDiktalas: p2(R.koppintas, R.n), kerdesEloszlas: distQ, hibatlanDiktalas: `${R.hibatlan} (${p1(R.hibatlan, R.n)}%)`, kovetkeztetve: R.kovetkeztetve, tevesKovetkeztetes: R.tevesKov, bontas: Object.fromEntries(Object.entries(by).map(([k, g]) => [k, Object.fromEntries(Object.entries(g).map(([v, o]) => [v, `szótlan ${o.szotlan}/${o.elem}, téves ${o.teves}, kérdés ${p2(o.kerdes, o.n)}` + (csop ? `, koppintás ${p2(o.koppintas, o.n)}, felesleges ${o.felesleges}, téves következtetés ${o.tevesKov}` : '')]))])) }
console.log(JSON.stringify(out, null, 1))
const save = process.argv.find(a => a.startsWith('--ment='))?.slice(7)
if (save) writeFileSync(save, JSON.stringify(out, null, 1) + '\n')
if (process.argv.includes('--hibak') && (set === 'fejl' || set === 'uj-fejl')) writeFileSync('/tmp/merce-kinalat.json', JSON.stringify(kinalatHibak, null, 1))
// a vizsgakészlet egyedi mondatai szándékosan nem írhatók ki
if (process.argv.includes('--hibak') && (set === 'fejl' || set === 'uj-fejl' || set === 'csoport-fejl')) writeFileSync('/tmp/merce-hibak.json', JSON.stringify(worst, null, 1))
process.exit(0)
