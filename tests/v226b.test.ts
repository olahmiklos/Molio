// Demó v2.26b – gyűjtő v2.26 5. pont (2. alpont: hiányzó adat szerinti hangzásos keresés; 4. alpont: AI-javaslat a nem értett szakaszra).
// Az AI-rész AI nélkül: a Worker modellhívása mockolt. Minden beteg- és kezelési adat kitalált.
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { cleanGaps, gapItems, gapOps, gapQty, gapTeeth, screenGapHints, toothForms } from '../app/utils/v226b'
import worker from '../worker/index'

const types = defaultTypes(), items = defaultItems()
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8') as string

describe('5. pont 2.: hiányzó adat szerinti hangzásos keresés', () => {
  it('fog: a 32 maradó fog kimondásaihoz, szóköztől és toldaléktól függetlenül; a puszta számnév nem fog', () => {
    expect(toothForms(36)).toContain('harminchat')
    expect(toothForms(36)).toContain('bal also hatos')
    expect(toothForms(19)).toEqual([])
    expect(gapTeeth('harminhatoson')[0]).toBe(36)
    expect(gapTeeth('bal also hatos')).toEqual([36])
    expect(gapTeeth('bal al sohatos')[0]).toBe(36)
    expect(gapTeeth('negy')).toEqual([])
    expect(gapTeeth('jol viselte a kezelest')).toEqual([])
  })
  it('kezelés a kezelésekhez, anyag az anyagokhoz; a számnév-szerű és rövid szó nem keres', () => {
    expect(gapOps('kopozmt', types)).toContain('tomes')
    expect(gapItems('kolagen szifacs', items)).toContain('hemo')
    expect(gapItems('harof', items)).toEqual([])
    expect(gapOps('baland', types)).toEqual([])
    expect(gapQty('ket kolagen szifacs')).toBe(2)
    expect(gapQty('3 ampulla')).toBe(3)
  })
})

async function store() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const data = useDataStore(); await data.load()
  data.db.patients.push({ ...data.db.patients[2]!, id: 'p226b', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const dictate = (text: string) => { t.startNew('p226b'); t.setText(text, 0); t.applyParse() }
  return { t, dictate, list: () => t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort() }
}

describe('5. pont 2.: a kérdésblokkban', () => {
  it('a fog nélkül maradt kezelésnél a hangzásban hasonló fog az első választás – kijelölés nélkül, magától nem kerül be', async () => {
    const { t, dictate, list } = await store()
    dictate('Gyökérkezelés a harminhatoson.')
    const q = t.askBlock.questions.find(v => v.key.startsWith('fog?'))!
    expect(q.choices[0]!.id).toBe('36')
    expect(q.suggested).toBeUndefined()
    t.acceptAsks()
    expect(list()).toEqual([])
  })
  it('az „Új anyag” kérdésnél a hangzásban hasonló meglévő anyag választható; az egyedi félrehallás nem lesz szótári szabály', async () => {
    const { t, dictate } = await store()
    dictate('36 kompozit tömés, két ampulla ubiszezin')
    const q = t.askBlock.questions.find(v => v.title.startsWith('Új anyag'))
    expect(q?.suggested).toBeUndefined() // B-170: új anyagnál nincs előre kijelölt válasz
    expect(src('../app/utils/v226b.ts')).not.toMatch(/learn\(/)
  })
})

describe('5. pont 4.: AI-javaslat a nem értett szakaszra', () => {
  it('szűrés (Worker és kliens): csak a listákból, a szakaszban nyoma van (B-125), levezethető fogon (B-107)', () => {
    const gaps = ['harminhatoson gyokerkezeles', 'ket kolagen szifacs', 'baland']
    const r = screenGapHints([
      { i: 1, typeId: 'gy01', tooth: 36 },
      { i: 2, item: 'hemo', qty: 5 },
      { i: 3, typeId: 'huzas', tooth: 37 },
      { i: 3, typeId: 'nincs-ilyen' },
      { gap: 'ismeretlen szakasz', typeId: 'gy01' },
    ], gaps, types, items, [])
    expect(r.hints).toEqual([{ gap: gaps[0], typeId: 'gy01', tooth: 36 }, { gap: gaps[1], item: 'hemo', qty: 2 }])
    expect(r.dropped).toBe(3)
    // a le nem vezethető fog kiesik
    expect(screenGapHints([{ i: 1, typeId: 'gy01', tooth: 47 }], gaps, types, items, [46]).hints).toEqual([])
    expect(screenGapHints([{ i: 1, typeId: 'gy01', tooth: 46 }], gaps, types, items, [46]).hints).toHaveLength(1)
    const c = cleanGaps(['…a b c…', '', 'x'.repeat(300), 'abc', 'abd', 'abe', 'abf'])
    expect(c).toHaveLength(5)
    expect(c[0]).toBe('a b c')
    expect(c[1]).toHaveLength(120)
  })
  it('Worker: a nem értett szakaszok a promptba kerülnek, a mockolt válasz gaps része szűrve jön vissza', async () => {
    let msgs: { role: string; content: string }[] = []
    const run = async (_m: string, o: { messages: typeof msgs }) => { msgs = o.messages; return { response: JSON.stringify({ items: [], materials: [], gaps: [{ i: 1, typeId: 'gy01', tooth: 36 }, { i: 2, typeId: 'huzas', tooth: 36 }] }) } }
    const r = await worker.fetch(new Request('https://teszt-molio.example.dev/api/diktalas/ertelmezes', { method: 'POST', headers: { origin: 'https://teszt-molio.example.dev', 'x-molio-device': 'v226b' }, body: JSON.stringify({ text: 'Harminhatoson gyokerkezeles. Baland.', teeth: [], types: types.map(t => ({ id: t.id, name: t.name, code: t.code, variantOf: t.variantOf, kw: t.kw })), items: [], gaps: ['harminhatoson gyokerkezeles', 'baland'] }) }), { AI: { run }, ASSETS: { fetch: async () => new Response('') } } as any)
    const j = await r.json() as { ok: boolean; result: { gaps: unknown[] } }
    expect(j.ok).toBe(true)
    expect(j.result.gaps).toEqual([{ gap: 'harminhatoson gyokerkezeles', typeId: 'gy01', tooth: 36 }])
    expect(msgs[1]!.content).toContain('Nem értett szakaszok: 1) „harminhatoson gyokerkezeles”; 2) „baland”')
    expect(msgs[0]!.content).toContain('"gaps"')
    expect(msgs[0]!.content).toMatch(/Diagnózist, kezelési javaslatot ne adj/)
  })
  it('a kérdésblokkban AI-jelöléssel, kijelölt válasz nélkül; csak a koppintásra kerül be; a „Nem” után eltűnik', async () => {
    const { t, dictate, list } = await store()
    dictate('A 36-os fogon trepanáció. Baland.')
    const before = list()
    t.s!.ai = { state: 'done', model: 'm', items: [], materials: [], error: '', gaps: [{ gap: 'baland', typeId: 'to01', tooth: 36 }, { gap: 'baland', item: 'hemo', qty: 1 }] }
    const qs = () => [...t.askBlock.questions, ...t.askBlock.rest].filter(q => q.key.startsWith('aihez:'))
    expect(qs()).toHaveLength(2)
    expect(qs().every(q => q.ai && q.suggested === undefined && !q.hold)).toBe(true)
    t.acceptAsks()
    expect(list()).toEqual(before)
    const op = qs().find(q => q.group === 'kezeles')!
    t.answerAsk(op.key, 'ai')
    expect(list()).toContain('36:to01')
    const mat = qs().find(q => q.group === 'anyag')!
    t.answerAsk(mat.key, '__none')
    expect(qs()).toHaveLength(0)
    expect(t.rows.some(r => r.id === 'hemo' && r.checked)).toBe(false)
  })
  it('felület: AI-jelölés a kérdésen; mobilon kártyák; a kliens elküldi a nem értett szakaszokat', () => {
    const v = src('../app/components/dict/AskBlock.vue'), s = src('../app/stores/treatment.ts')
    expect(v).toMatch(/v-if="q\.ai"[^>]*data-test="kerdes-ai"/)
    expect(v).toMatch(/@media \(max-width: 640px\)[\s\S]*\.ask-q \{ display: block;[^}]*border-radius/)
    expect(s).toMatch(/ops: ruleOps, gaps,/)
    expect(s).toMatch(/screenGapHints\(\(j\.result/)
  })
})
