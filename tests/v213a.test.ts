// Demó v2.13 (1/2) – gyűjtő v2.13 3., 5., 6., 7., 8. pont és a v2.12 8. pont 4. alpontja (B-065, B-066, B-067, B-068)
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import * as vue from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { defaultTypes } from '../app/utils/defaults'
import { AI_NOTICE_KEY, AI_NOTICE_TEXT, aiNoticeSeen, markAiNoticeSeen, matchType, takeAiNotice } from '../app/utils/v213'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const tpl = (s: string) => s.slice(s.indexOf('<template>')).replace(/<!--[\s\S]*?-->/g, '')
const mem = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } }

async function load() {
  Object.assign(globalThis, { ref: vue.ref, computed: vue.computed, watch: vue.watch, reactive: vue.reactive, shallowRef: vue.shallowRef, useRuntimeConfig: () => ({ public: { dataSource: 'browser' } }), nextTick: vue.nextTick, onMounted: vue.onMounted })
  setActivePinia(createPinia())
  const { useDataStore } = await import('../app/stores/data')
  const { useTreatmentStore } = await import('../app/stores/treatment')
  const { usePerioStore } = await import('../app/stores/perio')
  const { useDictStore } = await import('../app/stores/dict')
  const data = useDataStore()
  await data.load()
  ;['q1', 'q2', 'q3', 'q4', 'q5', 'q6', 'q7', 'q8'].forEach(id => data.db.patients.push({ id, name: 'Teszt ' + id, birth: '1980-01-01', taj: '', phone: '', email: '', address: '', healthWarning: '', internalNote: '', needsBuffer: false, dentition: 'permanent' as const, dentitionHistory: [], statuses: [], created: '2026-01-01', remind: 'none' as never, doctorId: data.db.doctors[0]!.id }))
  return { t: useTreatmentStore(), pe: usePerioStore(), dict: useDictStore(), data }
}
type L = Awaited<ReturnType<typeof load>>

describe('5. pont (B-065): a „felszín megadása kötelező” figyelmeztetés a fog aktuális tételeiből számolódik', () => {
  let L: L
  beforeAll(async () => { L = await load() })
  it('tömés felvétele → figyelmeztetés; törlés → eltűnik; Visszavonás → újra megjelenik', () => {
    const { t } = L
    t.startNew('q1')
    t.addItem(36, 'tomes')
    expect(t.missingSurface).toContain(36)
    const key = t.items.find(i => i.tooth === 36 && i.typeId === 'tomes')!.key
    expect(t.removeItem(key)).toBe(true)
    expect(t.missingSurface).not.toContain(36)
    expect(t.undoRemove()).toBe(true)
    expect(t.missingSurface).toContain(36)
    t.cancel(); t.dropDraft('q1', null)
  })
  it('a felszín megadása után nincs figyelmeztetés; másik fog tömése nem érinti a törölt fogat', () => {
    const { t } = L
    t.startNew('q2')
    t.addItem(36, 'tomes'); t.addItem(26, 'tomes')
    t.removeItem(t.items.find(i => i.tooth === 36)!.key)
    expect(t.missingSurface).toEqual([26])
    t.toggleSurface(26, 'O')
    expect(t.missingSurface).toEqual([])
    t.cancel(); t.dropDraft('q2', null)
  })
})

describe('6. pont (B-066): a Névjegy újdonság-felsorolása a v2.7–v2.13 sorokkal', () => {
  const n = src('../app/pages/nevjegy.vue')
  it('minden verzióhoz egy sor, v2.0-tól v2.13-ig', () => {
    for (const v of ['2.0-ban', 'v2.1 ', 'v2.2 ', 'v2.3 ', 'v2.4 ', 'v2.5 ', 'v2.6 ', 'v2.7 ', 'v2.8 ', 'v2.9 ', 'v2.10 ', 'v2.11 ', 'v2.12 ', 'v2.13 ']) expect(n, v).toContain('<b>Új a ' + v)
  })
  it('a v2.13 sora nem ígér diagnosztikát, és az AI-jelölést, jóváhagyást, értesítési kapcsolókat említi', () => {
    const l = n.split('\n').find(x => x.includes('Új a v2.13'))!
    expect(l).toMatch(/AI/); expect(l).toMatch(/jóváhagy/); expect(l).toMatch(/SMS/); expect(l).toMatch(/emlékeztető/)
    expect(l).toMatch(/nem diagnosztizál/)
    expect(l).not.toMatch(/diagnosztikai (támogatás|javaslat)|diagnózist javasol/)
  })
})

describe('7. pont (B-067): Main-nézetben a verziósor jelvénye ugyanaz, mint a main ágon', () => {
  const v = tpl(src('../app/components/VersionBlock.vue'))
  it('a „TESZT” jelvény csak devView mellett látszik, különben „DEMÓ”', () => {
    expect(v).toMatch(/<span v-if="b\.env !== 'DEMÓ' && ui\.devView" class="badge b-yellow"[^>]*data-test="verzio-jelveny">\{{ b\.env }}<\/span><span v-else class="badge b-green"[^>]*data-test="verzio-jelveny">DEMÓ<\/span>/)
  })
  it('a „Környezet” sor a verzióadatok szövegében a valós környezetet mutatja (nem függ a devView-tól)', () => {
    expect(src('../app/utils/meta.ts')).toMatch(/`Környezet: \$\{b\.env\}/)
  })
})

describe('8. pont (B-068): a kézi művelet-mező a diktálással azonos illesztést használ', () => {
  const T = defaultTypes()
  const id = (q: string) => matchType(q, T).id
  it('„kompozit tömés” → Esztétikus (kompozit) tömés; „gyöki” → Gyökérkezelés', () => {
    expect(id('kompozit tömés')).toBe('tomes'); expect(matchType('kompozit tömés', T).state).toBe('one')
    expect(id('gyöki')).toBe('gyoker')
  })
  it('„tömés”, „húzás”, „gyökér”, ékezet nélkül és eltérő kis-/nagybetűvel is', () => {
    expect(id('tömés')).toBe('tomes'); expect(id('TOMES')).toBe('tomes')
    expect(id('húzás')).toBe('huzas'); expect(id('huzas')).toBe('huzas')
    expect(id('gyökér')).toBe('gyoker')
  })
  it('a hivatalos név pontos egyezés', () => {
    const m = matchType('Gyökérkezelés', T); expect(m.state).toBe('exact'); expect(m.id).toBe('gyoker')
  })
  it('találat nélkül „none”, üresnél „empty”', () => {
    expect(matchType('xyzzy', T).state).toBe('none'); expect(matchType('  ', T).state).toBe('empty')
  })
  it('több lehetséges találatnál nincs azonosító, a lista a legjobb egyezésekkel', () => {
    const m = matchType('rögzítés', [{ ...T[0]!, id: 'a', name: 'Korona rögzítése', kw: [] }, { ...T[0]!, id: 'b', name: 'Híd rögzítése', kw: [] }])
    expect(m.state).toBe('many'); expect(m.id).toBe(''); expect(m.candidates.map(c => c.id).sort()).toEqual(['a', 'b'])
  })
  it('a felület ezt az illesztést hívja mindkét helyen (tétellista és Fog-panel), és jelez találat nélkül', () => {
    const k = src('../app/pages/kezeles.vue')
    expect(k).toContain("matchType(q, db.value.types, db.value.settings.synonyms)")
    expect(k).toMatch(/@change="addTypeQ = settle\(addTypeQ\)"/); expect(k).toMatch(/@change="fpTypeQ = settle\(fpTypeQ\)"/)
    expect(k).toContain('data-test="tetel-muvelet-jelzes"'); expect(k).toContain('data-test="fog-muvelet-jelzes"')
    expect(src('../app/utils/v213.ts')).toContain('nincs ilyen kezelés a kódtáblában')
  })
})

describe('3. pont: egyszeri AI-tájékoztató az első AI-funkció használatakor', () => {
  it('első alkalommal megjelenik és rögzül; másodszor nem', () => {
    const st = mem()
    expect(aiNoticeSeen(st)).toBe(false)
    expect(takeAiNotice(st, '2026-12-10T08:00:00Z')).toBe(true)
    expect(st.getItem(AI_NOTICE_KEY)).toBe('2026-12-10T08:00:00Z')
    expect(takeAiNotice(st, '2026-12-11T08:00:00Z')).toBe(false)
    expect(aiNoticeSeen(st)).toBe(true)
  })
  it('tároló nélkül / hibás tárolónál sem dob hibát', () => {
    expect(() => markAiNoticeSeen(null, 'x')).not.toThrow()
    expect(() => takeAiNotice(null, 'x')).not.toThrow()
  })
  it('a szöveg 1–2 mondat, nem ígér diagnosztikát', () => {
    expect((AI_NOTICE_TEXT.match(/[.!?](\s|$)/g) || []).length).toBeLessThanOrEqual(2)
    expect(AI_NOTICE_TEXT).toMatch(/nem diagnosztizál és nem javasol kezelést/)
  })
  it('a felugró ablakban nincs „Részletek” link; a diktálás és az AI-összefoglaló is hívja', () => {
    const m = src('../app/components/modals/AiNoticeModal.vue')
    expect(tpl(m)).not.toMatch(/Részletek|<a |NuxtLink/)
    const k = src('../app/pages/kezeles.vue')
    expect((k.match(/aiNoticeNow\(\)/g) || []).length).toBeGreaterThanOrEqual(2) // diktálás + összefoglaló
    expect(k).toMatch(/if \(aiNoticeNow\(\)\) \{ ui\.open\(AiNoticeModal, \{ onOk/)
  })
})

describe('v2.12 8. pont 4. alpont: a Teendők üres állapota tömör, középre igazított kártya', () => {
  const e = tpl(src('../app/pages/emlekeztetok.vue'))
  it('az üres lista nem teljes szélességű táblasor', () => {
    expect(e).toMatch(/<div v-if="!tasks\.length" class="card today-card" data-test="teendo-ures">/)
    expect(e).toMatch(/<div v-else class="card flush scroll-x fit thm th-osszef">/)
    expect(e).not.toMatch(/<td colspan="\d" class="muted">Nincs /)
  })
})
