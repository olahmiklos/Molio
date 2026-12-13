// Demó v2.14 – gyűjtő v2.14 rutinpontok (B-069, B-070, B-073)

/**
 * v2.14 5. pont (B-073): a páciensnek küldött változat a pácienst közvetlenül, udvariasan szólítja meg – a „beteg” / „páciens” szó
 * harmadik személyben nem szerepel („A beteg két óráig ne egyen.” → „Kérjük, két óráig ne egyen.”). A magyar udvarias megszólítás
 * (magázás) igealakja azonos a harmadik személyűvel, ezért elég az alanyt elhagyni, a többi esetragot „Ön” alakra cserélni.
 * Idempotens; a szövegben máshol szereplő szavakat (pl. „betegség”) nem érinti.
 */
const SUBJ = '(?:a|az)\\s+(?:beteg|páciens)(?:ünk)?'
const CASES: [RegExp, string][] = [
  [/nek\b/i, 'Önnek'], [/től\b/i, 'Öntől'], [/hez\b/i, 'Önhöz'], [/ről\b/i, 'Önről'], [/ben\b/i, 'Önben'], [/t\b/i, 'Önt'],
]
export function toSecondPerson(text: string): string {
  const out = text.split('\n').map(line => {
    let t = line
    // „A beteg két óráig ne egyen.” → „Kérjük, két óráig ne egyen.” (mondatkezdő alany)
    t = t.replace(new RegExp(`(^|[.!?]\\s+)${SUBJ}\\s+(?=[\\p{L}])`, 'giu'), (_m, pre: string) => `${pre}Kérjük, `)
    // „Kérjük, hogy a beteg két órán át ne egyen” → „Kérjük, hogy két órán át ne egyen”
    t = t.replace(new RegExp(`\\b(hogy)\\s+${SUBJ}\\s+`, 'giu'), (_m, h: string) => `${h} `)
    // ragos alak: „a betegnek” → „Önnek”, „a pácienst” → „Önt”
    t = t.replace(new RegExp(`(^|[.!?]\\s+)?(?:a|az)\\s+(beteg|páciens)(nek|től|hez|ről|ben|t)\\b`, 'giu'), (_m, pre: string | undefined, _w: string, suf: string) => {
      const to = CASES.find(([re]) => re.test(suf))?.[1] || 'Ön'
      return (pre ?? '') + to
    })
    // bárhol máshol az alany: „…, a beteg ne egyen” → „…, ne egyen”
    t = t.replace(new RegExp(`\\s*${SUBJ}(?=\\s+[\\p{L}])`, 'giu'), '')
    return t
  }).join('\n')
  // v2.15 4. pont (B-079): a „Kérjük,” csak kérő / felszólító mondat előtt marad (kijelentő mondat: megjegyzés, tájékoztatás nem kap)
  return politeRequests(out)
}

/* =====================================================================
 * v2.15 4. pont (B-079): „Kérjük,” csak kérő / felszólító mondat elé
 * ===================================================================== */
/**
 * Kérő / felszólító mondat-e (magázó felszólító mód, tiltás, teendő): „ne egyen”, „öblítsen”, „jelentkezzen”, „vegye be”, „kerülje”.
 * Óvatos: kétes esetben (pl. „nagyon”) kérőnek számít – a „Kérjük,” ilyenkor marad (a v2.14 működése).
 */
export function isRequest(sentence: string): boolean {
  const t = String(sentence || '').toLowerCase().normalize('NFC')
  if (/(^|[\s,])ne(\s|$)/u.test(t)) return true
  if (/\bhogy\b/u.test(t)) return true
  if (/(kell|szükséges|javasolt|ajánlott|érdemes|tilos|kerülendő)/u.test(t)) return true
  // felszólító mód (alanyi: -jon/-jen/-jön, hasonult: -zzon, -sson, -tson, -gyon…; tárgyas: -ja/-je, -sa/-se, -zza/-zze…)
  return t.split(/[^\p{L}]+/u).filter(Boolean).some(w => w.length >= 4 && /(jon|jen|jön|zzon|zzen|zzön|sson|ssen|ssön|tson|tsen|tsön|gyon|gyen|gyön|lja|lje|tsa|tse|ssa|sse|zza|zze|dja|dje|gye|gya|nja|nje|rja|rje|kja|kje|gja|gje|vja|vje|bja|bje|mja|mje)$/u.test(w))
}
/** a fogszín kijelentő mondata természetesebben: „A fogszín A2-es.” → „A tömés színe: A2.” */
const SHADE_RE = /^(?:a\s+)?(?:fogszín|fog színe|szín)\s*:?\s*([A-D])\s*([1-4](?:[.,]5)?)(?:\s*-?\s*(?:es|as|os|ös|ös))?\s*([.!]?)$/iu
/**
 * A „Kérjük,” (és „Kérjük, hogy”) a kijelentő mondat elől kikerül (megjegyzés, tájékoztatás): „Kérjük, a fogszín A2-es.” → „A tömés színe: A2.”;
 * a kérő mondat („Kérjük, két óráig ne egyen.”) változatlan. Idempotens.
 */
export function politeRequests(text: string): string {
  return String(text ?? '').split('\n').map(line => line.replace(/(^|[.!?:]\s+|^\s*[•-]\s*)Kérjük,\s*(?:hogy\s+)?([^.!?]*[.!?]?)/gu, (m, pre: string, rest: string) => {
    if (isRequest(rest)) return m
    const r = rest.trim()
    const sh = SHADE_RE.exec(r)
    if (sh) return `${pre}A tömés színe: ${sh[1]!.toUpperCase()}${sh[2]!.replace(',', '.')}.`
    return pre + r.charAt(0).toUpperCase() + r.slice(1)
  })).join('\n')
}

