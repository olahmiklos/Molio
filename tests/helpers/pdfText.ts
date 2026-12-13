// Teszt-segéd (B-086): a vektoros PDF szövegének kiolvasása – objektumok, Flate-folyamok, oldalankénti betű → ToUnicode leképezés,
// a Tj / TJ operátorok glifkódjai Unicode-szöveggé. Csak a pdf-lib által írt (objektumfolyam nélküli) PDF-ekhez.
import { unzlibSync } from 'fflate'

export interface PdfObj { n: number; dict: string; data?: Uint8Array }
const latin1 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s }

export function pdfObjects(bytes: Uint8Array): PdfObj[] {
  const s = latin1(bytes), out: PdfObj[] = []
  const re = /(\d+) 0 obj\s*/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length, end = s.indexOf('endobj', start)
    const body = s.slice(start, end)
    const si = body.search(/stream\r?\n/)
    if (si < 0) { out.push({ n: Number(m[1]), dict: body }); re.lastIndex = end; continue }
    const dict = body.slice(0, si)
    const len = Number(/\/Length (\d+)/.exec(dict)?.[1] ?? 0)
    const off = start + si + (body[si + 6] === '\r' ? 8 : 7)
    let data = bytes.subarray(off, off + len)
    if (/\/FlateDecode/.test(dict)) data = unzlibSync(data)
    out.push({ n: Number(m[1]), dict, data })
    re.lastIndex = end
  }
  return out
}
function cmapOf(src: string): Map<number, string> {
  const map = new Map<number, string>()
  const u = (h: string) => String.fromCodePoint(...(h.match(/.{4}/g) || []).map(x => parseInt(x, 16)))
  for (const b of src.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) for (const p of b[1]!.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) map.set(parseInt(p[1]!, 16), u(p[2]!))
  for (const b of src.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) for (const p of b[1]!.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*(<[0-9A-Fa-f]+>|\[[^\]]*\])/g)) {
    const a = parseInt(p[1]!, 16), z = parseInt(p[2]!, 16)
    if (p[3]!.startsWith('[')) [...p[3]!.matchAll(/<([0-9A-Fa-f]+)>/g)].forEach((x, i) => map.set(a + i, u(x[1]!)))
    else { const base = parseInt(p[3]!.slice(1, -1), 16); for (let g = a; g <= z; g++) map.set(g, String.fromCodePoint(base + g - a)) }
  }
  return map
}
/** oldalanként a szövegdarabok (Tj / TJ) sorrendben; a ToUnicode-leképezések és a nyers tartalomfolyamok is (az operátor-ellenőrzéshez) */
export interface PdfRun { t: string; size: number; rgb: [number, number, number] }
export function pdfText(bytes: Uint8Array): { pages: string[][]; runs: PdfRun[][]; contents: string[]; cmaps: Map<number, string>[]; objs: PdfObj[] } {
  const objs = pdfObjects(bytes), byN = new Map(objs.map(o => [o.n, o]))
  const ref = (d: string, k: string) => Number(new RegExp(`/${k}\\s+(\\d+) 0 R`).exec(d)?.[1] ?? NaN)
  const cmaps: Map<number, string>[] = []
  const fontMap = (n: number) => { const f = byN.get(n); const tu = f ? byN.get(ref(f.dict, 'ToUnicode')) : undefined; const c = tu?.data ? cmapOf(latin1(tu.data)) : new Map<number, string>(); cmaps.push(c); return c }
  const pages: string[][] = [], contents: string[] = [], runs: PdfRun[][] = []
  for (const pg of objs.filter(o => /\/Type\s*\/Page(?!s)/.test(o.dict))) {
    // a betű-erőforrások: közvetlenül a lapon, vagy hivatkozott Resources-objektumban
    const resD = /\/Resources\s+(\d+) 0 R/.test(pg.dict) ? byN.get(ref(pg.dict, 'Resources'))!.dict : pg.dict
    const fontD = /\/Font\s*<<([\s\S]*?)>>/.exec(resD)?.[1] ?? ''
    const fonts = new Map([...fontD.matchAll(/\/([^\s/<>[\]()]+)\s+(\d+) 0 R/g)].map(m => [m[1]!, fontMap(Number(m[2]))]))
    const cRefs = /\/Contents\s*\[([^\]]*)\]/.exec(pg.dict)?.[1] ?? /\/Contents\s+(\d+ 0 R)/.exec(pg.dict)?.[1] ?? ''
    const cs = [...cRefs.matchAll(/(\d+) 0 R/g)].map(m => latin1(byN.get(Number(m[1]))?.data ?? new Uint8Array())).join('\n')
    contents.push(cs)
    const out: string[] = [], rr: PdfRun[] = []
    let cur = new Map<number, string>(), size = 0, rgb: [number, number, number] = [0, 0, 0]
    const dec = (h: string) => (h.match(/.{4}/g) || []).map(x => cur.get(parseInt(x, 16)) ?? '�').join('')
    const add = (t: string) => { out.push(t); rr.push({ t, size, rgb }) }
    for (const m of cs.matchAll(/\/([^\s/]+)\s+([\d.]+)\s+Tf|<([0-9A-Fa-f]*)>\s*Tj|\[((?:\s*(?:<[0-9A-Fa-f]*>|-?[\d.]+))*)\s*\]\s*TJ|([\d.]+) ([\d.]+) ([\d.]+) rg/g)) {
      if (m[1]) { cur = fonts.get(m[1]) ?? new Map(); size = Number(m[2]) }
      else if (m[3] !== undefined) add(dec(m[3]))
      else if (m[4] !== undefined) add([...m[4].matchAll(/<([0-9A-Fa-f]*)>/g)].map(x => dec(x[1]!)).join(''))
      else if (m[5] !== undefined) rgb = [Number(m[5]), Number(m[6]), Number(m[7])]
    }
    pages.push(out); runs.push(rr)
  }
  return { pages, runs, contents, cmaps, objs }
}
