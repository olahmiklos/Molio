// v2.24 1. pont: rendelői hangfelvétel betöltése – darabolás beszédszünetnél, az átiratok összefűzése. Tiszta függvények (tesztelhetők).
import { norm } from '../dates'
import { estimateNeurons } from '../labCost'

/** legfeljebb 15 perc tölthető be; egy felismerési kérés legfeljebb 29,5 mp (a Worker kb. 30 mp-et fogad) */
export const FILE_MAX_S = 900
export const CHUNK_MAX_S = 29.5
/** a vágás helyét a darab utolsó ennyi másodpercében keressük */
const SEEK_S = 10
/** szünet nélküli beszédnél ennyi átfedéssel vág (a szó egyik darabból sem marad ki) */
export const OVERLAP_S = 2
const WIN_S = 0.02, MIN_PAUSE_S = 0.24

export const TOO_LONG_MSG = 'Legfeljebb 15 perces felvétel tölthető be – töltsd be részletekben.'
export const BAD_FILE_MSG = 'Ezt a fájlt a böngésző nem tudja megnyitni – MP3, M4A vagy WAV kell.'

export interface AudioChunk {
  /** mintaindexek: [from, to) */
  from: number; to: number
  /** az előző darabbal átfed (nem volt szünet) */
  overlap: boolean
}
/**
 * 30 mp-nél rövidebb darabok, lehetőleg a leghosszabb beszédszünet közepén vágva. A darabok hézag nélkül lefedik a felvételt;
 * ha a keresési szakaszban nincs szünet, a következő darab OVERLAP_S másodperccel korábban kezdődik.
 */
export function splitAudio(samples: Float32Array, rate: number, maxS = CHUNK_MAX_S): AudioChunk[] {
  const n = samples.length, max = Math.floor(maxS * rate)
  if (!n) return []
  if (n <= max) return [{ from: 0, to: n, overlap: false }]
  const win = Math.max(1, Math.round(WIN_S * rate)), rms: number[] = []
  for (let i = 0; i < n; i += win) { let s = 0; const e = Math.min(n, i + win); for (let k = i; k < e; k++) s += samples[k]! * samples[k]!; rms.push(Math.sqrt(s / (e - i))) }
  // csend: a beszédszinthez (a hangosabb 10% határa) és a zajszinthez (a halkabb 10%) képest
  const sorted = [...rms].sort((a, b) => a - b), at = (p: number) => sorted[Math.min(sorted.length - 1, Math.floor(p * sorted.length))]!
  const thr = Math.max(0.0015, Math.min(at(0.9) * 0.15, at(0.1) * 2.5))
  const out: AudioChunk[] = []
  let from = 0, overlap = false
  while (n - from > max) {
    const hi = Math.floor((from + max) / win), lo = Math.max(Math.ceil(from / win) + 1, Math.ceil((from + max - SEEK_S * rate) / win))
    let best: { a: number; b: number } | null = null
    for (let i = lo; i < hi; i++) {
      if (rms[i]! > thr) continue
      let j = i; while (j < hi && rms[j]! <= thr) j++
      // az azonosan hosszú szünetek közül a későbbi (kevesebb kérés)
      if ((j - i) * WIN_S >= MIN_PAUSE_S && (!best || j - i >= best.b - best.a)) best = { a: i, b: j }
      i = j
    }
    const cut = best ? Math.round((best.a + best.b) / 2) * win : from + max
    out.push({ from, to: cut, overlap })
    overlap = !best
    from = best ? cut : cut - Math.floor(OVERLAP_S * rate)
  }
  out.push({ from, to: n, overlap })
  return out
}

const key = (w: string) => norm(w).replace(/[^a-z0-9]/g, '')
/** az átfedő darabok közös szavai: az új szöveg elejéből ennyi szó marad ki, a régi végéből `dropA` (csonka szó) */
function commonWords(a: string[], b: string[]): { dropA: number; dropB: number } {
  const ka = a.map(key), kb = b.map(key), M = Math.min(12, ka.length, kb.length)
  for (let n = M; n >= 1; n--) for (const [ca, cb] of [[0, 0], [1, 0], [0, 1], [1, 1]] as const) {
    // ca: a régi utolsó szava csonka; cb: az új első szava csonka
    if (ka.length < n + ca || kb.length < n + cb) continue
    const ta = ka.slice(ka.length - ca - n, ka.length - ca), tb = kb.slice(cb, cb + n)
    if (!ta.every((w, i) => w && w === tb[i])) continue
    if (ca && !(kb[cb + n] ?? '').startsWith(ka[ka.length - 1]!)) continue
    if (cb && !(ka[ka.length - ca - n - 1] ?? '').endsWith(kb[0]!)) continue
    return { dropA: ca, dropB: cb + n }
  }
  // egyetlen kettévágott szó: „tam” + „tampon”
  if (ka.length && kb.length && ka[ka.length - 1]!.length >= 2 && kb[0]!.length > ka[ka.length - 1]!.length && kb[0]!.startsWith(ka[ka.length - 1]!)) return { dropA: 1, dropB: 0 }
  return { dropA: 0, dropB: 0 }
}
/** a darabok szövege sorrendben összefűzve; szót csak az átfedő határon hagy el (a szünetnél vágott darabok valódi ismétlése megmarad) */
export function joinTexts(parts: { text: string; overlap: boolean }[]): string {
  let out: string[] = []
  for (const p of parts) {
    const w = p.text.trim().split(/\s+/).filter(Boolean)
    if (!w.length) continue
    if (p.overlap && out.length) {
      const c = commonWords(out, w), rest = w.slice(c.dropB)
      if (c.dropA) out = out.slice(0, -1)
      // a határon a felismerő által kitett mondatvég nem valódi – ha folytatódik a mondat
      if (rest.length && out.length) out[out.length - 1] = out[out.length - 1]!.replace(/[.…]+$/, '')
      out.push(...rest)
    } else out.push(...w)
  }
  return out.join(' ')
}

/** az indítás előtti becslés: hossz, kérések száma, AI-keret (neuron) */
export function fileEstimate(chunks: AudioChunk[], rate: number): { requests: number; neurons: number } {
  return { requests: chunks.length, neurons: Math.round(estimateNeurons(chunks.reduce((s, c) => s + (c.to - c.from) / rate, 0))) }
}
/** több csatorna → mono */
export function mixMono(ch: Float32Array[]): Float32Array {
  if (ch.length === 1) return Float32Array.from(ch[0]!)
  const x = new Float32Array(ch[0]?.length || 0)
  ch.forEach(c => { for (let i = 0; i < x.length; i++) x[i]! += c[i]! / ch.length })
  return x
}
export const isAudioFile = (f: { name: string; type?: string }) => /\.(mp3|m4a|wav)$/i.test(f.name) || /^audio\/(mpeg|mp3|mp4|x-m4a|m4a|aac|wav|x-wav|wave|vnd\.wave)$/.test(f.type || '')

/**
 * a böngésző felismerője kaphat-e hangsávot (`start(audioTrack)`): asztali Chrome és Edge, 135-ös verziótól. A régebbi böngésző a paramétert
 * csendben figyelmen kívül hagyná, és a mikrofont hallgatná – ezért ismeretlen böngészőnél nem.
 */
export function trackRecognitionUA(ua: string, brands?: { brand: string; version: string }[], mobile = false): boolean {
  if (mobile || /Android|iPhone|iPad|Mobile|OPR\/|Vivaldi|SamsungBrowser|Electron/i.test(ua)) return false
  if (brands?.length) { const b = brands.find(x => /^(Google Chrome|Microsoft Edge)$/.test(x.brand)); return !!b && parseInt(b.version, 10) >= 135 }
  const m = /(?:Edg|Chrome)\/(\d+)/.exec(ua)
  return !!m && Number(m[1]) >= 135
}
