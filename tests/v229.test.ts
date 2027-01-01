// Demó v2.29 – gyűjtő v2.29 3.–5. pont és verziójelzés
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { AI_HELP, AI_HELP_LINK, AI_HELP_TITLE, manualChapter } from '../app/data/aiHelp'
import { AI_NOTICE_KEY, AI_NOTICE_TEXT, markAiNoticeSeen, takeAiNotice } from '../app/utils/v213'
import { APP_VERSION, VERSION_BADGE, VERSION_LINE } from '../app/utils/meta'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
const manual = src('../docs/kezikonyv.md')

describe('v2.29 3. pont: a kézikönyvben nincs csak teszt ági eszköz', () => {
  it('a tiltott szavak egyike sem fordul elő (ebből készül a PDF)', () => {
    for (const re of [/Diktálás-labor/i, /Látogatások/i, /próbanapló/i, /Fejlesztői (részletek|nézet)/i, /Main-nézet/i, /\bmérce/i, /mondatkészlet/i])
      expect(manual).not.toMatch(re)
  })
  it('a Súgó fejlesztői blokkja csak devView-ban látszik', () => {
    expect(src('../app/pages/sugo.vue')).toContain('ui.devView ? [...TRAIN_HELP, TRAIN_HELP_DEV] : TRAIN_HELP')
  })
})

describe('v2.29 4. pont: Névjegy', () => {
  const nv = src('../app/pages/nevjegy.vue')
  const rows = nv.split('\n').filter(l => l.includes('<li><b>Új a '))
  it('a main ágon látszó sorokban nincs mérce, mondatkészlet, labor', () => {
    expect(nv).not.toMatch(/mérce|mondatkészlet|labor\b|Diktálás-labor|fejlesztői eszköz/i)
  })
  it('a v2.13–v2.28 verziónként egy sor, a specifikációra hivatkozik; a v2.29 a gyűjtőre', () => {
    for (let n = 13; n <= 28; n++) expect(rows.filter(l => l.includes(`Új a v2.${n} specifikációban:`))).toHaveLength(1)
    expect(rows.filter(l => l.includes('módosítási gyűjtő'))).toHaveLength(1)
    expect(rows.at(-1)).toContain('Új a v2.29 módosítási gyűjtőben:')
  })
})

describe('v2.29 5. pont: AI-tájékoztató → „Részletek”', () => {
  it('a link megjelenik az „Értem” mellett, a Súgó AI-blokkjára mutat; a diktálás nem indul el', () => {
    const m = src('../app/components/modals/AiNoticeModal.vue')
    expect(m).toMatch(/data-test="ai-tajekoztato-ok"[^\n]*Értem[\s\S]*:to="AI_HELP_LINK"[^\n]*>Részletek<\/NuxtLink>/)
    expect(m.match(/function details\(\)[^\n]*/)![0]).toMatch(/markAiNoticeSeen.*ui\.close\(\)/)
    expect(m.match(/function details\(\)[^\n]*/)![0]).not.toContain('onOk')
    expect(AI_HELP_LINK).toBe('/sugo?fejezet=ai')
    expect(AI_NOTICE_TEXT).not.toMatch(/Részletek/)
  })
  it('a „látta” állapot beáll, a tájékoztató nem jelenik meg újra', () => {
    const data: Record<string, string> = {}
    const st = { getItem: (k: string) => data[k] ?? null, setItem: (k: string, v: string) => { data[k] = v } }
    markAiNoticeSeen(st, '2026-12-26T08:00:00Z')
    expect(data[AI_NOTICE_KEY]).toBeTruthy()
    expect(takeAiNotice(st, '2026-12-27T08:00:00Z')).toBe(false)
  })
  it('a célhely megnyílik: a Súgó az AI-blokkhoz görget, a blokk végén a PDF linkje', () => {
    const s = src('../app/pages/sugo.vue')
    expect(s).toContain("route.query.fejezet === 'ai' ? aiChapter.value")
    expect(s).toMatch(/ref="aiChapter"[\s\S]*AI_HELP[\s\S]*:href="MANUAL\.pdf"[^\n]*data-test="sugo-ai-pdf"/)
  })
  it('a Súgó blokkja a kézikönyv fejezetének teljes szövege', () => {
    expect(AI_HELP_TITLE).toBe('AI a Molióban')
    expect(AI_HELP.map(b => b.h)).toEqual(['', 'Hol használ AI-t a program?', 'Mire NEM való?', 'Mire figyeljen?', 'Adatvédelem', 'Hiba esetén'])
    const all = JSON.stringify(AI_HELP)
    expect(all).toContain('nem diagnosztizál és nem javasol kezelést')
    expect(all).not.toContain('**')
    expect(all).not.toContain('Jóváhagyás nélkül a tájékoztató')
    expect(manualChapter('# A\nx\n## B\n- y\n# C\nz', 'A')).toEqual([{ h: '', p: ['x'], li: [] }, { h: 'B', p: [], li: ['y'] }])
  })
})

describe('v2.29 verziójelzés', () => {
  it('Demó v2.30b – a v2.30 módosítási gyűjtő alapján készült, a build dátumával', () => {
    expect(VERSION_LINE).toBe('Demó v2.30b – a v2.30 módosítási gyűjtő alapján készült')
    expect(VERSION_BADGE).toMatch(/^Demó v2\.30b · gyűjtő 2\.30 · \d{4}-\d{2}-\d{2}$/)
    expect(APP_VERSION).toBe('2.30.1')
  })
})
