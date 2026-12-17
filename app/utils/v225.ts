// Demó v2.25 – gyűjtő v2.25 3–5. pont és B-133–B-146. Tiszta, szabályalapú függvények (új AI-funkció nincs).
import { norm } from './dates'
import type { Surface } from './types'

/* =====================================================================
 * B-134: az összefoglalóba csak elhangzott vagy rögzített tény kerülhet (a kliens és a Worker ugyanazt futtatja)
 * ===================================================================== */
/** állítás-fajták: a mondat csak akkor maradhat, ha ugyanaz a fajta állítás a forrásban (diktálás, rögzített tények) is megvan */
const CLAIMS: [RegExp, string][] = [
  [/(?<![a-z])(?:tajekozta|felvilagosit|elmagyaraz|elmondt|ismertette|megbeszelt)/, 'tájékoztatás'],
  [/beleegyez|hozzajarul|(?<![a-z])nyilatkozat/, 'beleegyezés'],
  [/szovodmeny|komplikacio|zavartalan|esemenytelen|jol\s+(?:visel|tur|toler)|toleral|egyuttmukod|elegedett|nyugodt(?:an)?(?![a-z])|panaszmentes/, 'a kezelés lefolyása'],
  [/(?<![a-z])(?:utasitas|tanacs|felhivt|figyelmeztet|javasol|receptet|felir(?:t|om))/, 'tanács, utasítás'],
  [/(?<![a-z])(?:visszarendel|kontroll|idopont|kovetkezo\s+(?:alkal|ules|vizit|kezeles))/, 'következő teendő'],
  [/sikeres|megfelelo(?:en)?(?![a-z])|tokeletes|kivalo/, 'értékelés'],
  [/kofferdam|izolal|steril|fertotlenit/, 'nem rögzített lépés'],
]
/** a „Hiányzik: …” sor azt jelzi, hogy az adat nincs rögzítve – nem forrás */
const factText = (dictated: string, facts: string[]) => norm([dictated, ...facts.filter(f => !/hiányzik\s*:/i.test(f))].join(' '))
/** a mondat ki nem mondott (a forrásban nem szereplő) állításai */
export function unsaidClaims(sentence: string, source: string): string[] {
  const n = norm(sentence), s = norm(source)
  return CLAIMS.filter(([re]) => re.test(n) && !re.test(s)).map(([, l]) => l)
}
/** az érzéstelenítést külön szabály veti össze a bejelölt anyagokkal (v2.18, B-090) */
const ANESTH = /erzestelenit|anesztez|injekci|ampull/
/** semleges szavak: önmagukban nem jelentenek állítást, és alátámasztást sem */
const NEUTRAL = /^(?:beteg|paciens|kezeles|beavatkoz|elvegez|vegez|tortent|keszult|keszit|alkalmaz|hasznal|felhaszn|soran|utan|majd|valamint|illetve|tovabba|mellett|reszere|szamara|kerult|helyez|megtortent|ezutan|fogon|foga|fogat|eseten|alkalommal)/
const stems = (n: string) => (n.match(/[a-z]{5,}/g) || []).filter(w => !NEUTRAL.test(w)).map(w => w.slice(0, 5))
/**
 * a ki nem mondott állítás kivétele: az önálló mondat kiesik; ha a mondat kezelést is leír, csak a ki nem mondott tagmondat esik ki.
 * A forrással egyetlen tartalmas szóban, fogszámban sem egyező mondat is kiesik. `flags`: ami így sem volt kivehető (jelzés).
 */
export function dropUnsaid(text: string, src: { dictated: string; facts: string[]; teeth?: number[]; doneKw?: string[]; surfaces?: Record<number, readonly Surface[]> }): { text: string; removed: string[]; flags: string[] } {
  const source = factText(src.dictated, src.facts), have = new Set(stems(source)), removed: string[] = [], flags: string[] = []
  const doneStems = new Set([...stems(norm(src.facts.filter(f => /elvégzett kezelés/i.test(f)).join(' '))), ...(src.doneKw || []).map(k => norm(k).replace(/\*$/, '').slice(0, 5)).filter(k => k.length >= 4)])
  const treats = (s: string) => { const n = norm(s); return [...doneStems].some(k => n.includes(k)) || (src.teeth || []).some(t => new RegExp(`(?<!\\d)${t}(?!\\d)`).test(n)) }
  const out: string[] = []
  for (const sent of String(text || '').split(/(?<=[.!?])\s+/).map(s => s.trim()).filter(Boolean)) {
    const bad = unsaidClaims(sent, source), own = stems(norm(sent))
    if (!bad.length) {
      // általános szabály: a forráshoz egyetlen ponton sem köthető mondat nem maradhat
      if (own.length && !ANESTH.test(norm(sent)) && !treats(sent) && !own.some(w => have.has(w)) && !/\d/.test(sent)) { removed.push(sent); continue }
      out.push(sent); continue
    }
    if (!treats(sent)) { removed.push(sent); continue }
    const parts = sent.replace(/[.!?]+$/, '').split(/(\s*[,;]\s*(?:(?:és|majd|illetve|valamint)\s+)?|\s+(?:és|majd|illetve|valamint)\s+)/)
    let kept = '', cut = false
    for (let i = 0; i < parts.length; i += 2) {
      if (unsaidClaims(parts[i]!, source).length && !treats(parts[i]!)) { removed.push(parts[i]!.trim()); cut = true; continue }
      kept += (kept ? parts[i - 1] || ', ' : '') + parts[i]!
    }
    if (cut && kept.trim()) out.push(kept.trim().replace(/^./u, c => c.toUpperCase()) + '.')
    else out.push(sent)
    if (unsaidClaims(out[out.length - 1]!, source).length) bad.forEach(l => flags.push(`„${sent}” – ${l}: nem hangzott el, és nincs rögzítve`))
  }
  return { text: out.join(' '), removed, flags }
}
