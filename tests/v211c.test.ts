// Demó v2.11c – gyűjtő v2.11 1., 10., 12., 13., 14. pont.
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { unzipSync, strFromU8 } from 'fflate'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { analyze, DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { preprocess } from '../app/utils/dict/pipeline'
import { summarySkeleton, summaryText, SUMMARY_SECTIONS } from '../app/utils/v26'
import { coverage, LF_ROWS, LF_SUM, lfFacts, lfItems, lfSummary, lfVerdict } from '../app/utils/lfSet'
import {
  conflictHits, correctedLine, corrections, dedupeStmts, dedupeTexts, DEFAULT_SUM_PREFS, DEMO_CONFLICTS, ensureV211c, historyLines, keyIn, layExtra, lineConflicts,
  sensMatch, shortType, similarity, SUMMARY_SECTIONS_C, sumCoverage, sumHeadline, sumPrefsOf, sumVerdict, type HistRec,
} from '../app/utils/v211c'
import { patientInfoDraft } from '../app/utils/office'
import { providerBundle } from '../app/utils/v211b'
import { seed } from '../app/utils/seed'
import { VERSION_LINE } from '../app/utils/meta'
import type { SetItem } from '../app/utils/labSet'

const items = defaultItems(), types = defaultTypes(), st = { items, types }
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const ctx = { items, types, vocab, statusDict: DEFAULT_STATUS_DICT }
const facts = (s: string) => { const r = analyze(preprocess(s, { vocab, contentFilter: false }).text, st); return { teeth: r.teeth, qty: r.qty } }
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('verziójelzés', () => {
  it('Demó v2.12c – a v2.12 gyűjtő alapján (a v2.11c utódja)', () => {
    expect(VERSION_LINE).toBe('Demó v2.26b – a v2.26 módosítási gyűjtő alapján készült')
  })
})

describe('10. pont: szakmai szerkezet', () => {
  it('a szakaszok sorrendje: Panasz → Lelet / státusz → Diagnózis → Elvégzett kezelés → Tanács → Terv → Megjegyzés (a Tájékoztatás a végén)', () => {
    expect([...SUMMARY_SECTIONS]).toEqual(['Panasz', 'Lelet / státusz', 'Diagnózis', 'Elvégzett kezelés', 'Tanács a páciensnek', 'Terv / következő teendő', 'Megjegyzés', 'Tájékoztatás'])
    expect([...SUMMARY_SECTIONS_C]).toEqual([...SUMMARY_SECTIONS])
  })
  it('a diktálás sorrendjétől független rend; üres szakasz nincs; anyag és érzéstelenítés az Elvégzett kezelésben', () => {
    const L = summarySkeleton({ complaints: ['Hidegre érzékeny.'], findings: ['36: szuvas.'], done: ['36-os fog – Tömés (MO).'], mats: [{ name: 'Artikain 4% (1,7 ml)', qty: 2, unit: 'ampulla' }], advice: [], next: ['Következő teendő: kontroll (2026-12-21-ig).'], anesth: ['Vezetéses érzéstelenítés (36), 2 ampulla, artikain.'], diagnoses: ['36: pulpitis.'] }, [],
      [{ id: 'free:m', section: 'Megjegyzés', text: 'Jól tűrte.', mark: 'raw', src: 'Jól tűrte.' }, { id: 'free:t', section: 'Tanács a páciensnek', text: 'Ibuprofen napi 3×.', mark: 'raw', src: 'x' }])
    const secs = [...new Set(L.map(l => l.section))]
    expect(secs).toEqual(['Panasz', 'Lelet / státusz', 'Diagnózis', 'Elvégzett kezelés', 'Tanács a páciensnek', 'Terv / következő teendő', 'Megjegyzés'])
    expect(L.filter(l => l.section === 'Elvégzett kezelés').map(l => l.text)).toEqual(['36-os fog – Tömés (MO).', 'Vezetéses érzéstelenítés (36), 2 ampulla, artikain.', 'Felhasznált anyag: Artikain 4% 2 ampulla.'])
    expect(summaryText(L).split('\n').map(x => x.split(':')[0])).toEqual(secs)
  })
  it('12. pont 1.: a korábbi kezelés sora a Lelet / státusz elején, saját azonosítóval', () => {
    const L = summarySkeleton({ complaints: [], findings: ['36: szuvas.'], done: [], mats: [], advice: [], next: [], history: [{ tooth: 36, text: '36: 2025-03 MO esztétikus tömés' }] }, [])
    expect(L.map(l => [l.id, l.section, l.text])).toEqual([['hist:36', 'Lelet / státusz', '36: 2025-03 MO esztétikus tömés'], ['Lelet / státusz:1', 'Lelet / státusz', '36: szuvas.']])
  })
  it('PDF / karton: a kezelési összefoglaló a PDF-be is a mentett (szakmai rendű) szöveggel kerül', () => {
    expect(src('../app/utils/pdf.ts')).toContain("head('Kezelési összefoglaló'") // B-086: vektoros PDF
  })
})

describe('12. pont: összevetés a kartonnal', () => {
  const rec = (id: string, date: string, its: HistRec['items'], pid = 'p1'): HistRec => ({ id, patientId: pid, date, teeth: [], typeIds: [], items: its })
  const tn = (id: string) => types.find(t => t.id === id)?.name || id
  it('fogonként legfeljebb egy sor – a legutóbbi korábbi kezelés („36: 2025-03 MO esztétikus tömés”)', () => {
    const recs = [rec('r1', '2024-01-10', [{ tooth: 36, typeId: 'gyoker', surfaces: [] }]), rec('r2', '2025-03-05', [{ tooth: 36, typeId: 'tomes', surfaces: ['M', 'O'] }]),
      rec('r3', '2025-06-01', [{ tooth: 36, typeId: 'huzas', surfaces: [] }], 'p2'), rec('cur', '2026-12-07', [{ tooth: 36, typeId: 'huzas', surfaces: [] }])]
    expect(historyLines(recs, [36, 46], { patientId: 'p1', before: '2026-12-07', exclude: 'cur', typeName: tn })).toEqual([{ tooth: 36, text: '36: 2025-03 MO esztétikus tömés' }])
  })
  it('az elhalasztott tétel nem korábbi kezelés; a tételek nélküli régi bejegyzés a fogak × műveletek alapján', () => {
    const recs: HistRec[] = [rec('a', '2025-05-01', [{ tooth: 46, typeId: 'tomes', surfaces: [], state: 'postponed' }]), { id: 'b', patientId: 'p1', date: '2023-02-01', teeth: [46], typeIds: ['gyoker'] }]
    expect(historyLines(recs, [46], { patientId: 'p1', before: '2026-01-01', typeName: tn })).toEqual([{ tooth: 46, text: '46: 2023-02 gyökérkezelés' }])
    expect(shortType('Esztétikus (kompozit) tömés')).toBe('esztétikus tömés')
  })
  it('beállítás: a korábbi kezelés sora alapból bekapcsolt, a laikus alapérték a v2.10 szerinti (tanács be, a többi ki)', () => {
    expect(DEFAULT_SUM_PREFS).toEqual({ layFree: false, layDev: false, history: true })
    const db = seed(); delete db.settings.sumPrefs; delete db.conflicts
    ensureV211c(db)
    expect(sumPrefsOf(db)).toEqual(DEFAULT_SUM_PREFS); expect(db.conflicts).toHaveLength(DEMO_CONFLICTS.length)
    db.settings.sumPrefs!.history = false; db.conflicts = [db.conflicts![0]!]
    ensureV211c(db)
    expect(sumPrefsOf(db).history).toBe(false); expect(db.conflicts).toHaveLength(1)
  })
  it('ütközés: a diktált gyógyszer csoportja ↔ a figyelmeztetés (penicillin-allergia ↔ amoxicillin; vérhígító ↔ ibuprofen)', () => {
    const h = conflictHits({ texts: ['Amoxicillint írtam fel, napi háromszor.'], mats: [], warning: 'Penicillin-allergia.', list: DEMO_CONFLICTS })
    expect(h.map(x => [x.drug, x.group, x.via])).toEqual([['amoxicillin', 'penicillinek', 'diktálás']])
    const h2 = conflictHits({ texts: ['Ibuprofent javasoltam.'], mats: [], warning: 'Vérhígítót szed – vérzékenység figyelése.', list: DEMO_CONFLICTS })
    expect(h2.map(x => x.drug)).toEqual(['ibuprofen'])
    expect(lineConflicts('Ibuprofent javasoltam, napi háromszor.', h2)).toHaveLength(1)
    expect(lineConflicts('36-os fog – Foghúzás.', h2)).toHaveLength(0)
  })
  it('a felhasznált anyag (érzéstelenítő) is ütközhet; figyelmeztetés nélkül, vagy nem érintett csoportnál nincs jelzés', () => {
    expect(conflictHits({ texts: [], mats: ['Artikain 4% + adrenalin 1:100 000 (1,7 ml)'], warning: 'Helyi érzéstelenítő-allergia', list: DEMO_CONFLICTS }).map(x => [x.drug, x.via])).toEqual([['artikain', 'anyag']])
    expect(conflictHits({ texts: ['Ibuprofent javasoltam.'], mats: [], warning: '', list: DEMO_CONFLICTS })).toEqual([])
    expect(conflictHits({ texts: ['Ibuprofent javasoltam.'], mats: [], warning: 'Földimogyoró-allergia.', list: DEMO_CONFLICTS })).toEqual([])
    expect(sensMatch('aszpirin, vérhígító', 'Vérhígítót szed')).toBe('vérhígító')
  })
  it('a szerkeszthető lista érvényes (új sor), a demó lista „csak szemléltetés” jelölésű a felületen', () => {
    expect(conflictHits({ texts: ['Fluorid gélt kapott.'], mats: [], warning: 'Fluorid-érzékenység', list: [{ id: 'x', drug: 'fluorid', group: 'fluoridok', sens: 'fluorid' }] })).toHaveLength(1)
    expect(src('../app/components/sum/ConflictList.vue')).toContain('csak szemléltetés')
  })
  it('a jelzés nem kerül a páciensnek küldött változatba, és a mentést nem blokkolja (a jóváhagyásban nincs ütközés-feltétel)', () => {
    const tx = src('../app/stores/treatment.ts')
    const approve = tx.slice(tx.indexOf('function approve('), tx.indexOf('function approveStatus') > 0 ? tx.indexOf('function approveStatus') : undefined)
    expect(approve).not.toMatch(/conflicts\.value\.length\)?\s*return/)
    expect(approve).not.toContain('lineConf(')
  })
})

describe('13. pont: több diktálás összefűzése', () => {
  it('fogszám-pontosítás: „Nem, a harminchetes.” – a későbbi érvényes, a pontosító mondat kikerül', () => {
    const c = corrections('fog harminchatos, kompozit tomes. nem, a harminchetes.', facts)
    expect(c.toothSub).toEqual({ 36: 37 }); expect(c.text).toBe('fog harminchatos, kompozit tomes.')
    expect(c.list).toEqual([{ kind: 'tooth', from: 36, to: 37, src: 'nem, a harminchetes.' }])
  })
  it('„nem a 36-os, hanem a 37-es” alak', () => {
    expect(corrections('Fog 36, tömés. Fog 46 gyökérkezelés. Nem a 36-os, hanem a 37-es.', facts).toothSub).toEqual({ 36: 37 })
  })
  it('mennyiség-pontosítás: „Mégis három ampulla.” – a korábbi szám átíródik (nem adódik össze)', () => {
    const c = corrections('Érzéstelenítés két ampulla artikain. Mégis három ampulla.', facts)
    expect(c.text).toBe('Érzéstelenítés 3 ampulla artikain.'); expect(c.qty).toEqual({ amp: 3 })
    expect(analyze(preprocess(c.text, { vocab }).text, st).qty.amp).toBe(3)
  })
  it('korábbi említés nélkül a mennyiség akkor is érvényes; a nem pontosító mondat (pl. „Nem fáj.”) változatlan', () => {
    const c = corrections('Mégis két tampont kérek.', facts)
    expect(c.qty).toEqual({ tamp: 2 }); expect(c.text).toBe('két tampont kérek.')
    const n = corrections('Fog 36, tömés. Nem fáj.', facts)
    expect(n.text).toBe('Fog 36, tömés. Nem fáj.'); expect(n.list).toEqual([])
  })
  it('a módosult sor jelölve (✦ pontosítva): fog vagy „szám + egység”', () => {
    const l = [{ kind: 'tooth' as const, from: 36, to: 37, src: '' }, { kind: 'qty' as const, item: 'amp', to: 3, src: '' }]
    const u = (id: string) => items.find(i => i.id === id)!.unit
    expect(correctedLine('37-es fog – Tömés.', l, u)).toBe(true)
    expect(correctedLine('Érzéstelenítés, 3 ampulla, artikain.', l, u)).toBe(true)
    expect(correctedLine('46-os fog – Gyökérkezelés.', l, u)).toBe(false)
  })
  it('ismétlés: azonos kategória és lényegében azonos szöveg egyszer; eltérő számnál a későbbi érvényes, jelölve', () => {
    const r = dedupeStmts([{ text: 'Ibuprofent javasoltam, napi kétszer.', cat: 'tanacs' }, { text: 'Ibuprofent javasoltam napi kétszer.', cat: 'tanacs' }, { text: 'A páciens jól tűrte.', cat: 'lefolyas' }, { text: 'Ibuprofent javasoltam, napi háromszor.', cat: 'tanacs' }])
    expect(r.map(x => [x.text, !!x.corr])).toEqual([['A páciens jól tűrte.', false], ['Ibuprofent javasoltam, napi háromszor.', true]])
    expect(dedupeTexts(['Hidegre érzékeny.', 'Hidegre érzékeny.'])).toEqual(['Hidegre érzékeny.'])
    expect(dedupeStmts([{ text: 'Jól tűrte.', cat: 'lefolyas' }, { text: 'Jól tűrte.', cat: 'tanacs' }])).toHaveLength(2)
    expect(similarity('Két óráig ne egyen.', 'Holnap kontroll.')).toBeLessThan(0.3)
  })
  it('AI-hívás: egyszer, a kezelés összes (ismétlés nélküli) szabad közlésével – nem diktálásonként', () => {
    const tx = src('../app/stores/treatment.ts')
    expect(tx).toContain('const freeStmts = computed(() => dedupeStmts(freeAll.value))')
    // a diktálás vége csak az értelmező AI-t hívja; az összefoglaló AI-ja a kártya megnyitásakor, az összes közléssel
    const fin = tx.slice(tx.indexOf('function finishDictation'), tx.indexOf('/* ---------- a szövegfeldolgozási lánc'))
    expect(fin).not.toContain('runSumAi')
  })
})

describe('14. pont: az összefoglaló alaposságának mérése', () => {
  it('minden lefedettségi sorhoz elvárt összefoglaló-sor; a tesztkészlet-tételben is', () => {
    expect(LF_ROWS).toHaveLength(122)
    expect(LF_ROWS.every(r => r.sum && r.sum.keys.length && SUMMARY_SECTIONS.includes(r.sum.section as never))).toBe(true)
    expect(Object.keys(LF_SUM)).toHaveLength(122)
    const it1 = lfItems('v')[23]!
    expect(it1.sumExp).toEqual({ section: 'Tanács a páciensnek', text: 'ibuprofen, napi 3×', keys: ['ibuprofen', '3'] })
    expect(it1.lf!.sum).toEqual(it1.sumExp)
  })
  it('kulcsadat: számszó is szám („háromszor” = 3), „a|b” = bármelyik', () => {
    expect(keyIn('3', 'Ibuprofent javasoltam, napi háromszor.')).toBe(true)
    expect(keyIn('2 ampulla', 'Vezetéses érzéstelenítés, két ampulla.')).toBe(true)
    expect(keyIn('36', 'Fog 136.')).toBe(false)
    expect(keyIn('kontroll|allapotfelmeres', 'Következő teendő: Állapotfelmérés.')).toBe(true)
  })
  it('összevetés: ✓ (szakasz + kulcsadatok) / részben (hiányzó adat vagy más szakasz) / ✗', () => {
    const e = { section: 'Tanács a páciensnek', text: 'ibuprofen napi 3×', keys: ['ibuprofen', '3'] }
    expect(sumVerdict(e, [{ section: 'Tanács a páciensnek', text: 'Ibuprofen napi háromszor.' }]).verdict).toBe('✓')
    expect(sumVerdict(e, [{ section: 'Tanács a páciensnek', text: 'Ibuprofen.' }])).toMatchObject({ verdict: 'részben', missing: ['3'] })
    expect(sumVerdict(e, [{ section: 'Megjegyzés', text: 'Ibuprofen napi 3×.' }])).toMatchObject({ verdict: 'részben', missing: ['szakasz: Tanács a páciensnek'] })
    expect(sumVerdict(e, [{ section: 'Elvégzett kezelés', text: '36-os fog – Foghúzás.' }]).verdict).toBe('✗')
    expect(sumVerdict({ ...e, not: ['2'] }, [{ section: 'Tanács a páciensnek', text: 'Ibuprofen napi 3×. Ibuprofen napi 2×.' }]).verdict).toBe('részben')
    expect(sumHeadline(sumCoverage(['✓', '✓', 'részben', '✗']))).toBe('2 / 4 összefoglaló-sor helyes (50%)')
  })
  it('összefoglaló-lefedettség a jelenlegi lánccal: 122 / 122 – v2.20: +36 (LF-087–122) (v2.12b: a parodontológia – LF-021, LF-038–041 –, v2.12c: a státusz és a vegyes diktálás – LF-042–045 –, v2.14: a vizit fajtája – LF-046–049 –, v2.15: LF-050, v2.16: LF-051, v2.17: LF-052, v2.19a: LF-080–086, v2.19b: LF-053–079 is ✓)', () => {
    const v = LF_ROWS.map(r => ({ id: r.id, ...sumVerdict(r.sum!, lfSummary(r.text, ctx)) }))
    expect(v.filter(x => x.verdict !== '✓').map(x => `${x.id}:${x.verdict}`)).toEqual([])
    expect(sumCoverage(v.map(x => x.verdict))).toEqual({ n: 122, '✓': 122, 'részben': 0, '✗': 0 })
  })
  it('a felismerési lefedettség nem romlik: az eredeti 28 sorra 28 / 28, összesen 122 / 122 – v2.20: +36 (LF-087–122) (v2.12b: LF-021 és LF-038–041, v2.12c: LF-042–045, v2.14: LF-046–049, v2.15: LF-050, v2.16: LF-051, v2.17: LF-052, v2.19a: LF-080–086, v2.19b: LF-053–079 ✓)', () => {
    const now = LF_ROWS.map(r => ({ r, v: lfVerdict(r.facts, lfFacts(r.text, ctx), r.absent) }))
    expect(coverage(now.filter(x => x.r.id <= 'LF-028').map(x => ({ cat: x.r.cat, round: x.r.round, verdict: x.v.verdict }))).all['✓']).toBe(28)
    expect(coverage(now.map(x => ({ cat: x.r.cat, round: x.r.round, verdict: x.v.verdict }))).all).toEqual({ n: 122, '✓': 122, 'részben': 0, '✗': 0, 'téves': 0 })
    expect(LF_ROWS.filter(r => r.id >= 'LF-035' && r.id <= 'LF-041').map(r => r.baseline)).toEqual(['téves', 'részben', '✓', '✗', '✗', '✗', '✗'])
    expect(LF_ROWS.filter(r => r.id >= 'LF-042' && r.id <= 'LF-045').map(r => r.baseline)).toEqual(['téves', '✓', 'részben', 'részben'])
    expect(LF_ROWS.filter(r => r.id >= 'LF-046' && r.id <= 'LF-049').map(r => r.baseline)).toEqual(['✗', '✗', '✗', '✗'])
    // v2.15 1. pont (B-076): LF-050 – a „46-os fog korona” koronaelőkészítés lett (téves)
    expect(LF_ROWS.find(r => r.id === 'LF-050')!.baseline).toBe('téves')
  })
  it('az összefoglaló pontosításnál a későbbit tartalmazza, jelölve; az ismételt tanács egyszer', () => {
    const a = lfSummary('Fog harminchat, kompozit tömés. Nem, a harminchetes.', ctx)
    expect(a.filter(l => l.section === 'Elvégzett kezelés').map(l => [l.text, l.mark])).toEqual([['37-es fog – Esztétikus (kompozit) tömés.', 'corr'], ['Felhasznált anyag: Kompozit tömőanyag, univerzális 1 kapszula.', undefined]])
    const b = lfSummary('Ibuprofent javasoltam, napi kétszer. Ibuprofent javasoltam, napi háromszor.', ctx)
    expect(b.map(l => [l.section, l.text, l.mark])).toEqual([['Tanács a páciensnek', 'Ibuprofent javasoltam, napi háromszor.', 'corr']])
  })
  it('a szolgáltató-összevető csomag elvart.csv-je az elvárt összefoglaló-sort is tartalmazza', () => {
    const it1 = { ...lfItems('v')[0]!, id: 'lf-001' } as SetItem
    const files = unzipSync(providerBundle([it1], [], {}, 'v', []))
    const csv = strFromU8(files['elvart.csv']!)
    expect(csv.split('\n')[0]).toContain(';elvárt összefoglaló-sor')
    expect(csv).toContain('Elvégzett kezelés: 36: foghúzás')
  })
  it('a labor: a szimulátor „összefoglaló ✓ / részben / ✗” eredményt ad, az összesítő egy számmal mutatja', () => {
    const lab = src('../app/components/dev/LabSet.vue')
    expect(lab).toContain('data-test="osszefoglalo-eredmeny"'); expect(lab).toContain('összefoglaló {{ r.sum }}')
    expect(lab).toContain('data-test="osszefoglalo-lefedettseg"'); expect(lab).toContain('sumVerdict(exp, lfSummary(sim.text, lfCtx()))')
  })
})

describe('1. pont: egyszerű kezelés a main ágon', () => {
  const k = src('../app/pages/kezeles.vue')
  const simple = k.slice(k.indexOf('data-test="osszefoglalo-egyszeru"'), k.indexOf('A tényrész'))
  it('kész szöveg szakaszcímekkel; jelölt mondatnál csak ✦ és ✕; nincs Elfogad / Átír gomb, nincs magyarázó bekezdés', () => {
    expect(simple).toContain('class="sum-h"'); expect(simple).toContain('✦'); expect(simple).toContain('data-test="osszefoglalo-torol"')
    expect(simple).not.toContain('Elfogad'); expect(simple).not.toContain('Átír'); expect(simple).not.toContain('A tényrész')
    expect(simple).toContain('@click="startSumEdit(l)"')
  })
  it('az ághoz kötött megjelenítés: main = egyszerű; teszt = részletes + „Main-nézet előnézete” a Fejlesztői részletekben', () => {
    expect(k).toContain('const simpleSum = computed(() => !ui.devView)')
    expect(k).toContain('data-test="main-nezet-elonezet"')
    // a laikus blokk és a két kapcsoló csak a részletes nézetben
    expect(k).toContain('<template v-if="tx.layFree.length && !simpleSum">'); expect(k).toContain('<label v-if="!simpleSum" class="switch"')
  })
  it('a laikus változat csak kiküldéskor: a jelöltek a kiküldési előnézetben (be / ki, szakszó-jelzés); karton: „Páciensnek küldés”', () => {
    const m = src('../app/components/sum/LayCands.vue')
    expect(m).toContain('data-test="laikus-mondatok"'); expect(m).toContain('szakszó: {{ c.flag.join')
    expect(src('../app/components/modals/PatientInfoModal.vue')).toContain('<LayCands'); expect(src('../app/pages/emlekeztetok.vue')).toContain('<LayCands')
    expect(src('../app/pages/paciensek/[id].vue')).toContain('Páciensnek küldés')
  })
  it('a laikus változat mondatai: a bekapcsoltak kerülnek a tájékoztatóba (tanács az otthoni teendőkhöz, a többi megjegyzésként)', () => {
    const e = layExtra({ cands: [{ id: 'a', cat: 'tanacs', text: 'Két óráig ne egyen.', flag: [], on: true }, { id: 'b', cat: 'lefolyas', text: 'Jól tűrte.', flag: [], on: false }, { id: 'c', cat: 'elteres', text: 'Több érzéstelenítő kellett.', flag: [], on: true }] })
    expect(e).toEqual({ advice: ['Két óráig ne egyen.'], notes: ['Több érzéstelenítő kellett.'] })
    const db = seed(); const r = db.records[0]!
    const t = patientInfoDraft(db, r, e)
    expect(t).toContain('• Két óráig ne egyen.'); expect(t).toContain('Megjegyzés a kezelésről: Több érzéstelenítő kellett.'); expect(t).not.toContain('Jól tűrte')
  })
})
