// Demó v2.30b – gyűjtő v2.30 2. pont (2.–8. alpont): előbb következtet, csak utána kérdez. Minden adat kitalált.
import { describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { inferSummary, learnAnswer, learnedAnswer, matTargets, narrowTeeth, planToothFits, suspendAnswer } from '../app/utils/v230b'
import type { AskRule } from '../app/utils/v230'
import { exportRows } from '../app/utils/v230'

async function store() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { useDictStore } = await import('../app/stores/dict')
  const data = useDataStore(); await data.load()
  data.db.patients.push({ ...data.db.patients[2]!, id: 'p30b', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore(), d = useDictStore(); d.init(); d.s.answers = []
  const say = (text: string) => { t.s!.askN = 0; t.s!.askLater = {}; t.setText(text, 0); t.applyParse() }
  const fresh = (text: string) => { t.startNew('p30b', { fresh: true }); say(text) }
  const fromPlan = (items: { tooth: number | null; typeId: string }[], text: string) => {
    const id = 'a30b' + Math.random().toString(36).slice(2, 7)
    data.db.appointments.push({ id, patientId: 'p30b', doctorId: data.db.doctors[0]!.id, roomId: 'r', date: '2027-01-01', start: '09:00', dur: 30, buffer: 0, typeIds: [...new Set(items.map(i => i.typeId))], note: '', remind: 'none' as never, created: '', items: items.map(i => ({ ...i, surfaces: [] })) })
    t.startFromAppointment(id); say(text)
  }
  const qs = () => t.askBlock.questions.map(q => q.key)
  const list = () => t.doneItems.map(i => `${i.tooth}:${i.typeId}`)
  return { t, d, data, say, fresh, fromPlan, qs, list }
}

describe('v2.30b – tiszta függvények', () => {
  it('4.: két egyező válasz után tanul, eltérő két válasznál nem; a visszavont szabály újra két egyezést kér', () => {
    const l: AskRule[] = []
    learnAnswer(l, 'fog?', 'Tömés kompozittal', '36', '36')
    expect(learnedAnswer(l, 'fog?', 'tömés  kompozittal')).toBeNull()
    learnAnswer(l, 'fog?', 'Tömés kompozittal', '36', '36')
    expect(learnedAnswer(l, 'fog?', 'Tömés kompozittal')?.answer).toBe('36')
    suspendAnswer(l, 'fog?', 'Tömés kompozittal')
    expect(learnedAnswer(l, 'fog?', 'Tömés kompozittal')).toBeNull()
    const m: AskRule[] = []
    learnAnswer(m, 'fog?', 'Barázdazárás', '16', '16'); learnAnswer(m, 'fog?', 'Barázdazárás', '26', '26')
    expect(learnedAnswer(m, 'fog?', 'Barázdazárás')).toBeNull()
    // másik kérdéstípus ugyanarra a hallott alakra: külön helyzet
    expect(learnedAnswer(l, 'kov?', 'Tömés kompozittal')).toBeNull()
  })
  it('2.: az előjegyzett fog csak a kezeléshez illő fogtípusnál és korban kerül be; 2–3 illő fog: ezek a gombok', async () => {
    const { data } = await store()
    const ty = data.db.types
    expect(planToothFits(ty, 'tomes', 36, 41)).toBe(true)
    expect(planToothFits(ty, 'gy03', 55, 41)).toBe(false)
    expect(planToothFits(ty, 'ss05', 36, 41)).toBe(false)
    expect(planToothFits(ty, 'ss05', 38, 41)).toBe(true)
    expect(narrowTeeth(ty, ['tomes'], [36, 37])).toEqual([36, 37])
    expect(narrowTeeth(ty, ['tomes'], [36])).toBeNull()
    expect(matTargets(ty, ['pa02', 'tomes'], ['amp']).length).toBeLessThanOrEqual(2)
    expect(inferSummary([{ key: 'terv:x', kind: 'fog', src: 'előjegyzés', label: 'x', pairs: [] }, { key: 'terv:y', kind: 'fog', src: 'előjegyzés', label: 'y', pairs: [] }])).toMatch(/^2 adat a mai előjegyzésből/)
  })
  it('4.: a tanult válasz az exportban a „kérdésre adott válasz” kategóriában látszik', () => {
    const l: AskRule[] = []
    learnAnswer(l, 'fokozat?', 'Bölcsességfog eltávolítása a 38-ason', 'ss05_2', 'II. fokozat'); learnAnswer(l, 'fokozat?', 'Bölcsességfog eltávolítása a 38-ason', 'ss05_2', 'II. fokozat')
    const rows = exportRows({ personal: [], interp: [], answers: l, central: [], branch: 'teszt', device: 'd', user: 'u', demoVersion: 'v2.30b' })
    expect(rows.some(r => r.kategoria === 'kérdésre adott válasz' && r.helyes === 'II. fokozat' && r.allapot === 'automatikus szabály')).toBe(true)
  })
})

describe('v2.30b – a kezelés láncán', () => {
  it('2., 7.: illő előjegyzés – a fog kérdés nélkül, „következtetve” jelöléssel; egy koppintással visszavonható, helyette kérdés', async () => {
    const { t, fromPlan, qs, list } = await store()
    fromPlan([{ tooth: 36, typeId: 'tomes' }], 'Kompozit tömés, savazó gél, bond.')
    expect(list()).toContain('36:tomes')
    expect(qs()).toEqual([])
    expect(t.inferredMarks.map(m => m.src)).toEqual(['előjegyzés'])
    expect(t.inferLine).toMatch(/1 adat a mai előjegyzésből/)
    t.undoInfer(t.inferredMarks[0]!.key)
    expect(list()).not.toContain('36:tomes')
    expect(qs().some(k => k.startsWith('fog?:'))).toBe(true)
    // a visszavont következtetés újraértelmezéskor sem jön vissza
    t.applyParse()
    expect(t.inferredMarks).toEqual([])
  })
  it('2.: nem illő előjegyzett fog (tejfog a maradó fogra szóló kezelésnél) – nincs csendes beírás, kérdés marad', async () => {
    const { t, fromPlan, list } = await store()
    fromPlan([{ tooth: 55, typeId: 'gy03' }], 'Végleges gyökértömés.')
    expect(list().some(x => x.startsWith('55:'))).toBe(false)
    expect(t.inferredMarks).toEqual([])
    expect(t.askBlock.questions.length).toBeGreaterThan(0)
  })
  it('2.: két előjegyzett fog – ezek a válaszgombok, előre kijelölés nélkül', async () => {
    const { t, fromPlan } = await store()
    fromPlan([{ tooth: 36, typeId: 'tomes' }, { tooth: 37, typeId: 'tomes' }], 'Tömés kompozittal.')
    const q = t.askBlock.questions.find(v => v.key.startsWith('fog?:'))!
    expect(q.choices.map(c => c.id)).toEqual(['36', '37'])
    expect(q.suggested).toBeUndefined()
  })
  it('2.: előjegyzett fokozat – a fokozat-kérdés helyett „következtetve”', async () => {
    const { t, fromPlan, list } = await store()
    fromPlan([{ tooth: 38, typeId: 'ss05_2' }], 'Bölcsességfog eltávolítása a 38-ason.')
    expect(list()).toContain('38:ss05_2')
    expect(t.askBlock.questions.filter(q => q.key.startsWith('fokozat?'))).toEqual([])
    expect(t.inferredMarks.some(m => m.kind === 'fokozat')).toBe(true)
  })
  it('4.: ugyanarra a helyzetre két egyező válasz után a harmadiknál nem kérdez; eltérő két válasznál kérdez', async () => {
    const { t, fresh, qs, list } = await store()
    for (let k = 0; k < 2; k++) { fresh('Barázdazárás.'); const q = t.askBlock.questions.find(v => v.key.startsWith('fog?:'))!; t.answerAsk(q.key, '16') }
    fresh('Barázdazárás.')
    expect(list()).toContain('16:sz05')
    expect(qs()).toEqual([])
    expect(t.inferredMarks.map(m => m.src)).toEqual(['tanult válasz'])
    // visszavonás: a kérdés visszajön, a szabály felfüggesztve
    t.undoInfer(t.inferredMarks[0]!.key)
    expect(qs().some(k => k.startsWith('fog?:'))).toBe(true)
    fresh('Barázdazárás.')
    expect(qs().some(k => k.startsWith('fog?:'))).toBe(true)
    const s2 = await store()
    for (const a of ['36', '46']) { s2.fresh('Tömés kompozittal.'); const q = s2.t.askBlock.questions.find(v => v.key.startsWith('fog?:'))!; s2.t.answerAsk(q.key, a) }
    s2.fresh('Tömés kompozittal.')
    expect(s2.qs().some(k => k.startsWith('fog?:'))).toBe(true)
    expect(s2.t.inferredMarks.filter(m => m.src === 'tanult válasz')).toEqual([])
  })
  it('A változat: az „Anyag tétel nélkül” sor anyaga a kezelés egyetlen illő tételéhez kerül; visszavonva a sor visszajön', async () => {
    const { t, fresh } = await store()
    fresh('Zárt küret, két ampulla artikain.')
    expect(t.askBlock.notUnderstood.some(l => l.startsWith('Anyag tétel nélkül'))).toBe(false)
    const m = t.inferredMarks.find(v => v.kind === 'anyag')!
    expect(m.src).toBe('kezelés tétele')
    t.undoInfer(m.key)
    expect(t.askBlock.notUnderstood.some(l => l.startsWith('Anyag tétel nélkül'))).toBe(true)
    // tétel nélkül a sor marad
    fresh('Savazó gél, bond, Gradia Flow.')
    expect(t.askBlock.notUnderstood.some(l => l.startsWith('Anyag tétel nélkül'))).toBe(true)
    expect(t.inferredMarks).toEqual([])
  })
  it('3., 5.: a kezelésen belül megválaszolt fogkérdés nem ismétlődik; a „Rendben” a kijelölés nélküli kérdést tisztázandónak hagyja', async () => {
    const { t, fresh, say, qs, list } = await store()
    fresh('Tömés.')
    const q = t.askBlock.questions.find(v => v.key.startsWith('fog?:'))!
    expect(q.suggested).toBeUndefined()
    t.answerAsk(q.key, '26')
    say('Tömés. Lidokain egy ampulla.')
    expect(list()).toContain('26:tomes')
    expect(qs()).toEqual([])
    fresh('Barázdazárás.')
    t.acceptAsks()
    expect(t.askBlock.rest.some(v => v.key.startsWith('fog?:'))).toBe(true)
    expect(list().some(x => x.endsWith(':sz05'))).toBe(false)
  })
})
