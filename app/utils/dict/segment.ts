// Demó v2.25 – gyűjtő v2.25 5. pont 1., 3. alpont (B-139, B-141, B-143, B-145): írásjel-függetlenség. A felismerő a beszédszüneteknél hol pontot, hol vesszőt,
// hol semmit nem ír – a tagolás ezért a tartalomból készül: ahol új fog + művelet, következő alkalom vagy külön anyag kezdődik, ott mondatrész-határ van;
// a fog nélküli, rövid szakmai töredék („Biokerámia sealer.”, „Fedésnek varrat.”) az előtte lévő mondathoz tartozik. Tiszta, szabályalapú függvények.
// A bemenet a normalizált (kisbetűs, ékezet nélküli) szöveg.
import { cardinalTooth, findRanges, findTeeth, kwMatchAt, numVal, ordinalOf } from '../parser'
import { matNameAt } from '../v224'
import { STOP, type Vocab } from './vocab'

const FUT_HEAD = /^(?:kovetkezo|jovo|jovoheten|jovohonapban|legkozelebb)$/
/** a mondatrész elején álló, a következő fogszámhoz tartozó szavak */
const LEADW = new Set('a az es ma most majd meg valamint illetve pedig utana ezutan aztan tovabba ugyanakkor kozben plusz fog fogon foga fogra'.split(' '))
const NUM_UNIT = /^(?:ampull|karpul|darab|db|adag|ml|millilit|kapszul|csepp|par$|fel$|es$)/
/** rögzítő / fedő művelet: utána az anyag neve ugyanahhoz a mondatrészhez tartozik („ragasztás Fuji Plusszal”) */
const GLUE_OP = /^(?:be|fel|le)?(?:ragaszt|rogzit|cementez|zar(?:as|om|tam|va)|fed(?:es|tem|ve)|lezar|lefed|alabelel|belel|feltolt)/
/** az anyagot jelentő, a törzsadatban nem szereplő szavak: utótag, illetve „… zárás / fedés / csík” */
export const NEW_NOUN = /^(?:sealer|siler|liner|biomaterial)/
/** összetett anyagnév utótagja különírva is („teflon zárás”) */
export const COMP_TAIL = /^(?:le|be|el)?(?:zaras|fedes|csik|szalag|folia|(?:ala)?beleles)/
const VERBISH = /(?:tt|tt(?:ak|ek|uk|uk|unk)|t(?:am|em|om|unk|uk)|j[ua]k|ni|va|ve|odott|edett|zott|zik|nak|nek)$/
const CHAT = /^(?:szia|hello|helo|viszl|koszon|elnez|bocsan|gyere|varj|csokol|jonap|rendben|telefon|kave|ebed|persze|figyelj|nezd|hogyne|tessek|hobby|wifi|idojaras|idopont|penz|nelkul|piller|potolt|hidtag|cser|helyett|miatt|keszult|tortent|kimarad|elmarad)/

interface Tok { w: string; at: number; end: number }
function scan(t: string): Tok[] {
  const out: Tok[] = []
  for (const m of t.matchAll(/qx[a-z0-9]+|\d+|[a-z]+|[.!?;,:\n]+/g)) out.push({ w: /^[.!?;,:\n]/.test(m[0]) ? '|' : m[0], at: m.index!, end: m.index! + m[0].length })
  return out
}
const best = (ws: string[], i: number, kws: string[]) => { let n = 0; for (const k of kws) { const s = kwMatchAt(ws, i, k); if (s > n) n = s } return n }
/** a kulcsszó szóelemei is „műveletek” a tagoláshoz, amelyeket a lánc később alakít tétellé */
const OP_EXTRA = /^(?:atad|rogzit|felragaszt|beragaszt|varr|szutur|sutur|csiszol|preparal|elokeszit|hid$|hidat$|huzva|kihuz|tomve|betomve)/
export const opAt = (ws: string[], i: number, v: Vocab) => best(ws, i, v.ops || []) || (OP_EXTRA.test(ws[i] || '') ? 1 : 0)
export const matAt = (ws: string[], i: number, v: Vocab) => best(ws, i, v.mats || [])
const unkNoun = (w: string, v: Vocab) => w.length >= 4 && !/\d/.test(w) && !v.isKnown(w) && !STOP.has(w) && !ordinalOf(w) && !VERBISH.test(w) && !CHAT.test(w)
/** a jövőre utaló fordulat hossza az i. szótól („következő ülésben”, „két hét múlva”, „jövő héten”), különben 0 */
export function futAt(ws: string[], i: number): number {
  if (FUT_HEAD.test(ws[i] || '')) return /^(?:alkal|ules|het|honap|ev|kezeles|vizit|idopont)/.test(ws[i + 1] || '') ? 2 : /^(?:jovoh|legk)/.test(ws[i]!) ? 1 : 0
  if (numVal(ws[i]) !== null || ws[i] === 'fel') { if (/^(?:het|nap|honap|ev)$/.test(ws[i + 1] || '') && ws[i + 2] === 'mulva') return 3 }
  return 0
}

/** mondatrész-határok a tartalom szerint (vesszőként); ahol már van írásjel, nem változtat.
 * `names`: csak ezek az ismeretlen szavak kezdenek új (anyag-) mondatrészt – a félrehallott szó („korona eltávolí?tása”) a saját szószerkezetében marad */
export function addBounds(t: string, v: Vocab, names?: Set<string>): string {
  const tk = scan(t), ws = tk.map(x => x.w)
  if (ws.length < 3) return t
  const ms = findTeeth(ws, {}), rg = findRanges(ws, ms), inTooth = new Set<number>()
  ms.forEach(m => { for (let k = m.start; k <= m.end; k++) inTooth.add(k) })
  rg.forEach(r => { for (let k = r.start; k <= r.end; k++) inTooth.add(k) })
  const op = ws.map((_, i) => (inTooth.has(i) ? 0 : opAt(ws, i, v))), cut = new Set<number>() // a határ ez elé a szó elé kerül
  const back = (i: number, lo: number) => { while (i - 1 > lo && LEADW.has(ws[i - 1]!)) i--; for (const n of [3, 2, 1]) if (i - n > lo && futAt(ws, i - n) === n) { i -= n; while (i - 1 > lo && LEADW.has(ws[i - 1]!)) i--; break } return i }
  for (let a = 0; a < ws.length;) {
    let b = a; while (b < ws.length && ws[b] !== '|') b++
    const has = (x: number, y: number) => { for (let k = x; k < y; k++) if (op[k]) return true; return false }
    const m = ms.filter(x => x.start >= a && x.start < b)
    const lastOpBefore = m[0] ? has(a, m[0].start) : false, opAfterLast = m.length ? has(m[m.length - 1]!.end + 1, b) : false
    for (let k = 1; k < m.length; k++) {
      const p = m[k - 1]!, c = m[k]!
      if (rg.some(r => r.start <= p.start && r.end >= c.end) || !has(p.end + 1, c.start)) continue
      const after = has(c.end + 1, m[k + 1]?.start ?? b)
      if (after && !(lastOpBefore && !opAfterLast)) cut.add(back(c.start, a))
      else if (lastOpBefore && !opAfterLast) cut.add(p.end + 1) // „tömés 36-os foghúzás 37-es”
    }
    for (let i = a + 1; i < b; i++) {
      // a következő alkalom külön mondatrész, ha előtte is, utána is van művelet
      const f = futAt(ws, i); if (f && has(a, i) && (has(i + f, b) || m.some(x => x.start >= i + f && ws.slice(x.end + 1, b).some(w => w.length >= 4 && !LEADW.has(w) && !STOP.has(w))))) { let s = i; while (s - 1 > a && LEADW.has(ws[s - 1]!)) s--; cut.add(s) }
    }
    for (let i = a; i < b - 1; i++) {
      if (inTooth.has(i)) continue
      const sp = op[i] || 0, mt = matAt(ws, i, v), e = i + Math.max(sp, mt, 0)
      if (!(sp || mt) || e >= b || inTooth.has(e) || cut.has(e)) continue
      const x = ws[e]!
      if (sp && sp >= mt && GLUE_OP.test(ws[e - 1]!)) continue
      const isNew = !!matNameAt(ws.slice(e, e + 3), 0) || ((!names || names.has(x)) && (unkNoun(x, v) || (ws[e + 1] && NEW_NOUN.test(ws[e + 1]!))) && !opAt(ws, e, v) && !matAt(ws, e, v))
      if (isNew) { cut.add(e); continue }
      // művelet után külön mondott anyag („foghúzás két ampulla lidokain”, „gyökérkezelés bond”)
      if (sp >= mt && sp > 0) {
        let j = e; while (j < b && (numVal(ws[j]) !== null || NUM_UNIT.test(ws[j]!)) && !matAt(ws, j, v)) j++
        if (j < b && matAt(ws, j, v) && !opAt(ws, j, v) && j - e <= 3) cut.add(e)
      }
    }
    a = b + 1
  }
  if (!cut.size) return t
  let out = '', from = 0
  ;[...cut].filter(i => i > 0 && i < ws.length && ws[i - 1] !== '|' && ws[i] !== '|').sort((x, y) => x - y).forEach(i => { out += t.slice(from, tk[i - 1]!.end) + ','; from = tk[i - 1]!.end })
  return out + t.slice(from)
}

/** a mondat szakmai tartalma: művelet, ismert anyag, vagy anyagnak hangzó név */
export function clinicalWords(n: string, v: Vocab): boolean {
  const ws = scan(n).map(x => x.w).filter(w => w !== '|')
  return ws.some((w, i) => opAt(ws, i, v) > 0 || matAt(ws, i, v) > 0 || NEW_NOUN.test(w) || !!matNameAt(ws.slice(i, i + 3), 0) || (GLUE_OP.test(w) && i + 1 < ws.length && (unkNoun(ws[i + 1]!, v) || (/^[a-z]{3,4}$/.test(ws[i + 1]!) && i + 2 < ws.length && unkNoun(ws[i + 2]!, v)))) || (i > 0 && COMP_TAIL.test(w) && w.length >= 5 && unkNoun(ws[i - 1]!, v)))
}
/** rövid, csupa ismeretlen főnév („Guidor.”) – önmagában is anyagnév lehet */
export function bareName(n: string, v: Vocab): boolean {
  const ws = scan(n).map(x => x.w).filter(w => w !== '|')
  return ws.length > 0 && ws.length <= 3 && ws.every(w => unkNoun(w, v) || NEW_NOUN.test(w)) && ws.some(w => w.length >= 5)
}
const SOFT_STOP = /(?<![a-z])(?:(?:nem|megsem|megis|inkabb|vagyis|azaz|hanem|ep|epek|ma|most|paro)(?![a-z])|(?:helyes|helyett|tobbi|maradek|hianyz|szuvas|statusz|tomott|retin))/
const WISE_REMOVAL = /(?<![a-z])(?:bolcsesseg|nyolcas)/
/** a fog nélküli szakmai töredék előtti pont vessző lesz: ugyanaz az eredmény ponttal és vesszővel; `free`: a szabad közlés (panasz, tanács, lefolyás) külön mondat marad */
export function softenStops(t: string, v: Vocab, free: (s: string) => boolean): string {
  const p = t.split(/([.;]+(?!\d)\s*)/)
  if (p.length < 3) return t
  const info = (s: string) => { const ws = scan(s).map(x => x.w); return { ws: ws.filter(w => w !== '|'), tooth: findTeeth(ws, {}).length > 0 || ws.some(w => !!cardinalTooth(w)), clin: clinicalWords(s, v) } }
  for (let i = 2; i < p.length; i += 2) {
    const s = p[i]!, prev = p[i - 2]!
    if (!s.trim() || !prev.trim() || SOFT_STOP.test(s.trim()) || free(s) || free(prev)) continue
    const a = info(prev), b = info(s)
    // B-164: a fogszám nélkül mondott bölcsességfog-eltávolítás külön mondat marad – nem az előző mondat fogáé
    if (!b.tooth && WISE_REMOVAL.test(s)) continue
    if (b.tooth || b.ws.length > 8 || !a.clin || !(b.clin || bareName(s, v))) continue
    // a puszta művelet („Gyökérkezelés.”) külön mondatként is az előző fogé – a pont marad
    if (b.ws.every((w, k) => opAt(b.ws, k, v) > 0 && !GLUE_OP.test(w))) continue
    // a következő alkalomra mondott mondat után a mennyiséggel mondott anyag és az új művelet mai marad
    const back = p.slice(0, i - 1).join('').split(/[.;]/).pop() || '', fw = scan(back).map(x => x.w)
    if (fw.some((_, k) => futAt(fw, k)) && (b.ws.some(w => numVal(w) !== null) || b.ws.some((_, k) => opAt(b.ws, k, v) && !GLUE_OP.test(b.ws[k]!)))) continue
    p[i - 1] = ', '
  }
  return p.join('')
}
