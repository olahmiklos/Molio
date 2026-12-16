// Demó v2.21 – B-107–B-113 és a v2.21 gyűjtő 2. pontja. Minden mondat kitalált (a nyelvi jelenség azonos, az adat nem).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve
import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import worker from '../worker/index'
import { addDays, today } from '../app/utils/dates'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { allowedTeeth, cleanHints, nextStepFrom, pairLabels, recordedMat, saidMaterials, screenAiTeeth, toothHints } from '../app/utils/v221'
import { toothMats } from '../app/utils/v217'
import { cartonPdf } from '../app/utils/pdf'
import { pdfText } from './helpers/pdfText'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string
const items = defaultItems(), types = defaultTypes()
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { useDictStore } = await import('../app/stores/dict')
  const data = useDataStore(); await data.load()
  const t = useTreatmentStore(), p = data.db.patients[2]!
  const dictate = (text: string) => { t.startNew(p.id); t.setText(text, 0); t.applyParse() }
  return { data, t, p, dictate, dict: useDictStore() }
}
type T = Awaited<ReturnType<typeof load>>['t']
type AiItem = { tooth: number | null; typeId: string; status: string }
const done = (...l: [number | null, string][]): AiItem[] => l.map(([tooth, typeId]) => ({ tooth, typeId, status: 'done' }))
/** AI-válasz a hálózat kihagyásával; a visszaadott érték az elküldött kérés */
async function ai(L: Awaited<ReturnType<typeof load>>, result: { items?: AiItem[]; materials?: { item: string; qty: number }[]; dropped?: string[] }) {
  let sent: any
  vi.stubGlobal('navigator', { onLine: true })
  vi.stubGlobal('fetch', vi.fn(async (_u: string, init?: { body?: string }) => { sent = JSON.parse(init!.body!); return new Response(JSON.stringify({ ok: true, model: 'x', result: { items: [], materials: [], ...result } })) }))
  L.dict.init(); L.dict.s.prefs.ai = true
  await L.t.runAi(); expect(L.t.s!.ai.state).toBe('done')
  return sent
}
const cards = (t: T) => t.pendingFlags.filter(f => f.kind === 'ai')
afterEach(() => { vi.unstubAllGlobals() })

/** a Worker értelmező végpontja hamis modellel */
async function ask(body: Record<string, unknown>, result: unknown) {
  let msgs: { content: string }[] = []
  const env = { AI: { run: async (_m: string, i: any) => { msgs = i.messages; return { response: JSON.stringify(result) } } }, ASSETS: { fetch: async () => new Response('') } }
  const r = await worker.fetch(new Request('https://teszt-molio.example.dev/api/diktalas/ertelmezes', { method: 'POST', headers: { origin: 'https://teszt-molio.example.dev', 'content-type': 'application/json', 'x-molio-device': 'd' + Math.random() }, body: JSON.stringify(body) }), env as never)
  return { j: await r.json() as any, system: msgs[0]!.content, user: msgs[1]!.content }
}

describe('B-107: az AI a szabályalapú értelmező fogszámait kapja', () => {
  it('kvadráns + pozíció → FDI; tartomány; fog nélkül a tervezett fogak', () => {
    expect(toothHints('Jobb fönt 5, okkluzális tömés. Bal alul 3, foghúzás.')).toEqual([{ said: 'jobb felso 5', n: 15 }, { said: 'bal also 3', n: 33 }])
    expect(allowedTeeth('13-tól 15-ig híd.').sort()).toEqual([13, 14, 15])
    expect(allowedTeeth('Okkluzális tömés.', [47, null])).toEqual([47]); expect(allowedTeeth('Jobb fönt 5, tömés.', [47])).toEqual([15])
    expect(screenAiTeeth(done([15, 'tomes'], [36, 'tomes'], [null, 'opg']), [15])).toEqual({ items: done([15, 'tomes'], [null, 'opg']), dropped: ['tomes'] })
    expect(cleanHints([{ said: 'bal "also" 3\n', n: 33 }, { said: 'x', n: 99 }, null])).toEqual([{ said: 'bal  also  3', n: 33 }])
  })
  it('a téves fogra tett AI-tétel kiesik, a szabály tétele nem lesz „hiányzó”: nincs kártya; a kérésben a fogszámok', async () => {
    const L = await load(); L.dictate('Jobb fönt 5, okkluzális tömés. Bal alul 3, foghúzás.')
    const sent = await ai(L, { items: done([36, 'tomes'], [36, 'huzas']) })
    expect(sent.teeth.sort()).toEqual([15, 33]); expect(sent.hints.map((h: { n: number }) => h.n)).toEqual([15, 33])
    expect(cards(L.t)).toEqual([]); expect(L.t.doneItems.map(i => [i.tooth, i.typeId])).toEqual([[15, 'tomes'], [33, 'huzas']])
    // egy tétel jó, egy téves; fog nélküli AI-tétel; a Workeren kiesett tétel
    for (const r of [{ items: done([15, 'tomes'], [36, 'huzas']) }, { items: done([15, 'tomes'], [null, 'huzas']) }, { items: done([15, 'tomes']), dropped: ['huzas'] }]) { await ai(L, r); expect(cards(L.t)).toEqual([]) }
    // v2.22 (B-117): a szó szerint elhangzott tétel az AI hiánya miatt nem kérdés; az AI által talált, kihagyott tétel igen
    await ai(L, { items: done([15, 'tomes']) }); expect(cards(L.t)).toEqual([])
    // v2.23 (B-125): a ki nem mondott művelet (varrat) kiesik
    await ai(L, { items: done([15, 'tomes'], [33, 'huzas'], [33, 'varras']) }); expect(cards(L.t)).toEqual([])
  })
  it('Worker: a prompt az átszámítást és a fogszámokat tartalmazza, a le nem vezethető tétel kiesik (régi kliensnél is)', async () => {
    const tl = types.map(t => ({ id: t.id, name: t.name, code: t.code })), text = 'Jobb fönt 5, okkluzális tömés.'
    const a = await ask({ text, types: tl, items: [], teeth: [15], hints: toothHints(text) }, { items: done([36, 'tomes'], [15, 'tomes']), materials: [] })
    expect(a.system).toContain('bal alsó n = 3n'); expect(a.system).not.toContain('"tooth":36'); expect(a.user).toContain('„jobb felso 5” = 15')
    expect(a.j.result.items).toEqual(done([15, 'tomes'])); expect(a.j.result.dropped).toEqual(['tomes'])
    const b = await ask({ text, types: tl, items: [] }, { items: done([36, 'tomes']) })
    expect(b.j.result.items).toEqual([]); expect(b.j.result.dropped).toEqual(['tomes'])
  })
})

describe('B-108: rokon műveletek, híd', () => {
  it('Gyökérkezelés ↔ Gyökérkezelés, első ülés: egy kérdés, két megkülönböztethető választás', async () => {
    const L = await load(); L.dictate('15-ös gyökérkezelés.')
    await ai(L, { items: done([15, 'gy01']) })
    expect(cards(L.t)).toHaveLength(1); expect(cards(L.t)[0]!.choices.map(c => c.label)).toEqual(['Gyökérkezelés', 'Gyökérkezelés, első ülés'])
    L.t.resolveFlag(cards(L.t)[0]!, 'ai'); expect(L.t.doneItems.map(i => [i.tooth, i.typeId])).toEqual([[15, 'gy01']]); expect(cards(L.t)).toEqual([])
    expect(pairLabels('Foghúzás', 'Nehéz foghúzás (fogszétvágással)')).toEqual(['Foghúzás', 'Nehéz foghúzás'])
  })
  it('kimondott híd és fogelőkészítés: nincs kérdés, bármelyik tagra teszi az AI', async () => {
    const L = await load(); L.dictate('14-es és 16-os csiszolás, híd, lenyomat.')
    const n = L.t.doneItems.length
    for (const r of [done([16, 'hid']), done([14, 'hid'], [16, 'hid']), done([16, 'hid'], [14, 'korona'], [16, 'korona']), done([14, 'hid'], [15, 'hid'])]) { await ai(L, { items: r }); expect(cards(L.t).map(f => f.title)).toEqual([]) }
    expect(L.t.doneItems).toHaveLength(n)
  })
  it('csak híd hangzott el: a tagokra adott korona egy kérdés', async () => {
    const L = await load(); L.dictate('23-as, 25-ös cirkónium híd.')
    await ai(L, { items: done([23, 'korona'], [25, 'korona']) })
    expect(cards(L.t)).toHaveLength(1); expect(cards(L.t)[0]!.choices).toHaveLength(2)
    await ai(L, { items: done([23, 'hid_2'], [25, 'hid_2']) }); expect(cards(L.t)).toEqual([])
  })
})

describe('B-109: az AI csak kimondott anyagot és mennyiséget ad', () => {
  const said = (text: string, item: string, qty: number) => saidMaterials([{ item, qty }], text, items).length === 1
  it('a tágító mérete, a csatornák száma nem mennyiség', () => {
    for (const t of ['17-es gyökérkezelés, 30-asig tágítva, VDW.', '17-es gyökérkezelés, két csatorna tágítva 30-asig.', '17-es gyökérkezelés, két csatorna 30-as tágítóval.']) expect(said(t, 'resz', 2), t).toBe(false)
    expect(said('17-es gyökérkezelés, két darab K-reszelő.', 'resz', 2)).toBe(true)
  })
  it('kimondott anyag, kimondott mennyiség marad; a ki nem mondott és a más színű nem', () => {
    expect(said('15-ös foghúzás, három gézlap.', 'gez', 3)).toBe(true); expect(said('15-ös foghúzás, három gézlap.', 'gez', 5)).toBe(false); expect(said('15-ös foghúzás, gézlap.', 'gez', 1)).toBe(true)
    expect(said('15-ös foghúzás.', 'gez', 2)).toBe(false); expect(said('15-ös okkluzális kompozit tömés, B2.', 'komp', 1)).toBe(false)
  })
  it('kliens és Worker: nincs kártya a ki nem mondott anyagra; a kimondott elfogadáshoz kötött', async () => {
    const L = await load(), text = '17-es gyökérkezelés, 30-asig tágítva, VDW.'; L.dictate(text)
    await ai(L, { items: done([17, 'gyoker']), materials: [{ item: 'resz', qty: 2 }] }); expect(cards(L.t)).toEqual([])
    const w = await ask({ text, types: [], items: items.map(i => ({ id: i.id, name: i.name, unit: i.unit, kw: i.kw })) }, { items: [], materials: [{ item: 'resz', qty: 2 }] })
    expect(w.j.result.materials).toEqual([]); expect(w.system).toContain('csak a kimondott mennyiséggel')
    const row = L.t.rows.find(r => r.id === 'gez'); expect(row).toBeUndefined()
    L.t.s!.ai = { state: 'done', model: 'x', items: [], materials: [{ item: 'gez', qty: 3 }], error: '' }
    expect(cards(L.t)).toHaveLength(1); expect(L.t.rows.some(r => r.id === 'gez')).toBe(false)
  })
})

describe('B-110: összetett szóban mondott ismeretlen anyag', () => {
  const mat = (t: string) => preprocess(t, { vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }), materials: items, types }).flags
  it('az előtag kapja a jelzést', () => {
    for (const w of ['parafilmzárás', 'parafilmfedéssel', 'parafilmcsíkkal', 'parafilm-csík', 'Parafilmtömés']) expect(mat(`15-ös gyökérkezelés, ${w}.`).map(f => f.title), w).toEqual(['Új anyag: „Parafilm”'])
  })
  it('ismert anyag, fogászati és köznapi összetétel nem', () => {
    for (const w of ['kompozittömés', 'üvegionomer-tömés', 'fedőtömés', 'gyökértömés', 'ideiglenes zárás', 'barázdazárás', 'sebzárás', 'hézagzárás', 'csatornazárás', 'pulpafedés', 'harapászárás', 'fisszuratömés', 'koronális zárás', 'ragasztócsík', 'rossz amalgámtömés eltávolítása'])
      expect(mat(`15-ös okkluzális kezelés, ${w}.`).filter(f => f.kind === 'material').map(f => f.title), w).toEqual([])
  })
  it('felvétel után bekerül a felhasznált anyagok közé, és legközelebb nem kérdez', async () => {
    const L = await load(); L.dictate('15-ös foghúzás, parafilmzárás.')
    L.t.resolveFlag(L.t.pendingFlags.find(f => f.kind === 'material')!, 'new')
    const it = L.data.db.items.find(i => i.name === 'Parafilm')!
    expect(L.t.rows.find(r => r.id === it.id)).toMatchObject({ qty: 1, checked: true }); expect(L.t.toReview).toBe(0)
    L.dictate('25-ös foghúzás, parafilmzárás.'); expect(L.t.pendingFlags).toEqual([]); expect(L.t.rows.some(r => r.id === it.id)).toBe(true)
  })
})

describe('B-111: a tételkártya 📦 sora a ténylegesen felhasznált változatot mutatja', () => {
  const box = (L: Awaited<ReturnType<typeof load>>, n: number) => toothMats(L.data.db.types, L.data.db.items, L.t.items, L.t.items.filter(i => i.tooth === n), L.t.rows, L.t.matShade).filter(m => /ompozit|onomer/.test(m.name)).map(m => [m.name, m.qty])
  it('A3-as kompozit mennyiséggel; több fognál a fog saját színe; üvegionomer', async () => {
    const L = await load()
    L.dictate('15-ös okkluzális kompozit tömés, A3.'); expect(box(L, 15)).toEqual([['Kompozit tömőanyag A3', 1]])
    L.dictate('15-ös okkluzális kompozit tömés A2, 25-ös okkluzális kompozit tömés A3.')
    expect(box(L, 15)).toEqual([['Kompozit tömőanyag, univerzális', 1]]); expect(box(L, 25)).toEqual([['Kompozit tömőanyag A3', 1]])
    L.dictate('A2-es tömés a 15-ös, A3-as tömés a 25-ös fogon, okkluzális.'); expect(L.t.matShade).toMatchObject({ '15:tomes': 'A2', '25:tomes': 'A3' })
    L.dictate('15-ös okkluzális üvegionomer tömés.'); expect(box(L, 15)).toEqual([['Üvegionomer tömőanyag', 1]])
    expect(src('../app/pages/kezeles.vue')).toContain('tx.rows, tx.matShade)')
  })
})

describe('B-112: a következő ülés teendője nem aznapi', () => {
  it('korona / híd rögzítése 7 nap múlva, más teendő másnap, a kimondott idő marad', async () => {
    const L = await load(), d = today()
    const slot = (text: string) => { L.dictate(text); const g = L.t.suggestList[0]!; expect(L.t.isNextStep(g), text).toBe(true); return L.t.sugSlot(g)!.date }
    for (const t of ['15-ös foghúzás. Következő ülésben korona rögzítése.', '15-ös foghúzás. A következő alkalommal híd átadása.']) expect(slot(t) >= addDays(d, 7), t).toBe(true)
    for (const t of ['15-ös foghúzás. Következő ülésben varratszedés.', '15-ös foghúzás. Következő ülésben a 25-ös csiszolása koronához.']) { const s = slot(t); expect(s > d && s < addDays(d, 7), `${t} ${s}`).toBe(true) }
    const three = slot('15-ös foghúzás. Három nap múlva korona rögzítése.'); expect(three >= addDays(d, 3) && three < addDays(d, 7), three).toBe(true)
    // a záró összesítő ugyanazt az időpontot kínálja; az aznapi másik időpont nem számít a következő ülésnek
    L.data.db.appointments = L.data.db.appointments.filter(a => a.patientId !== L.p.id || a.date === d)
    const g = L.t.suggestList[0]!; expect(L.t.closing()!.rows.some(r => r.kind === 'next' && r.text.includes(L.t.sugSlot(g)!.time))).toBe(true)
    expect(nextStepFrom(types.find(t => t.id === 'im11'), '', '2030-01-01')).toBe('2030-01-08')
  })
})

describe('B-113: az anyag neve a felvett alakban', () => {
  it('Lezárás, összefoglaló, karton, PDF', async () => {
    const L = await load(); L.dictate('15-ös foghúzás, a sebbe QTX.')
    L.t.resolveFlag(L.t.pendingFlags.find(f => f.kind === 'material')!, 'new:QTX Gél')
    const c = L.t.closing()!.rows; expect(c.find(r => r.kind === 'stock')!.text).toContain('QTX Gél 1 db')
    expect(L.t.summaryLines.some(l => l.text.includes('QTX Gél'))).toBe(true)
    expect(recordedMat('Kompozit tömőanyag, univerzális (A2)')).toBe('Kompozit')
    const res = L.t.approve() as { recordId: string }, rec = L.data.db.records.find(r => r.id === res.recordId)!
    expect(rec.summary!.text).toContain('QTX Gél')
    const font = (n: string) => readFileSync(new URL(`../public/fonts/raleway/Raleway-${n}.ttf`, import.meta.url)) as unknown as Uint8Array
    expect(pdfText(await cartonPdf(L.data.db, rec.patientId, rec.date, { fonts: { regular: font('Regular'), bold: font('Bold') } })).pages.flat().join(' ')).toContain('QTX Gél')
  })
})

describe('v2.21 2. pont: a felismert anyag megerősítés nélkül', () => {
  it('a csomagban nem szereplő és az eltérő mennyiségű kimondott anyag is bejelölve, nem vár megerősítésre; módosítható, kivehető', async () => {
    const L = await load(); L.dictate('15-ös foghúzás, két ampulla artikain, öt vattatampon, Ionoseal.')
    const row = (id: string) => L.t.rows.find(r => r.id === id)!
    expect(row('amp')).toMatchObject({ qty: 2, checked: true, st: 'diff' }); expect(row('tamp')).toMatchObject({ qty: 5, checked: true }); expect(row('ionoseal')).toMatchObject({ qty: 1, checked: true, st: 'dict' })
    expect(L.t.toReview).toBe(0); expect(L.t.rowAsk.size).toBe(0)
    // 5.: ami nem hangzott el, csak felajánlás
    expect(row('kesz')).toMatchObject({ sug: true, checked: false })
    L.t.setQty('tamp', 4); L.t.setChecked('ionoseal', false); expect(row('tamp').qty).toBe(4); expect(row('ionoseal').checked).toBe(false)
    const res = L.t.approve() as { recordId: string }; expect(res.recordId).toBeTruthy()
    expect(L.data.db.records.find(r => r.id === res.recordId)!.materials.map(m => [m.item, m.qty]).sort()).toEqual([['amp', 2], ['tamp', 4]])
  })
  it('4.: kérdés csak bizonytalanságnál: hangzás alapján valószínűsített név, életszerűtlen mennyiség', async () => {
    const L = await load(); L.dictate('15-ös foghúzás, harminc vattatampon.')
    expect(L.t.rowAsk.has('tamp')).toBe(true); expect(L.t.toReview).toBeGreaterThan(0)
    L.t.acceptLife(L.t.lifeOpen.find(n => n.item === 'tamp')!.key, 'ok'); expect(L.t.rowAsk.has('tamp')).toBe(false)
    L.dictate('15-ös foghúzás, két ionozeál.')
    expect(L.t.pipe.sound?.length).toBeGreaterThan(0); expect(L.t.rowAsk.has('ionoseal')).toBe(true)
    L.t.confirmRow('ionoseal'); expect(L.t.rowAsk.size).toBe(0)
  })
})
