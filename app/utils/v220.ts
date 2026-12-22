// Demó v2.20 – gyűjtő v2.20 4. (4–9a.), 5. pont és B-094–B-106: gyári szinonimák, a tömés / gyökérkezelés / híd mondatának szöveg-oldali előkészítése,
// fogszín-jelölők, az AI-tétel díjlista-változatának szűrése, adat-összefésülés. Tiszta, szabályalapú függvények (új AI-funkció nincs).
// A bemenet a normalizált (kisbetűs, ékezet nélküli) szöveg; az átírások ismételten futtatva sem változtatnak tovább (a lánc és a tokenizáló is futtatja).
import { norm } from './dates'
import type { DB, Item, TreatmentType } from './types'
import { rewriteV222, TEMP_CROWN } from './v222'

export interface RwHit { from: string; to: string }
const W = '(?<![a-z0-9])', E = '(?![a-z0-9])'

/* =====================================================================
 * 5. pont: gyári szinonimák
 * ===================================================================== */
type Rule = [RegExp, string | ((...m: string[]) => string)]
const FORD_FILL = '(?:kompozit|gradia|uvegionomer|glasszionomer|ionomer|amalgam|kompomer|esztetikus|feher|fedo|ideiglenes|vegleges)'
/** fogszám vége a szövegben (számjegy raggal vagy anélkül, sorszámnév, „fog”) */
const TOOTH_END = '(?:\\d{1,2}(?:[\\s-]*(?:os|es|as)[a-z]{0,3})?|[a-z]*(?:egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)[a-z]{0,3}|fog(?:on|nal|ban)?)'
const LETTER_SURF: Record<string, string> = { b: 'bukkalis', p: 'palatinalis', l: 'lingualis' }
const SYN_RULES: Rule[] = [
  // 5/2.: fent = fenn = fönt = fönn = felül = felső; lent = lenn = alul = alsó (a kvadránsban)
  [new RegExp(`${W}(?:fenn|fonn|font)${E}`, 'g'), 'fent'],
  [new RegExp(`${W}lenn${E}`, 'g'), 'lent'],
  [new RegExp(`${W}(jobb|bal)(?:ra|rol|\\s*oldalt|\\s*oldali|\\s*oldalon)?[\\s-]+(?:fent|felul)${E}`, 'g'), '$1 felso'],
  [new RegExp(`${W}(jobb|bal)(?:ra|rol|\\s*oldalt|\\s*oldali|\\s*oldalon)?[\\s-]+(?:lent|alul)${E}`, 'g'), '$1 also'],
  [new RegExp(`${W}(?:fent|felul)\\s+(jobb|bal)(?:ra|rol|\\s*oldalt|\\s*oldali|\\s*oldalon)?${E}`, 'g'), '$1 felso'],
  [new RegExp(`${W}(?:lent|alul)\\s+(jobb|bal)(?:ra|rol|\\s*oldalt|\\s*oldali|\\s*oldalon)?${E}`, 'g'), '$1 also'],
  // 5/4.: röntgenek
  [new RegExp(`${W}(?:kupsugaras|cone\\s*beam)\\s+(?:ct|komputertomograf[a-z]*)(?:[\\s-]*(?:felvetel|rontgen)[a-z]*)?(?:-?t)?${E}`, 'g'), 'cbct'],
  [new RegExp(`${W}ct[\\s-]*(?:felvetel|vizsgalat)[a-z]*`, 'g'), 'cbct'],
  [new RegExp(`(^|[.!?;,]\\s*)ct(?=\\s*(?:[.!?;,]|$)|\\s+(?:keszult|keszitettunk|keszitettem))`, 'g'), '$1cbct'],
  [new RegExp(`${W}op[\\s-]*(?:felvetel|rontgen)[a-z]*`, 'g'), 'panoramarontgen'],
  [new RegExp(`(^|[.!?;]\\s*)op(?=\\s*(?:[.!?;,]|$)|\\s+(?:keszult|keszitettunk|keszitettem))`, 'g'), '$1panoramarontgen'],
  [new RegExp(`(?<!kontroll\\s)${W}panorama(?:t)?(?!\\s*-?\\s*(?:rontgen|felvetel|kontroll))${E}`, 'g'), 'panoramarontgen'],
  [new RegExp(`${W}kisrontgen[a-z]*`, 'g'), 'periapikalis rontgen'],
  // 5/4.: műveletek, anyagok
  [new RegExp(`${W}exo(?:t|ja|val)?${E}`, 'g'), 'extrakcio'],
  [new RegExp(`${W}gyk\\.(?=\\s*[,;.])`, 'g'), 'gyokerkezeles'],
  [new RegExp(`${W}gyk${E}`, 'g'), 'gyokerkezeles'],
  [new RegExp(`${W}szuturat${E}`, 'g'), 'varratot'],
  [new RegExp(`${W}szutura(?=szed|eltav|anyag)`, 'g'), 'varrat'],
  [new RegExp(`${W}szutur[a-z]*`, 'g'), 'varrat'],
  [new RegExp(`${W}fedo[\\s-]*(?=tom(?:es|est|esek|eset|esre|eshez|tem|tuk)${E})`, 'g'), ''],
  [new RegExp(`${W}kovetkezo\\s+(?:ules|kezeles|idopont|vizit)(?:ben|en|kor|re|nel|on|ban|ra|soran)${E}`, 'g'), 'kovetkezo alkalommal'],
  [new RegExp(`${W}legkozelebb${E}`, 'g'), 'kovetkezo alkalommal'],
  // B-098: a kalcium-hidroxid paszta csak kalcium-hidroxid (nem polírpaszta)
  [new RegExp(`${W}(kalcium[\\s-]*hidroxid)(?:os)?[\\s-]+paszt[a-z]*`, 'g'), '$1'],
  // 4/9a.: a Gradia termékneve („Gradia Direct Posterior”) – a kompozit fajtája, nem külön anyag
  [new RegExp(`${W}(gradia(?:val|t|bol)?(?:\\s+[a-d][1-4](?:[\\s-]*(?:es|as|os)[a-z]{0,3})?)?)(?:\\s+(?:pos[zs]?terior|anterior|direct|direkt)[a-z]*)+`, 'g'), '$1'],
  // 5/3a.: önálló B / P / L betű csak közvetlenül a fogszám és a tömés között felszín
  [new RegExp(`(${W}${TOOTH_END}\\s*,?\\s+)([bpl])(?=[\\s,-]+(?:${FORD_FILL}[\\s-]+){0,2}(?:${FORD_FILL}|tom(?:es|est|tem|tuk|esek|ve)${E}))`, 'g'), (_m, a, b) => a + LETTER_SURF[b!]],
  // a „DL” a fogszám és a tömés között disztolingvális (nem deciliter)
  [new RegExp(`(${W}${TOOTH_END}\\s*,?\\s+)dl(?=[\\s,-]+(?:${FORD_FILL}|tom))`, 'g'), '$1ld'],
  // 5/3.: „M-O-D”, „O-D” kötőjellel; „OP tömés” a fogszám után okkluzo-palatinális
  [new RegExp(`${W}([modbvl])-([modbvl])(?:-([modbvl]))?${E}`, 'g'), (m, a, b, c) => (new Set([a, b, c].filter(Boolean)).size === (c ? 3 : 2) && /[mod]/.test(m!) ? `${a}${b}${c || ''}` : m!)],
  [new RegExp(`(${W}${TOOTH_END}\\s*,?\\s+)((?:[modvbl]{1,2})p|p(?:[modvbl]{1,2})|[mod]p[mod])(?=[\\s,-]+(?:${FORD_FILL}|tom))`, 'g'), (_m, a, b) => a + b!.replace('p', 'l')],
]
/** felszín-összetételek: „okkluzodisztális”, „disztookkluzális”, „okkluzo-meziális”, „meziookkluzodisztális”… → a felszínnevek külön szóként */
const SURF_PRE = '(?:me[sz]i?o|di[sz]{1,2}to|o[ck]{1,2}l[iu]{1,2}[sz]{1,2}i?o|bukk?o|bucco|vesztibulo|vestibulo|labio|lingvo|linguo|palatino|palato|inci[sz]o)'
const SURF_FULL = '(?:me[sz]ial|di[sz]{1,2}tal|o[ck]{1,2}l[iu]{1,2}[sz]{1,2}i?al|bukkal|buccal|vesztibular|vestibular|labial|lingval|lingual|palatinal|inci[sz](?:al|iv|ial))[a-z]*'
const SURF_COMP = new RegExp(`${W}(?:${SURF_PRE}[\\s-]*)+${SURF_FULL}`, 'g')
const CANON_SURF: [RegExp, string][] = [[/^me[sz]i/, 'mezialis'], [/^me[sz]o/, 'mezialis'], [/^di/, 'disztalis'], [/^o/, 'okkluzalis'], [/^bu/, 'bukkalis'], [/^ve/, 'vesztibularis'], [/^la/, 'labialis'], [/^li/, 'lingualis'], [/^pa/, 'palatinalis'], [/^in/, 'incizalis']]
function splitSurfaces(m: string): string {
  const out: string[] = []
  let rest = m.replace(/[\s-]+/g, '')
  const pre = new RegExp(`^${SURF_PRE}(?=.)`), full = new RegExp(`^${SURF_FULL}$`)
  for (let k = 0; k < 6 && rest; k++) {
    const p = full.test(rest) ? rest : rest.match(pre)?.[0]; if (!p) return m
    const c = CANON_SURF.find(([re]) => re.test(p)); if (!c) return m
    if (!out.includes(c[1])) out.push(c[1])
    rest = rest.slice(p.length)
  }
  return rest ? m : out.join(' ')
}

/* ---------- B-103: „Jobb alsó 5-ös, 7-es” – a felsorolt további pozíciók ugyanabba a kvadránsba tartoznak ---------- */
const POS = '(?:[1-8][\\s-]*(?:os|es|as)(?:[a-z]{1,3})?|(?:egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)(?:[a-z]{1,3})?)'
/** a szám után álló szó, amely mellett a képzős szám méret / változat, nem fog */
const NOT_TOOTH = '(?:ampull|injekc|karpul|tampon|gez|tu(?![a-z])|tut|tagit|reszel|fajl|file|csucs|konic|meret|furo|varr|fokozat|nap|het|kapszul|adag|darab|db)'
const QLIST = new RegExp(`${W}((?:jobb|bal)\\s+(?:felso|also)|(?:felso|also)\\s+(?:jobb|bal))(\\s+${POS}(?:\\s+fog)?)((?:(?:\\s*,\\s*(?:(?:es|illetve|valamint|meg)\\s+)?|\\s+(?:es|illetve|valamint)\\s+)(?:az?\\s+)?${POS}${E}(?!\\s+${NOT_TOOTH}))+)`, 'g')
const spreadQuadrant = (t: string) => t.replace(QLIST, (_m, q: string, first: string, rest: string) => q + first + rest.replace(/\s*,\s*(?:(?:es|illetve|valamint|meg)\s+)?/g, ' es ').replace(new RegExp(`(${POS})${E}`, 'g'), (p: string) => `${q} ${p}`))

/** gyári szinonimák és egységes alakok – a lánc elején és a tokenizálóban is fut */
export function rewriteV220(t0: string, hits?: RwHit[]): string {
  let t = t0
  const log = (from: string, to: string) => { if (from !== to) hits?.push({ from: from.trim(), to: to.trim() || '–' }) }
  for (const [re, to] of SYN_RULES) t = t.replace(re, (...a: unknown[]) => {
    const groups = a.slice(0, a.findIndex(x => typeof x === 'number')) as string[]
    const r = typeof to === 'function' ? to(...groups) : to.replace(/\$(\d)/g, (_x, n: string) => groups[Number(n)] ?? '')
    log(groups[0]!, r); return r
  })
  t = t.replace(SURF_COMP, m => { const r = splitSurfaces(m); log(m, r); return r })
  return spreadQuadrant(t)
}
/** „gyk.” mondat közben (a pont rövidítés, nem mondatvég) – a még eredeti írású szövegen */
export const expandDotted = (raw: string) => raw.replace(/(?<![\p{L}])gyk\.(?=\s*(?:\p{Ll}|,))/giu, 'gyökérkezelés')

/* =====================================================================
 * Mondatkörnyezet (csak a tokenizálóban)
 * ===================================================================== */
const HID = '(?<![a-z])hid(?:at|ra|nak|hoz|ja|jat|dal)?(?![a-z])'
const FILLING = new RegExp(`${W}(?:tom(?:es|est|esek|eset|esre|eshez|esnel|tem|tuk|tunk|unk|ve)|kompozit[a-z]*|gradia|barazdazar[a-z]*)${E}`)
const ENDO = /gyokerkezel(?!t)|gyokercsatorn|csatorn|tagit|fkg|munkahossz|gyokertom|kalcium|reszel|trepan/
/* ---------- fogszín: „A3-as” → egy jelölő-token (nem mennyiség, nem fogszám) ---------- */
const SH_D = 'xyzw'
export const SHADE_TOK = /^qszn([abcd])([xyzw])(f?)$/
export const shadeOfTok = (t: string | undefined): string | null => { const m = SHADE_TOK.exec(t || ''); return m ? `${m[1]!.toUpperCase()}${SH_D.indexOf(m[2]!) + 1}${m[3] ? ',5' : ''}` : null }
const SHADE_RW = new RegExp(`${W}([abcd])(?:-?)([1-4])([.,]5)?(?:[\\s-]*(?:es|as|os)(?:[a-z]{1,3})?)?${E}`, 'g')
const SHADE_RW2 = new RegExp(`${W}([abcd])\\s([1-4])([.,]5)?[\\s-]*(?:es|as|os)?(?=\\s+(?:fog)?szin)`, 'g')
/* ---------- B-097, B-099: a tágítás mérete és a kónicitás nem fogszám és nem mennyiség ---------- */
const ISO_N = '(?:0?6|0?8|10|15|20|25|30|35|40|45|50|55|60|70|80)'
const ISO_W = '(?:tizen?|tizen(?:ot)|husz|huszon(?:ot)?|harminc(?:ot)?|negyven(?:ot)?|otven(?:ot)?|hatvan|hetven|nyolcvan)'
const SIZE = `(?:${ISO_N}(?:[\\s-]*(?:os|es|as))?|${ISO_W}(?:os|es|as)?)`
const SIZE_RULES: RegExp[] = [
  // „4-es kónicitású”, „4%-os kónicitás”, „négyes kónicitású”, „kónicitás 04”
  new RegExp(`${W}(?:\\d{1,2}(?:[.,/]\\d+)?\\s*(?:%|szazalek[a-z]*)?[\\s-]*(?:os|es|as)?|[a-z]+(?:es|os|as))\\s+konic[a-z]*`, 'g'),
  new RegExp(`${W}konic[a-z]*\\s*:?\\s*\\d{1,2}(?:[.,/]\\d+)?(?:\\s*%)?(?:[\\s-]*(?:os|es|as))?${E}`, 'g'),
  // „35-ös tágítóval”, „25-ös K-reszelő”, „30-as guttapercha csúcs”
  new RegExp(`${W}${SIZE}(?=\\s+(?:meretu\\s+)?(?:(?:k|h|gepi|kezi)[\\s-]+)?(?:tagito|reszelo|fajl|file|muszer|mestercsucs|papircsucs|gutta|csucs|poen))`, 'g'),
]
/** csak a tágítást említő mondatban: „25-ös csúcsig”, „30-asig”, „25-össel”, „35-ösre tágítva” */
const SIZE_CTX: RegExp[] = [
  new RegExp(`${W}${SIZE}\\s+(?:csucsig|apexig)${E}`, 'g'),
  new RegExp(`(?<!(?:tol|tal|tul)\\s(?:a\\s)?)${W}(?:${ISO_N}[\\s-]*(?:os|es|as)?|${ISO_W}(?:os|es|as)?)[\\s-]?(?:ig|sel|sal|re|ra)${E}`, 'g'),
  new RegExp(`${W}${SIZE}(?=\\s+(?:fel|ki)?tagit)`, 'g'),
]
const TAG_CTX = /(?<![a-z])(?:fel|ki)?tagit|csucsig|apexig|(?<![a-z])fkg|reszel|protaper|munkahossz/
/** az igei „tágítva / tágítottam” művelet-lépés, nem a tágító (K-reszelő) említése */
const TAG_VERB = new RegExp(`${W}(?:fel|ki)?tagit(?:va|as|asa|asat|assal|ani|juk|om|unk|ott|ottam|ottuk|ottunk|ottak)${E}`, 'g')
const SURF_ANY = /^(?:me[sz]i|di[sz]{1,2}t|o[ck]{1,2}l|bukk|bucc|ve[sz]{1,2}t|labial|lingv|lingu|palat)/
const GLUE = /^(?:es|a|az|valamint|illetve|meg|is|gyoker[a-z]*|csatorn[a-z]*)$/
/** B-097: a gyökérkezelés mondatában a „disztális gyökér”, „meziobukkális, meziolingvális csatorna” gyökérnév, nem felszín */
function rootNames(s: string): string {
  if (!ENDO.test(s)) return s
  const fill = FILLING.test(s)
  const p = s.split(/([,:]+)/)
  let next: boolean = false
  for (let i = p.length - 1; i >= 0; i -= (i % 2 ? 1 : 2)) {
    const c = p[i]!, ws = c.match(/[a-z0-9]+/g) || []
    if (!ws.length) continue
    const has = ws.some(w => SURF_ANY.test(w))
    const only = has && ws.every(w => SURF_ANY.test(w) || GLUE.test(w))
    const root: boolean = has && !FILLING.test(c) && (!fill || /csucsig|apexig|tagit|csatorn|gyoker(?!kezel|tom)|tagmeret|munkahossz|\bmm\b/.test(c) || (only && next))
    if (root) p[i] = c.replace(/[a-z]+/g, w => (SURF_ANY.test(w) ? 'gyokernev' : w))
    next = root || (!has && next && ws.length < 2)
  }
  return p.join('')
}
/** v2.25 (B-144): a „meziobukkális, meziolingvális és disztális gyökér / csatorna” mindig gyökérnév, a gyökérkezelést követő puszta felsorolás is */
const ROOT_LIST = /(?:(?:me[sz]i|di[sz]{1,2}t|bukk|bucc|ve[sz]{1,2}t|labial|lingv|lingu|palat)[a-z]*(?:\s*(?:,|es|valamint|illetve|,\s*es)\s*|\s+))+(?=(?:gyoker(?!kez|tom|csatorna[a-z]*(?:feltar|tagit|tom))|csatorn)[a-z]*)/g
function rootLists(s: string, prevEndo: boolean): string {
  const mark = (x: string) => x.replace(/[a-z]+/g, w => (SURF_ANY.test(w) ? 'gyokernev' : w))
  const r = s.replace(ROOT_LIST, mark)
  return prevEndo && (s.match(/[a-z0-9]+/g) || []).every(w => SURF_ANY.test(w) || GLUE.test(w)) ? mark(r) : r
}
/** a tömés / gyökérkezelés / híd mondatának előkészítése – a tokenizáló futtatja, a megjelenő szöveget nem érinti */
export function rewriteContext(t0: string): string {
  let prevFill = false, prevEndo = false
  return t0.split(/(?<=[!?;\n]|\.(?!\d))/).map(s0 => {
    // v2.22 (B-115; 3–4. pont): korona átadása, ideiglenes korona rögzítése, fogelőkészítés
    let s = rewriteV222(s0)
    s = s.replace(SHADE_RW, (m: string, a: string, d: string, h?: string) => ` qszn${a}${SH_D[Number(d) - 1]}${h ? 'f' : ''} `).replace(SHADE_RW2, (m: string, a: string, d: string, h?: string) => `qszn${a}${SH_D[Number(d) - 1]}${h ? 'f' : ''}`)
    SIZE_RULES.forEach(re => { s = s.replace(re, ' tagmeret ') })
    if (TAG_CTX.test(s)) SIZE_CTX.forEach(re => { s = s.replace(re, ' tagmeret ') })
    s = rootLists(rootNames(s), prevEndo)
    if (s.trim().length > 2) prevEndo = ENDO.test(s0)
    s = s.replace(TAG_VERB, 'kitagitva')
    // B-094: az „alábélelés” fogsornál a fogsoré; tömés mellett a tömés részlete; „gyógyszeres alábélelés” mindig önálló tétel
    const fill = FILLING.test(s.replace(/gyokertom[a-z]*/g, '')), tooth = /\d{1,2}[\s-]*(?:os|es|as)|fog\s+\d|[a-z](?:egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)/.test(s)
    if (/alabelel/.test(s)) {
      if (/fogsor|protezis|fogpotlas/.test(s)) s = s.replace(/(?:(?:teljes|reszleges|kivehet[a-z]*|kapcsos|also|felso)\s+)*(?:fogsor[a-z]*|protezis[a-z]*)\s+alabelel[a-z]*/g, 'fogsor alabeleles').replace(/(?<!fogsor )alabelel[a-z]*/g, /fogsor alabeleles/.test(s) ? 'beleles' : 'fogsor alabeleles')
      else if (fill || (prevFill && !tooth) || /alabeleles(?:nek|re|kent|hez)(?![a-z])/.test(s)) s = s.replace(/(?<!gyogyszeres )alabelel[a-z]*/g, 'beleles')
    }
    // B-105: a puszta „ragasztás” nem Bond; korona / híd / pótlás átadásánál a rögzítés (cementezés); a „ragasztó” főnév a Bond (pótlásnál ragasztócement)
    // B-149: a „korona ragasztása” ugyanaz, mint a „korona rögzítése” (a „ragasztó” főnév nem ide tartozik)
    s = s.replace(/(?<![a-z])(koron(?:a|at|ajat))\s+(?:vissza)?ragaszt(?:as|asa|asat|ottam|ottuk|juk|om|va|ani)(?![a-z])/g, '$1 rogzites')
    // v2.25: az eltávolított korona nem rögzítendő pótlás („korona eltávolítása, ragasztás …-val” nem cementezés)
    const sp = s.replace(/(?<![a-z])koron[a-z]*\s+(?:eltavolit|levet|leved|levesz|leszed|leszered)[a-z]*/g, ' ')
    const prosth = /koron|atad|potlas/.test(sp) || new RegExp(HID).test(sp)
    s = s.replace(/(?<![a-z])ragaszto\s+cement/g, 'ragasztocement').replace(/(?<![a-z])ragaszto(?:t|val|bol|nak)?(?![a-z])/g, prosth ? 'ragasztocement' : 'bond')
    if (prosth && !/csap|bracket/.test(s) && (!TEMP_CROWN.test(s) || /atad|vegleges/.test(s)) && !/koron[a-z]*\s+(?:fel|be)?ragaszt/.test(s)) {
      const s1 = s.replace(/(?<![a-z])(?:be|fel)?ragaszt(?:as|asa|asat|ottam|ottuk|juk|om|va|ani)(?![a-z])/g, 'cementezes')
      // a beragasztott korona a rögzítés tárgya, nem új koronaelőkészítés
      if (s1 !== s) s = /csiszol|elokesz|preparal|lenyomat/.test(s1) ? s1 : s1.replace(/(?<!(?:keramia|cirkonium|cirkon|ideiglenes)\s)(?<![a-z])koron(?:a|at|ajat)(?![a-z])(?!\s+(?:eltavolit|levet|leved|levesz|leszed|leszered))/g, 'potlas')
    }
    // B-104: „cirkonkerámia híd”, „híd cirkonból” → cirkónium híd (v2.22 4. pont: a híd mellett kimondott ideiglenes korona külön tétel)
    if (new RegExp(HID).test(s)) {
      s = s.replace(/(?<![a-z])fem[\s-]*keramia[a-z]*[\s-]+(?=hid(?:at|ra|nak|hoz|ja|jat|dal)?(?![a-z]))/g, '').replace(new RegExp(`${W}cirkon[a-z]*(?:[\\s-]+(?:oxid|keramia)[a-z]*)*[\\s-]+(?=hid)`, 'g'), 'cirkon ')
        .replace(new RegExp(`(${HID})\\s*,?\\s+cirkon(?!\\s+hid)[a-z]*(?:[\\s-]+(?:oxid|keramia)[a-z]*)*(?![\\s-]+koron)`, 'g'), 'cirkon hid')
    }
    if (s.trim().length > 2) prevFill = fill
    return s
  }).join('')
}

/* =====================================================================
 * B-105: „Következő ülésben …” – a mondat tételei és anyagai a következő alkalom teendői
 * ===================================================================== */
/** a jövőre utaló kifejezéstől a mondat végéig tartó tokenek (a „ma / most” visszavált) */
export function futureTokens(toks: string[], sentEnd: Set<number>): Set<number> {
  const out = new Set<number>()
  let on = false
  toks.forEach((t, i) => {
    if (t === 'kovetkezo' && /^alkalom/.test(toks[i + 1] || '')) {
      on = true
      // „Átadás a következő alkalommal.” – a saját mondatrész eleje is
      for (let k = i - 1; k >= 0 && toks[k] !== '|'; k--) out.add(k)
    } else if (on && /^(ma|most|mai)$/.test(t)) on = false
    if (on) out.add(i)
    if (sentEnd.has(i)) on = false
  })
  return out
}

/* =====================================================================
 * 4. pont 9., 9a.: a kompozit színe a diktált fogszín szerint
 * ===================================================================== */
/** a kompozit anyag színe a nevéből („Kompozit tömőanyag A3” → A3); más anyagnál nincs */
export function compositeShade(it: Pick<Item, 'name' | 'kw'>): string | null {
  if (!(it.kw || []).some(k => /^kompozit/.test(norm(k)) && !/\s/.test(k.trim()))) return null
  const m = /(?<![\p{L}\d])([A-D])([1-4])([.,]5)?(?![\d\p{L}])/u.exec(it.name)
  return m ? `${m[1]}${m[2]}${m[3] ? ',5' : ''}` : null
}

/* =====================================================================
 * B-101: az AI speciális díjlista-változata csak akkor, ha kimondták
 * ===================================================================== */
/** díjlista-kód → (mit kell kimondani, az egyszerű alaptétel) */
const AI_SPECIAL: Record<string, { said: RegExp; base: string }> = {
  SS03: { said: /nehez|szetvag|szeparal/, base: 'huzas' },
  SS04: { said: /sebesz|mutet|feltar/, base: 'huzas' },
  SS05: { said: /bolcsesseg|nyolcas|retin|(?<!\d)[1-4]8(?!\d)|fokozat/, base: 'huzas' },
  TO02: { said: /mikroszkop/, base: 'tomes' },
  IM02: { said: /premium/, base: 'implant' },
  PA07: { said: /szakorvos/, base: 'fogko' },
  VD04: { said: /szakorvos/, base: 'konzultacio' },
  VD05: { said: /celzott|mikroszkop/, base: 'konzultacio' },
  SZ02: { said: /homok|airflow|porfuv/, base: 'fogko' },
}
const VARIANT_SAID: Record<string, RegExp> = { SS05_2: /masod|ii\.|2\. ?fok/, SS05_3: /harmad|iii\.|3\. ?fok/, KO10_2: /cirkon/, IM09_2: /premium/, IM10_2: /premium/, IM11_2: /cirkon/, IM04_2: /kulso/, SS08_2: /kozepes/, SS08_3: /nagy/ }
/** a típus azonosítója az elhangzott szöveg szerint: ha a „nehéz / sebészi / fogszétvágás / mikroszkópos …” nem hangzott el, az egyszerű alaptétel */
export function plainTypeId(typeId: string, text: string, types: Pick<TreatmentType, 'id' | 'code' | 'variantOf'>[]): string {
  const n = norm(text)
  let id = typeId
  for (let k = 0; k < 3; k++) {
    const t = types.find(x => x.id === id); if (!t?.code) return id
    const v = VARIANT_SAID[t.code]
    if (t.variantOf && v && !v.test(n)) { id = t.variantOf; continue }
    const sp = AI_SPECIAL[t.code.split('_')[0]!]
    if (sp && !sp.said.test(n) && types.some(x => x.id === sp.base)) { id = sp.base; continue }
    return id
  }
  return id
}
/** az AI tételei a fenti szűrővel, azonos tétel csak egyszer */
export function plainAiItems<T extends { tooth: number | null; typeId: string }>(items: T[], text: string, types: Pick<TreatmentType, 'id' | 'code' | 'variantOf'>[]): T[] {
  const seen = new Set<string>()
  return items.map(i => ({ ...i, typeId: plainTypeId(i.typeId, text, types) })).filter(i => { const k = `${i.tooth}:${i.typeId}`; return seen.has(k) ? false : (seen.add(k), true) })
}
/** B-102: rokon művelet – ugyanaz a díjcsoport és közös alaptétel (foghúzás ↔ nehéz / sebészi foghúzás), vagy ugyanaz a csoport ugyanazzal az utóállapottal */
export function kindred(a: TreatmentType | undefined, b: TreatmentType | undefined): boolean {
  if (!a || !b || a.id === b.id) return false
  // v2.21 (B-108): a gyökérkezelés első ülése (GY01) a gyökérkezelés rokona
  const root = (t: TreatmentType): string => (t.code === 'GY01' ? 'gyoker' : '') || AI_SPECIAL[(t.code || '').split('_')[0]!]?.base || t.variantOf || t.id
  if (root(a) === root(b)) return true
  return !!a.statusAfter && a.statusAfter === b.statusAfter && (a.group || '') === (b.group || '') && !!a.group
}

/* =====================================================================
 * adat-összefésülés (a böngészőben tárolt adatokhoz) – egyszer fut, a felhasználó saját adatai megmaradnak
 * ===================================================================== */
/** a v2.19-ig gyári, téves felismerést adó kulcsszavak anyagonként (B-098, B-105) – és ami a helyükre kerül */
const KW_FIX: Record<string, { drop: string[]; add: string[] }> = {
  gutta: { drop: ['csucs*', 'csuccsal'], add: ['guttacsucs*', 'gyokertomo csucs*'] },
  polir: { drop: ['paszt*'], add: ['polir paszt*', 'polirozo paszt*'] },
  bond: { drop: ['ragaszt*'], add: [] },
  komp: { drop: [], add: ['gradia*'] },
}
export function ensureV220(db: DB): DB {
  if (db.v220) return db
  for (const [id, f] of Object.entries(KW_FIX)) {
    const it = db.items.find(i => i.id === id); if (!it) continue
    it.kw = [...(it.kw || []).filter(k => !f.drop.includes(k)), ...f.add.filter(k => !(it.kw || []).includes(k))]
  }
  // B-094: az „alábélelés” önmagában nem fogsor-tétel
  const ki08 = db.types.find(t => t.code === 'KI08')
  if (ki08) ki08.kw = [...ki08.kw.filter(k => k !== 'alabeleles*'), ...(ki08.kw.includes('protezis alabelel*') ? [] : ['protezis alabelel*'])]
  // B-104: a híd két választható változata (fémkerámia / cirkónium); a cirkónium tételt az ensureV211 pótolja
  const hid = db.types.find(t => t.id === 'hid')
  if (hid && !hid.variantLabel) hid.variantLabel = 'fémkerámia'
  // a kikapcsolt „Koronák és hidak” csoport az új tételre is érvényes
  const hc = db.types.find(t => t.id === 'hid_2')
  if (hid?.off && hc) hc.off = true
  db.v220 = true
  return db
}
