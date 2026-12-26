// Demó v2.26a – gyűjtő v2.26 7. pont: az új vizsgakészlet (soronként 2 AI-változat) és a teljes mondatkészlet CSV-je; a mérce adatforrása (--uj-vizsga).
import { LF_CATS, LF_ROWS, type LfFacts } from '../../app/utils/lfSet'
import { aiVariant, devSentences, genSentence, lfNo, type GenSentence } from '../../app/utils/gen/set'
export { devSentences }
import { EXAM_DATE, GEN_EXAM } from './uj-vizsga-ai'
import type { Case, Want } from './gen'

export function examSentences(): GenSentence[] {
  return LF_ROWS.flatMap(row => (GEN_EXAM[lfNo(row.id)] || []).map((a, k) => genSentence(row, 'AI', 'vizsga', k + 4, aiVariant(a, row), EXAM_DATE)))
}
/** a kezelés kimondott neve a mérce jelzés-kereséséhez (az azonosító a kezeléstípusé) */
const SAID: Record<string, string> = { tomes: 'tömés', huzas: 'foghúzás', gyoker: 'gyökérkezelés', ideigtomes: 'ideiglenes tömés', rtg: 'röntgen', vezeteses: 'vezetéses érzéstelenítés', opg: 'panorámaröntgen', fogko: 'fogkő', fluoridalas: 'fluoridlakk', lenyomat: 'lenyomatvétel', varratszedes: 'varratszedés', varras: 'sebvarrás', konzultacio: 'konzultáció', cementezes: 'korona rögzítése' }
/** a várt adatból a mérce eset-formátuma (művelet a fogán, anyag); a fogtartományos (híd) sorok kimaradnak, mert a mérce fogszámonként értékel */
export function examCases(list = examSentences()): Case[] {
  const out: Case[] = []
  list.forEach((s, id) => {
    const want: Want[] = []
    const ops = (l: string[] = [], next: boolean) => l.forEach(x => {
      const [a, b] = x.split(':'), type = b ?? a!
      want.push({ k: 'op', tooth: b ? Number(a) : null, type, said: SAID[type] ?? type, ...(next ? { next: true } : {}) })
    })
    if ([...(s.facts.elvégzett || []), ...(s.facts.javaslat || [])].some(x => /^\d\d[-+]/.test(x))) return
    ops(s.facts.elvégzett, false); ops(s.facts.javaslat, true)
    ;(s.facts.anyag || []).forEach(item => want.push({ k: 'mat', item, said: item }))
    // v2.27 1. pont 1.: a generált készletben a fog nélküli elvárt kezelés fog nélkül helyes
    // v2.29 6. pont 6.: a nem lefedettségi csoportok (BF-, NF-) soronként is (a meglévő BF-sorok eredménye nem romolhat)
    out.push({ id, text: s.text, want, tags: { kategoria: s.cat, forras: s.source, ...(s.lf.startsWith('LF-') ? {} : { sor: s.lf }) }, toothless: 'helyes' })
  })
  return out
}
const factCell = (f: LfFacts | undefined, c: typeof LF_CATS[number]) => (f?.[c] || []).join(' ')
const cell = (s: string) => (/[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s)
/** Molio_diktalasi_mondatkeszlet.csv (pontosvesszővel, UTF-8 BOM-mal – Excelben és Drive-on is megnyílik) */
export function sentenceCsv(): string {
  const head = ['azonosító', 'LF', 'kategória', 'készlet', 'forrás', 'dátum', 'modell', 'mondat', ...LF_CATS, 'nem várt (téves)']
  // v2.28: a bölcsességfog-csoport (BF-…) a lefedettségi sorok után; v2.29: utána a „nem illő fog” csoport (NF-…)
  const lf = (s: GenSentence) => (s.lf.startsWith('LF-') ? lfNo(s.lf) : (s.lf.startsWith('NF-') ? 20000 : 10000) + Number(s.lf.slice(3)))
  const all = [...devSentences(), ...examSentences()].sort((a, b) => lf(a) - lf(b))
  const rows = all.map(s => [s.id, s.lf, s.cat, s.split === 'fejl' ? 'fejlesztési' : 'vizsga', s.source, s.date, s.model || '', s.text, ...LF_CATS.map(c => factCell(s.facts, c)), LF_CATS.flatMap(c => (s.absent?.[c] || []).map(v => `${c}:${v}`)).join(' ')])
  return '\ufeff' + [head, ...rows].map(r => r.map(cell).join(';')).join('\r\n') + '\r\n'
}
