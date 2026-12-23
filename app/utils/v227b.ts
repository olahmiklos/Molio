// Demó v2.27b – gyűjtő v2.27 3. pont: célzott értelmező-javítások a mért szótlan veszteségekre (tejfog, ige, felsorolt fogak, önjavítás,
// jövő idő, szinonimák), B-158 (paro-szakasz után a kezelés nem kerül a paro-fogra), B-159 (bölcsességfog-változat mellett nincs általános foghúzás).
// A javítások a már normalizált (kisbetűs, ékezet nélküli) diktálási szövegen, az értelmező előtt futnak: a szöveget az értelmező által már
// ismert alakra hozzák (szabályalapú, AI nélkül). Tiszta, tesztelhető függvények.
import { findTeeth, tokenize } from './parser'

/* ---------- segédek ---------- */
const UNIT_ORD = '(?:egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)'
/** érvényes FDI-szám (maradó és tejfog) */
export const isFdi = (n: number) => { const q = Math.floor(n / 10), p = n % 10; return (q >= 1 && q <= 4 && p >= 1 && p <= 8) || (q >= 5 && q <= 8 && p >= 1 && p <= 5) }
/** a mondat (a normalizált szövegben) fogai */
const teethIn = (s: string) => findTeeth(tokenize(s)).map(m => m.n)
/** mondatokra bontás az írásjelek megtartásával */
const sentences = (t: string) => t.split(/(?<=[.!?;])\s+/)
/** paro-mérés mondata (a fogszáma a méréshez tartozik, a vesszős felsorolás nem fogfelsorolás) */
const PERIO_S = /tasak|szondaz|recesszi|(?:bukkal|lingual|palatinal|vestibular|vesztibular)\w*\s*:|paro/

/* ---------- 6. alpont: szinonimák (alapszótár v2.27b) ---------- */
// a négy új alak az alapszótárban: dict/base.ts (V227B_ROWS, SZ-434–SZ-437); a felismerést az alábbi átírás végzi
function synonyms(t: string): string {
  return t
    .replace(/(?<![a-z0-9])op(?![a-z0-9])/g, 'panoramarontgen')
    .replace(/(?<![a-z0-9])ct(?![a-z0-9])/g, 'cbct')
    // a felvétel „lement” (elkészült) – nem a ragasztócement
    .replace(/((?:panoramarontgen|opg|cbct|rontgen\w*|felvetel\w*)\s+)lement(?![a-z])/g, '$1elkeszult')
    .replace(/(?<![a-z])szutur[a-z]*?\s*(?:szed|eltavolit|kive|kivet)[a-z]*/g, 'varratszedes')
    .replace(/(?<![a-z])szutur[a-z]*/g, 'sebvarras')
    .replace(/(?<![a-z])(?:calxyl|kalxyl|kalxil|kalcil|kalksil)(?:\s+betet\w*)?(?![a-z])/g, 'kalcium-hidroxid betet')
    .replace(/(?<![a-z])fluorid\s+lakk/g, 'fluoridlakk')
}

/* ---------- 2. alpont: ige alapú kezelés, távirati alak ---------- */
/** a mondatban álló tárgy, amelyre az „eltávolítva / el kell távolítani / ki kell venni” vonatkozhat (ekkor nem foghúzás) */
const OBJ = /koron|tomes|tomest|tomeset|varrat|fogko|gyokertom|csap|hid|implant|fonal|tampon|betet|inlay|onlay|hej|sin|protez|ideiglenes|szuvasodas|lepedek|kofferdam|matric|gez|drain|csik|cement|lenyomat|fogszabaly|keszulek|gyulladt|szovet|pulpa|ideg/
function verbs(t: string): string {
  return sentences(t).map(s => {
    let x = s
      .replace(/(?<![a-z])be\s?tom(?:tuk|tem|tunk|ve|ottuk|tek|tette)(?![a-z])/g, 'tomes')
      .replace(/(?<![a-z])gyt(?![a-z])/g, 'gyokertomes')
      .replace(/(?<![a-z])varrat\s?eltavolit[a-z]*/g, 'varratszedes')
      .replace(/(?<![a-z])(?:tagitottam|tagitottuk)\s+(?:a\s+)?csatorn[a-z]*|(?<![a-z])csatorn[a-z]*\s+(?:tagitottam|tagitottuk|tagitasa)/g, 'csatornatagitas')
      // „vezetéses” önmagában: vezetéses érzéstelenítés
      .replace(/(?<![a-z])vezeteses(?!\s+(?:erzestelenit|anesztez|blokk))(?![a-z])/g, 'vezeteses erzestelenites')
    // „lenyomat” önmagában (pótlás nélkül): lenyomatvétel
    if (!/koron|hid|inlay|onlay|hej|protez|fogsor|sin|digitalis/.test(x)) x = x.replace(/(?<![a-z])lenyomat(?![a-z])(?!\s+(?:anyag|kanal))/g, 'lenyomatvetel')
    // „eltávolítva” tárgy nélkül, fogszámmal: foghúzás (a tejfognál lent a tejfog eltávolítása)
    if (!OBJ.test(x.replace(/eltavolitva/g, '')) && teethIn(x).length) x = x.replace(/(?<![a-z])eltavolitva(?![a-z])/g, 'kihuztuk')
    // „36-osz” (félrehallott rag)
    x = x.replace(/(?<![0-9])(\d\d)-?(?:osz|esz|asz)(?![a-z])/g, '$1-os')
    // távirati alak: „(na szóval) 36, MO, kompozit” – a puszta fogszám a mondat elején, utána felszín-rövidítés
    // ugyanígy a lelettel kezdődő mondatnál („37 szuvas, tömés”), ha a mondatban kezelés is elhangzik
    const opSaid = /(?<![a-z])(?:tom|huz|kihuz|gyoker|koron|trepan|varr|csap|inlay|onlay|extrak|lenyomatvet)/.test(x)
    x = x.replace(/^(\s*(?:(?:na|szoval|tehat|igen)[\s,]+)*)(\d\d)(?=\s*,\s*(?:mod|mo|od|do|ob|mob|m|o|d|b|l|v|p)\s*[,.]|\s+[a-z])/, (m, pre: string, n: string, off: number, all: string) => (isFdi(Number(n)) && (opSaid || /^\s*,/.test(all.slice(pre.length + 2))) ? `${pre}fog ${n}` : m))
    return x
  }).join(' ')
}

/* ---------- 1. alpont: tejfog ---------- */
const EXTR = /(?<![a-z])(?:fog)?(?:huzas\w*|kihuz\w*|huztuk|huztam|eltavolit\w*|kivet\w*|kivesz\w*|kivettuk|extrah\w*|extrakci\w*)(?![a-z])/
function milk(t: string): string {
  return sentences(t).map(s => {
    if (!/tejfog/.test(s)) return s
    // „jobb alsó, D-s tejfog” – a kvadráns és a betűjel közti vessző, a „-s” rag
    let x = s.replace(/(jobb|bal)\s+(felso|also)\s*,\s*([a-e])(?:-?s)?\s+tejfog/g, '$1 $2 $3 tejfog').replace(/(?<![a-z])([a-e])-s\s+tejfog/g, '$1 tejfog')
    // a tejfog eltávolítása (nem az általános foghúzás) – a tárgy nélküli eltávolító szó
    if (!OBJ.test(x.replace(/tejfog\w*/g, ''))) x = x.replace(new RegExp(EXTR.source, 'g'), 'tejfog huzas')
    return x
  }).join(' ')
}

/* ---------- 3. alpont: felsorolt fogak ---------- */
function lists(t: string): string {
  return sentences(t).map(s => {
    if (PERIO_S.test(s)) return s
    // „36, 37, tömés” → „36 és 37, tömés” (csak érvényes fogszámok, nem mennyiség)
    let x = s.replace(/(?<![\d:,.] ?)(?<![0-9])(\d\d)((?:-[a-z]+)?)\s*,\s*(\d\d)((?:-[a-z]+)?)(?=\s*[,.]|\s+(?:fog|tom|huz|gyok|koron))/g, (m, a: string, sa: string, b: string, sb: string) => (isFdi(+a) && isFdi(+b) && a !== b ? `${a}${sa || '-os'} es ${b}${sb || '-os'}` : m))
    // „a jobb alsó 5-ösön meg 7-esen” → a második fog is a kimondott kvadránsé
    x = x.replace(new RegExp(`(jobb|bal)\\s+(felso|also)\\s+((?:[1-8]-?[a-z]+|${UNIT_ORD}[a-z]*))\\s+(meg|es|,)\\s+(?!jobb|bal)((?:[1-8]-?[a-z]+|${UNIT_ORD}[a-z]*))`, 'g'), '$1 $2 $3 $4 $1 $2 $5')
    return x
  }).join(' ')
}

/* ---------- 4. alpont: önjavítás a mondaton belül ---------- */
/** a mondaton belüli javító szó: „nem, bocs”, „ja nem”, „javítom”, „bocsánat” – utána új mondat kezdődik „nem, …” jelzővel (a meglévő pontosítás viszi tovább) */
const SELF_FIX = /\s*(?:,|…|\.\.\.)?\s*(?:(?:ja|jaj|de)\s+)?(?:nem\s*,\s*(?:bocs\w*\s*,?\s*)?|nem\s+bocs\w*\s*,?\s*|javitom\s*,?\s*|helyesbitek\s*,?\s*|bocs(?:anat|i)?\s*,\s*)/
function selfFix(t: string): string {
  return sentences(t).map(s => {
    const m = s.match(new RegExp(`^(.*?\\S)${SELF_FIX.source}(.+)$`))
    if (!m) return s
    const [, pre, post] = m as unknown as [string, string, string]
    if (!teethIn(pre).length || !teethIn(post).length) return s
    return `${pre.replace(/[,\s]+$/, '')}. nem, ${post}`
  }).join(' ')
}

/* ---------- 5. alpont: jövő idő, következő teendő ---------- */
function future(t: string): string {
  return sentences(t).map(s => {
    let x = s.replace(/(?<![a-z])majd\s+/g, '')
    const noObj = !OBJ.test(x.replace(/(?:el\s+kell\s+tavolitani|ki\s+kell\s+(?:venni|huzni))/g, ''))
    if (noObj) x = x.replace(/(?<![a-z])(?:el\s+kell\s+tavolitani|ki\s+kell\s+venni)(?![a-z])/g, 'foghuzas szukseges')
    x = x.replace(/(?<![a-z])szorul(?![a-z])/g, 'szukseges')
    // „két héten belül kontroll” → határidős kontroll (következő teendő)
    x = x.replace(/(?<![a-z])(\S+)\s+(het|nap|honap|ev)(?:en|on|ben|ig)?\s+belul(?![a-z])/g, '$1 $2 mulva')
    // „Kontroll, (ööö,) két hét múlva.” → „két hét múlva kontroll.” (a határidő más mondatrészben áll)
    const k = x.match(/^\s*kontroll\s*[,;:]*[\s,]*(?:(?:o+|hm+|ize|szoval|na)[\s,]+)*((?:\S+\s+)?(?:het|nap|honap|ev)\w*\s+mulva)\s*([.!?]?)\s*$/)
    if (k) x = `${k[1]} kontroll${k[2] || '.'}`
    return x
  }).join(' ')
}

/** a nyers (ékezetes) diktálási szövegen, a szövegszűrő előtt: az alapszótár új alakjai és a „szorul” – különben a szűrő a nem ismert mondatot kiveszi */
export function rawPre227b(raw: string): string {
  if (!raw) return raw
  return raw
    .replace(/(?<![\p{L}\d])op(?![\p{L}\d])/giu, 'panorámaröntgen')
    .replace(/(?<![\p{L}\d])ct(?![\p{L}\d])/giu, 'CBCT')
    .replace(/((?:panorámaröntgen|opg|cbct|röntgen\p{L}*|felvétel\p{L}*)\s+)lement(?![\p{L}])/giu, '$1elkészült')
    // „szutúraszedés”, „szutúra eltávolítása” = varratszedés; a „szutúra” egyébként sebvarrás
    .replace(/(?<![\p{L}])sz[uú]t[uú]r\p{L}*?(?:\s*-?\s*)(?:szed|eltávolít|kivé|kivet)\p{L}*/giu, 'varratszedés')
    .replace(/(?<![\p{L}])sz[uú]t[uú]r\p{L}*/giu, 'sebvarrás')
    .replace(/(?<![\p{L}])(?:calxyl|kalxyl|kalxil|kalcil|kalksil)(?:\s+betét\p{L}*)?(?![\p{L}])/giu, 'kalcium-hidroxid betét')
    .replace(/(?<![\p{L}])fluorid\s+lakk/giu, 'fluoridlakk')
    .replace(/(?<![\p{L}])szorul(?![\p{L}])/giu, 'szükséges')
}
/** a v2.27b szöveg-előkészítése (a normalizált diktálási szövegen, a pontosítás és az értelmezés előtt) */
export function rewrite227b(text: string): string {
  if (!text.trim()) return text
  return future(selfFix(lists(milk(verbs(synonyms(text))))))
}

/* ---------- B-158: a paro-szakasz mondatai nem kerülnek a kezelési értelmezésbe ---------- */
/** a besorolás (routeDictation) szerint a parodontális felvételbe tartozó és a mód-váltó mondatok kimaradnak a kezelési szövegből */
export function dropPerio(segs: { text: string; kind: string; to: string }[]): string | null {
  if (!segs.some(g => g.to === 'perio' || g.kind === 'perioIn' || g.kind === 'perioOut')) return null
  return segs.filter(g => g.to === 'treat' || g.to === 'ask').map(g => (/[.!?]$/.test(g.text) ? g.text : g.text + '.')).join(' ')
}

/* ---------- B-159: a specifikus foghúzás-tétel mellett nincs általános foghúzás ---------- */
/** a díjlista foghúzás-változatai (tejfog, nehéz, sebészi, bölcsességfog és fokozatai) */
const SPECIFIC_EXTR = /^ss0[2-5](?:_\d)?$/
export function dedupeExtraction<T extends { tooth: number | null; typeId: string }>(done: T[]): T[] {
  // B-164: a fog nélküli változat mellett a fog nélküli általános foghúzás sem külön tétel (a fogra egy kérdés, egy tétel)
  const spec = new Set(done.filter(d => SPECIFIC_EXTR.test(d.typeId)).map(d => d.tooth))
  return done.filter(d => !(d.typeId === 'huzas' && spec.has(d.tooth)))
}
