// Demó v2.11a – gyűjtő v2.11 3. pont: hangzás szerinti illesztés a szótárra (a félrehallott szakszó általános javítása egyedi szinonimák helyett).
// A felismerő UTÁNI lánc része (a Whisper beállításai és szakszó-szövege nem változik). A meglévő szinonimák, személyes javítások és az
// alapszótár előbb futnak (elsőbbség); ez a lépés utánuk, a hasonlósági ⚠ előtt. A hangzáskulcs-függvény újrahasznosítható (6. pont, v2.11b: tanult javítás).
import { shortStem } from '../v224'
import { norm } from '../dates'
import { lev } from './similar'
import { NUMW, cardinalTooth, ordinalOf } from '../parser'
import { STOP, type Vocab } from './vocab'

/**
 * magyar hangzáskulcs: ékezet nélkül; zöngés–zöngétlen párok összevonva (g/k, b/p, d/t, z/sz, zs/s, v/f); sz/s/z egy hang;
 * ty/gy, ly/j összevonva; kettőzött mássalhangzó egyszerűsítve; szóközök és kötőjelek nélkül (egybeírás / szétírás).
 */
export function soundKey(s: string): string {
  let t = norm(s).replace(/[^a-z]/g, '')
  t = t.replace(/dzs/g, 'C').replace(/cs/g, 'C').replace(/ch/g, 'C').replace(/ts/g, 'C').replace(/tz/g, 'C')
    .replace(/ty/g, 'G').replace(/gy/g, 'G').replace(/ny/g, 'N').replace(/ly/g, 'j')
    .replace(/zs/g, 'S').replace(/sz/g, 'S').replace(/s/g, 'S').replace(/z/g, 'S')
    .replace(/g/g, 'k').replace(/b/g, 'p').replace(/d/g, 't').replace(/[vw]/g, 'f').replace(/q/g, 'k').replace(/x/g, 'kS').replace(/c/g, 'C').replace(/y/g, 'i')
  return t.replace(/(.)\1+/g, '$1')
}

export interface SoundEntry { word: string; key: string; cat: string; stem: boolean }
export interface SoundLex { entries: SoundEntry[]; byKey: Map<string, SoundEntry[]> }
const lexCache = new WeakMap<Vocab, { sig: string; lex: SoundLex }>()
/** a szótár gyorsítótárazva (a szókészlet és a tanult kifejezések szerint) */
export function cachedLexicon(vocab: Vocab, extra: { word: string; cat?: string }[] = []): SoundLex {
  const sig = extra.map(e => e.word).join('|'), c = lexCache.get(vocab)
  if (c && c.sig === sig) return c.lex
  const lex = soundLexicon(vocab, extra); lexCache.set(vocab, { sig, lex }); return lex
}
/** a szótár: alapszótár-kifejezések, anyag- és kezeléstípus-kulcsszavak és -nevek, állapotok, felszínek, tanult kifejezések (≥ 3 betű) */
export function soundLexicon(vocab: Vocab, extra: { word: string; cat?: string }[] = []): SoundLex {
  const seen = new Set<string>(), entries: SoundEntry[] = []
  const add = (raw: string, cat: string) => {
    const stem = raw.endsWith('*'), w = norm(raw).replace(/\*$/, '').replace(/\s+/g, ' ').trim()
    if (w.replace(/\s/g, '').length < 4 || /\d/.test(w) || seen.has(w)) return
    seen.add(w); entries.push({ word: w, key: soundKey(w), cat, stem })
  }
  vocab.entries.forEach(e => add(e.word + (vocab.parts.includes(e.word + '*') ? '*' : ''), e.cat))
  extra.forEach(e => add(e.word, e.cat || 'tanult'))
  const byKey = new Map<string, SoundEntry[]>()
  entries.forEach(e => { const l = byKey.get(e.key) || []; l.push(e); byKey.set(e.key, l) })
  return { entries, byKey }
}

/** a megengedett szerkesztési távolság a hangzáskulcs hosszához arányosan */
export const maxDist = (len: number) => (len < 7 ? 0 : len < 11 ? 1 : 2)
/** köznapi szavak tiltólistája: ezek sosem cserélődnek (a rövid szavak – 3 betű alatt – sem) */
export const SOUND_STOP = new Set([...STOP, ...('a az egy es is de ha hat ugy igy itt ott ide oda most mar meg nem igen jo jol rossz fent lent jobb bal ki be le fel ra mit mi ki ke te en o ok ma holnap tegnap ' +
  'kerem kerek koszi nagyon kicsit eleg sok keves volt lesz van vagy mert hogy majd kell lehet szep csak meg mar vele neki nala tole hozza rola benne rajta alatta felette mellette ' +
  'fogat fogon fogra fogrol fognak fogak fogban fogbol fogig ket harom negy ot het nyolc kilenc tiz szaz ezer fel negyed haromnegyed ora perc nap het honap ev evet evvel ' +
  'beteg paciens doktor doktorno asszisztens nover nyisd nyissa csukja harapjon oblitsen kopje fogszin fogszint szin szinkulcs szerint helyett hanem utan elott kozben alatt panasz panaszkodik erzekeny erzekenyseg ').split(/\s+/).filter(Boolean)])
const isNumTok = (t: string) => /\d/.test(t) || t.startsWith('qx') || t in NUMW
/** szakmai környezet: fogszám, felszín, mennyiség vagy másik (ismert) szakszó a közelben (ugyanabban a mondatrészben, ±3 szó) */
function proContext(words: string[], at: number, span: number, vocab: Vocab, lex: SoundLex): boolean {
  for (let k = Math.max(0, at - 3); k <= Math.min(words.length - 1, at + span + 2); k++) {
    if (k >= at && k < at + span) continue
    const w = words[k]!
    if (w === '|') { if (k < at) continue; else break }
    if (isNumTok(w) || cardinalTooth(w) || ordinalOf(w) || /^(fog|tejfog)/.test(w)) return true
    if (/^(mezi|mesi|diszt|dist|okklu|inciz|veszt|bukk|lingv|palat|db|darab|ampull|adag|ml)/.test(w)) return true
    if (w.length >= 5 && !SOUND_STOP.has(w) && vocab.isKnown(w) && lex.entries.some(e => e.word.length >= 5 && w.startsWith(e.word.slice(0, 5)))) return true
  }
  return false
}
/** a szót az értelmező már felismeri-e (kulcsszó-tő legalább 4 betűvel, vagy pontos egyezés) – a szókészlet 1–2 betűs tövei („g*”) és a
 * többszavas kulcsszavak rövid tagjai („extra”) itt nem számítanak, különben minden g-vel / extra-val kezdődő félrehallás „ismert” lenne */
function parserKnown(w: string, vocab: Vocab): boolean {
  return vocab.parts.some(p => (p.endsWith('*') ? p.length - 1 >= 4 && w.startsWith(p.slice(0, -1)) : w === p || (p.length >= 7 && w.startsWith(p))))
}
export interface SoundSwap { from: string; to: string; key: string; toKey: string; dist: number; reason: string }
/** a legjobb jelölt (a toldalékot is megengedve: a szótári tő + legfeljebb 4 betű); egyértelmű, ha nincs hasonlóan közeli másik szó */
function bestMatch(key: string, lex: SoundLex): { e: SoundEntry; dist: number } | null | 'ambig' {
  const lim = maxDist(key.length)
  const scored: { e: SoundEntry; dist: number }[] = []
  for (const e of lex.entries) {
    if (Math.abs(e.key.length - key.length) > lim + (e.stem ? 4 : 0)) continue
    let d = lev(key, e.key)
    // toldalékos alak: a szótári tő (+ legfeljebb 4 betű); a tő hosszához mért küszöbbel
    if (e.stem && key.length > e.key.length && key.length - e.key.length <= 4) { const ds = lev(key.slice(0, e.key.length), e.key); if (ds <= maxDist(e.key.length)) d = Math.min(d, ds) }
    if (d <= lim) scored.push({ e, dist: d })
  }
  if (!scored.length) return null
  scored.sort((a, b) => a.dist - b.dist || b.e.key.length - a.e.key.length)
  const best = scored[0]!
  // ugyanannak a szónak a töve / ragozott alakja nem versenytárs
  const rival = scored.find(s => s !== best && s.dist <= best.dist && !(s.e.word.startsWith(best.e.word) || best.e.word.startsWith(s.e.word)) && s.e.key !== best.e.key)
  return rival ? 'ambig' : best
}
export interface SoundOpts {
  vocab: Vocab
  lex: SoundLex
  /** a szinonimák (forrás-szavai) – ezekhez nem nyúl, a szinonima az erősebb */
  protect?: Set<string>
}
/**
 * hangzás szerinti illesztés: a nem ismert szavak és 2–3 szavas csoportjaik a szótár hangzáskulcsaihoz; csak egyértelmű, szakmai környezetben
 * álló találat cserél (kivéve a hosszú, egyértelmű szakszót). A szöveg ékezet nélküli, kisbetűs (a lánc 4. lépése utáni) alak.
 */
export function soundMatch(text: string, o: SoundOpts): { text: string; swaps: SoundSwap[] } {
  const parts = text.match(/[a-z0-9]+|[^a-z0-9]+/g) || []
  // szavak és mondatrész-határok
  const words: string[] = [], at: number[] = []
  parts.forEach((p, i) => { if (/^[a-z0-9]+$/.test(p)) { words.push(p); at.push(i) } else if (/[.,;:!?\n|]/.test(p)) { words.push('|'); at.push(-1) } })
  const known = (w: string) => w === '|' || w.length < 3 || isNumTok(w) || !!cardinalTooth(w) || !!ordinalOf(w) || /^(tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan)/.test(w) || SOUND_STOP.has(w) || !!o.protect?.has(w) || parserKnown(w, o.vocab) || shortStem(w, o.vocab.parts)
  const swaps: SoundSwap[] = []
  const repl = new Map<number, string>() // part index → új szöveg ('' = törölve)
  for (let i = 0; i < words.length; i++) {
    const w = words[i]!
    if (known(w)) continue
    let done = false
    // hosszabb csoport előbb (3, 2, 1 szó): az ismeretlen szó és a szomszédai (szétírt szakszó: „polir pasta”, „gyoker kezeles”)
    for (const span of [3, 2, 1]) {
      for (let s = Math.max(0, i - span + 1); s <= i && !done; s++) {
        const grp = words.slice(s, s + span)
        if (grp.length < span || grp.includes('|') || grp.some(g => isNumTok(g) || g.length < 3 || (g !== w && (SOUND_STOP.has(g) || o.protect?.has(g))))) continue
        const raw = grp.join(' '), key = soundKey(raw)
        if (key.length < 3) continue
        const m = bestMatch(key, o.lex)
        if (!m || m === 'ambig') continue
        if (span > 1 && m.e.word.replace(/\s/g, '') === raw.replace(/\s/g, '')) { /* csak egybeírás */ }
        if (m.e.word === raw) continue
        const longSure = key.length >= 9 && m.dist <= 1
        const ctx = proContext(words, s, span, o.vocab, o.lex)
        if (!longSure && !ctx) continue
        swaps.push({ from: raw, to: m.e.word, key, toKey: m.e.key, dist: m.dist, reason: longSure ? 'hosszú, egyértelmű szakszó' : 'szakmai környezet' })
        repl.set(at[s]!, m.e.word)
        for (let k = s + 1; k < s + span; k++) repl.set(at[k]!, '')
        // a csoporton belüli elválasztók eltávolítása
        for (let pi = at[s]! + 1; pi < at[s + span - 1]!; pi++) if (!/^[a-z0-9]+$/.test(parts[pi]!)) repl.set(pi, span > 1 ? '' : parts[pi]!)
        i = s + span - 1
        done = true
      }
      if (done) break
    }
  }
  if (!swaps.length) return { text, swaps }
  const outParts = parts.map((p, i) => (repl.has(i) ? repl.get(i)! : p))
  // a törölt szó utáni dupla szóköz
  return { text: outParts.join('').replace(/ {2,}/g, ' '), swaps }
}
