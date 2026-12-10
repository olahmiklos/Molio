// Demó v2.12c – gyűjtő v2.12 6., 8., 9., 10. pont (+ B-063, B-064): verziójelzés, Main-nézet előnézet regresszió, ⓘ elhelyezés, egységes gombok, Fog-panel, tömör páciensválasztó
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { RELEASE_SHORT, VERSION_BADGE, VERSION_LINE } from '../app/utils/meta'
import { matsOfType, placeTip, PREVIEW_KEY, readPreview, toothHistory, writePreview } from '../app/utils/v212c'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const tpl = (s: string) => s.slice(s.indexOf('<template>')).replace(/<!--[\s\S]*?-->/g, '')
const walk = (d: string): string[] => readdirSync(new URL(d, import.meta.url)).flatMap((f: string) => { const p = `${d}/${f}`; return statSync(new URL(p, import.meta.url)).isDirectory() ? walk(p) : [p] })
const files = walk('../app').filter((f: string) => /\.(vue|ts)$/.test(f))

describe('verziójelzés', () => {
  it('Demó v2.12c – a v2.12 módosítási gyűjtő alapján készült, a build dátumával a jelvényben', () => {
    expect(RELEASE_SHORT).toBe('v2.12c')
    expect(VERSION_LINE).toBe('Demó v2.12c – a v2.12 módosítási gyűjtő alapján készült')
    expect(VERSION_BADGE).toMatch(/^Demó v2\.12c · gyűjtő 2\.12 · \d{4}-\d{2}-\d{2}$/)
  })
})

describe('9. pont (B-063): a Main-nézet előnézete minden teszt ági elemre hat', () => {
  it('egyetlen sablon sem néz DEV_TOOLS-t közvetlenül (kivétel: a jelvény, amely az előnézet kikapcsolója, és a labor belseje)', () => {
    const bad = files.filter((f: string) => f.endsWith('.vue') && !/default\.vue$|dev\/DictLab\.vue$/.test(f) && /DEV_TOOLS/.test(tpl(src(f))))
    expect(bad).toEqual([])
  })
  it('az adatfüggő és megjelenítési szkriptek (komponensek, oldalak) sem használnak DEV_TOOLS-t – csak a store-ok (ui, voice rögzítés) és a meta', () => {
    const bad = files.filter((f: string) => !/stores\/(ui|voice)\.ts$|utils\/meta\.ts$|dev\/DictLab\.vue$|layouts\/default\.vue$/.test(f) && /\bDEV_TOOLS\b/.test(src(f).replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '')))
    expect(bad).toEqual([])
  })
  it('a lazán betöltött fejlesztői komponensek (DevDiag, DictLab) csak devView mellett jelennek meg', () => {
    expect(tpl(src('../app/components/DictReview.vue'))).toMatch(/v-if="DevDiag && ui\.devView"/)
    expect(tpl(src('../app/components/dict/DictTrain.vue'))).toMatch(/v-if="DevDiag && ui\.devView/)
    expect(tpl(src('../app/pages/kezeles.vue'))).toMatch(/v-if="SumDiag && ui\.devView"/)
    const b = tpl(src('../app/pages/beallitasok.vue')); expect(b).toMatch(/v-if="DictLab && ui\.devView"/); expect(b).toMatch(/tab === 'lab' && DictLab && ui\.devView/)
  })
  it('a main ági működés (rögzített diktálási beállítás, rövid üzenetek) az előnézetben is a devView szerint', () => {
    expect(src('../app/stores/dict.ts')).toContain('useUiStore().devView ? s.prefs')
    expect(src('../app/stores/voice.ts')).toMatch(/message\.value = useUiStore\(\)\.devView \? `Ez a demó/)
  })
  it('előnézetben a lábléc teszt ági blokkja eltűnik, csak a „Main-nézet ✕” jelvény marad a fejlécben', () => {
    const l = tpl(src('../app/layouts/default.vue'))
    expect(l).toMatch(/<div v-if="ui\.devView" class="small"[^>]*data-test="teszt-verziojelveny"/)
    expect(l).toMatch(/<button v-if="DEV_TOOLS && ui\.mainPreview" class="mp-badge"[^>]*data-test="main-nezet-jelveny" @click="ui\.mainPreview = false">Main-nézet ✕<\/button>/)
  })
  it('az állapot megmarad újratöltéskor (localStorage), csak a teszt ágon', () => {
    const u = src('../app/stores/ui.ts')
    expect(u).toContain('readPreview(localStorage)'); expect(u).toMatch(/watch\(mainPreview/)
    const mem: Record<string, string> = {}
    const st = { getItem: (k: string) => mem[k] ?? null, setItem: (k: string, v: string) => { mem[k] = v }, removeItem: (k: string) => { delete mem[k] } }
    expect(readPreview(st)).toBe(false)
    writePreview(st, true); expect(mem[PREVIEW_KEY]).toBe('1'); expect(readPreview(st)).toBe(true)
    writePreview(st, false); expect(readPreview(st)).toBe(false)
    expect(readPreview(undefined)).toBe(false)
    expect(readPreview({ getItem: () => { throw new Error('tiltott') }, setItem: () => {}, removeItem: () => {} })).toBe(false)
  })
})

describe('10. pont (B-064): ⓘ súgó a képernyőn belül, egységes gombok', () => {
  const vw = 1000, vh = 700, r = (l: number, t: number) => ({ left: l, right: l + 16, top: t, bottom: t + 16 })
  it('az ⓘ buborék alapból a jel alatt, középen', () => {
    const p = placeTip(r(500, 100), { w: 200, h: 60 }, vw, vh)
    expect(p.top).toBe(122); expect(p.left).toBe(408)
  })
  it('a bal / jobb szélen a képernyőn belül marad', () => {
    expect(placeTip(r(2, 100), { w: 300, h: 60 }, vw, vh).left).toBe(8)
    const q = placeTip(r(990, 100), { w: 300, h: 60 }, vw, vh); expect(q.left + 300).toBeLessThanOrEqual(vw - 8)
  })
  it('alul nincs hely: a jel fölé nyílik; a képernyőnél szélesebb buborék is befér', () => {
    const p = placeTip(r(500, 680), { w: 200, h: 80 }, vw, vh); expect(p.top).toBe(680 - 6 - 80); expect(p.top + 80).toBeLessThanOrEqual(vh)
    expect(placeTip(r(500, 100), { w: 1400, h: 60 }, vw, vh).left).toBe(8)
  })
  it('az InfoTip a body-ba teleportál, fix pozícióval (a .grp overflow: hidden nem vágja le)', () => {
    const t = src('../app/components/InfoTip.vue'); expect(t).toContain('<Teleport to="body">'); expect(t).toContain('placeTip(')
    expect(src('../app/assets/css/main.css')).toMatch(/\.itip-pop \{ position: fixed;/)
  })
  it('egységes AddButton: „+” jel és felirat; nincs felirat nélküli „+” gomb', () => {
    expect(src('../app/components/AddButton.vue')).toMatch(/<span class="plus"[^>]*>\+<\/span>\{\{ label \}\}/)
    expect(src('../app/components/AddButton.vue')).toContain("label: 'Hozzáad'")
    const bad = files.filter((f: string) => f.endsWith('.vue') && /<button[^>]*>\s*[+＋]\s*<\/button>/.test(src(f)))
    expect(bad).toEqual([])
    const k = src('../app/pages/kezeles.vue')
    for (const id of ['tetel-plusz', 'anyag-plusz', 'javaslat-plusz', 'fog-hozzaad']) expect(k).toMatch(new RegExp(`<AddButton[^>]*data-test="${id}"`))
  })
  it('az ikonsor-gombok felirattal és nagyobb méretben', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).toMatch(/data-test="ikon-ster"[^>]*>♨ Sterilizált műszercsomag/); expect(k).toMatch(/data-test="ikon-nyilatkozat"[^>]*>✍ Nyilatkozat/); expect(k).toMatch(/data-test="ikon-csatolmany"[^>]*>📎 Csatolmány/)
    expect(src('../app/assets/css/main.css')).toMatch(/\.ic-chip \{[^}]*min-height: 42px/)
  })
})

describe('6. pont: Fog-panel és két oszlop', () => {
  it('a Fog-panel a mostani store-függvényeket hívja (addItem / removeItem / setItemState)', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).toContain('data-test="fog-panel"'); expect(k).toMatch(/<SurfacePicker compact/)
    expect(k).toContain('tx.addItem(focus.value, fpType.value)'); expect(k).toContain('@click="delItem(i.key)"'); expect(k).toContain('tx.removeItem(key)'); expect(k).toContain('tx.setItemState(i.key,')
    expect(k).toContain('data-test="fog-anyagok"'); expect(k).toContain('data-test="fog-elozmeny"')
  })
  it('a Kezelési tételek és a Felhasznált anyagok közös két oszlopos rácsban; a Javasolt kezelések alatta', () => {
    const k = tpl(src('../app/pages/kezeles.vue'))
    const a = k.indexOf('class="tx-cols"'), t = k.indexOf('th-tetel'), m = k.indexOf('th-anyag'), sug = k.indexOf('Javasolt további kezelések')
    expect(a).toBeGreaterThan(0); expect(a).toBeLessThan(t); expect(t).toBeLessThan(m); expect(sug).toBeGreaterThan(m)
    expect(src('../app/assets/css/main.css')).toMatch(/@media \(min-width: 1100px\) \{ \.tx-cols \{ grid-template-columns/)
  })
  it('a fog előzménye: a legutóbbi kezelés dátummal; a tétel anyagsorai a csomagból', () => {
    const recs = [
      { patientId: 'a', date: '2026-10-01', teeth: [36], typeIds: ['tomes'] },
      { patientId: 'a', date: '2026-11-03', teeth: [36, 37], typeIds: ['tomes', 'rtg'], items: [{ tooth: 36, typeId: 'tomes' }, { tooth: 37, typeId: 'rtg' }] },
      { patientId: 'b', date: '2026-12-01', teeth: [36], typeIds: ['x'] },
    ]
    const h = toothHistory(recs, 'a', 36)
    expect(h.map(x => x.date)).toEqual(['2026-11-03', '2026-10-01']); expect(h[0]!.typeIds).toEqual(['tomes'])
    expect(toothHistory(recs, 'a', 36, '2026-10-15').map(x => x.date)).toEqual(['2026-10-01']); expect(toothHistory(recs, 'a', 11)).toEqual([])
    expect(matsOfType([{ id: 'tomes', mats: [{ item: 'komp' }, { item: 'tamp' }] }], 'tomes')).toEqual(['komp', 'tamp']); expect(matsOfType([], 'x')).toEqual([])
  })
})

describe('8. pont: Mai páciensek – tömör, középre igazított lista', () => {
  it('rövid cím, középre igazított kártya, az egész sor kattintható, „Folytatás” a piszkozatnál', () => {
    const k = tpl(src('../app/pages/kezeles.vue'))
    expect(k).toContain('<h2>Mai páciensek'); expect(k).not.toContain('Nincs folyamatban lévő kezelés <InfoTip')
    expect(k).toMatch(/class="today-row"[^>]*@click="startAppt\(a\.id\)"/); expect(k).toContain("hasDraft(a) ? 'Folytatás' : 'Indítás'"); expect(k).toContain('@click.stop="startAppt(a.id)"')
    expect(src('../app/assets/css/main.css')).toMatch(/\.today-card \{ max-width: 700px; margin: 0 auto \}/)
  })
})
