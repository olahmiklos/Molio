// Mérce a diktálás-értelmezőhöz (gyűjtő v2.25, 5. pont 5. alpont) – generált tesztmondatok. Csak fejlesztői eszköz, a programba nem kerül be.
// A várt eredmény a mondat SZERKEZETÉBŐL készül (fog × kezelés × anyag), nem az értelmező kimenetéből; a félrehallás a kész szöveget torzítja, a várt eredményt nem.
// Két készlet: „fejl” (ezen fejlesztünk) és „vizsga” (más mag, más mondatsablonok, más szóhasználat, más fog–kezelés–anyag párosítás – ezen nem fejlesztünk).
export type SetName = 'fejl' | 'vizsga'
/** egy kimondott elem: művelet (fog nélkül tooth: null – ilyenkor a helyes viselkedés a kérdés), ismert anyag, illetve a törzsadatban nem szereplő anyag */
export type Want =
  | { k: 'op'; tooth: number | null; type: string; said: string; next?: boolean }
  | { k: 'mat'; item: string; said: string }
  | { k: 'new'; name: string; said: string }
/** v2.27 1. pont: a fog nélküli elvárt kezelés szabálya – 'kerdes' (régi kézi készletek: a fogra rá kell kérdezni) vagy 'helyes' (generált készlet: a kezelés természeténél fogva fog nélküli) */
export type ToothlessRule = 'kerdes' | 'helyes'
export interface Case { id: number; text: string; want: Want[]; tags: Record<string, string>; toothless?: ToothlessRule }

/** mulberry32 – ismételhető véletlen */
const rng = (seed: number) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }

const CARD = ['egy', 'kettő', 'három', 'négy', 'öt', 'hat', 'hét', 'nyolc'], ORD = ['egyes', 'kettes', 'hármas', 'négyes', 'ötös', 'hatos', 'hetes', 'nyolcas'], TENS = ['tizen', 'huszon', 'harminc', 'negyven']
const SUF = ['es', 'es', 'as', 'es', 'ös', 'os', 'es', 'as']
interface Pool {
  quad: ((q: number) => string)[]
  forms: [string, (q: string, n: number) => string][]
  ops: [string, string[]][]
  mats: [string, string[]][]
  news: [string, string][]
  /** egy kezelés mondatrészei: [fog + művelet, anyag] */
  lead: ((t: string, op: string) => string)[]
  matSay: ((m: string) => string)[]
  next: ((t: string, op: string) => string)[]
  nextOps: [string, string[]][]
  noise: string[]
}
const pos = (n: number) => n % 10
const num = (n: number) => `${n}-${SUF[pos(n) - 1]}`
const P: Record<SetName, Pool> = {
  fejl: {
    quad: [q => ['jobb felső', 'bal felső', 'bal alsó', 'jobb alsó'][q - 1]!, q => ['jobb fent', 'bal fent', 'bal lent', 'jobb lent'][q - 1]!, q => ['jobb fönn', 'bal fenn', 'bal lenn', 'jobb lenn'][q - 1]!],
    forms: [['FDI számjegy', (_q, n) => num(n)], ['FDI szó', (_q, n) => TENS[Math.floor(n / 10) - 1]! + ORD[pos(n) - 1]!], ['negyed + 7-es', (q, n) => `${q} ${pos(n)}-${SUF[pos(n) - 1]}`], ['negyed + hetes', (q, n) => `${q} ${ORD[pos(n) - 1]}`], ['negyed + hét', (q, n) => `${q} ${CARD[pos(n) - 1]}`], ['negyed + 7', (q, n) => `${q} ${pos(n)}`]],
    ops: [['tomes', ['kompozit tömés', 'tömés', 'okkluzális tömés']], ['huzas', ['foghúzás', 'extrakció']], ['gyoker', ['gyökérkezelés']], ['ideigtomes', ['ideiglenes tömés']], ['rtg', ['periapikális röntgen']], ['sz05', ['barázdazárás']], ['gy03', ['végleges gyökértömés']], ['ko06', ['korona eltávolítása']], ['fe04', ['kerámia héj']], ['pa02', ['zárt küret']]],
    mats: [['amp', ['két ampulla artikain', 'egy ampulla artikain']], ['lido', ['egy ampulla lidokain']], ['ionoseal', ['Ionoseal']], ['sav', ['savazó gél']], ['bond', ['bond']], ['caoh', ['kalcium-hidroxid paszta']], ['tamp', ['három tampon']], ['kompflow', ['Gradia Flow']]],
    news: [['Biokerámia sealer', 'Biokerámia sealer'], ['Sticky bone', 'Sticky bone'], ['Teflon', 'teflon zárás'], ['Fuji Plus', 'ragasztás Fuji Plusszal'], ['Cerabone', 'Cerabone'], ['Guidor', 'Guidor']],
    lead: [(t, op) => `${t} ${op}`, (t, op) => `${t} fog ${op}`, (t, op) => `a ${t} fogon ${op}`],
    matSay: [m => m, m => `${m}`],
    next: [(t, op) => `következő ülésben ${t} ${op}`, (t, op) => `két hét múlva ${t} ${op}`],
    nextOps: [['tomes', ['tömés']], ['gyoker', ['gyökérkezelés']], ['cementezes', ['korona rögzítése']]],
    noise: ['jól viselte a kezelést', 'polírozás'],
  },
  vizsga: {
    quad: [q => ['felső jobb', 'felső bal', 'alsó bal', 'alsó jobb'][q - 1]!, q => ['jobb oldalt fent', 'bal oldalt fent', 'bal oldalt lent', 'jobb oldalt lent'][q - 1]!, q => ['jobb felül', 'bal felül', 'bal alul', 'jobb alul'][q - 1]!],
    forms: [['fog + FDI', (_q, n) => `fog ${n},`], ['FDI szó', (_q, n) => TENS[Math.floor(n / 10) - 1]! + CARD[pos(n) - 1]! + ' fog'], ['negyed + 7-es', (q, n) => `${q} ${pos(n)}-${SUF[pos(n) - 1]}`], ['negyed + hetes', (q, n) => `${q} ${ORD[pos(n) - 1]}`], ['negyed + hét', (q, n) => `${q} ${CARD[pos(n) - 1]}`], ['negyed + 7', (q, n) => `${q} ${pos(n)}`]],
    ops: [['tomes', ['esztétikus tömés', 'disztális tömés', 'bukkális tömés']], ['huzas', ['extrakció', 'fog eltávolítása húzással']], ['gyoker', ['gyökérkezelés', 'trepanálás']], ['varratszedes', ['varratszedés']], ['lenyomat', ['lenyomatvétel']], ['gy05', ['üvegszálas csap']], ['fe05', ['kerámia betét']], ['ss06', ['gyökércsúcs-rezekció']], ['ko09', ['csonkfelépítés']], ['ko07', ['ideiglenes korona']], ['implant', ['implantátum beültetése']]],
    mats: [['mepi', ['másfél ampulla mepivakain', 'két ampulla mepivakain']], ['amp', ['érzéstelenítés egy ampullával']], ['gic', ['üvegionomer']], ['obl', ['tíz milliliter öblítő']], ['hemo', ['kollagén szivacs']], ['cement', ['ragasztócement']], ['gez', ['két gézlap']], ['fluorlakk', ['fluoridlakk']], ['sav', ['savazás']]],
    news: [['Bio-Oss', 'Bio-Oss'], ['Vitrebond', 'alábélelésnek Vitrebond'], ['MTA cement', 'MTA cement'], ['Ketac Cem', 'cementezés Ketac Cemmel'], ['Spongostan', 'a sebbe Spongostan'], ['Parafilm', 'parafilm zárás']],
    lead: [(t, op) => `${op}, ${t}`, (t, op) => `${t} ma ${op} történt`, (t, op) => `elvégeztük: ${t} ${op}`, (t, op) => `${t}, ${op}`],
    matSay: [m => `felhasználva ${m}`, m => m, m => `utána ${m}`],
    next: [(t, op) => `legközelebb ${t} ${op}`, (t, op) => `jövő héten ${t} ${op}`],
    nextOps: [['huzas', ['foghúzás']], ['fe05', ['inlay']], ['cementezes', ['korona átadása']], ['varratszedes', ['varratszedés']]],
    noise: ['a páciens nyugodt volt', 'kontroll fél év múlva'],
  },
}
const LET = 'aábcdeéfghiíjklmnoóöőprstuúüűvz'
/** félrehallás: egy véletlen betű cseréje / kihagyása / beszúrása egy legalább 5 betűs szóban */
function garble(text: string, r: () => number): string {
  const ws = [...text.matchAll(/\p{L}{5,}/gu)]; if (!ws.length) return text
  const w = ws[Math.floor(r() * ws.length)]!, at = w.index! + 1 + Math.floor(r() * (w[0].length - 1)), c = LET[Math.floor(r() * LET.length)]!
  const m = r()
  return m < 0.5 ? text.slice(0, at) + c + text.slice(at + 1) : m < 0.75 ? text.slice(0, at) + text.slice(at + 1) : text.slice(0, at) + c + text.slice(at)
}
const SEED: Record<SetName, number> = { fejl: 20251, vizsga: 977713 }
export const SIZE: Record<SetName, number> = { fejl: 600, vizsga: 400 }
export function build(name: SetName, n = SIZE[name]): Case[] {
  const p = P[name], r = rng(SEED[name]), pick = <T>(l: T[]) => l[Math.floor(r() * l.length)]!
  const out: Case[] = []
  for (let id = 0; id < n; id++) {
    const want: Want[] = [], parts: string[] = []
    const [form, say] = p.forms[id % p.forms.length]!
    const tooth = () => { const q = 1 + Math.floor(r() * 4), k = 1 + Math.floor(r() * 8); return { n: q * 10 + k, t: say(pick(p.quad)(q), q * 10 + k) } }
    const mat = () => {
      if (r() < 0.3) { const [nm, s] = pick(p.news); if (!want.some(w => w.said === s)) { want.push({ k: 'new', name: nm, said: s }); parts.push(s) } } else {
        const [it, ss] = pick(p.mats), s = pick(ss); if (want.some(w => w.k === 'mat' && w.item === it)) return
        want.push({ k: 'mat', item: it, said: s }); parts.push(pick(p.matSay)(s))
      }
    }
    const nSeg = r() < 0.7 ? 1 : 2, missing = r() < 0.12
    for (let s = 0; s < nSeg; s++) {
      const [ty, ss] = pick(p.ops), op = pick(ss), t = tooth()
      if (want.some(w => w.k === 'op' && (w.tooth === t.n || w.type === ty))) continue
      if (missing && s === 0 && nSeg === 1) { want.push({ k: 'op', tooth: null, type: ty, said: op }); parts.push(op) } else { want.push({ k: 'op', tooth: t.n, type: ty, said: op }); parts.push(pick(p.lead)(t.t, op)) }
      if (r() < 0.7) mat()
      if (r() < 0.25) mat()
    }
    if (r() < 0.15 && !missing) { const [ty, ss] = pick(p.nextOps), op = pick(ss), t = tooth(); if (!want.some(w => w.k === 'op' && (w.tooth === t.n || w.type === ty))) { want.push({ k: 'op', tooth: t.n, type: ty, said: op, next: true }); parts.push(pick(p.next)(t.t, op)) } }
    else if (r() < 0.1) parts.push(pick(p.noise))
    const punct = ['pont', 'vessző', 'nincs'][Math.floor(id / p.forms.length) % 3]!
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
    let text = punct === 'pont' ? parts.map(x => cap(x) + '.').join(' ') : punct === 'vessző' ? cap(parts.join(', ')) + '.' : parts.join(' ').replace(/,/g, '')
    const u = r(), err = u < 0.6 ? 0 : u < 0.85 ? 1 : 2
    for (let k = 0; k < err; k++) text = garble(text, r)
    out.push({ id, text, want, tags: { forma: form, irasjel: punct, felrehallas: String(err), fog: missing && nSeg === 1 ? 'nincs kimondva' : 'kimondva' } })
  }
  return out
}
