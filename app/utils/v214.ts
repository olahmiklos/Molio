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
  return text.split('\n').map(line => {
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
}
