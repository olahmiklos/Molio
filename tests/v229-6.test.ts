// Demó v2.29 – gyűjtő v2.29 6. pont: kezelés és fog összeillése – általános szabály a díjlistából (toothScope).
// Általános elv: ha a hallott fog a díjlista érvényességi adata szerint nem érvényes a kezelésre, a tétel fog nélkül jön létre, a „melyik fog?”
// kérdés a hallott fogszámot mutatja, az oldal / állcsont szerint illő fog előjelölt (magától nem kerül be); válasz nélkül „Tisztázandó” tétel.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { CATALOG_ROWS, TOOTH_SCOPE } from '../app/utils/catalog219'
import { ensureV229Scope, fitsToothScope, fittingTooth } from '../app/utils/toothScope'
import type { DB } from '../app/utils/types'

Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
setActivePinia(createPinia())
const { useDataStore } = await import('../app/stores/data')
const { useTreatmentStore } = await import('../app/stores/treatment')
const { nfSentences, wiseSentences } = await import('../app/utils/gen/set')
const data = useDataStore(); await data.load()
data.db.patients.push({ ...data.db.patients[2]!, id: 'p2296', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
const t = useTreatmentStore()

function run(text: string) {
  t.startNew('p2296'); t.setText(text, 0); t.applyParse()
  const b = t.askBlock
  return {
    items: t.doneItems.map(i => `${i.tooth}:${i.typeId}`),
    qs: (b?.questions || []).map(q => ({ key: q.key, title: q.title, heard: q.heard || '', choices: (q.choices || []).map(c => c.id), suggested: q.suggested })),
    nu: b?.notUnderstood || [],
  }
}
const toothQ = (r: ReturnType<typeof run>) => r.qs.find(q => /melyik fog\?/.test(q.title))

describe('6. pont 1.: érvényességi adat a díjlistában (jóváhagyott lista)', () => {
  it('35 korlátozott kód: SS05 csak nyolcas, SS02 csak tejfog, 31 csak maradó fog, KO10 és PA05 maradó fog, tartomány; mind foghoz kötött', () => {
    const v = Object.values(TOOTH_SCOPE)
    expect(v).toHaveLength(35)
    expect(TOOTH_SCOPE.SS05).toBe('wisdom'); expect(TOOTH_SCOPE.SS02).toBe('primary')
    expect(v.filter(s => s === 'permanent')).toHaveLength(31)
    expect(TOOTH_SCOPE.KO10).toBe('permanentRange'); expect(TOOTH_SCOPE.PA05).toBe('permanentRange')
    Object.keys(TOOTH_SCOPE).forEach(c => expect(CATALOG_ROWS.find(r => r[0] === c)?.[5], c).toBe(true))
    expect(CATALOG_ROWS.filter(r => r[5])).toHaveLength(49)
    // nincs korlátozás (szándékosan): barázdazárás, gyökérkezelés, foghúzás, tömés
    for (const c of ['VD08', 'SZ05', 'TO01', 'TO03', 'TO04', 'GY01', 'GY02', 'GY04', 'KO11', 'SS01', 'SS03', 'SS04', 'SS10', 'IN01']) expect(TOOTH_SCOPE[c], c).toBeUndefined()
  })
  it('a betöltött díjlista típusai megkapják (a meglévő 20 típus is: híd, korona, implantátum)', () => {
    const sc = (code: string) => data.db.types.find(x => x.code === code)?.toothScope
    expect(sc('SS05')).toBe('wisdom'); expect(sc('SS02')).toBe('primary'); expect(sc('KO01')).toBe('permanent'); expect(sc('IM01')).toBe('permanent'); expect(sc('KO10')).toBe('permanentRange')
    expect(sc('SS01')).toBeUndefined(); expect(sc('TO01')).toBeUndefined()
  })
  it('migráció: a régi tárolt díjlista (mező nélkül) megkapja; a már megadott adat megmarad', () => {
    const types = data.db.types.map(x => { const { toothScope: _s, ...rest } = x; return { ...rest } })
    const db = { types } as unknown as DB
    db.types.find(x => x.code === 'FE04')!.toothScope = 'wisdom' as never
    ensureV229Scope(db)
    expect(db.types.find(x => x.code === 'SS05')?.toothScope).toBe('wisdom')
    expect(db.types.find(x => x.code === 'KO03')?.toothScope).toBe('permanent')
    expect(db.types.find(x => x.code === 'FE04')?.toothScope).toBe('wisdom')
    expect(db.types.find(x => x.code === 'SS05_3')?.toothScope).toBeUndefined() // a változat az alaptételé
  })
  it('fitsToothScope / fittingTooth', () => {
    expect(fitsToothScope('wisdom', 38)).toBe(true); expect(fitsToothScope('wisdom', 36)).toBe(false); expect(fitsToothScope('wisdom', 85)).toBe(false)
    expect(fitsToothScope('primary', 75)).toBe(true); expect(fitsToothScope('primary', 36)).toBe(false)
    expect(fitsToothScope('permanent', 36)).toBe(true); expect(fitsToothScope('permanent', 51)).toBe(false)
    expect(fitsToothScope('permanentRange', 24, [24, 25, 26])).toBe(true); expect(fitsToothScope('permanentRange', 54, [54, 55])).toBe(false)
    expect(fitsToothScope(undefined, 51)).toBe(true)
    expect(fittingTooth('wisdom', 26, null, 'U')).toBe(28); expect(fittingTooth('wisdom', 26, null, null)).toBeUndefined()
    expect(fittingTooth('primary', 35, 'L', 'D')).toBe(75); expect(fittingTooth('primary', 36, 'L', 'D')).toBeUndefined()
    expect(fittingTooth('permanent', 54, 'R', null)).toBe(14)
  })
})

describe('6. pont 2.–3.: közös záróellenőrzés minden tételre', () => {
  it('„Felső bölcsességfog eltávolítása a 26-oson.” – nem „Nem értettem”, hanem kérdéses tétel: hallott 26, a 28 előjelölt', () => {
    const r = run('Felső bölcsességfog eltávolítása a 26-oson.')
    expect(r.items).toEqual([])
    expect(r.nu).toEqual([])
    const q = toothQ(r)!
    expect(q.choices).toEqual(['18', '28', '38', '48'])
    expect(q.heard).toContain('hallott: 26')
    expect(q.suggested).toBe('28')
  })
  it('egy koppintással elfogadható, magától nem kerül be', () => {
    run('Felső bölcsességfog eltávolítása a 26-oson, harmadik fokozat.')
    expect(t.doneItems).toEqual([])
    const q = t.askBlock!.questions.find(v => /melyik fog\?/.test(v.title))!
    t.answerAsk(q.key, q.suggested!)
    expect(t.doneItems.map(i => `${i.tooth}:${i.typeId}`)).toEqual(['28:ss05_3'])
  })
  it('válasz nélkül „Tisztázandó” tétel', () => {
    run('Felső bölcsességfog eltávolítása a 26-oson, harmadik fokozat.')
    expect(t.closing()!.rows.find(r => r.kind === 'clarify')?.text).toBe('1 tisztázandó tétel · díj és készlet nélkül')
  })
  it('tejfog-eltávolítás maradó fogon: „Tejfog eltávolítása a 36-oson.”, „A 36-os tejfog eltávolítása.” – nincs 36-os tétel, hallott: 36', () => {
    for (const s of ['Tejfog eltávolítása a 36-oson.', 'A 36-os tejfog eltávolítása.']) {
      const r = run(s)
      expect(r.items, s).toEqual([])
      expect(toothQ(r)?.heard, s).toContain('hallott: 36')
    }
  })
  it('csak maradó fogra érvényes kezelés tejfogszámon: kerámia héj, cirkónium korona, kerámia betét – kérdés a hallott fogszámmal', () => {
    for (const [s, n] of [['Kerámia héj az 51-esen.', '51'], ['A 54-esen cirkónium korona.', '54'], ['Inlay az 54-esen.', '54']] as const) {
      const r = run(s)
      expect(r.items, s).toEqual([])
      expect(toothQ(r)?.heard, s).toContain(`hallott: ${n}`)
    }
  })
  it('illő fog: nincs kérdés („A 75-ös tejfog eltávolítása.”, „A 26-os kerámia héj.”, „A 48-as bölcsességfog eltávolítása, harmadik fokozat.”)', () => {
    expect(run('A 75-ös tejfog eltávolítása.').items).toEqual(['75:ss02'])
    const h = run('A 26-os kerámia héj.'); expect(h.items).toEqual(['26:fe04']); expect(toothQ(h)).toBeUndefined()
    expect(run('A 48-as bölcsességfog eltávolítása, harmadik fokozat.').items).toEqual(['48:ss05_3'])
  })
  it('korlátozás nélküli kezelés (barázdazárás) bármely fogon marad', () => {
    expect(run('A 36-os barázdazárás.').items).toEqual(['36:sz05'])
  })
})

describe('6. pont 4.: a mondatszerkezethez igazított részek helyett a közös szabály (kötőszó, sorrend)', () => {
  it('„és”, „illetve”, „meg”, „valamint”, fordított sorrend – a foghúzás a 36-oson, a bölcsességfog fog nélkül, kérdéssel', () => {
    for (const s of ['A 36-os foghúzás és bölcsességfog eltávolítása, harmadik fokozat.', 'A 36-os foghúzás illetve bölcsességfog eltávolítása, harmadik fokozat.',
      'A 36-os foghúzás meg bölcsességfog eltávolítása, harmadik fokozat.', 'A 36-os foghúzás valamint bölcsességfog eltávolítása, harmadik fokozat.',
      'Bölcsességfog eltávolítása, harmadik fokozat, és a 36-os foghúzás.']) {
      const r = run(s)
      expect(r.items, s).toEqual(['36:huzas'])
      expect(toothQ(r)?.choices, s).toEqual(['18', '28', '38', '48'])
    }
  })
  it('a másik mondat nem illő foga nem öröklődik: „A 36-os foghúzás. Bölcsességfog eltávolítása, harmadik fokozat.”', () => {
    const r = run('A 36-os foghúzás. Bölcsességfog eltávolítása, harmadik fokozat.')
    expect(r.items).toEqual(['36:huzas'])
    expect(toothQ(r)).toBeTruthy()
  })
})

describe('6. pont 5.: új kezelés–fog szabály kód nélkül, csak a díjlista adatával', () => {
  it('a röntgen (alapból korlátozás nélkül) „csak tejfog” adattal a maradó fogon rákérdez', () => {
    const rtg = data.db.types.find(x => x.id === 'rtg')!
    expect(rtg.toothScope).toBeUndefined()
    rtg.toothScope = 'primary'
    try {
      const r = run('A 36-os röntgen.')
      expect(r.items).toEqual([])
      expect(toothQ(r)?.heard).toContain('hallott: 36')
    } finally { delete rtg.toothScope }
    expect(run('A 36-os röntgen.').items).toEqual(['36:rtg'])
  })
})

describe('6. pont 6.: a mérce „nem illő fog” csoportja', () => {
  it('NF-sorok vegyes szerkezettel (bölcsességfog, tejfog, maradó fog, kötőszó, sorrend), a BF-csoport megmarad', () => {
    const nf = nfSentences()
    expect(nf.length).toBeGreaterThanOrEqual(36)
    expect(new Set(nf.map(s => s.lf)).size).toBe(nf.length / 3)
    const txt = nf.map(s => s.text).join(' ')
    for (const w of ['bölcsességfog', 'tejfog', 'kerámia héj', 'korona', ' és ', 'valamint', 'illetve']) expect(txt, w).toContain(w)
    expect(nf.map(s => s.text)).toContain('Felső bölcsességfog eltávolítása a 26-oson.')
    expect(wiseSentences().length).toBe(36)
  })
})
