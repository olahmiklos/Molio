// Tizedes és tört mennyiségek (spec v2.3, 4. pont: SZ-106…109): „három egész hat”, „három vessző hat”, „másfél”, „két és fél”, „fél”.
// A tokenizáló a pontot és a vesszőt mondathatárnak veszi, ezért a tizedes szám betűkódolt tokenként utazik (qx<egész>y<tört>, a=0 … j=9); a parser numVal() visszafejti.
const W: Record<string, number> = { nulla: 0, egy: 1, egyet: 1, ket: 2, ketto: 2, kettot: 2, harom: 3, harmat: 3, negy: 4, negyet: 4, ot: 5, otot: 5, hat: 6, hatot: 6, het: 7, hetet: 7, nyolc: 8, nyolcat: 8, kilenc: 9, kilencet: 9, tiz: 10 }
const L = 'abcdefghij'
const enc = (n: number) => String(n).split('').map(d => L[Number(d)]).join('')
const dec = (s: string) => Number(s.split('').map(c => (c === 'f' ? 5 : L.indexOf(c))).join(''))
export const DEC_RE = /^qx([a-j]+)y([a-jf]+)$/
export function decodeDecimal(tok: string): number | null { const m = DEC_RE.exec(tok); return m ? dec(m[1]!) + dec(m[2]!) / Math.pow(10, m[2]!.length) : null }
/** két FDI-fogszám („36,37”: szóköz nélküli felsorolás) – nem tizedes */
const isTooth = (s: string) => /^[1-8][1-8]$/.test(s)
const isToothPair = (a: string, b: string) => isTooth(a) && isTooth(b)
const val = (w: string) => (/^\d+$/.test(w) ? Number(w) : W[w])
const NUMS = '\\d+|' + Object.keys(W).sort((a, b) => b.length - a.length).join('|')
/** a szöveg (ékezet nélküli, kisbetűs) tizedes / tört mennyiségeinek egységesítése */
export function fuseNumbers(t: string): string {
  // B-018: számjeggyel írt tizedes („3,6”, „3.6”, „3,6ml”); nem: felsorolás szóközzel („36, 37”), két fogszám („36,37”),
  // dátum- és időszerű alak („2026.11.26.”, „11.5.”, „10.30”), ponttal írt ragos alak („3.6-án”); a vesszős ragos alak rag nélkül marad („3,6-ot”)
  t = t.replace(/(?<![\d.,])(\d{1,3}),(\d{1,2})(?:-[a-z]+)?(?!\d|[.,]\d)/g, (m, a: string, b: string) => (isToothPair(a, b) ? m : ` qx${enc(Number(a))}y${b.split('').map(d => L[Number(d)]).join('')} `))
  t = t.replace(/(?<![\d.,])(\d{1,3})\.(\d)(?![\d.,-])/g, (m, a: string, b: string) => (isToothPair(a, b) ? m : ` qx${enc(Number(a))}y${L[Number(b)]} `))
  t = t.replace(new RegExp(`(?<![a-z0-9])(${NUMS})\\s+(?:egesz|vesszo)\\s+(${NUMS})(?:\\s+tized)?(?![a-z0-9])`, 'g'), (m, a: string, b: string) => {
    const x = val(a), y = val(b); return x === undefined || y === undefined ? m : ` qx${enc(x)}y${enc(y)} `
  })
  t = t.replace(new RegExp(`(?<![a-z0-9])(${NUMS})\\s+es\\s+fel(?![a-z0-9])`, 'g'), (m, a: string) => { const x = val(a); return x === undefined ? m : ` qx${enc(x)}yf ` })
  t = t.replace(/(?<![a-z0-9])masfel(?![a-z0-9])/g, ' qxbyf ')
  t = t.replace(/(?<![a-z0-9])fel(?![a-z0-9])(?!\s+ev)/g, ' qxayf ')
  return t
}

/* ---------- v2.7 2. pont (B-027): szám → kimondott alak (ékezet nélkül) ---------- */
const UNIT_W = ['nulla', 'egy', 'ketto', 'harom', 'negy', 'ot', 'hat', 'het', 'nyolc', 'kilenc']
const TENS_W = ['', 'tiz', 'husz', 'harminc', 'negyven', 'otven', 'hatvan', 'hetven', 'nyolcvan', 'kilencven']
const TENS_P = ['', 'tizen', 'huszon', 'harminc', 'negyven', 'otven', 'hatvan', 'hetven', 'nyolcvan', 'kilencven']
/** egész szám (0–99) kimondott alakja ékezet nélkül: 36 → „harminchat”, 12 → „tizenketto”; tizedes: 3.6 → „harom egesz hat”; nagyobb szám: számjegyek */
export function numberWord(x: number | string): string {
  const s = String(x)
  const dec = /^(\d+)\.(\d+)$/.exec(s)
  if (dec) return `${numberWord(dec[1]!)} egesz ${numberWord(dec[2]!)}`
  const n = Number(s)
  if (!Number.isInteger(n) || n < 0 || n > 99) return s
  if (n < 10) return UNIT_W.at(n)!
  const t = Math.floor(n / 10), u = n % 10
  return u === 0 ? TENS_W.at(t)! : TENS_P.at(t)! + UNIT_W.at(u)!
}
/** az FDI-fogszámok (maradó és tejfog) */
export const FDI_TEETH: number[] = [1, 2, 3, 4].flatMap(q => [1, 2, 3, 4, 5, 6, 7, 8].map(p => q * 10 + p)).concat([5, 6, 7, 8].flatMap(q => [1, 2, 3, 4, 5].map(p => q * 10 + p)))
