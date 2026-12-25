// Demó v2.28 – gyűjtő v2.28 1. pont (B-167): Kezelés „Mégse” – két külön gomb: „Törlés” (még egy megerősítéssel) és „Kilépés, piszkozat marad”, mellette „Vissza”.
import { readFileSync } from 'node:fs'
import { describe, expect, it, vi } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
async function load() {
  vi.resetModules()
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { useUiStore } = await import('../app/stores/ui')
  const { liveDrafts } = await import('../app/utils/v22')
  const data = useDataStore(); await data.load()
  const db = data.db
  db.patients.push({ ...db.patients[2]!, id: 'p167', name: 'Próba Páciens', birth: '1985-01-01', healthWarning: '' })
  const t = useTreatmentStore()
  const att = (id: string, o: { sessKey?: string | null; recordId?: string | null }) => db.attachments.push({ id, patientId: 'p167', recordId: o.recordId ?? null, sessKey: o.sessKey ?? null, type: 'foto', name: id + '.png', mime: 'image/png', size: 1, date: '2026-12-23', note: '' } as never)
  const drafts = () => liveDrafts(db).filter(d => d.patientId === 'p167')
  const start = (text: string) => { t.startNew('p167'); t.setText(text, 0); t.applyParse(); t.saveDraft() }
  return { db, t, ui: useUiStore(), att, drafts, start }
}

describe('B-167: „Kilépés, piszkozat marad” – a v2.2 4. pont szerinti működés változatlan', () => {
  it('a diktált szöveg piszkozat marad, a következő indításkor visszaáll („Folytatás”); a munkamenet csatolmánya, nyilatkozata elvész', async () => {
    const l = await load()
    l.start('A 36-os tömés, két ampulla artikain.')
    const key = l.t.s!.key
    l.att('a1', { sessKey: key }); l.db.consents.push({ id: 'c1', sessKey: key } as never)
    expect(l.t.hasUnsaved).toBe(true)
    l.t.cancel()
    expect(l.t.s).toBeNull()
    expect(l.drafts().map(d => d.text)).toEqual(['A 36-os tömés, két ampulla artikain.'])
    expect(l.db.attachments.some(a => a.id === 'a1')).toBe(false)
    expect(l.db.consents.some(c => c.id === 'c1')).toBe(false)
    l.t.startNew('p167')
    expect(l.t.s!.text).toBe('A 36-os tömés, két ampulla artikain.')
    expect(l.t.restored).toBe(true)
  })
})

describe('B-167: „Törlés” – a nem mentett kezelés elvetése', () => {
  it('diktálás, tételek, kérdések, piszkozat, csatolmány, nyilatkozat elvész; az új indítás üres (újra „Indítás”)', async () => {
    const l = await load()
    l.start('A 36-os tömés. Jobb gyökérkezelés. Két ampulla artikain.')
    expect(l.t.items.length).toBeGreaterThan(0)
    expect(l.t.askBlock.questions.length).toBeGreaterThan(0)
    const key = l.t.s!.key
    l.att('a2', { sessKey: key }); l.db.consents.push({ id: 'c2', sessKey: key } as never)
    const other = l.db.attachments.length
    l.t.discard()
    expect(l.t.s).toBeNull()
    expect(l.drafts()).toEqual([])
    expect(l.db.attachments.some(a => a.id === 'a2')).toBe(false)
    expect(l.db.attachments.length).toBe(other - 1)
    expect(l.db.consents.some(c => c.id === 'c2')).toBe(false)
    expect(l.t.pipe.text).toBe('')
    l.t.startNew('p167')
    expect(l.t.s!.text).toBe('')
    expect(l.t.restored).toBe(false)
    expect(l.t.items).toEqual([])
  })
  it('az előjegyzéses kezelésnél is: a piszkozat (a „Folytatás” alapja) törlődik', async () => {
    const l = await load()
    const a = l.db.appointments.find(x => x.patientId)!
    l.t.startFromAppointment(a.id); l.t.setText('A 36-os tömés.', 0); l.t.applyParse(); l.t.saveDraft()
    expect(l.db.drafts.some(d => d.appointmentId === a.id)).toBe(true)
    l.t.discard()
    expect(l.db.drafts.some(d => d.appointmentId === a.id)).toBe(false)
  })
  it('a másik páciens / másik kezelés piszkozata megmarad', async () => {
    const l = await load()
    l.start('A 36-os tömés.'); l.t.cancel()
    l.db.drafts.push({ ...l.db.drafts.find(d => d.patientId === 'p167')!, id: 'dx', patientId: l.db.patients[0]!.id })
    l.t.startNew('p167'); l.t.discard()
    expect(l.drafts()).toEqual([])
    expect(l.db.drafts.some(d => d.id === 'dx')).toBe(true)
  })
})

describe('B-167: lezárt kezelés szerkesztése – a „Törlés” csak a szerkesztést dobja el', () => {
  it('a mentett kezelés érintetlen, a szerkesztés közben feltöltött csatolmány törlődik, a korábbi megmarad', async () => {
    const l = await load()
    const r = l.db.records[0]!, before = JSON.stringify(r)
    l.att('regi', { recordId: r.id })
    l.t.editRecord(r.id)
    expect(l.t.hasUnsaved).toBe(false)
    l.t.setText(r.text + ' Polírozás.', 0); l.t.applyParse()
    expect(l.t.hasUnsaved).toBe(true)
    l.att('uj', { recordId: r.id }); l.t.s!.editAtt = ['uj']
    l.t.discard()
    expect(l.t.s).toBeNull()
    expect(JSON.stringify(l.db.records.find(x => x.id === r.id))).toBe(before)
    expect(l.db.attachments.some(a => a.id === 'uj')).toBe(false)
    expect(l.db.attachments.some(a => a.id === 'regi')).toBe(true)
    expect(l.db.drafts.some(d => d.recordId === r.id)).toBe(false)
  })
})

describe('B-167: a felület – az alkalmazás saját ablakai', () => {
  it('a „Mégse”: „Törlés” / „Kilépés, piszkozat marad” / „Vissza”; a Törlés még egy megerősítést kér', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).toContain("label: 'Kilépés, piszkozat marad'")
    expect(k).toContain("label: 'Törlés', kind: 'danger'")
    expect(k).toContain('Biztosan törlöd a nem mentett kezelést? Ez nem vonható vissza.')
    expect(k).toContain('tx.discard()')
    expect(k).not.toMatch(/window\.confirm|[^.]confirm\(/)
    const lay = src('../app/layouts/default.vue')
    expect(lay).toContain('ui.choiceState.back')
    expect(lay).toContain('choice-btns')
    expect(src('../app/assets/css/main.css')).toMatch(/@media \(max-width: 640px\) \{ \.modal \.mf\.choice-btns \{ flex-direction: column-reverse/)
  })
  it('a választó ablak: a gomb azonosítója, „Vissza” / Esc: null', async () => {
    const l = await load()
    const p1 = l.ui.choose('x', [{ id: 'keep', label: 'Kilépés, piszkozat marad' }, { id: 'del', label: 'Törlés', kind: 'danger' }])
    expect(l.ui.choiceState!.back).toBe('Vissza')
    l.ui.pick('del'); expect(await p1).toBe('del')
    const p2 = l.ui.choose('x', [{ id: 'del', label: 'Törlés' }]); l.ui.pick(null); expect(await p2).toBeNull()
    expect(l.ui.choiceState).toBeNull()
  })
  it('a kézikönyv a választásokat írja le', () => {
    const m = src('../docs/kezikonyv.md')
    expect(m).toContain('Ha kilépsz mentés nélkül (**Mégse**), a program három választást ad')
    expect(m).toContain('**Kilépés, piszkozat marad**')
    expect(m).toContain('**Törlés**')
  })
})
