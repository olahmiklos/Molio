// Demó v2.23 – B-119–B-127. Minden mondat kitalált (a nyelvi jelenség azonos, az adat nem).
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { closingPick } from '../app/utils/v212'
import { addDays, today } from '../app/utils/dates'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { preprocess } from '../app/utils/dict/pipeline'
import { buildVocab } from '../app/utils/dict/vocab'
import { lfFacts, lfSummary } from '../app/utils/lfSet'
import { APP_VERSION, VERSION_LINE } from '../app/utils/meta'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { screenAiOps } from '../app/utils/v223'
import worker from '../worker/index'

const items = defaultItems(), types = defaultTypes()
const C = { items, types, statusDict: DEFAULT_STATUS_DICT, vocab: buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT }) }
const D = (t: string) => lfFacts(t, C).elvégzett!.slice().sort()
const J = (t: string) => lfFacts(t, C).javaslat!.slice().sort()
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
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}:${i.fee}`).sort()
  const sug = () => t.suggestList.map(g => `${g.tooth}:${g.typeId}`).sort()
  const qty = (id: string) => t.rows.filter(r => r.id === id && r.checked).reduce((a, r) => a + r.qty, 0)
  return { data, t, p, dictate, list, sug, qty, dict: useDictStore() }
}
afterEach(() => { vi.unstubAllGlobals() })

describe('B-119: a foghúzás nem kap fogszínt', () => {
  it('tétel, összefoglaló, karton', async () => {
    const l = await load()
    l.dictate('15-ös foghúzás, 16-os tömés A2.'); expect(l.t.itemShade).toEqual({ '16:tomes': 'A2' })
    const sum = l.t.summaryLines.map(x => x.text); expect(sum.find(x => x.startsWith('15-ös'))).not.toContain('fogszín'); expect(sum.find(x => x.startsWith('16-os'))).toContain('fogszín A2')
    const res = l.t.approve(undefined, closingPick(l.t.closing()!.rows, {})) as { recordId: string }
    expect(l.data.db.records.find(r => r.id === res.recordId)!.items!.map(i => [i.tooth, i.shade])).toEqual([[15, undefined], [16, 'A2']])
    expect(lfSummary('15-ös foghúzás, 16-os tömés A2.', C).filter(x => x.text.includes('fogszín')).length).toBe(1)
  })
  it('korona, híd, héj, betét, ideiglenes korona megkapja', async () => {
    const l = await load()
    for (const [s, k] of [['15-ös cirkónium korona, A3.', '15:ko03'], ['15-ös veneer, A3.', '15:fe04'], ['15-ös inlay, A3.', '15:fe05'], ['24-es, 26-os cirkónium híd, A3.', '24:hid_2'], ['15-ös ideiglenes korona, A3.', '15:ko07']] as const) { l.dictate(s); expect(l.t.itemShade[k], s).toBe('A3') }
    l.dictate('15-ös gyökérkezelés, 15-ös tömés A2.'); expect(l.t.itemShade).toEqual({ '15:tomes': 'A2' })
  })
})

describe('B-120: a következő ülésre mondott kezelés nem elvégzett', () => {
  it('a mai tömés marad, a másik csak teendő; díj, anyag, összefoglaló nélkül', async () => {
    const l = await load()
    l.dictate('15-ös tömés.'); const komp = l.qty('komp'), fee = l.list()
    for (const s of ['15-ös tömés. Következő ülésben 16-os tömés.', '15-ös tömés, következő ülésben 16-os tömés.', '15-ös tömés. Legközelebb 16-os tömés.', '15-ös tömés. Két hét múlva 16-os tömés.', '15-ös tömés. Következő ülésben a 16-os, 17-es tömés.', '15-ös tömés. A 16-ost a következő ülésben tömjük.', '15-ös tömés. Jövő héten 16-os tömés.', '15-ös tömés következő ülésben 16-os tömés.', '15-ös tömés. Két hét múlva a 16-os, 17-es tömés.']) {
      l.dictate(s); expect(l.list(), s).toEqual(fee); expect(l.qty('komp'), s).toBe(komp); expect(l.sug(), s).toContain('16:tomes')
      expect(l.t.summaryLines.some(x => x.section === 'Elvégzett kezelés' && x.text.startsWith('16')), s).toBe(false)
    }
  })
  it('más művelettel is', async () => {
    const l = await load()
    for (const [op, id] of [['foghúzás', 'huzas'], ['gyökérkezelés', 'gyoker'], ['cirkónium korona', 'ko03']]) for (const w of ['Következő ülésben', 'Két hét múlva', 'Legközelebb']) {
      const s = `15-ös ${op}. ${w} 16-os ${op}.`; l.dictate(s); expect(l.list().map(x => x.split(':').slice(0, 2).join(':')), s).toEqual(['15:' + id]); expect(l.sug(), s).toEqual(['16:' + id])
    }
  })
  it('ugyanaz a fog ma és legközelebb is: a mai nem vész el', async () => {
    const l = await load(), k = () => l.list().map(x => x.split(':').slice(0, 2).join(':'))
    l.dictate('15-ös gyökérkezelés. Következő ülésben 15-ös gyökérkezelés.'); expect(k()).toEqual(['15:gyoker']); expect(l.sug()).toEqual(['15:gyoker'])
    l.dictate('15-ös tömés, 16-os gyökérkezelés. Következő ülésben 16-os tömés.'); expect(k()).toEqual(['15:tomes', '16:gyoker']); expect(l.sug()).toEqual(['16:tomes'])
    l.dictate('15-ös és 16-os tömés. Következő ülésben 16-os tömés.'); expect(k()).toEqual(['15:tomes', '16:tomes'])
    l.dictate('16-os fogon panasz. 15-ös tömés. Következő ülésben 16-os tömés.'); expect(k()).toEqual(['15:tomes'])
  })
})

describe('B-121: ideiglenes híd', () => {
  it('tagonként ideiglenes korona, a pótolt fogra is; ideiglenes tömőanyag nem fogy', async () => {
    const l = await load()
    for (const [s, n] of [['15-ös ideiglenes híd.', [15]], ['14-estől 16-osig ideiglenes híd.', [14, 15, 16]], ['14-es, 16-os ideiglenes híd.', [14, 15, 16]], ['14-es és 16-os fogra ideiglenes hidat készítettem.', [14, 15, 16]], ['14-es, 16-os ideiglenes híd felhelyezése.', [14, 15, 16]], ['24-es preparálás, 26-os preparálás, ideiglenes híd.', null]] as [string, number[] | null][]) {
      l.dictate(s); if (!n) { expect(l.list().filter(x => x.includes('ko07'))).toEqual([24, 25, 26].map(t => `${t}:ko07:9500`)); continue }
      expect(l.list(), s).toEqual(n.map(t => `${t}:ko07:9500`)); expect(l.qty('ideig'), s).toBe(0)
    }
  })
  it('végleges és ideiglenes híd együtt; a puszta híd végleges', async () => {
    const want = ['14+15+16:hid_2', '14:ko07', '15:ko07', '16:ko07']
    for (const s of ['14-es, 16-os cirkónium híd, ideiglenes híd.', '14-estől 16-osig cirkónium híd. Ideiglenes híd.', '14-es, 16-os ideiglenes híd, cirkónium híd.', '14-es, 16-os cirkónium híd, ideiglenes korona.']) expect(D(s).map(x => x.replace('14-16', '14+15+16')), s).toEqual(want)
    expect(D('14-es, 16-os híd.')).toEqual(['14+15+16:hid']); expect(D('14-es, 16-os ideiglenes korona.')).toEqual(['14:ko07', '16:ko07'])
    expect(J('Következő ülésben 14-es, 16-os ideiglenes híd.')).toEqual(['14:ko07', '15:ko07', '16:ko07'])
  })
})

describe('B-122: meglévő varrat ellenőrzése', () => {
  it('nincs varróanyag', async () => {
    const l = await load()
    for (const s of ['Kontroll, varratok rendben.', 'Kontroll, a varratok épek.', 'Kontroll, a varrat rendben van.', 'Varratellenőrzés, minden rendben.', 'Kontroll, varratok a helyükön.', 'Varratok: rendben.', 'Varratszedés.', '38-as varratszedés, varratok rendben.', 'A varratokat kiszedtem.']) {
      l.dictate(s); expect(l.qty('varrat'), s).toBe(0); expect(l.list().some(x => x.includes(':varras:')), s).toBe(false); expect(l.t.summaryLines.some(x => /varróanyag/i.test(x.text)), s).toBe(false)
    }
  })
  it('a tényleges varrás fogyaszt', async () => {
    const l = await load()
    for (const s of ['38-as foghúzás, varrat.', '38-as foghúzás, szutúra.', '38-as foghúzás, sebvarrás.', '38-as foghúzás, varrat. Kontroll egy hét múlva.', '38-as foghúzás varrattal, vérzés rendben.']) { l.dictate(s); expect(l.qty('varrat'), s).toBe(1) }
    l.dictate('38-as foghúzás, két varrat.'); expect(l.qty('varrat')).toBe(2)
  })
})

describe('B-123: az anyagnév a korona rögzítése előtt', () => {
  it('következő teendő: korona rögzítése, legalább 7 nap múlva', async () => {
    const l = await load()
    for (const m of ['cirkónium', 'fémkerámia', 'préskerámia', 'préselt kerámia', 'cirkon kerámia', 'végleges cirkónium', 'kerámia']) for (const v of ['rögzítése', 'átadása', 'ragasztása', 'beragasztása', 'cementezése']) {
      const s = `15-ös foghúzás. Következő ülésben a ${m} korona ${v}.`
      l.dictate(s); expect(l.sug(), s).toEqual(['null:cementezes']); expect(l.t.sugSlot(l.t.suggestList[0]!)!.date >= addDays(today(), 7), s).toBe(true); expect(l.list().length, s).toBe(1)
    }
    l.dictate('15-ös foghúzás. Következő ülésben rögzítjük a cirkónium koronát.'); expect(l.sug()).toEqual(['null:cementezes'])
  })
  it('ma is; az önálló anyagú korona és az ideiglenes korona marad', () => {
    expect(D('15-ös cirkónium korona rögzítése.')).toEqual(['15:cementezes'])
    expect(D('15-ös cirkónium korona.')).toEqual(['15:ko03']); expect(D('15-ös fémkerámia korona.')).toEqual(['15:ko02']); expect(D('15-ös ideiglenes korona rögzítése.')).toEqual(['15:ko07'])
  })
})

describe('B-124: a híd pillérei az előkészített fogak', () => {
  it('24, 26 preparálás, híd fogszám nélkül: három tag', async () => {
    const l = await load()
    for (const s of ['24-es preparálás, 26-os preparálás, cirkónium híd.', '24-es preparálás. 26-os preparálás. Cirkónium híd.', '24-es csiszolás, 26-os csiszolás, lenyomatvétel, cirkónium híd.']) {
      l.dictate(s); expect(l.list(), s).toEqual(['24:hid_2:354000', '24:korona:45000', '26:korona:45000']); expect(D(s), s).toEqual(['24+25+26:hid_2', '24:korona', '26:korona'])
    }
    expect(l.t.items.find(i => i.typeId === 'hid_2')!.note).toContain('hídtag 25')
  })
  it('más állcsont, távoli fog, más kezelés, egy fog, a híd saját fogszáma', () => {
    expect(D('36-os preparálás, 26-os preparálás, cirkónium híd.')).toEqual(['26:hid_2', '26:korona', '36:korona'])
    expect(D('17-es preparálás, 26-os preparálás, cirkónium híd.')).toEqual(['17:korona', '26:hid_2', '26:korona'])
    expect(D('24-es preparálás, 25-ös tömés, 26-os preparálás, cirkónium híd.')).toContain('26:hid_2')
    expect(D('26-os preparálás, cirkónium híd.')).toEqual(['26:hid_2', '26:korona'])
    expect(D('24-es preparálás, 26-os preparálás, 34-es, 36-os cirkónium híd.')).toEqual(['24:korona', '26:korona', '34+35+36:hid_2'])
    expect(D('36-os preparálás, 24-es preparálás, 26-os preparálás, híd.')).toEqual(['24+25+26:hid', '24:korona', '26:korona', '36:korona'])
  })
})

const code = (c: string) => types.find(t => t.code === c)!.id
const keep = (text: string, c: string) => screenAiOps([{ tooth: 15, typeId: code(c) }], [text], types).items.length === 1
describe('B-125: az AI csak kimondott műveletet adhat', () => {
  it('a ki nem mondott műtét kiesik', () => {
    const s = '14-es foghúzás, extrakciós sebbe PRF és sticky bone, szutúra.'
    for (const c of ['SS13', 'SS08', 'SS06', 'GY02', 'TO01', 'KO03', 'IM01', 'VD08']) expect(keep(s, c), c).toBe(false)
    expect(keep(s, 'SS01')).toBe(true); expect(keep(s, 'SS10')).toBe(true)
    expect(keep('15-ös korona eltávolítása, vizsgálat.', 'SS13')).toBe(false); expect(keep('15-ös fogkezelés.', 'GY02')).toBe(false)
    expect(keep('15-ös foghúzás, varrat nem kellett.', 'SS10')).toBe(false); expect(keep('14-es, 16-os ideiglenes híd.', 'KO10')).toBe(false)
  })
  it('a köznyelvi, ragozott és félrehallott alak megmarad', () => {
    for (const [s, c] of [['15-ös extrakció.', 'SS01'], ['15-ös húzás.', 'SS01'], ['Kihúztam a 15-öst.', 'SS01'], ['A 15-ös fogat eltávolítottam.', 'SS01'], ['Extraháltam a 15-öst.', 'SS01'], ['15-ös endo.', 'GY02'], ['15-ös gyökértömés.', 'GY03'], ['15-ös gyökértömés.', 'GY02'], ['15-ös plomba.', 'TO01'], ['Plombáltam a 15-öst.', 'TO01'],
      ['Betömtem a 15-öst.', 'TO01'], ['15-ös fibróma kimetszése.', 'SS13'], ['15-ös fibrómát eltávolítottam.', 'SS13'], ['Fogkövet szedtünk le.', 'SZ01'], ['15-ös becsiszolás koronához.', 'KO01'], ['15-ös rezekció.', 'SS06'], ['Tályogot nyitottunk.', 'SS09'], ['15-ös gyökérkezelés.', 'GY01'], ['15-ös gyökérkezlés.', 'GY02'], ['15-ös implantátum behelyezése.', 'IM01'], ['Panorámafelvétel.', 'VD09'], ['15-ös híd.', 'KO10']] as const) expect(keep(s, c), `${s} ${c}`).toBe(true)
  })
  it('minden gyári művelet a saját nevével és kulcsszavával megmarad', () => {
    for (const t of types.filter(t => t.code)) { expect(keep(`15-ös ${t.name.replace(/nem /, '')}.`, t.code!), t.name).toBe(true); for (const k of t.kw.filter(k => !k.startsWith('nem '))) expect(keep(`15-ös ${k.replace(/\*/g, '')}.`, t.code!), `${t.code} ${k}`).toBe(true) }
  })
  it('kliens: nincs kártya', async () => {
    const l = await load(); l.dictate('14-es foghúzás, 16-os tömés, szutúra.')
    vi.stubGlobal('navigator', { onLine: true })
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ ok: true, model: 'x', result: { items: [{ tooth: 14, typeId: 'huzas', status: 'done' }, { tooth: 16, typeId: code('SS13'), status: 'done' }, { tooth: 16, typeId: 'tomes', status: 'done' }], materials: [] } }))))
    l.dict.init(); l.dict.s.prefs.ai = true; await l.t.runAi()
    expect(l.t.s!.ai.state).toBe('done'); expect(l.t.pendingFlags.filter(f => f.kind === 'ai')).toEqual([])
  })
})

async function ask(text: string, answers: unknown[], kv?: Map<string, string>) {
  const inputs: any[] = []
  const env: any = { AI: { run: async (_m: string, i: any) => { const a = answers[inputs.length]; inputs.push(i); if (a instanceof Error) throw a; return { response: a } } }, ASSETS: { fetch: async () => new Response('') } }
  if (kv) env.MOLIO_LOG = { get: async (k: string) => kv.get(k) ?? null, put: async (k: string, v: string) => { kv.set(k, v) } }
  const r = await worker.fetch(new Request('https://teszt-molio.example.dev/api/diktalas/ertelmezes', { method: 'POST', headers: { origin: 'https://teszt-molio.example.dev', 'x-molio-device': 'd' + Math.random() }, body: JSON.stringify({ text, types: types.map(t => ({ id: t.id, name: t.name, code: t.code, variantOf: t.variantOf })), items: [] }) }), env)
  return { status: r.status, j: await r.json() as any, inputs }
}
describe('B-125, B-126: Worker', () => {
  const good = JSON.stringify({ items: [{ tooth: 15, typeId: 'tomes', status: 'done' }, { tooth: 25, typeId: 'tomes', status: 'done' }], materials: [] }), bad = '{"items":":[{"}'
  const T = '15-ös tömés A2, 25-ös tömés A3.'
  it('a ki nem mondott művelet a Workeren is kiesik', async () => {
    const r = await ask('14-es foghúzás, varrat.', [JSON.stringify({ items: [{ tooth: 14, typeId: 'huzas' }, { tooth: 14, typeId: code('SS13') }], materials: [] })])
    expect(r.j.result.items.map((i: any) => i.typeId)).toEqual(['huzas']); expect(r.j.result.dropped).toContain(code('SS13'))
  })
  it('hibás szerkezetnél egyszer újrapróbálja, más beállítással; mindkét hívás a keretben', async () => {
    for (const b of [bad, '{"items":["tomes"]}', '{"items":[{"tooth":15', 'nincs json', '{"materials":[]}']) {
      const kv = new Map<string, string>(), r = await ask(T, [b, good], kv)
      expect(r.j.ok, b).toBe(true); expect(r.j.result.items.length).toBe(2); expect(r.inputs.length).toBe(2); expect(r.j.calls).toBe(2)
      expect({ ...r.inputs[0], messages: 0 }).not.toEqual({ ...r.inputs[1], messages: 0 })
      expect(Number([...kv].find(([k]) => k.startsWith('quota:'))![1])).toBe(110)
    }
  })
  it('kétszer hibás: ok: false; üres szabályos lista: rendben, újrapróba nélkül', async () => {
    const r = await ask(T, [bad, bad, good]); expect(r.j.ok).toBe(false); expect(r.status).toBe(502); expect(r.inputs.length).toBe(2); expect(r.j.calls).toBe(2)
    const e = await ask(T, ['{"items":[],"materials":[]}']); expect(e.j.ok).toBe(true); expect(e.inputs.length).toBe(1)
    const x = await ask(T, [new Error('modellhiba'), good]); expect(x.j.ok).toBe(false); expect(x.inputs.length).toBe(1)
  })
  it('keret végén és időhiánynál nincs újrapróba', async () => {
    const kv = new Map([['quota:' + new Date().toISOString().slice(0, 10), '9950']])
    const r = await ask(T, [bad, good], kv); expect(r.j.ok).toBe(false); expect(r.inputs.length).toBe(1)
    vi.useFakeTimers(); try {
      const run = vi.fn(() => new Promise(res => setTimeout(() => res({ response: bad }), 9000)))
      const p = worker.fetch(new Request('https://teszt-molio.example.dev/api/diktalas/ertelmezes', { method: 'POST', headers: { origin: 'https://teszt-molio.example.dev', 'x-molio-device': 'idő'.length + 'x' }, body: JSON.stringify({ text: T }) }), { AI: { run }, ASSETS: { fetch: async () => new Response('') } } as any)
      await vi.advanceTimersByTimeAsync(9900); expect((await (await p).json() as any).ok).toBe(false); expect(run).toHaveBeenCalledTimes(1)
    } finally { vi.useRealTimers() }
  })
})

describe('B-127: új anyag ismert anyag után', () => {
  const its = [...items, { ...items[0]!, id: 'prf', name: 'PRF', kw: ['prf*'], generic: false }]
  const vocab = buildVocab({ items: its, types, statusDict: DEFAULT_STATUS_DICT })
  const mat = (t: string) => preprocess(t, { vocab, materials: its, types }).flags.filter(f => f.kind === 'material').map(f => f.title)
  it('a sticky bone jelzést kap', () => {
    for (const s of ['15-ös foghúzás, extrakciós sebbe PRF és sticky bone, varrat.', '15-ös foghúzás, PRF és sticky bone.', 'Az extrakciós sebbe PRF-et és sticky bone-t helyeztem.']) expect(mat(s), s).toEqual(['Új anyag: „Sticky bone”'])
  })
  it('nem anyag tagra nincs jelzés', () => {
    for (const s of ['15-ös foghúzás, PRF és varrat.', '15-ös kompozit és polírozás.', 'Artikain és várakozás.', '15-ös foghúzás, PRF és tamponálás.', 'Sebbe PRF és kontroll egy hét múlva.', 'Artikain és a páciens türelmes.', 'Kompozit és fényre kötés.', 'PRF és vérzéscsillapítás.', 'PRF és membrán.', 'Artikain és pihenés.', 'Két ampulla artikain és tíz perc szünet.']) expect(mat(s), s).toEqual([])
  })
})

it('Demó v2.25 – a v2.25 módosítási gyűjtő alapján', () => { expect(APP_VERSION).toBe('2.27.0'); expect(VERSION_LINE).toBe('Demó v2.27a – a v2.27 módosítási gyűjtő alapján készült') })
