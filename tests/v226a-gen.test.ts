import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { LF_ROWS } from '../app/utils/lfSet'
import { devSentences, genItems, renderTemplate, sayTooth, shiftTooth } from '../app/utils/gen/set'
import { examCases, examSentences, sentenceCsv } from '../scripts/merce/uj-vizsga'

describe('v2.26 7. pont: generált mondatkészlet', () => {
  const dev = devSentences(), exam = examSentences(), all = [...dev, ...exam]
  it('soronként 3 sablonos + 5 AI, ebből 2 (csak AI) a vizsgakészletben', () => {
    for (const r of LF_ROWS) {
      const l = all.filter(s => s.lf === r.id)
      expect(l.filter(s => s.source === 'sablon' && s.split === 'fejl'), r.id).toHaveLength(3)
      expect(l.filter(s => s.source === 'AI' && s.split === 'fejl'), r.id).toHaveLength(3)
      expect(l.filter(s => s.source === 'AI' && s.split === 'vizsga'), r.id).toHaveLength(2)
      expect(new Set(l.map(s => s.text)).size, r.id + ': ' + l.map(s => s.text).join(' | ')).toBe(8)
    }
  })
  it('jelölés, egyedi azonosító, kitöltött sablonhelyek', () => {
    expect(new Set(all.map(s => s.id)).size).toBe(all.length)
    expect(all.every(s => s.date && (s.source === 'AI' ? s.model === 'claude-sonnet' : !s.model) && !/[{}]|undefined/.test(s.text))).toBe(true)
  })
  it('a sablon fogszáma, felszíne és mennyisége a várt adatban is változik', () => {
    expect(shiftTooth(75, 0)).toBe(85)
    expect(sayTooth(36, 0)).toBe('harminchatos')
    const r = renderTemplate('{t:26}, {s:O} tömés, {q:komp:2} kompozit.', { facts: { fogszám: ['26'], felszín: ['26O'], elvégzett: ['26:tomes'], mennyiség: ['komp=2'] } }, 1)
    expect(r.facts).toEqual({ fogszám: ['46'], felszín: ['46M', '46O'], elvégzett: ['46:tomes'], mennyiség: ['komp=3'] })
  })
  it('a híd-tartomány mindkét vége átszámozódik; a többmondatos pontosítás végső mennyisége nem változik', () => {
    expect(renderTemplate('Híd {t:14}-től {t:16}-ig.', { facts: { elvégzett: ['14-16:hid'] } }, 0).facts.elvégzett).toEqual(['24-26:hid'])
    expect(dev.filter(s => s.lf === 'LF-036').every(s => s.facts.mennyiség?.join() === 'amp=3')).toBe(true)
  })
  it('a tesztkészlet-tételek nem keverednek a lefedettségi tételekkel', () => {
    expect(genItems('t').every(i => !i.lf && i.gen && i.tags.includes('generált'))).toBe(true)
  })
  it('a vizsgakészlet a mérce eset-formátumában is elkészül', () => { expect(examCases().length).toBeGreaterThan(200) })
  it('a repóban lévő CSV naprakész (npm run mondatkeszlet)', () => {
    expect(readFileSync('docs/Molio_diktalasi_mondatkeszlet.csv', 'utf8')).toBe(sentenceCsv())
  })
})
