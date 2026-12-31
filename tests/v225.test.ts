// Demó v2.25 – gyűjtő v2.25 3., 4. pont, 5. pont 1., 1a., 3. alpont és B-133–B-146. Minden beteg- és kezelési adat kitalált.
import { afterEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { approveClarify, clarifyTasks, dropClarify, fillClarify, openClarify } from '../app/utils/clarify'
import { addDays, today } from '../app/utils/dates'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfFacts } from '../app/utils/lfSet'
import { matStem } from '../app/utils/newMaterial'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { seed } from '../app/utils/seed'
import { expiryRows } from '../app/utils/stock'
import { ensureV211 } from '../app/utils/v211'
import { canalNames } from '../app/utils/v211b'
import { closingPick } from '../app/utils/v212'
import { checkProSummary, dropFabricated } from '../app/utils/v213c'
import { buildTasks } from '../app/utils/v22'
import { todoAlerts } from '../app/utils/v24'
import { dropUnsaid } from '../app/utils/v225'
import type { DB, PlannedItem } from '../app/utils/types'
import { PRO_ONLY_SAID, PRO_SYSTEM } from '../worker/index'
import worker from '../worker/index'

const items = defaultItems(), types = defaultTypes(), d = today()
const C = { items, types, statusDict: DEFAULT_STATUS_DICT, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }) }
const F = (t: string) => lfFacts(t, C)
const D = (t: string) => F(t).elvégzett!.slice().sort()
const Q = (t: string) => Object.fromEntries((F(t).mennyiség || []).map(x => x.split('=')))
const news = (t: string) => preprocess(t, { vocab: C.vocab, materials: items, types }).flags.filter(f => f.kind === 'material').map(f => f.data!.name)
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  const db = data.db
  db.patients.push({ ...db.patients[2]!, id: 'p225', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string, plan: PlannedItem[] = []) => { t.startNew('p225'); if (plan.length) { t.s!.planItems = plan; t.s!.hasPlan = true } t.setText(text, 0); t.applyParse() }
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()
  const ask = () => t.askBlock.questions.map(q => q.title)
  const qty = (id: string) => t.rows.filter(r => r.id === id && r.checked).reduce((a, r) => a + r.qty, 0)
  const save = () => { const r = t.approve('done', closingPick(t.closing()!.rows, {})) as { recordId: string }; return db.records.find(x => x.id === r.recordId)! }
  return { data, db, t, dictate, list, ask, qty, save }
}
afterEach(() => { vi.unstubAllGlobals() })
const P = (tooth: number | null, typeId: string): PlannedItem => ({ tooth, typeId, surfaces: [] })

describe('3. pont: lejárati jelzés csak a várhatóan el nem fogyó tételnél', () => {
  function bare(days: number, qty: number, used: number): DB {
    const db = seed(); db.appointments = []; db.records = []; db.movements = used ? [{ id: 'm', item: 'lido', date: addDays(d, -5), qty: -used, kind: 'use', note: '' }] : []
    db.lots = [{ id: 'L', item: 'lido', lot: 'L-1', expiry: addDays(d, days), qty, received: addDays(d, -90), unitPrice: 1 }]; return db
  }
  const lvl = (db: DB) => expiryRows(db).map(r => r.level)
  it('30 napon belül: elfogyó tétel jelzés nélkül (a lapon látszik), megmaradó piros; lejárt mindig piros', () => {
    expect(lvl(bare(20, 10, 160))).toEqual(['green']); expect(lvl(bare(20, 10, 0))).toEqual(['red']); expect(lvl(bare(50, 10, 0))).toEqual(['yellow']); expect(lvl(bare(-1, 10, 160))).toEqual(['red'])
  })
  it('a fogyás csökkenésével (lemondott időpont) a jelzés megjelenik; a jelvény száma követi', async () => {
    const l = await load(), db = l.db, { useInventoryStore } = await import('../app/stores/inventory'), inv = useInventoryStore()
    Object.assign(db, { appointments: [], movements: [], lots: [] }); const n = inv.badge
    db.items.find(i => i.id === 'sav')!.stock = 50
    db.lots.push({ id: 'S', item: 'sav', lot: 'S-1', expiry: addDays(d, 20), qty: 2, received: d, unitPrice: 1 })
    expect(inv.badge).toBe(n + 1)
    db.appointments.push({ id: 'a1', patientId: 'p225', doctorId: db.doctors[0]!.id, date: addDays(d, 3), start: '10:00', dur: 60, buffer: 0, typeIds: ['tomes'], planned: { teeth: [36, 37], surfaces: {} }, note: '', status: 'booked' } as never)
    expect(inv.badge).toBe(n); expect(inv.expiring.find(r => r.lot.id === 'S')?.level).toBe('green')
    db.appointments = []; expect(inv.badge).toBe(n + 1)
  })
})

describe('4. pont: Brilliant Flow külön anyag', () => {
  it('Gradia Flow, márkanév nélküli flow és folyékony kompozit → Gradia Flow; Brilliant / Brillance Flow → saját készlet', () => {
    for (const s of ['Gradia Flow', 'flow', 'folyékony kompozit', 'és flow', 'fölé flow', 'kevés flow']) expect(Q(`36-os gyökérkezelés, ${s}.`), s).toMatchObject({ kompflow: '1' })
    for (const s of ['Brilliant Flow', 'Brillance Flow', 'brilliant flow', 'fölé pedig Brillance Flow']) { const q = Q(`36-os gyökérkezelés, ${s}.`); expect(q.brillflow, s).toBe('1'); expect(q.kompflow, s).toBeUndefined(); expect(news(`36-os gyökérkezelés, ${s}.`), s).toEqual([]) }
  })
  it('ismeretlen márka + flow: „Új anyag”, a Gradia Flow nem fogy – vesszővel, ponttal, írásjel nélkül', () => {
    for (const s of ['36-os tömés, Tetric Flow.', '36-os tömés. Tetric Flow.', '36-os tömés Tetric Flow']) { expect(news(s), s).toEqual(['Tetric Flow']); expect(Q(s).kompflow, s).toBeUndefined() }
  })
  it('migráció: a tárolt adatokhoz bekerül; a saját néven már felvett anyag nem duplázódik', () => {
    const db = seed(); db.items = db.items.filter(i => i.id !== 'brillflow'); ensureV211(db); expect(db.items.filter(i => i.id === 'brillflow')).toHaveLength(1); ensureV211(db); expect(db.items.filter(i => i.id === 'brillflow')).toHaveLength(1)
    const own = seed(); own.movements = []; own.items = own.items.filter(i => i.id !== 'brillflow'); own.items.push({ ...own.items[0]!, id: 'sajat', name: 'Brillance Flow', kw: ['brillance* flow*'] }); ensureV211(own); ensureV211(own)
    expect(own.items.filter(i => /brill/i.test(i.name)).map(i => i.id)).toEqual(['sajat'])
  })
})

describe('5. pont 3.: a számok minden alakja, mind a négy kvadránsban', () => {
  const ORD = ['egyes', 'kettes', 'hármas', 'négyes', 'ötös', 'hatos', 'hetes', 'nyolcas'], CARD = ['egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc'], SF = ['es', 'es', 'as', 'es', 'ös', 'os', 'es', 'as'], TENS = ['tizen', 'huszon', 'harminc', 'negyven']
  for (const [q, names] of [[1, ['jobb felső', 'jobb fent']], [2, ['bal felső', 'bal fenn']], [3, ['bal alsó', 'bal lent']], [4, ['jobb alsó', 'jobb lenn']]] as const) it(`${q}. kvadráns, 1–8`, () => {
    for (let k = 1; k <= 8; k++) for (const s of [...names.flatMap(x => [`${x} ${k}`, `${x} ${k}-${SF[k - 1]}`, `${x} ${CARD[k - 1]}`, `${x} ${ORD[k - 1]}`]), `${q}${k}`, `${q}${k}-${SF[k - 1]}`, TENS[q - 1]! + CARD[k - 1], TENS[q - 1]! + ORD[k - 1]]) expect(D(`${s} gyökérkezelés.`), s).toEqual([`${q}${k}:gyoker`])
  })
  it('a szám mennyiség marad a mértékegység, az anyag előtt', () => {
    expect(F('36-os tömés, jobb alsó két ampulla artikain.').fogszám).toEqual(['36']); expect(Q('46-os foghúzás, két ampulla lidokain, három tampon.')).toMatchObject({ lido: '2', tamp: '3' })
  })
})

describe('5. pont 3.: írásjel-függetlenség (pont / vessző / semmi)', () => {
  const three = (parts: string[]) => [parts.map(p => p[0]!.toUpperCase() + p.slice(1) + '.').join(' '), parts.join(', ') + '.', parts.join(' ')]
  it.each([
    [['bal lent hét kompozit tömés', 'két ampulla artikain']], [['16-os foghúzás', 'sebvarrás']], [['jobb felső négyes gyökérkezelés', 'kalcium-hidroxid paszta', 'bal alsó hatos foghúzás']],
    [['36-os tömés', 'Gradia Flow', 'következő ülésben 37-es gyökérkezelés']], [['24-es barázdazárás', 'bond', 'két hét múlva 25-ös tömés']], [['46-os zárt küret', 'egy ampulla lidokain', '47-es ideiglenes tömés', 'Ionoseal']],
  ])('%j', parts => {
    const f = three(parts).map(t => { const x = F(t); return { e: x.elvégzett!.slice().sort(), j: x.javaslat!.slice().sort(), m: x.mennyiség!.slice().sort() } })
    expect(f[1]).toEqual(f[0]); expect(f[2]).toEqual(f[0]); expect(f[0]!.e.length).toBeGreaterThan(0)
  })
  it.each([['Biokerámia sealer', 'Biokerámia sealer'], ['Sticky bone', 'Sticky bone'], ['teflon zárás', 'Teflon'], ['ragasztás Fuji Plusszal', 'Fuji Plus'], ['Guidor', 'Guidor']])('új anyag: %s', (said, name) => {
    for (const t of three(['26-os gyökérkezelés', said])) expect(news(t), t).toEqual([name])
  })
  it('köznapi mondat, tagadás, pontosítás nem lesz anyag, és nem olvad össze', () => {
    for (const s of ['15-ös foghúzás. Hobby.', '15-ös foghúzás, varrat nélkül.', '15-ös foghúzás. Jól viselte a kezelést.']) expect(news(s), s).toEqual([])
    expect(Q('Két ampulla artikain. Mégis három ampulla artikain.')).toEqual({ amp: '3' })
  })
})

describe('hibák: B-136, B-139, B-143–B-146', () => {
  it('B-136: foganként a saját fogszínű kompozit', () => {
    for (const s of ['16-os tömés. Kompozit. A3-as fogszín. 24-es tömés. Gradia A2.', '16-os tömés, kompozit, A3, 24-es tömés, Gradia A2.', '16-os tömés, A3 fogszín. 24-es tömés, A2 fogszín.']) expect(F(s).anyag!.filter(x => x.startsWith('komp')).sort(), s).toEqual(['komp', 'komp3'])
    expect(Q('16-os tömés. Kompozit. A3-as fogszín. 24-es tömés. Gradia A2.')).toMatchObject({ komp3: '1', komp: '1' })
    expect(Q('16-os tömés, Gradia A2. 24-es tömés, Gradia A2.')).toMatchObject({ komp: '2' })
  })
  it('B-139: „Bal lent hét” = 37', () => { const f = F('Bal lent hét, bukkális nyaki tömés, Gradia A3.'); expect(f.elvégzett).toEqual(['37:tomes']); expect(f.felszín).toEqual(['37V']); expect(f.anyag).toEqual(['komp3']) })
  it('B-143: egybe- és különírva', () => { for (const s of ['teflonzárás', 'teflon zárás']) expect(news(`Jobb alsó hatos gyökérkezelés, ${s}.`), s).toEqual(['Teflon']); expect(news('36-os gyökérkezelés, ideiglenes zárás.')).toEqual([]) })
  it('B-144: a gyökérnév nem felszín, a csatornák a csatornaadatok közé kerülnek', async () => {
    for (const s of ['Jobb alsó hatos gyökérkezelés. Meziobukkális, meziolingvális és disztális gyökér.', '46-os gyökérkezelés, meziobukkális, meziolingvális, disztális csatorna.']) { expect(F(s).felszín, s).toEqual([]); expect(D(s), s).toEqual(['46:gyoker']) }
    expect(canalNames('meziobukkalis, meziolingvalis es disztalis gyoker')).toEqual(['MB', 'ML', 'D']); expect(canalNames('mezialis okkluzalis tomes')).toEqual([])
    const l = await load(); l.dictate('46-os gyökérkezelés. Meziobukkális, meziolingvális és disztális gyökér.')
    expect(l.t.items[0]!.note).toContain('csatornák: MB, ML, D'); expect(l.t.reqMissing.some(m => m.field === 'csatorna')).toBe(false)
    expect(F('46-os meziális okkluzális tömés.').felszín).toEqual(['46M', '46O'])
  })
  it('B-145: a külön mondat nem esik ki', () => {
    const f = F('Jobb felső hatos foghúzás. Sticky bone. Fedésnek szutúra.'); expect(f.elvégzett!.slice().sort()).toEqual(['16:huzas', '16:varras']); expect(f.mennyiség).toEqual(['varrat=1'])
    expect(preprocess('15-ös foghúzás. Biokerámia sealer. Mindjárt jövök ebédelni.', { vocab: C.vocab }).contentRemoved).toEqual(['Mindjárt jövök ebédelni.'])
    for (const s of ['15-ös, 17-es híd. Következő ülésben átadás. Ragasztás Fuji Plusszal.', '15-ös, 17-es híd, következő ülésben átadás, ragasztás Fuji Plusszal.']) expect(F(s).javaslat!.slice().sort(), s).toEqual(['15:cementezes', '17:cementezes'])
  })
  it('B-146: a ragozott név', () => { for (const s of ['Fuji Plusszal', 'Fuji pluszsal', 'Fuji Plus-sal']) expect(news(`15-ös korona rögzítése, ragasztás ${s}.`), s).toEqual(['Fuji Plus']); expect(matStem('cemmel', true, false)).toBe('cem') })
})

describe('B-133: következő alkalomra mondott rögzítés kimondott fog nélkül', () => {
  const S = '15-ös foghúzás. Következő ülésben korona rögzítése.'
  const sug = (l: Awaited<ReturnType<typeof load>>) => l.t.suggestList.map(g => `${g.tooth}:${g.typeId}`)
  it('egy előre beírt korona: az a fog, kérdés nélkül; több: választás; nincs: „melyik fog?”; a kihúzott fogra sosem', async () => {
    const l = await load()
    l.dictate(S, [P(24, 'cementezes')]); expect(sug(l)).toEqual(['24:cementezes']); expect(l.ask()).toEqual([])
    l.dictate(S, [P(24, 'cementezes'), P(26, 'cementezes')]); expect(sug(l)).toEqual(['null:cementezes']); const q = l.t.askBlock.questions[0]!; expect(q.choices.map(c => c.id)).toEqual(['24', '26']); expect(q.suggested).toBeUndefined()
    l.t.answerAsk(q.key, '26'); expect(sug(l)).toEqual(['26:cementezes']); expect(l.ask()).toEqual([])
    for (const s of [S, '15-ös foghúzás, következő ülésben korona rögzítése.', '15-ös foghúzás. Következő ülésben híd rögzítése.']) { l.dictate(s); expect(sug(l), s).toEqual(['null:cementezes']); expect(l.ask(), s).toEqual(['Következő: Korona rögzítése – melyik fog?']) }
  })
  it('a ma koronához előkészített fog egyértelmű', async () => { const l = await load(); l.dictate('15-ös csiszolás koronához. Következő ülésben korona rögzítése.'); expect(sug(l)).toEqual(['15:cementezes']); expect(l.ask()).toEqual([]) })
})

describe('B-134: az összefoglalóba csak elhangzott vagy rögzített tény kerülhet', () => {
  const S = { dictated: '26-os okkluzális kompozit tömés, A2. Érzéstelenítés két ampulla artikainnal.', facts: ['Elvégzett kezelés: 26-os fog – Esztétikus (kompozit) tömés (O).', 'Felhasznált anyag: Artikain 2 ampulla'], teeth: [26], doneKw: ['tomes*'] }
  const OK = 'A 26-os fogon okkluzális kompozit tömés készült, A2 színnel, két ampulla artikain érzéstelenítésben.'
  it.each(['A beteget tájékoztattam a kezelésről.', 'A páciens a beavatkozásba beleegyezett.', 'A kezelés szövődmény nélkül zajlott.', 'A beteg jól tolerálta a beavatkozást.', 'Otthoni utasításokkal elláttuk.', 'A beavatkozás sikeres volt.', 'Kofferdam izolálást alkalmaztunk.'])('kiesik: %s', x => {
    const r = dropFabricated(`${OK} ${x}`, S); expect(r.text).toBe(OK); expect(r.removed).toEqual([x]); expect(checkProSummary(`${OK} ${x}`, S).ok).toBe(false)
  })
  it('elhangzott vagy rögzített tény marad; a vegyes mondatból csak a ki nem mondott rész esik ki', () => {
    const x = 'A beteget tájékoztattam a kezelésről.'
    expect(dropFabricated(`${OK} ${x}`, { ...S, dictated: S.dictated + ' A beteget tájékoztattam.' }).text).toContain(x)
    expect(dropFabricated(`${OK} A páciens írásban beleegyezett.`, { ...S, facts: [...S.facts, 'Aláírt beleegyező nyilatkozat: Tömés'] }).removed).toEqual([])
    expect(dropUnsaid('A 26-os fog tömését elkészítettük, és a beteget tájékoztattuk.', S).text).toBe('A 26-os fog tömését elkészítettük.')
    expect(dropFabricated(OK, S)).toEqual({ text: OK, removed: [] })
  })
  it('a Worker is tiltja (prompt) és ellenőrzi (válasz)', async () => {
    expect(PRO_SYSTEM).toContain(PRO_ONLY_SAID)
    const env = { AI: { run: async () => ({ response: JSON.stringify({ text: `${OK} A beteget tájékoztattam a kezelésről.` }) }) }, ASSETS: { fetch: async () => new Response('') } }
    const r = await (worker as { fetch: (r: Request, e: unknown, c: unknown) => Promise<Response> }).fetch(new Request('https://molio.test/api/osszefoglalo/szakmai', { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://molio.test' }, body: JSON.stringify({ dictated: S.dictated, facts: S.facts, teeth: S.teeth }) }), env, { waitUntil() {}, passThroughOnException() {} })
    const j = await r.json() as { ok: boolean; text: string; removed: string[] }; expect(j.ok).toBe(true); expect(j.text).toBe(OK); expect(j.removed).toEqual(['A beteget tájékoztattam a kezelésről.'])
  })
})

describe('B-137, B-138: hangfelvétel betöltése', () => {
  it('B-137: minden felvétel üres kezeléssel indul, a korábbi piszkozat megmarad', async () => {
    const l = await load(); l.t.startNew('p225'); l.t.setText('16-os tömés.', 0); l.t.saveDraft()
    l.t.startNew('p225', { fresh: true }); expect(l.t.s!.text).toBe(''); expect(l.t.restored).toBe(false)
    l.t.setText('24-es tömés.', 0); l.t.applyParse(); l.t.saveDraft(); expect(l.db.drafts.filter(x => x.patientId === 'p225').map(x => x.text).sort()).toEqual(['16-os tömés.', '24-es tömés.'])
    l.save(); expect(l.db.drafts.filter(x => x.patientId === 'p225').map(x => x.text)).toEqual(['16-os tömés.'])
    l.t.startNew('p225'); expect(l.t.s!.text).toBe('16-os tömés.')
    expect(src('../app/stores/fileDict.ts').match(/fresh: true/g)).toHaveLength(2)
  })
  it('B-138: a csak pontokból álló felismerés nem szöveg', async () => { await load(); const { spokenText } = await import('../app/stores/voice'); expect(spokenText(' . . . . .')).toBe(''); expect(spokenText('36-os.')).toBe('36-os.') })
})

describe('5. pont 1., 1a.: kérdésblokk – semmi nem vész el szó nélkül', () => {
  it('B-141: fog nélküli, foghoz kötött kezelés – „melyik fog?”, előre kijelölt válasz, díj és csomag nélkül; a válasz után rendes tétel', async () => {
    const l = await load(); l.dictate('Gyökérkezelés, két ampulla artikain.')
    expect(l.ask()).toEqual(['Gyökérkezelés – melyik fog?']); const q = l.t.askBlock.questions[0]!; expect(q.suggested).toBeUndefined(); expect(q.heard).toBe('Gyökérkezelés'); expect(l.t.itemTotal).toBe(0)
    l.t.answerAsk(q.key, '46'); expect(l.list()).toEqual(['46:gyoker']); expect(l.t.itemTotal).toBeGreaterThan(0); expect(l.ask()).toEqual([])
  })
  it('minden foghoz kötött díjtétel kérdez fog nélkül kimondva', async () => {
    const l = await load()
    for (const [say, id] of [['Tömés', 'tomes'], ['Foghúzás', 'huzas'], ['Gyökérkezelés', 'gyoker'], ['Ideiglenes tömés', 'ideigtomes'], ['Barázdazárás', 'sz05'], ['Kerámia héj', 'fe04'], ['Csonkfelépítés', 'ko09'], ['Zárt küret', 'pa02'], ['Varratszedés', 'varratszedes'], ['Korona eltávolítása', 'ko06']] as const) { l.dictate(`${say}.`); expect(l.t.askBlock.questions.map(q => [q.group, q.hold?.typeIds]), say).toEqual([['fog', [id]]]); expect(l.t.doneItems, say).toEqual([]) }
  })
  it('más műveletű fogra nem kerül át; az egyetlen illő előjegyzés kérdés nélkül eldönti, több illőnél választás', async () => {
    const l = await load(); l.dictate('36-os tömés. Jobb gyökérkezelés.'); expect(l.list()).toEqual(['36:tomes']); expect(l.ask()).toEqual(['Gyökérkezelés – melyik fog?'])
    l.dictate('Gyökérkezelés.', [P(46, 'gyoker')]); expect(l.ask()).toEqual([]); expect(l.list()).toEqual(['46:gyoker'])
    l.dictate('Gyökérkezelés.', [P(46, 'gyoker'), P(36, 'gyoker')]); expect(l.t.askBlock.questions[0]!.choices.map(c => c.id)).toEqual(['46', '36'])
  })
  it('legfeljebb 3 kérdés, fog › kezelés › anyag; egyetlen „Rendben”; a kimaradó tisztázandó, nem vész el', async () => {
    const l = await load(); l.dictate('Gyökérkezelés. Cerabone. Guidor. Teflon zárás. Biokerámia sealer.')
    expect(l.t.askBlock.questions).toHaveLength(3); expect(l.t.askBlock.questions.map(q => q.group)).toEqual(['fog', 'anyag', 'anyag']); expect(l.t.askBlock.rest).toHaveLength(2)
    l.t.acceptAsks(); expect(l.db.items.some(i => i.name === 'Cerabone')).toBe(false); expect(l.t.askBlock.questions.length).toBeLessThanOrEqual(2) // B-170: a „Rendben” nem vesz fel új anyagot, a még fel nem tett kettő kerül sorra
    expect([...l.t.askBlock.questions, ...l.t.askBlock.rest].map(q => q.title)).toEqual(expect.arrayContaining(['Gyökérkezelés – melyik fog?', 'Új anyag: Cerabone', 'Új anyag: Teflon', 'Új anyag: Biokerámia sealer']))
  })
  it('a nem értett rész egy sorban látszik, nem kérdez; a köznapi beszéd és a kiszűrt mondat is', async () => {
    const l = await load(); l.dictate('36-os tömés. A vrumbaló traksziját is mellé igazgattuk finoman. Holnap megyünk a Balatonra horgászni.')
    expect(l.ask()).toEqual([]); expect(l.t.askBlock.notUnderstood.join(' | ')).toContain('vrumbaló'); expect(l.t.askBlock.notUnderstood.join(' | ')).toContain('Balatonra')
    l.dictate('36-os tömés, két ampulla artikain.'); expect(l.t.askBlock.notUnderstood).toEqual([]); expect(l.t.askBlock.done).toBe(1)
  })
  it('felület: a régi, szétszórt jelzések helyett egy blokk', () => {
    const k = src('../app/pages/kezeles.vue') + src('../app/components/DictReview.vue')
    for (const x of ['tx.planAsks', 'tx.shadeAsks', 'tx.sideConflicts', 'tx.reqLine', 'data-test="fogszam-kerdes"', 'data-test="ketertelmu-kerdes"', 'data-test="eletszeruseg"', 'data-test="uj-anyag"', 'Megerősítem</button>\n                      <button v-if="tx.toReview"']) expect(k, x).not.toContain(x)
    const a = src('../app/components/dict/AskBlock.vue'); for (const x of ['kerdesek', 'rogzitve', 'kerdes-valasz', 'nem-ertettem', 'kerdes-rendben', '@media (max-width: 640px)']) expect(a).toContain(x)
  })
})

describe('5. pont 1a.: „Tisztázandó” tétel', () => {
  it('a mentést nem akadályozza; a karton és a Teendők mutatja az elhangzott szöveggel; díj és készlet csak pótlás + jóváhagyás után, egyszer', async () => {
    const l = await load(); l.dictate('36-os tömés. Jobb gyökérkezelés.')
    expect(l.t.closing()!.rows.find(r => r.kind === 'clarify')?.text).toBe('1 tisztázandó tétel · díj és készlet nélkül')
    const r = l.save(), c = openClarify(r)[0]!
    expect(r.typeIds).toEqual(['tomes']); expect(c).toMatchObject({ kind: 'fog', typeIds: ['gyoker'], tooth: null, heard: 'Jobb gyökérkezelés' })
    const task = buildTasks(l.db).find(t => t.kind === 'clarify')!; expect(task.detail).toBe('„Jobb gyökérkezelés”'); expect(task.patientId).toBe('p225'); expect(task.status).toBe('pótlásra vár'); expect(todoAlerts(l.db).parts).toContain('1 tisztázandó tétel')
    const fee = r.fee, resz = l.db.items.find(i => i.id === 'resz')!.stock, mv = l.db.movements.length
    expect(approveClarify(l.db, r.id, c.id, 'Dr. X')).toBeNull() // pótlás nélkül nem hagyható jóvá
    expect(fillClarify(l.db, r.id, c.id, { tooth: null }, 'asszisztens')).toBe(false); expect(fillClarify(l.db, r.id, c.id, { tooth: 46 }, 'asszisztens')).toBe(true)
    expect(r.fee).toBe(fee); expect(l.db.movements).toHaveLength(mv); expect(buildTasks(l.db).find(t => t.kind === 'clarify')!.status).toBe('orvosi jóváhagyásra vár')
    const res = approveClarify(l.db, r.id, c.id, 'Dr. X')!; expect(res.fee).toBeGreaterThan(0); expect(res.statusOffer).toEqual({ 46: ['gyokerkezelt'] })
    expect(r.fee).toBe(fee + res.fee); expect(r.items!.filter(i => i.typeId === 'gyoker')).toMatchObject([{ tooth: 46, state: 'done', fee: res.fee }]); expect(l.db.items.find(i => i.id === 'resz')!.stock).toBe(resz - 3)
    expect(approveClarify(l.db, r.id, c.id, 'Dr. X')).toBeNull(); expect(r.fee).toBe(fee + res.fee); expect(l.db.items.find(i => i.id === 'resz')!.stock).toBe(resz - 3)
    expect(c.approved!.by).toBe('Dr. X'); expect(clarifyTasks(l.db)).toEqual([]); expect(r.editLog!.at(-1)!.note).toContain('Orvos jóváhagyta')
  })
  it('anyag: a megválaszolatlan új anyag nem fogy; pótolva és jóváhagyva egyszer; „Nem kell” díj nélkül zár', async () => {
    const l = await load(); l.dictate('36-os tömés. Cerabone. Guidor.'); const r = l.save(); expect(openClarify(r).map(c => [c.kind, c.name])).toEqual([['anyag', 'Cerabone'], ['anyag', 'Guidor']])
    const [a, b] = openClarify(r), it0 = l.db.items.find(i => i.id === 'hemo')!, st = it0.stock
    expect(fillClarify(l.db, r.id, a!.id, { item: 'hemo', qty: 2 }, 'asszisztens')).toBe(true); approveClarify(l.db, r.id, a!.id, 'Dr. X'); expect(it0.stock).toBe(st - 2); expect(r.materials.find(m => m.item === 'hemo')!.qty).toBe(2)
    expect(dropClarify(l.db, r.id, b!.id, 'Dr. X')).toBe(true); expect(openClarify(r)).toEqual([]); expect(approveClarify(l.db, r.id, b!.id, 'Dr. X')).toBeNull()
  })
  it('a következő alkalom tisztázott foga a javasolt kezelésre kerül, díj és készlet nélkül', async () => {
    const l = await load(); l.dictate('15-ös foghúzás. Következő ülésben korona rögzítése.'); const r = l.save(), c = openClarify(r)[0]!, fee = r.fee; expect(c.next).toBe(true)
    fillClarify(l.db, r.id, c.id, { tooth: 24 }, 'asszisztens'); expect(approveClarify(l.db, r.id, c.id, 'Dr. X')!.fee).toBe(0); expect(r.fee).toBe(fee); expect(l.db.suggestions.filter(x => x.recordId === r.id && x.typeId === 'cementezes').map(x => x.tooth)).toEqual([24])
  })
  it('a régi kezelések (mező nélkül) gond nélkül megnyílnak', async () => { const l = await load(); expect(l.db.records.every(r => r.clarify === undefined)).toBe(true); expect(clarifyTasks(l.db)).toEqual([]); l.t.editRecord(l.db.records[0]!.id); expect(l.t.askBlock.questions).toEqual([]); expect(l.t.askBlock.rest).toEqual([]) })
})

describe('ellenőrzés: a valódi felvételek félrehallott részei nem vesznek el szó nélkül (minta és szótár nem készült rájuk)', () => {
  it.each([['Baland hét bukkál is nyakítom és Rádio A3.'], ['Jobban sohatos gyökérkezelés.'], ['Bal fenn 4. Okluzodisztális tömés. Grádia A2 poszteriorral. A láb élelésnek ionoszil.']])('%s', async s => {
    const l = await load(); l.dictate(s); const b = l.t.askBlock
    expect(b.questions.length + b.notUnderstood.length + (l.qty('ionoseal') ? 1 : 0), s).toBeGreaterThan(0)
  })
  it('a mérce és a program forrásában nincs rájuk szabott alak', () => { for (const f of ['../app/utils/dict/segment.ts', '../app/utils/dict/baseData.ts', '../app/utils/dict/pipeline.ts', '../app/utils/parser.ts', '../app/utils/v220.ts']) expect(src(f), f).not.toMatch(/baland|nyakit|sohatos|(?<!a)lab ?eleles|radio/i) })
})

describe('visszalépések a v2.24-hez képest (különbségi ellenőrzés)', () => {
  it('a félrehallott szó a szószerkezetében javul: korona eltávolítása marad, nem koronaelőkészítés', async () => {
    const l = await load()
    for (const s of ['Jobb alsó hatos korona eltávolíbtása.', 'Jobb alsó hatos korona eltásvolítása.', 'Jobb alsó hatos korona eltávolítáksa.']) { l.dictate(s); expect(l.list(), s).toEqual(['46:ko06']) }
    l.dictate('46-os korona brekegése.'); expect(l.t.askBlock.notUnderstood.join()).toContain('korona brekegése')
  })
  it('egy kimondott mennyiség egyszer számít; nyitott kérdés alatt más anyag nem fogy helyette', async () => {
    const l = await load()
    for (const w of ['livokain', 'lidogain', 'lidokaim']) {
      l.dictate(`46-os ideiglenes tömés, egy ampulla ${w}.`); expect(l.t.parsed.qty, w).toEqual({ lido: 1 }); expect(l.qty('amp'), w).toBe(0)
      const r = l.save(); expect(r.materials.some(m => ['amp', 'lido'].includes(m.item)), w).toBe(!openClarify(r).length)
    }
  })
  it('eltávolított korona melletti ragasztás nem rögzítés; a kimondott fogra nem terjed át a másik fog művelete', async () => {
    const l = await load()
    for (const s of ['42-es korona eltávolítása. Ragasztás Fuji Plusszal.', '42-es korona eltávolítása, ragasztás Fuji Plusszal.', '42-es korona eltávolítása ragasztás Fuji Plusszal']) { l.dictate(s); expect(l.list(), s).toEqual(['42:ko06']) }
    l.dictate('Jobb fent nyolc brekegés, jobb lenn kettő barázdazárás.'); expect(l.list()).toEqual(['42:sz05'])
    l.dictate('Bal alsó hét brekegés. A bal brekő gyökérkezelés.'); expect(l.list()).toEqual([]); expect(l.ask()).toContain('Gyökérkezelés – melyik fog?')
  })
  it('a törzsadatbeli flow-márka félrehallva nem új anyag; a következő alkalom műveletnév nélkül is külön mondatrész', () => {
    for (const [w, id] of [['Grdia', 'kompflow'], ['Grada', 'kompflow'], ['Brillant', 'brillflow']] as const) { expect(news(`37-es gyökérkezelés, ${w} Flow.`), w).toEqual([]); expect(Q(`37-es gyökérkezelés, ${w} Flow.`)[id], w).toBe('1') }
    expect(news('37-es tömés, Tetric Flow.')).toEqual(['Tetric Flow'])
    expect(D('44-es periapikális röntgen következő ülésben 25-ös brekegés')).toEqual(['44:rtg'])
    expect(D('A bal felső hat fogoz gyökérkezelés.')).toEqual(['26:gyoker'])
  })
  it('„Nem értettem”: a teljesen feldolgozott szakasz nem szerepel, a maradék igen; a kérdésben a törzsadatbeli név', async () => {
    const l = await load(), nu = () => l.t.askBlock.notUnderstood
    for (const s of ['16-os foghúzás. Fedésnek szutúra.', '24-es tömés. Grádia A2 poszteriorral.', 'Két tömés, 36-os és 37-es, mindkettő A2.']) { l.dictate(s); expect(nu(), s).toEqual([]) }
    l.dictate('24-es tömés. Fedésnek brekegő masszát kentünk.'); expect(nu().length + l.ask().length).toBeGreaterThan(0)
    l.dictate('24-es tömés. Ionoszil.'); expect(l.ask()[0]).toMatch(/^„ionoszil” = Ionoseal\??$/)
  })
})
