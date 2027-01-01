// Demó v2.28 – gyűjtő v2.28 2. pont: a bölcsességfog-diktálás maradék változatai (a pont összes példamondatával), B-167 (1. pont) külön fájlban.
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { closingPick } = await import('../app/utils/v212')
  const { openClarify } = await import('../app/utils/clarify')
  const data = useDataStore(); await data.load()
  const db = data.db
  db.patients.push({ ...db.patients[2]!, id: 'p228', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  // v2.30b (2. pont 4.): a tesztek egymástól függetlenek – a korábbi tesztek válaszaiból tanult szabály nem öröklődik
  { const { useDictStore } = await import('../app/stores/dict'); const dd = useDictStore(); dd.init(); dd.s.answers = [] }
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}`).sort()
  const dictate = (text: string) => {
    t.startNew('p228'); t.setText(text, 0); t.applyParse()
    return { items: list(), qs: t.askBlock.questions.map(q => q.title), nu: [...t.askBlock.notUnderstood], sug: t.suggestList.map(g => `${g.tooth}:${g.typeId}`).sort() }
  }
  const q = (part: string) => [...t.askBlock.questions, ...t.askBlock.rest].find(v => v.title.includes(part))
  const save = () => { const r = t.approve('done', closingPick(t.closing()!.rows, {})) as { recordId: string }; return db.records.find(x => x.id === r.recordId)! }
  return { db, t, dictate, list, q, save, openClarify }
}
afterEach(() => { vi.unstubAllGlobals() })
const NYOLCASOK = ['18', '28', '38', '48']

describe('v2.28 2. pont 2.: kötőszavak – a foghúzás a saját fogán, a bölcsességfog-eltávolítás a nyolcasra kérdez', () => {
  const cases = [
    'A 36-os foghúzás illetve bölcsességfog eltávolítása, harmadik fokozat.',
    'A 36-os foghúzás meg bölcsességfog eltávolítása, harmadik fokozat.',
    'A 36-os foghúzás valamint bölcsességfog eltávolítása, harmadik fokozat.',
    'A 36-os foghúzás, valamint bölcsességfog eltávolítása, harmadik fokozat.',
    'A 36-os foghúzás és bölcsességfog eltávolítása, harmadik fokozat.',
    'A 36-os foghúzás, bölcsességfog eltávolítása, harmadik fokozat.',
  ]
  it.each(cases)('„%s” → 36 Foghúzás + kérdés; válasz után 48 III. fokozat', async text => {
    const l = await load()
    const r = l.dictate(text)
    expect(r.items).toEqual(['36:huzas'])
    expect(r.nu).toEqual([])
    const k = l.q('III. fokozat')!
    expect(k.title).toContain('melyik fog?')
    expect(k.choices.map(c => c.id)).toEqual(NYOLCASOK)
    expect(l.q('melyik fokozat?')).toBeUndefined()
    l.t.answerAsk(k.key, '48')
    expect(l.list()).toEqual(['36:huzas', '48:ss05_3'])
  })
  it('a nyolcas foga a mondat végén is megmarad („… illetve bölcsességfog eltávolítása a 48-ason, harmadik fokozat”)', async () => {
    const l = await load()
    expect(l.dictate('A 36-os foghúzás illetve bölcsességfog eltávolítása a 48-ason, harmadik fokozat.').items).toEqual(['36:huzas', '48:ss05_3'])
  })
})

describe('v2.28 2. pont 2.: fordított sorrend', () => {
  it('„Bölcsességfog eltávolítása és a 36-os foghúzás.” → 36 Foghúzás, a bölcsességfogra fog- és fokozat-kérdés, nincs „nyolcas” sor', async () => {
    const l = await load()
    const r = l.dictate('Bölcsességfog eltávolítása és a 36-os foghúzás.')
    expect(r.items).toEqual(['36:huzas'])
    expect(r.nu).toEqual([])
    expect(l.q('melyik fog?')!.choices.map(c => c.id)).toEqual(NYOLCASOK)
    expect(l.q('melyik fokozat?')).toBeTruthy()
  })
  it.each([
    'Bölcsességfog eltávolítása, harmadik fokozat, és a 36-os foghúzás.',
    'Bölcsességfog eltávolítása, harmadik fokozat, illetve a 36-os foghúzás.',
    'Bölcsességfog eltávolítása, harmadik fokozat. A 36-os foghúzás.',
  ])('„%s” → 36 Foghúzás, a III. fokozat a nyolcasra kérdez', async text => {
    const l = await load()
    const r = l.dictate(text)
    expect(r.items).toEqual(['36:huzas'])
    expect(r.nu).toEqual([])
    expect(l.q('III. fokozat – melyik fog?')!.choices.map(c => c.id)).toEqual(NYOLCASOK)
  })
  it('„Bölcsességfog eltávolítása meg a 36-os tömés.” → 36 Tömés, a bölcsességfogra kérdés', async () => {
    const l = await load()
    const r = l.dictate('Bölcsességfog eltávolítása meg a 36-os tömés.')
    expect(r.items).toEqual(['36:tomes'])
    expect(l.q('melyik fog?')!.choices.map(c => c.id)).toEqual(NYOLCASOK)
  })
})

describe('v2.28 2. pont 1. és 3.: a „nyolcas” alak, nincs felesleges „Nem értettem” sor', () => {
  it('„36 foghúzás és nyolcas eltávolítása.” → 36 Foghúzás, a nyolcasra kérdés, a mondat nem „Nem értettem” sor', async () => {
    const l = await load()
    const r = l.dictate('36 foghúzás és nyolcas eltávolítása.')
    expect(r.items).toEqual(['36:huzas'])
    expect(r.nu).toEqual([])
    const k = l.q('melyik fog?')!
    expect(k.title).toContain('Bölcsességfog eltávolítása')
    expect(k.choices.map(c => c.id)).toEqual(NYOLCASOK)
  })
  it('„A nyolcast kihúztam.” → bölcsességfog-eltávolítás (nem általános foghúzás), a nyolcasra kérdez', async () => {
    const l = await load()
    const r = l.dictate('A nyolcast kihúztam.')
    expect(r.items).toEqual([])
    expect(l.q('melyik fog?')!.title).toBe('Bölcsességfog eltávolítása – melyik fog?')
  })
  it('a fogjelölés része („bal alsó nyolcast”) a kimondott foghúzással foghúzás marad (LF-079); fogszámmal mondott foghúzás változatlan', async () => {
    const l = await load()
    expect(l.dictate('Kivettem a nyolcast alul balra.').items).toEqual(['38:huzas'])
    expect(l.dictate('Eltávolítottam a bal alsó nyolcast.').items).toEqual(['38:huzas'])
    expect(l.dictate('Alul balra a nyolcast kivettem.').items).toEqual(['38:huzas'])
    // vesszővel elválasztott oldal- és állcsont-szó mellett sem bölcsességfog-tétel (a foghúzásra kérdez, mint eddig)
    l.dictate('Kihúztam a nyolcast, lent balra.')
    expect(l.q('Foghúzás')).toBeTruthy()
    expect(l.q('melyik fokozat?')).toBeUndefined()
  })
  it('a római számmal és „hármas fokozatú” alakkal mondott fokozat is fokozat, nincs fokozat-kérdés, nincs sor', async () => {
    const l = await load()
    for (const [text, item] of [['18-as, bölcsességfog eltávolítása, III. fokozat.', '18:ss05_3'], ['48-as bölcsességfog eltávolítása, II. fokozat.', '48:ss05_2'], ['48-as bölcsességfog eltávolítása, I. fokozat.', '48:ss05'], ['Harmincnyolc, hármas fokozatú bölcsességfog eltávolítás.', '38:ss05_3']] as const) {
      const r = l.dictate(text)
      expect(r.items, text).toEqual([item])
      expect(r.qs, text).toEqual([])
    }
    expect(l.dictate('18-as, bölcsességfog eltávolítása, III. fokozat.').nu).toEqual([])
    expect(l.dictate('48-as bölcsességfog eltávolítása, II. fokozat.').nu).toEqual([])
  })
  it('„Retineált bölcsességfog műtéti eltávolítása, harmadik fokozat.” → csak a fog-kérdés, nincs sor', async () => {
    const l = await load()
    const r = l.dictate('Retineált bölcsességfog műtéti eltávolítása, harmadik fokozat.')
    expect(r.nu).toEqual([])
    expect(r.qs).toEqual(['Bölcsességfog eltávolítása – III. fokozat – melyik fog?'])
  })
  // B-168 (v2.29 2. pont 1.): a 36-os nem bölcsességfog – fog nélküli tétel, „melyik fog?” kérdés (korábban: 36 III. fokozat)
  it('„A 36-os bölcsességfog eltávolítása, harmadik fokozat.” → fog nélkül, „melyik fog?” kérdés, nincs „nyolcas” sor', async () => {
    const l = await load()
    const r = l.dictate('A 36-os bölcsességfog eltávolítása, harmadik fokozat.')
    expect(r.items).toEqual([])
    expect(r.qs).toEqual(['Bölcsességfog eltávolítása – III. fokozat – melyik fog?'])
    expect(r.nu).toEqual([])
  })
  it.each([
    ['A 38-as bölcsességfog eltávolítása javasolt.', ['38:ss05']],
    ['Bölcsességfog eltávolítása javasolt.', ['null:ss05']],
    ['A 48-as bölcsességfog eltávolítása harmadik fokozatban javasolt.', ['48:ss05_3']],
  ])('javasolt mondat: „%s” → javasolt kezelés, nincs elvégzett tétel, nincs felesleges sor', async (text, sug) => {
    const l = await load()
    const r = l.dictate(text)
    expect(r.items).toEqual([])
    expect(r.sug).toEqual(sug)
    expect(r.nu).toEqual([])
    expect(l.q('melyik fokozat?')).toBeUndefined()
  })
  it('a fog nélküli javaslatnál a nyolcasok a választható fogak', async () => {
    const l = await load()
    l.dictate('Bölcsességfog eltávolítása javasolt.')
    expect(l.q('Következő: Bölcsességfog eltávolítása – melyik fog?')!.choices.map(c => c.id)).toEqual(NYOLCASOK)
  })
  it('a javasolt foghúzás + bölcsességfog: a bölcsességfog nem kerül a 36-osra', async () => {
    const l = await load()
    const r = l.dictate('A 36-os foghúzás és bölcsességfog eltávolítása javasolt.')
    expect(r.items).toEqual([])
    expect(r.sug).toEqual(['36:huzas', 'null:ss05'])
    expect(r.nu).toEqual([])
  })
})

describe('v2.28 2. pont (eldöntött kérdés): fokozat nélkül – rákérdezés a fogszámra és a fokozatra, válasz nélkül „Tisztázandó”', () => {
  it.each([
    ['Harminchatos, foghúzás. Bölcsességfog eltávolítása.', ['36:huzas']],
    ['A 36-os foghúzás, bölcsességfog eltávolítása.', ['36:huzas']],
    ['A 36-os foghúzás és bölcsességfog eltávolítása.', ['36:huzas']],
    ['Bölcsességfog eltávolítása.', []],
    ['Kivettem a bölcsességfogat.', []],
    ['Eltávolítottam a bölcsességfogat.', []],
  ])('„%s” → fog nélküli tétel: fog- és fokozat-kérdés; válaszok után 48 II. fokozat', async (text, before) => {
    const l = await load()
    const r = l.dictate(text)
    expect(r.items).toEqual(before)
    expect(r.nu).toEqual([])
    const f = l.q('Bölcsességfog eltávolítása – melyik fog?')!
    expect(f.choices.map(c => c.id)).toEqual(NYOLCASOK)
    const g = l.q('Bölcsességfog eltávolítása – melyik fokozat?')!
    expect(g.choices.map(c => c.label)).toEqual(['I. fokozat', 'II. fokozat', 'III. fokozat'])
    l.t.answerAsk(f.key, '48')
    expect(l.list()).toEqual(before) // a fokozat válaszáig tisztázandó (díj és készlet nélkül)
    l.t.answerAsk(l.q('48 – Bölcsességfog eltávolítása – melyik fokozat?')!.key, 'ss05_2')
    expect(l.list()).toEqual([...before, '48:ss05_2'].sort())
    expect(l.q('melyik fokozat?')).toBeUndefined()
  })
  it('előbb a fokozat, aztán a fog', async () => {
    const l = await load()
    l.dictate('Bölcsességfog eltávolítása.')
    l.t.answerAsk(l.q('melyik fokozat?')!.key, 'ss05_3')
    const f = l.q('melyik fog?')!
    expect(f.title).toBe('Bölcsességfog eltávolítása – III. fokozat – melyik fog?')
    l.t.answerAsk(f.key, '38')
    expect(l.list()).toEqual(['38:ss05_3'])
    expect(l.t.askBlock.questions).toEqual([])
  })
  it('„48-as bölcsességfog eltávolítása.” → 48-as tétel, fokozat-kérdés; az I. fokozat válasz a díjlista alaptétele', async () => {
    const l = await load()
    const r = l.dictate('48-as bölcsességfog eltávolítása.')
    expect(r.items).toEqual([])
    expect(r.nu).toEqual([])
    expect(r.qs).toEqual(['48 – Bölcsességfog eltávolítása – melyik fokozat?'])
    l.t.answerAsk(l.q('melyik fokozat?')!.key, 'ss05')
    expect(l.list()).toEqual(['48:ss05'])
    expect(l.t.askBlock.questions).toEqual([])
  })
  it('mentéskor kérdés nélkül: a megválaszolatlan fokozatú 48-as tétel „Tisztázandó”, díj nélkül', async () => {
    const l = await load()
    l.dictate('A 36-os foghúzás. 48-as bölcsességfog eltávolítása.')
    expect(l.t.closing()!.rows.find(r => r.kind === 'clarify')?.text).toBe('1 tisztázandó tétel · díj és készlet nélkül')
    const rec = l.save(), c = l.openClarify(rec)
    expect(rec.typeIds).toEqual(['huzas'])
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ kind: 'kezeles', typeIds: ['ss05'], tooth: 48 })
    expect(c[0]!.title).toContain('melyik fokozat?')
  })
  it('mentéskor kérdés nélkül: a fog nélküli tétel egy „Tisztázandó” sor (a fog-kérdésből), nem kettő', async () => {
    const l = await load()
    l.dictate('Harminchatos, foghúzás. Bölcsességfog eltávolítása.')
    const rec = l.save(), c = l.openClarify(rec)
    expect(rec.typeIds).toEqual(['huzas'])
    expect(c).toHaveLength(1)
    expect(c[0]).toMatchObject({ kind: 'fog', typeIds: ['ss05'], tooth: null, teeth: [18, 28, 38, 48] })
  })
  it('a kimondott fokozatnál nincs fokozat-kérdés (első, második, harmadik fokozat)', async () => {
    const l = await load()
    expect(l.dictate('48-as bölcsességfog eltávolítása, első fokozat.').items).toEqual(['48:ss05'])
    expect(l.q('melyik fokozat?')).toBeUndefined()
    expect(l.dictate('48-as bölcsességfog eltávolítása, második fokozat.').items).toEqual(['48:ss05_2'])
    expect(l.dictate('A 38-as bölcsességfogat eltávolítottuk, harmadik fokozat.').items).toEqual(['38:ss05_3'])
    expect(l.q('melyik fokozat?')).toBeUndefined()
  })
})

describe('v2.28 2. pont: nem romolhat el', () => {
  it('a foghúzás és a nyolcas fogszámmal mondott foghúzás változatlan', async () => {
    const l = await load()
    expect(l.dictate('Harminchatos, foghúzás.').items).toEqual(['36:huzas'])
    expect(l.dictate('Negyvennyolcas, exó.').items).toEqual(['48:huzas'])
    expect(l.dictate('Harmincnyolcas foghúzás, szutúra.').items).toEqual(['38:huzas', '38:varras'])
    expect(l.dictate('A 36-os tömés és érzéstelenítés.').items).toEqual(['36:tomes'])
    expect(l.dictate('A 46-os gyökérkezelés meg ideiglenes tömés.').items).toEqual(['46:gyoker', '46:ideigtomes'])
    expect(l.dictate('Lenyomatot vettünk a tizennégyesről.').items).not.toContain('null:ss05')
  })
  it('a státusz-mondat nem tétel', async () => {
    const l = await load()
    expect(l.dictate('Mind a négy bölcsességfog hiányzik.').items).toEqual([])
    expect(l.dictate('A 38-as retineált.').items).toEqual([])
    expect(l.q('melyik fokozat?')).toBeUndefined()
  })
})
