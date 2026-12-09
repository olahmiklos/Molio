// Demó v2.12b – gyűjtő v2.12 2. pont: parodontális státusz diktálással (értelmező, sorrend, továbblépés, javítás, életszerűség, összefoglaló-sor, összevetés)
import { describe, expect, it } from 'vitest'
import { afterPerioCommand, demoPerio, emptyTooth, hasPerioCommand, manualMissing, mentionLine, perioApplyManual, perioCompare, perioFacts, perioLine, perioMentions, perioRun, perioSequence, perioStats, toothOrder } from '../app/utils/perio'

const pd = (st: ReturnType<typeof perioRun>, n: number) => st.teeth[n]?.pd

describe('v2.12b 2. pont – sorrend', () => {
  it('a fogak sorrendje körbe a fogíven: 18→11, 21→28, 38→31, 41→48', () => {
    const o = toothOrder()
    expect(o.slice(0, 3)).toEqual([18, 17, 16]); expect(o.slice(7, 10)).toEqual([11, 21, 22]); expect(o.slice(16, 18)).toEqual([38, 37]); expect(o.slice(-2)).toEqual([47, 48])
  })
  it('kvadránsonként előbb a bukkális, majd a lingvális oldal; a hiányzó fog kimarad', () => {
    const s = perioSequence('permanent', [18, 17])
    expect(s.slice(0, 2)).toEqual([{ tooth: 16, side: 0 }, { tooth: 15, side: 0 }])
    expect(s[6]).toEqual({ tooth: 16, side: 1 })
    expect(s.some(x => x.tooth === 18 || x.tooth === 17)).toBe(false)
    expect(s).toHaveLength(30 * 2)
  })
})

describe('v2.12b 2. pont – diktálás értelmezése', () => {
  it('„tizenhat bukkális: három kettő három, vérzik” – a három érték és a vérzés; utána magától a következő fogra lép', () => {
    const st = perioRun('tizenhat bukkális: három kettő három, vérzik')
    expect(pd(st, 16)).toEqual([3, 2, 3, null, null, null])
    expect(st.teeth[16]!.bop).toEqual([true, true, true, false, false, false])
    expect(st.cur).toEqual({ tooth: 15, side: 0 })
  })
  it('csak a számokat kell mondani: a következő értékek a következő fogra kerülnek', () => {
    const st = perioRun('Tizenhat bukkális: 3 2 3. Kettő kettő három. Négy három négy.')
    expect(pd(st, 15)!.slice(0, 3)).toEqual([2, 2, 3]); expect(pd(st, 14)!.slice(0, 3)).toEqual([4, 3, 4])
  })
  it('„tizenhat: három kettő három, négy három három” – oldal nélkül hat érték: bukkális és lingvális; utána fogonként lép tovább', () => {
    const st = perioRun('tizenhat: három kettő három, négy három három. Három kettő kettő, kettő kettő három.')
    expect(pd(st, 16)).toEqual([3, 2, 3, 4, 3, 3])
    expect(pd(st, 15)).toEqual([3, 2, 2, 2, 2, 3])
    expect(st.mode).toBe('tooth'); expect(st.cur).toEqual({ tooth: 14, side: 0 })
  })
  it('a sor elején kezdve a 18-as bukkális oldallal indul; a hiányzó fog kimarad', () => {
    const st = perioRun('három kettő három. három három három.', { missing: [17] })
    expect(pd(st, 18)!.slice(0, 3)).toEqual([3, 2, 3]); expect(pd(st, 16)!.slice(0, 3)).toEqual([3, 3, 3]); expect(st.teeth[17]).toBeUndefined()
  })
  it('a kvadráns bukkális oldala után a lingvális következik (18-as lingvális)', () => {
    const st = perioRun('tizenegy bukkális: kettő kettő kettő. Három három három.')
    expect(pd(st, 11)!.slice(0, 3)).toEqual([2, 2, 2]); expect(pd(st, 18)!.slice(3)).toEqual([3, 3, 3])
  })
  it('diktált hiányzó fog: „tizenöt hiányzik” – kimarad, a sorrend átlépi', () => {
    const st = perioRun('tizenhat bukkális: három kettő három. Tizenöt hiányzik. Kettő kettő kettő.')
    expect(st.missing).toContain(15); expect(pd(st, 14)!.slice(0, 3)).toEqual([2, 2, 2])
  })
  it('a hiányzó fogra mondott érték nem kerül máshová, jelzést kap', () => {
    const st = perioRun('tizenhat bukkális: három három három', { missing: [16] })
    expect(st.teeth[16]).toBeUndefined(); expect(st.teeth[15]).toBeUndefined()
    expect(st.warns.join()).toContain('16: hiányzó fog')
  })
  it('„vissza”: egy lépéssel vissza, a következő számok felülírják', () => {
    const st = perioRun('Negyvenhat bukkális: öt négy öt. Vissza. Öt négy négy.')
    expect(pd(st, 46)!.slice(0, 3)).toEqual([5, 4, 4]); expect(st.cur).toEqual({ tooth: 47, side: 0 })
  })
  it('„tizenhat újra”: a fog adatai törlődnek, újra a 16 bukkális jön', () => {
    const st = perioRun('tizenhat: három kettő három, négy három három, vérzik. Tizenhat újra. Kettő kettő kettő.')
    expect(pd(st, 16)).toEqual([2, 2, 2, null, null, null]); expect(st.teeth[16]!.bop.some(Boolean)).toBe(false)
  })
  it('vérzés pontonként: a három érték között kimondva az előző ponton; „vérzik disztálisan” csak ott', () => {
    const a = perioRun('tizenhat bukkális: négy, vérzik, kettő, három')
    expect(a.teeth[16]!.bop.slice(0, 3)).toEqual([true, false, false])
    const b = perioRun('tizenhat bukkális: három kettő négy, vérzik disztálisan')
    expect(b.teeth[16]!.bop.slice(0, 3)).toEqual([false, false, true])
  })
  it('mozgathatóság (0–3) a fogra', () => {
    const st = perioRun('Harmincegy: kettő kettő három, mozgathatóság kettő.')
    expect(st.teeth[31]!.mob).toBe(2)
  })
  it('irreális érték: 15 mm feletti tasak, érvénytelen fog, 3 feletti mozgathatóság – jelzés, nem rögzül', () => {
    const a = perioRun('tizenhat bukkális: három húsz három')
    expect(a.warns.join()).toContain('irreális tasakmélység (20 mm)'); expect(a.teeth[16]?.pd.some(v => v !== null)).toBeFalsy()
    const b = perioRun('tizenkilenc: három kettő három')
    expect(b.warns.join()).toContain('19: érvénytelen fog'); expect(Object.keys(b.teeth)).toHaveLength(0)
    const c = perioRun('tizenhat bukkális: három kettő három, mozgathatóság öt')
    expect(c.warns.join()).toContain('irreális mozgathatóság'); expect(c.teeth[16]!.mob).toBeNull()
  })
  it('a felismerő egybeírt értéke („323”) három érték', () => {
    expect(pd(perioRun('16 bukkális 323'), 16)!.slice(0, 3)).toEqual([3, 2, 3])
  })
  it('a „parodontális státusz” parancs felismerése; a parancs utáni szöveg értelmeződik', () => {
    expect(hasPerioCommand('Most parodontális státusz következik')).toBe(true)
    expect(hasPerioCommand('36-os tömés')).toBe(false)
    expect(afterPerioCommand('Parodontális státusz. Tizenhat bukkális')).toBe('Tizenhat bukkális')
    expect(pd(perioRun('Parodontális státusz. Tizenhat bukkális: három kettő három.'), 16)!.slice(0, 3)).toEqual([3, 2, 3])
  })
  it('kézi javítás a diagramon (érték, vérzés, mozgathatóság, hiányzó fog)', () => {
    const st = perioApplyManual(perioRun('tizenhat bukkális: három kettő három'), { pd: { '16:1': 5 }, bop: { '16:0': true }, mob: { 16: 1 } })
    expect(st.teeth[16]!.pd.slice(0, 3)).toEqual([3, 5, 3]); expect(st.teeth[16]!.bop[0]).toBe(true); expect(st.teeth[16]!.mob).toBe(1)
    expect(manualMissing([18], { missing: { 17: true, 18: false } })).toEqual([17])
  })
})

describe('v2.12b 2. pont – összefoglaló-sor és összevetés', () => {
  it('a „Lelet / státusz” rövid sora: mély tasakos fogak, vérző pontok száma, mozgathatóság', () => {
    const t: Record<number, ReturnType<typeof emptyTooth>> = { 16: emptyTooth(), 26: emptyTooth(), 31: emptyTooth() }
    t[16]!.pd = [5, 3, 4, 3, 2, 3]; t[16]!.bop = [true, true, false, false, false, false]
    t[26]!.pd = [4, 2, 3, 3, 2, 3]; t[31]!.pd = [2, 2, 2, 2, 2, 2]; t[31]!.mob = 2
    expect(perioLine(t)).toBe('Parodontális státusz felvéve; legalább 4 mm-es tasak: 16, 26; vérzés: 2 ponton; mozgathatóság: 31 (2).')
    expect(perioStats(t)).toMatchObject({ measured: 3, deep: [16, 26], bopSites: 2, maxPd: 5 })
    expect(perioLine({ 11: { pd: [2, 2, 2, 2, 2, 2], bop: [false, false, false, false, false, false], mob: 0 } })).toBe('Parodontális státusz felvéve; 4 mm-es vagy mélyebb tasak nincs; vérzés nincs.')
  })
  it('összevetés a korábbival fogonként: javult / romlott / változatlan', () => {
    const a = { 16: { ...emptyTooth(), pd: [5, 4, 5, 4, 3, 4] }, 26: { ...emptyTooth(), pd: [3, 2, 3, 3, 2, 3] }, 36: { ...emptyTooth(), pd: [3, 2, 3, 3, 2, 3] } }
    const b = { 16: { ...emptyTooth(), pd: [3, 3, 4, 3, 3, 3] }, 26: { ...emptyTooth(), pd: [5, 2, 3, 3, 2, 3] }, 36: { ...emptyTooth(), pd: [3, 2, 3, 3, 2, 3] } }
    expect(perioCompare(a, b)).toEqual({ 16: 'better', 26: 'worse', 36: 'same' })
  })
  it('egymondatos lelet a kezelési diktálásban (LF-021)', () => {
    const m = perioMentions('Fog harminchat, tasakmélység öt milliméter, vérzés.')
    expect(m).toEqual([{ tooth: 36, depth: 5, bop: true }]); expect(mentionLine(m[0]!)).toBe('36: tasakmélység 5 mm, vérzés.')
    expect(perioMentions('Fog harminchat, tömés.')).toEqual([])
  })
  it('a lefedettség kódjai a parodontális diktálásból', () => {
    expect(perioFacts(perioRun('Tizenhat bukkális: három kettő három, vérzik.').teeth)).toEqual({ fogszám: ['16'], állapot: ['16:tasak-b-3-2-3', '16:verzes'] })
  })
  it('a demó adatai determinisztikusak; a romló változat mélyebb', () => {
    const a = demoPerio(7, [18], { deepTeeth: [16] }), b = demoPerio(7, [18], { deepTeeth: [16], worse: 1 })
    expect(a).toEqual(demoPerio(7, [18], { deepTeeth: [16] })); expect(a[18]).toBeUndefined()
    expect(perioCompare(a, b)[16]).toBe('worse')
  })
})
