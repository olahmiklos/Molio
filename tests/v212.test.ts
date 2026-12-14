// Demó v2.12a – gyűjtő v2.12 1. pont: a kezelés lezárása egy mozdulattal – záró összesítő a Mentéskor.
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { chartText, closingPick, closingRows, infoChannels, monthsText, shortDate, shortMat, type ClosingInput } from '../app/utils/v212'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { RELEASE_SHORT, VERSION_LINE } from '../app/utils/meta'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const types = defaultTypes(), items = defaultItems()
const tn = (id: string) => types.find(t => t.id === id)!.name
const item = (id: string) => items.find(i => i.id === id)!
const base = (o: Partial<ClosingInput> = {}): ClosingInput => ({
  done: [{ tooth: 36, surfaces: ['M', 'O'], typeName: tn('tomes'), typeId: 'tomes' }],
  summary: true,
  mats: [{ name: item('komp').name, qty: 2, unit: item('komp').unit }],
  held: [],
  next: [],
  recall: [],
  date: '2026-12-09',
  infoChannels: ['SMS'],
  ...o,
})

describe('verziójelzés', () => {
  it('Demó v2.19a – a v2.19 módosítási gyűjtő alapján készült', () => {
    expect(RELEASE_SHORT).toBe('v2.19a')
    expect(VERSION_LINE).toBe('Demó v2.19a – a v2.19 módosítási gyűjtő alapján készült')
  })
})

describe('záró összesítő – rövid adatok', () => {
  it('ikon + egy rövid adat: „36 MO tömés”, „kompozit 2 kapszula”, „dec. 23.”', () => {
    expect(chartText(base().done)).toBe('36 MO tömés')
    expect(shortMat(item('komp').name)).toBe('kompozit')
    expect(shortDate('2026-12-23')).toBe('dec. 23.')
    expect(monthsText(6)).toBe('6 hó'); expect(monthsText(12)).toBe('1 év')
    const r = closingRows(base())
    expect(r.find(x => x.kind === 'chart')).toMatchObject({ icon: '🦷', text: '36 MO tömés', checked: true, locked: true })
    expect(r.find(x => x.kind === 'stock')).toMatchObject({ icon: '📦', text: 'kompozit 2 kapszula', checked: true })
  })
  it('több tétel egy sorban, fog nélküli tételnél csak a típus', () => {
    expect(chartText([{ tooth: 36, surfaces: ['O'], typeName: tn('tomes'), typeId: 'tomes' }, { tooth: null, typeName: tn('fogko'), typeId: 'fogko' }])).toBe('36 O tömés, fogkő-eltávolítás és polírozás')
  })
})

describe('záró összesítő – mi jelenik meg, mi nem', () => {
  it('alapból minden sor bepipálva; nincs számla-sor', () => {
    const r = closingRows(base({ next: [{ key: 'k1', date: '2026-12-23', time: '10:00', typeName: tn('gyoker'), due: '2026-12-23' }], recall: [{ typeId: 'fogko', typeName: tn('fogko'), months: 6 }] }))
    expect(r.map(x => x.kind)).toEqual(['chart', 'stock', 'next', 'recall', 'info'])
    expect(r.every(x => x.checked)).toBe(true)
    expect(r.find(x => x.kind === 'next')!.text).toBe('dec. 23. 10:00 · gyökérkezelés')
    expect(r.find(x => x.kind === 'recall')!.text).toBe('fogkő-eltávolítás és polírozás · 6 hó (jún. 9.)')
    expect(JSON.stringify(r)).not.toMatch(/számla/i)
  })
  it('nincs levonandó anyag → nincs készletsor; nincs kontrollos típus → nincs recall-sor', () => {
    const r = closingRows(base({ mats: [], recall: [] }))
    expect(r.some(x => x.kind === 'stock')).toBe(false)
    expect(r.some(x => x.kind === 'recall')).toBe(false)
  })
  it('a következő időpont csak akkor jelenik meg, ha a diktálásban elhangzott az időtáv', () => {
    const r = closingRows(base({ next: [{ key: 'k1', date: '2026-12-23', time: '10:00', typeName: tn('gyoker'), due: null }] }))
    expect(r.some(x => x.kind === 'next')).toBe(false)
  })
  it('a jelzett, el nem fogadott mennyiség külön jelölve (v2.11 5. pont)', () => {
    const r = closingRows(base({ held: [{ name: item('tamp').name, qty: 12, unit: 'db' }] }))
    expect(r.find(x => x.kind === 'stock')).toMatchObject({ text: 'kompozit 2 kapszula', held: 'vattatampon 12 db' })
    const only = closingRows(base({ mats: [], held: [{ name: item('tamp').name, qty: 12, unit: 'db' }] })).find(x => x.kind === 'stock')!
    expect(only.checked).toBe(false); expect(only.held).toBe('vattatampon 12 db')
  })
  it('elérhetőség nélkül (vagy utólagos szerkesztésnél) nincs tájékoztató-sor', () => {
    expect(closingRows(base({ infoChannels: [] })).some(x => x.kind === 'info')).toBe(false)
    expect(closingRows(base({ editing: true })).some(x => x.kind === 'info')).toBe(false)
  })
  it('a tájékoztató csatornái (v2.13 10. pont C: csak e-mail, csak ha a páciens e-mail-értesítést kér)', () => {
    expect(infoChannels({ phone: '+36 30 111 2222', email: '', remind: { sms: true, email: false } })).toEqual([])
    expect(infoChannels({ phone: '', email: 'a@b.hu', remind: { sms: false, email: false } })).toEqual([])
    expect(infoChannels({ phone: '+36 30 111 2222', email: 'a@b.hu', remind: { sms: true, email: true } })).toEqual(['e-mail'])
    expect(infoChannels({ phone: '', email: '', remind: { sms: true, email: true } })).toEqual([])
    expect(infoChannels({ phone: '', email: '' })).toEqual([])
    expect(infoChannels(null)).toEqual([])
  })
})

describe('Lezárás – a pipák szerint', () => {
  const rows = closingRows(base({ next: [{ key: '36:gyoker', date: '2026-12-23', time: '10:00', typeName: tn('gyoker'), due: '2026-12-23' }], recall: [{ typeId: 'fogko', typeName: tn('fogko'), months: 6 }] }))
  it('alapból minden lépés lefut', () => {
    expect(closingPick(rows, {})).toEqual({ stock: true, book: { '36:gyoker': true }, recall: { fogko: true }, info: true })
  })
  it('a kivett pipa lépése nem fut le; a kartonbejegyzés nem vehető ki', () => {
    expect(closingPick(rows, { stock: false, 'next:36:gyoker': false, 'recall:fogko': false, info: false, chart: false }))
      .toEqual({ stock: false, book: { '36:gyoker': false }, recall: { fogko: false }, info: false })
  })
})

describe('bekötés (forrás)', () => {
  const page = src('../app/pages/kezeles.vue'), tx = src('../app/stores/treatment.ts')
  it('a Mentés a záró összesítőt nyitja meg (az ellenőrzések után), a szerkesztés a korábbi módon ment', () => {
    expect(page).toContain('ui.open(ClosingModal')
    expect(page).toMatch(/!s\.value\.recordId[\s\S]{0,80}tx\.precheck\(choice\)/)
  })
  it('a kiküldés szimulált (valós SMS / e-mail nincs), számla nem készül', () => {
    const approve = tx.slice(tx.indexOf('function approve('), tx.indexOf('function approveStatus'))
    expect(approve).toContain('demó: szimulált küldés')
    expect(approve).not.toMatch(/invoice|issueInvoice/)
    expect(approve).not.toMatch(/fetch\(/)
  })
  it('a ki nem pipált készletlevonás a kartonon jelölve marad', () => {
    expect(tx).toContain('Készletlevonás kihagyva a lezáráskor')
  })
})
