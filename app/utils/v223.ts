// Demó v2.23 – B-119–B-127: javítócsomag. A fogszín csak értelmes tételhez, az ideiglenes híd, a meglévő varrat, az anyagnév a korona rögzítése előtt,
// a híd előkészített pillérei, az AI ki nem mondott műveletei és hibás szerkezetű válasza. Tiszta, szabályalapú függvények – a kliens és a Worker ugyanazt futtatja.
import { norm } from './dates'
import { kwMatchAt, tokenize } from './parser'
import { toothRange } from './teeth'
import type { TreatmentType } from './types'
import { CATALOG_ROWS } from './catalog219'
import { lev } from './dict/similar'
import { rewriteV224 } from './v224'

/* =====================================================================
 * B-119: fogszínt csak tömés, korona, híd, héj, betét és pótlás kap
 * ===================================================================== */
const SHADE_OK = /tomes|koron(?!ahossz)|(?<![a-z])hid(?![a-z])|(?<![a-z])hej|veneer|inlay|onlay|betet|potlas|felepit|lenyomat|fogsor|bracket/
const SHADE_NO = /gyokertom|gyogyszer|eltavolit|huzas/
/** a kezelésnek van-e fogszíne (a foghúzásnak, gyökérkezelésnek … nincs) */
export function takesShade(typeId: string, types: Pick<TreatmentType, 'id' | 'name'>[]): boolean {
  const n = norm(types.find(t => t.id === typeId)?.name || typeId)
  return SHADE_OK.test(n) && !SHADE_NO.test(n)
}

/* =====================================================================
 * B-121, B-123: szöveg-oldali átírások mondatonként (a rewriteV222 elején)
 * ===================================================================== */
/** az ideiglenes híd jelölő-tokenje: a tagok (a pótolt fog is) egy-egy ideiglenes koronát kapnak */
export const TEMP_BRIDGE_TOK = 'tagonkentq'
const TEMP_HID = '(?<![a-z])ideiglenes\\s+(?:(?:muanyag|akrilat|pmma|rendeloi)\\s+)?hid(?:at|ra|nak|hoz|ja|jat|jara|dal|potlas[a-z]*)?(?![a-z])'
const TEMP_HID_OFF = new RegExp(`${TEMP_HID}\\s+(?:eltavolit|levet|leved|levesz|leszed|leszered)[a-z]*`, 'g')
const TEMP_HID_ON = new RegExp(`${TEMP_HID}(?:\\s+(?:(?:fel|be|vissza)?(?:helyez|rogzit|ragaszt|cementez)|atad)[a-z]*)?`, 'g')
const MAT = '(?:(?:vegleges|kesz|uj|cirkon[a-z]*|fem[\\s-]*keramia|preselt|pres[\\s-]*keramia|keramia|oxid|e[\\s.-]?max)[\\s-]+)+'
/** a hosszú távú (laborban készült) ideiglenes korona típusa */
export const longTempCrown = (types: TreatmentType[]) => types.find(t => t.code === 'KO08' && !t.off)?.id
const KORONA = 'koron(?:a|at|aja|ajat|ak|akat)'
const FIX = '(?:(?:be|fel|meg)?(?:rogzit|cementez|ragaszt))[a-z]*'
const FIX_AFTER = new RegExp(`(?<![a-z])(?<!ideiglenes\\s)${MAT}${KORONA}\\s+(?:vegleges\\s+)?${FIX}`, 'g')
const FIX_BEFORE = new RegExp(`(?<![a-z])${FIX}\\s+(?:(?:az?|meg)\\s+)?${MAT}${KORONA}(?![a-z])`, 'g')
/** v2.22 szerint az átadás is korona-rögzítés – itt a többi anyagnévvel */
const HAND_AFTER = new RegExp(`(?<![a-z])(?<!ideiglenes\\s)${MAT}(?=${KORONA}\\s+(?:vegleges\\s+)?atad)`, 'g')
/* ---------- B-120: „15-ös tömés következő ülésben 16-os tömés” (vessző nélkül) – a mai és a következő művelet külön mondatrész ---------- */
const NTH = '\\d{2}[\\s-]*(?:os|es|as)'
const NEXT = '(?:kovetkezo\\s+alkalommal|[a-z0-9]+\\s+(?:het|nap|honap)\\s+mulva|jovo\\s*(?:heten|honapban))'
const SPLIT_NEXT = new RegExp(`(${NTH}\\s+(?:[a-z]+\\s+)?(?:tomes|foghuzas|huzas|extrakcio|gyokerkezeles|gyokertomes|korona|preparalas|csiszolas|hid|inlay|onlay))\\s+((?:(?:es|majd|az?)\\s+)*${NEXT}\\s+(?:az?\\s+)?${NTH})`, 'g')
const LEAD = new RegExp(`^(?:(?:es|majd|az?)\\s+)*${NEXT}(?:\\s+az?)?$`)
/** a felsorolás elé mondott időhatározó („következő ülésben a 16-os, 17-es …”) tokenjeinek száma */
export function futureLead(toks: string[], from: number, tooth: number): number {
  return tooth > from && LEAD.test(toks.slice(from, tooth).join(' ')) ? tooth - from : 0
}
export function rewriteV223(s0: string): string {
  let s = rewriteV224(s0)
  if (/ideiglenes/.test(s)) s = s.replace(TEMP_HID_OFF, 'korona eltavolitasa').replace(TEMP_HID_ON, `ideiglenes korona ${TEMP_BRIDGE_TOK}`)
  if (/mulva|kovetkezo alkalom|jovo/.test(s)) s = s.replace(/(?<![a-z])(?:be|meg)?tom(?:juk|om|ni)(?![a-z])/g, 'tomes').replace(SPLIT_NEXT, '$1, $2')
  if (/koron/.test(s)) s = s.replace(FIX_AFTER, 'korona rogzites').replace(FIX_BEFORE, 'korona rogzites').replace(HAND_AFTER, '')
  return s
}

/* =====================================================================
 * B-124: a fogszám nélkül mondott híd pillérei az előtte előkészített fogak
 * ===================================================================== */
export const PREP_TOK = /^(?:be|le|meg)?(?:preparal|csiszol|elokeszit)/
/** két pillér között legfeljebb ennyi fog hiányozhat (pl. 13–23) */
const MAX_GAP = 4
/** az előkészített fogak közül (a hídhoz legközelebbitől visszafelé) az egy hídhoz tartozók: azonos állcsont, nem távoli; kettőnél kevesebb pillérnél null */
export function bridgeAbutments(preppedBack: number[]): number[] | null {
  const out: number[] = []
  for (const n of preppedBack) {
    if (out.includes(n)) continue
    if (!out.length || out.some(m => { const r = toothRange(m, n); return !!r && r.length <= MAX_GAP + 2 })) out.push(n)
  }
  return out.length > 1 ? out.reverse() : null
}

/* =====================================================================
 * B-125: az AI csak olyan műveletet adhat, amelynek a szövegben van nyoma
 * ===================================================================== */
type OpType = Pick<TreatmentType, 'id' | 'name'> & { code?: string; kw?: string[] }
const ROOT = 'gyokerkezel|gyokercsatorn|csatorna|(?<![a-z])endo|trepan|gyokertom|guttaperch|pulp|idegolo|devital|extirp|munkahossz|reszel|kitagitva'
const PULL = '(?<![a-z])(?:ki)?(?:huzas|huzt|huzz|huzva|huzni|huzom|huzott)|foghuz|extrak|extrah|kivet|kivesz|kiszed|luxal|(?:fog(?!ko)|gyok|bolcsesseg)[a-z]*(?:\\s+\\S+)?\\s+eltavolit|eltavolit[a-z]*\\s+(?:az?\\s+)?(?:\\S+\\s+){0,3}(?:fog(?!ko)|gyok)'
const ENDO_TEMP = 'kalcium|gyogyszer|betet|ledermix|ideiglenes gyoker'
/** díjlista-kód → a művelet köznyelvi / szakmai nyoma a (tokenizált) szövegben; a díjlista kulcsszavai mellett */
const OP_SAID: [string[], RegExp][] = [
  [['VD01', 'VD02', 'VD03'], /kontroll|vizsgal|felmer|szures|ellenor|konzult|megbeszel|tanacs/],
  [['VD08'], /rontgen|(?<![a-z])rtg|periapik|intraoral|felvetel/], [['VD09', 'VD10'], /panoram|(?<![a-z])opg|ortopant/], [['VD11'], /cbct|(?<![a-z])ct(?![a-z])|3 ?d/], [['VD12'], /szken|digitalis lenyomat/],
  [['SZ01', 'SZ02', 'PA07'], /fogk[oe]|depur|ultrahang|homokfuv|airflow|szajhigien|scal/], [['SZ04'], /fluor/], [['SZ05'], /barazda|szilan|fis+zur|fissur/],
  [['FE01', 'FE02', 'FE03'], /feherit|bleach/], [['FE04'], /(?<![a-z])hej|veneer/], [['FE05'], /inlay|onlay|overlay|betet/],
  [['TO01', 'TO02'], /(?<!gyoker\s?)tom(?:es|t|o(?!r)|ve|ni|u|j)|plomb|kompozit|gradia|amalgam|uvegion|glasion/], [['TO03'], /ideiglenes|atmeneti|provizor|lezar/], [['TO04'], /belel|kalcium/], [['TO05'], /uvegszal/], [['TO06'], /demark|felepit/],
  [['GY01', 'GY02'], new RegExp(ROOT)], [['GY03'], /gyokertom|guttaperch|(?<![a-z])gutta|csatorna ?tom|gyoker tom/], [['GY04'], new RegExp(ENDO_TEMP)], [['GY05'], /(?<![a-z])csap/], [['GY06'], /reviz|ujrakezel|gyokertom.*(?:eltav|kiszed|kivet)/],
  [['KO01'], /koron|(?<![a-z])hid(?!eg|r(?!a)|eli)|csiszol|preparal|elokesz|csonk/], [['KO02', 'KO03', 'KO04'], /koron|cirkon|femkeram|fem keram|presel|preskeram|emax/], [['KO05'], /rogzit|cement|ragaszt|atad|felhelyez/], [['KO06'], /koron.*(?:eltav|lev|lesz)|(?:eltav|lev|lesz).*koron/],
  [['KO07', 'KO08'], /ideiglenes|atmeneti|provizor/], [['KO09'], /csonk|felepit/], [['KO10'], /(?<![a-z])hid(?!eg|r(?!a)|eli)/], [['KO11'], /lenyomat|szken|alginat/],
  [['SS01', 'SS03', 'SS04', 'SS02'], new RegExp(PULL)], [['SS05'], new RegExp(`${PULL}|bolcsesseg|retin`)], [['SS06'], /rezek|reszek|gyokercsucs|apikoekt|apicoekt/], [['SS07'], /arcureg|oroantr/], [['SS08'], /ciszt|cyst/], [['SS09'], /inciz|talyog|(?<![a-z])bemetsz|megnyit/],
  [['SS10'], /(?<![a-z])(?:be|meg|ossze|seb)?varr|sebzar|szutur|sutur|oltes|(?:ossze|be)oltott/], [['SS11'], /varratszed|szalszed|(?:varrat|szal|fonal).*(?:szed|eltav|kivet)|(?:szed|eltav|kivet).*(?:varrat|szal|fonal)/],
  [['PA01'], /paro|tasak|szonda/], [['PA02', 'PA03'], /kuret|kurett|lebeny|melytiszt/], [['PA05'], /sinez|sinbe/], [['PA08', 'PA09'], /periimpl|implant/],
  [['IM01', 'IM02'], /implant|beultet/], [['IM03'], /feltar|gyogyulasi|implant/], [['IM04'], /sin[uo]s|szinusz/], [['IM05', 'IM06'], /csontpotl|augment|csontfeltolt|granul|bio oss|sticky bone/],
  [['ER01'], /vezetes|mandibul|blokk/], [['ER02', 'ER03'], /szedac|altat|bodit/],
]
/** általános szó: önmagában nem nyom (a művelet nevéből a többi, jellemző szó számít) */
const GENERIC = /^(?:eltavolit|vizsgal|szovettan|kezel|fog(?:ak|nak|ankent|on)?$|mutet|beavatkoz|rogzit|keszit|keszulek|felvetel|technika|rendszer|standard|premium|teljes|reszleges|kiveheto|ideiglenes|vegleges|regi|elso|masodik|ules|alkalom|korul|beragaszt|javit|korrekci|zaras|megnyit|nyeres|anyag|darab|laborban|keszult|hosszu|implantatumra|implantatumon|erzestelenit|elott|rendelo|szakorvos|kontroll|celzott|digitalis|szajhigien|kezeles|terv$|mini|dokumentaci|otthoni|idegen)/
const strip = (k: string) => norm(k).replace(/\*/g, '').replace(/[^a-z0-9]+/g, ' ').trim()
/** elírt / félrehallott alak: a hosszú kulcsszó elejével 1 (9 betűtől 2) betű eltérés, azonos kezdőbetűvel */
const near = (tok: string, stem: string) => stem.length >= 6 && tok.length >= stem.length - 1 && tok[0] === stem[0] && [0, 1, -1].some(d => lev(tok.slice(0, stem.length + d), stem) <= (stem.length >= 9 ? 2 : 1))
/** a művelet nyoma a szövegben: kulcsszó (a típusé és a gyári díjlistáé), szinonima, a név jellemző szava – a tagadott szó nem */
export function opSaid(t: OpType, toks: string[]): boolean {
  const code = (t.code || '').split('_')[0]!, joined = toks.filter(x => x !== TEMP_BRIDGE_TOK).join(' ')
  const re = OP_SAID.find(([c]) => c.includes(code))?.[1]
  if (re?.test(joined)) return true
  const kws = [...(t.kw || []), ...(CATALOG_ROWS.find(r => r[0] === code)?.[7] || [])]
  if (kws.some(k => toks.some((_x, i) => kwMatchAt(toks, i, k) > 0))) return true
  const stems = kws.map(strip).filter(k => k && !k.includes(' ') && !GENERIC.test(k))
  // a szinonimalistán szereplő műveletnél a név szava nem kell (a „Híd (fémkerámia)” anyagneve nem a híd nyoma)
  const name = re ? [] : norm(t.name).split(/[^a-z0-9]+/).filter(w => w.length >= 5 && !GENERIC.test(w)).map(w => (w.length > 7 ? w.slice(0, -2) : w.slice(0, 5)))
  if (!re && !kws.length && !name.length) return true // nincs mi alapján dönteni (saját, rövid nevű művelet)
  return name.some(w => toks.some(x => x.startsWith(w))) || stems.some(w => toks.some(x => near(x, w)))
}
/**
 * a ki nem mondott művelet kiesik; `dropped`: a kiesett típusok (a B-107 szerint: miattuk a szabály tétele sem „hiányzó”).
 * ok: a szabályalapú értelmező által talált műveletek – ezek nyoma biztosan megvan; a tervezett művelet csak a tervre utaló szónál.
 */
export function screenAiOps<T extends { typeId: string }>(items: T[], texts: string[], types: OpType[], ok: string[] = [], planned: string[] = []): { items: T[]; dropped: string[] } {
  const toks = texts.flatMap(x => [...tokenize(x.replace(/\bnem\s+(?=felsz[ií]v)/gi, '')), '|']), dropped = new Set<string>(), good = new Set(ok)
  if (toks.some(x => /^(?:terv|elojegyz)/.test(x))) planned.forEach(id => good.add(id))
  const keep = items.filter(i => {
    const t = types.find(x => x.id === i.typeId)
    if (!t || good.has(i.typeId) || opSaid(t, toks)) return true
    dropped.add(i.typeId); return false
  })
  return { items: keep, dropped: [...dropped] }
}

/* =====================================================================
 * B-126: az AI-válasz szerkezete (Worker)
 * ===================================================================== */
export interface AiResult { items: Record<string, unknown>[]; materials: unknown[]; dropped?: string[] }
/** a modell nyers válasza → { items: [objektum…], materials: […] }; hibás szerkezetnél null (az üres, de szabályos lista nem hiba) */
export function parseAiResult(out: any): AiResult | null {
  const r = out?.response ?? out
  let p: any = r
  if (typeof r === 'string') { const m = r.match(/\{[\s\S]*\}/); if (!m) return null; try { p = JSON.parse(m[0]) } catch { return null } }
  if (!p || typeof p !== 'object' || !Array.isArray(p.items) || p.items.some((i: unknown) => !i || typeof i !== 'object' || Array.isArray(i))) return null
  return { ...p, materials: Array.isArray(p.materials) ? p.materials : [] }
}
