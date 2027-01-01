// A diktálás szövegfeldolgozási lánca (spec v2.3, 3., 4., 7., 10., 13. pont):
// felismert szöveg → kitaláció-szűrés → személyes javítások → közös szótár (alapszótár) → hasonlóság szerinti egyeztetés → értelmezés (parser).
// Tiszta függvények; a felület csak a ⚠ sorokat és a változások listáját jeleníti meg.
import { FILL_HINT } from '../v222'
import { wiseSideAfter } from '../b172'
import { norm } from '../dates'
import { applyBase, FILLER_FORMS } from './base'
import { collapseRepeats, DEFAULT_HALLU, filterHallucinations, tooDense } from './filters'
import { fuseNumbers } from './numbers'
import { lev, nearest, THRESHOLDS, type ThresholdKey } from './similar'
import type { Vocab } from './vocab'
import { contentFilter } from '../v26'
import { addBounds, bareName, clinicalWords, softenStops } from './segment'
import { freeKind } from '../v210'
import { extraKinds } from '../v211b'
import { cachedLexicon, soundMatch, type SoundSwap } from './sound'
import { activeSynonyms } from '../codesets'
import { generalHit, ruleKey } from '../v211b'
import { expandDotted, rewriteV220, type RwHit } from '../v220'
import { findNewMaterials, flowBrand, nearItems } from '../newMaterial'
import type { Item, TreatmentType } from '../types'
import { joinSplitTerms, removalObject } from '../v219b'

export interface PersonalRule {
  id: string; from: string; to: string; active: boolean; source: 'kezi' | 'betanitas' | 'tanult' | 'javitas' | 'kozponti'; recognizer?: string; created: string
  /** v2.4 6. pont: kiejtési (a beszélőre érvényes) vagy szakmai (a rendelő minden felhasználójára érvényes) javítás; kategória; ág; használat */
  scope?: 'szemely' | 'rendelo'
  cat?: string
  branch?: string
  /** hányszor futott le; az első alkalmazás jelölése (fogszám / művelet / anyag módosításánál) */
  uses?: number
  applied?: number
  /** v2.5 4. pont: hányszor kellett a lefutás után mégis javítani */
  corrected?: number
  /** v2.30 3. pont: az utolsó lefutás ideje (az exporthoz) */
  lastUsed?: string
  /** v2.11b 6. pont: 1. javítás = javaslat, 2. egyező javítás = automatikus, visszajavítás = felfüggesztve (hiányzik: régi / kézi szabály = automatikus) */
  stage?: 'javaslat' | 'auto' | 'felfuggesztve'
  /** az egyező javítások száma */
  count?: number
  /** a rossz alak hangzáskulcsa (a hasonló torzítások is javulnak) */
  key?: string
}
export type FlagKind = 'similar' | 'ambig' | 'repeat' | 'dense' | 'chart' | 'prebooked' | 'qty' | 'ai' | 'life' | 'macro' | 'learn' | 'material'
export interface FlagChoice { id: string; label: string; hint?: string }
export interface DictFlag { key: string; kind: FlagKind; title: string; detail?: string; choices: FlagChoice[]; /** csak tudomásul vétel („Rendben”) */ info?: boolean; /** automatikus előfeltöltés: ajánlott választás */ suggested?: string; data?: Record<string, unknown> }
export interface PipeStep { kind: 'filter' | 'repeat' | 'personal' | 'base' | 'similar' | 'pick' | 'filler' | 'sound'; from: string; to: string; /** v2.11b 6. pont: a lefutott tanult szabály; hangzás szerinti általánosítással */ rule?: string; general?: boolean }
export interface PipeOpts {
  personal?: PersonalRule[]
  filterList?: string[]
  seconds?: number
  threshold?: ThresholdKey
  vocab?: Vocab
  /** a felhasználó választásai a ⚠ sorokban: flag-kulcs → választás-azonosító */
  picks?: Record<string, string>
  densityWps?: number
  /** v2.6 2. pont 2.: a tervben / csomagban szereplő kifejezések (kétes hasonlóságnál ez az előnyben részesített) */
  prefer?: string[]
  /** v2.6 4. pont: tartalmi szűrés (alapból be) */
  contentFilter?: boolean
  /** v2.20 4. pont: az anyag-törzsadatok és a kezeléstípusok – ezek megadásakor jelzi a program az ismeretlen anyagot */
  materials?: Item[]
  types?: TreatmentType[]
  /** v2.11 3. pont: hangzás szerinti illesztés a szótárra (alapból be, ha van szókészlet) */
  sound?: boolean
}
export interface PipeResult {
  raw: string
  /** a parsernek átadott, kisbetűs, ékezet nélküli szöveg */
  text: string
  /** a kiszűrt kitalációk eltávolítása utáni, még ékezetes szöveg (megjelenítéshez) */
  cleaned: string
  steps: PipeStep[]
  flags: DictFlag[]
  filteredOut: string[]
  unknown: string[]
  /** v2.6 4. pont: a kiszűrt (nem rendeléshez kapcsolódó) szakaszok – csak a teszt ági fejlesztői nézetben jelenik meg, nem mentődik */
  contentRemoved: string[]
  complaints: string[]
  advice: string[]
  /** v2.11 3. pont: a hangzás szerinti cserék (eredeti → csere, hangzáskulcs, távolság) – csak a teszt ági Fejlesztői részletekben látszik */
  sound?: SoundSwap[]
  /** v2.10 3. pont: a megtartott szakaszok, a szabad közlések és a kétes (Megjegyzés-jelölt) mondatok */
  contentKept?: string[]
  free?: string[]
  doubtful?: string[]
  /** v2.16 (B-081): a nézetváltó mondatok („Most a kezelés.”) – csak a nézetet váltják; a teszt ági Fejlesztői részletekben látszanak */
  commands?: string[]
}

const FILL_RE = /(?<![\p{L}])(izé|öö|hát|szóval|na|akkor)(?![\p{L}])/giu
const AMBIG: Record<string, string> = { kivettem: 'kivettem', leszedtem: 'leszedtem', kiszedtem: 'kiszedtem' }
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')

/** a szöveg feldolgozása a parser előtt; a hívó (kezelés) a PipeResult.text-et értelmezi, a flags a ⚠ ellenőrzésbe kerül */
export function preprocess(raw: string, o: PipeOpts = {}): PipeResult {
  const steps: PipeStep[] = [], flags: DictFlag[] = [], picks = o.picks || {}
  // 1) kitaláció-szűrés (13. pont)
  const h = filterHallucinations(expandDotted(raw || ''), o.filterList || DEFAULT_HALLU)
  h.removed.forEach(r => steps.push({ kind: 'filter', from: r, to: '' }))
  const rep = collapseRepeats(h.text)
  rep.repeats.forEach(r => { steps.push({ kind: 'repeat', from: r, to: '' }); flags.push({ key: 'repeat:' + norm(r), kind: 'repeat', title: `Ismétlődő szöveg: „${r}”`, detail: 'Csak egyszer maradt meg – ellenőrizd, hogy valóban ennyit mondtál-e.', choices: [{ id: 'ok', label: 'Rendben' }], info: true }) })
  // v2.6 4. pont: csak a rendeléshez kapcsolódó szakaszok maradnak (kezelési adat, a páciens panasza, az orvos tanácsa); a többi azonnal kiesik
  const known = o.vocab ? (w: string) => o.vocab!.entries.some(e => e.word.length >= 5 && w.startsWith(e.word.slice(0, 5))) : undefined
  const cf = o.contentFilter === false ? { text: rep.text, kept: [] as string[], removed: [] as string[], complaints: [] as string[], advice: [] as string[], free: [] as string[], doubtful: [] as string[], commands: [] as string[] } : contentFilter(rep.text, known, o.vocab ? (s, prev) => { const u = (x: string) => rewriteV220(fuseNumbers(x)); return clinicalWords(u(s), o.vocab!) || (!!prev && bareName(u(s), o.vocab!) && clinicalWords(u(prev), o.vocab!)) } : undefined)
  const cleaned = cf.text
  if (o.seconds && tooDense(cleaned, o.seconds, o.densityWps)) flags.push({ key: 'dense', kind: 'dense', title: 'Valószínűtlenül sűrű átirat', detail: `A felismert szöveg a ${Math.round(o.seconds)} másodperces felvételhez képest túl hosszú – lehet, hogy a felismerő kitalált szöveget is hozzáadott.`, choices: [{ id: 'ok', label: 'Rendben, ellenőriztem' }], info: true })
  // 2) töltelékszavak (SZ-129), normalizálás, tizedes számok
  let t0 = cleaned.replace(FILL_RE, (m: string) => { steps.push({ kind: 'filler', from: m, to: '' }); return ' ' })
  let t = fuseNumbers(' ' + norm(t0) + ' ')
  // 3) személyes javítások (3. pont): a személyes szabály az erősebb
  // v2.11b 6. pont: csak az automatikus szabály fut le magától; a javaslat (1 javítás) jelölt ajánlás; a felfüggesztett nem fut
  const sugg: PersonalRule[] = [], autos: PersonalRule[] = []
  for (const r of (o.personal || []).filter(x => x.active)) {
    const from = norm(r.from).trim(), to = norm(r.to).trim()
    if (!from) continue
    const stage = r.stage || 'auto'
    if (stage === 'felfuggesztve') continue
    if (stage === 'javaslat') { sugg.push(r); continue }
    autos.push(r)
    const re = new RegExp(`(?<![a-z0-9])${esc(from)}(?![a-z0-9])`, 'g')
    t = t.replace(re, () => { steps.push({ kind: 'personal', from: r.from, to: r.to, rule: r.id }); return to })
  }
  // v2.11b 6. pont 1.: általánosítás – a rossz alak hangzáskulcsával egyező, a szókészletben ismeretlen szó is javul
  const gen = o.vocab ? autos.filter(r => r.key || ruleKey(r.from)) : []
  if (gen.length) t = t.replace(/[a-z]+/g, (w) => {
    if (o.vocab!.isKnown(w)) return w
    const r = gen.find(x => generalHit(w, x)); if (!r) return w
    steps.push({ kind: 'personal', from: w, to: r.to, rule: r.id, general: true }); return norm(r.to).trim()
  })
  // v2.11b 6. pont 2.: javaslat – a következő diktálásnál a javított alakot ajánlja (jelölve); elfogadása a 2. egyező javítás
  for (const r of sugg) {
    const from = norm(r.from).trim(), to = norm(r.to).trim()
    const handle = (w: string, general: boolean) => {
      const key = `learn:${r.id}:${w}`
      if (picks[key] === 'to') { steps.push({ kind: 'personal', from: w, to: r.to, rule: r.id, general }); return to }
      if (!flags.some(f => f.key === key)) flags.push({ key, kind: 'learn', title: `Korábbi javításod alapján: „${w}” → „${r.to}”?`, detail: general ? `Hasonló hangzású, mint a korábban javított „${r.from}”. Ha elfogadod, a szabály ezután magától javít.` : 'Egyszer már így javítottad. Ha most is elfogadod, a szabály ezután magától javít (automatikus szabály).', choices: [{ id: 'to', label: r.to, hint: 'javaslat' }, { id: 'keep', label: `Marad: ${w}` }], suggested: 'to', data: { rule: r.id, word: w, general } })
      return w
    }
    t = t.replace(new RegExp(`(?<![a-z0-9])${esc(from)}(?![a-z0-9])`, 'g'), (m) => handle(m, false))
    if (o.vocab && (r.key || ruleKey(r.from))) t = t.replace(/[a-z]+/g, (w) => (!o.vocab!.isKnown(w) && generalHit(w, r) ? handle(w, true) : w))
  }
  // v2.20 5. pont: gyári szinonimák (felszín-összetételek, kvadráns, rövidítések) – az alapszótár előtt
  const rw: RwHit[] = []
  t = rewriteV220(t, rw); rw.forEach(x => steps.push({ kind: 'base', from: x.from, to: x.to }))
  // v2.25: a következő alkalomra utaló, zárt szókészletű fordulat egybetűs félrehallása („következúő ülésben”, „két hét mklva”)
  t = t.replace(/(?<![a-z])([a-z]{7,11})(?=\s+(?:ules|alkal|kezeles|vizit|idopont))/g, w => (w !== 'kovetkezo' && lev(w, 'kovetkezo') <= 1 ? 'kovetkezo' : w))
    .replace(/(?<![a-z])((?:het|honap|nap)\s+)([a-z]{4,6})(?![a-z])/g, (m, a: string, w: string) => (w !== 'mulva' && lev(w, 'mulva') <= 1 ? a + 'mulva' : m))
    .replace(/(?<![a-z])(kovetkezo\s+)([a-z]{6,10})(?![a-z])/g, (m, a: string, w: string) => (w !== 'ulesben' && lev(w, 'ulesben') <= 1 ? a + 'ulesben' : m))
    // „fogoz” = fogon
    .replace(/(?<![a-z])fog[a-z]{1,3}(?![a-z])/g, w => (!/^fog(?:k|h|s|f|on|at|ra|nal|ba|bol|a|ro|ig|an|od|om|uk|ot|ok)/.test(w) && lev(w, 'fogon') <= 1 ? 'fogon' : w))
    // „hatos fogovn” – a fogszám utáni „fogon” félrehallása nem fogkő
    .replace(/(?<=(?:[a-z](?:es|os|as)|\d|\d-(?:es|os|as))\s)f[a-z]{2,6}(?![a-z])/g, w => (!/^fog(?:k|h|s|f|$|on$|at$|ra$|nal$|ba|a$|ak)/.test(w) && lev(w, 'fogon') <= 2 && /^f(?:o|g)/.test(w) ? 'fogon' : w))
  t = rewriteV220(t)
  // B-170: „vezetéses anesztézia” = vezetéses érzéstelenítés (a műveletnév nem anyag, a kezelés nem veszhet el)
  t = t.replace(/(?<![a-z])vezeteses\s+aneszteziat?(?![a-z])/g, 'vezeteses erzestelenites')
  // v2.25 5. pont 3. (B-145): írásjel-független tagolás – a fog nélküli szakmai töredék az előző mondathoz, az új fog + művelet külön mondatrészbe
  // az ismeretlen szó előtti határ csak az új anyagok kereséséhez kell: a félrehallott szó a javításig a szószerkezetében marad
  const segd = (x: string, names?: Set<string>) => (o.vocab ? addBounds(softenStops(x, o.vocab, isFree), o.vocab, names) : x)
  const tNew = segd(t); t = segd(t, new Set())
  if (o.vocab?.mats) t = t.replace(/(?<![a-z])([a-z]{4,12})(?=\s+flow)/g, w => { const b = o.vocab?.isKnown(w) && w.length > 4 ? null : flowBrand(w, o.vocab!.mats!); if (b && b !== w) steps.push({ kind: 'sound', from: w, to: b }); return b || w })
  // v2.20 4. pont 4.: a törzsadatok között nem szereplő anyag – a hangzás / hasonlóság szerinti egyeztetés ehhez nem nyúl
  const newMat = o.vocab ? findNewMaterials(tNew, cleaned, o.vocab, o.materials, o.types) : []
  // v2.25 4. pont 3.: az ismeretlen márkájú „flow” egy szóvá olvad, így nem a Gradia Flow fogy belőle
  newMat.filter(m => m.flow).forEach(m => { t = t.split(m.heard).join(m.heard.replace(' ', '')); m.word = m.heard.replace(' ', '') })
  const matWords = new Set(newMat.filter(m => !m.shade).flatMap(m => [...m.heard.split(' '), ...(m.word ? m.word.split('-') : [])]).filter(w => !o.vocab!.isKnown(w) || w.length < 5))
  if (o.materials) newMat.forEach(m => {
    const key = 'mat:' + m.heard
    if (picks[key]) return
    const near = m.shade ? [] : nearItems(m.heard, o.materials!)
    flags.push({ key, kind: 'material', title: `Új anyag: „${m.name}”`, detail: m.next ? 'A következő alkalomra hangzott el – ma nem fogy.' : m.fill ? FILL_HINT : undefined, choices: [{ id: 'new', label: 'Felvétel' }, ...near.map(i => ({ id: 'item:' + i.id, label: i.name.split(/[,(]/)[0]!.trim() + '?' })), { id: 'none', label: 'Nem anyag' }], data: { name: m.name, heard: m.heard, next: m.next, shade: m.shade, ...(m.fill ? { fill: true } : {}) } })
  })
  // 4) közös szótár (alapszótár)
  const b = applyBase(t); t = b.text
  b.hits.forEach(x => steps.push({ kind: 'base', from: x.from, to: x.to }))
  // v2.19b 9. pont 4.: a szétesett szakszó összevonása a szakszó-listával („kom pozit” → „kompozit”) – a hangzás szerinti illesztés előtt
  if (o.vocab) {
    const terms = new Set(o.vocab.entries.map(e => e.word).filter(w => w.length >= 6))
    const j = joinSplitTerms(t, w => terms.has(w), w => o.vocab!.isKnown(w))
    if (j.hits.length) { t = j.text; j.hits.forEach(x => steps.push({ kind: 'base', from: x.from, to: x.to })) }
  }
  // 4b) v2.11 3. pont: hangzás szerinti illesztés (a szinonimák, a személyes javítások és az alapszótár után; a hasonlósági ⚠ előtt)
  let sound: SoundSwap[] = []
  if (o.vocab && o.sound !== false) {
    const extra = (o.personal || []).filter(x => x.active).map(x => ({ word: norm(x.to).trim(), cat: 'tanult' })).filter(x => x.word && !/\d/.test(x.word))
    const protect = new Set<string>([...activeSynonyms(), ...(o.personal || [])].flatMap(x => norm(x.from).split(/\s+/)).filter(Boolean).concat([...matWords]))
    const r = soundMatch(t, { vocab: o.vocab, lex: cachedLexicon(o.vocab, extra), protect })
    if (r.swaps.length) {
      sound = r.swaps; t = r.text
      r.swaps.forEach(x => steps.push({ kind: 'sound', from: x.from, to: x.to }))
      // a cserével beírt szakszó még átmegy az alapszótáron (pl. „szuri” → ampulla)
      const b2 = applyBase(t); t = b2.text; b2.hits.forEach(x => steps.push({ kind: 'base', from: x.from, to: x.to }))
    }
  }
  // 5) kétértelmű „kivettem / leszedtem”: varrat vagy fogkő a környezetben eldönti; különben ⚠
  let amb = 0
  t = t.replace(/[a-z0-9]+|[^a-z0-9]+/g, (w, off: number, all: string) => {
    if (!AMBIG[w]) return w
    const clause = clauseAround(all, off)
    if (/varrat|varrt|oltes/.test(clause)) { steps.push({ kind: 'base', from: w, to: 'szalszedes' }); return 'szalszedes' }
    if (/fogko/.test(clause)) { steps.push({ kind: 'base', from: w, to: '' }); return '' }
    // v2.19b 4. pont (B-093): a tárgy dönt – fog / gyökér / bölcsességfog → foghúzás; régi tömés, korona → nem foghúzás (az értelmező kezeli, kérdés nélkül)
    const obj = removalObject(clause)
    if (obj === 'tooth') { steps.push({ kind: 'base', from: w, to: 'kihuztam' }); return 'kihuztam' }
    if (obj === 'tomes' || obj === 'korona' || obj === 'gyokertomes') return w
    const key = `amb:${w}:${amb++}`
    const p = picks[key]
    if (p === 'extrakcio') { steps.push({ kind: 'pick', from: w, to: 'extrakció' }); return 'extrakcio' }
    if (p === 'nincs') return ''
    flags.push({ key, kind: 'ambig', title: `Kétértelmű: „${w}”`, detail: 'Foghúzást vagy valami mást (pl. varratszedést) jelent? A környezet nem dönti el.', choices: [{ id: 'extrakcio', label: 'Foghúzás' }, { id: 'nincs', label: 'Egyik sem – ne vegye figyelembe' }], data: { word: w } })
    return w
  })
  // 6) hasonlóság szerinti egyeztetés (10. pont): minden ismeretlen szóra, számokra nem
  const unknown: string[] = []
  if (o.vocab) {
    const th = THRESHOLDS[o.threshold || 'medium']
    t = t.replace(/[a-z0-9]+/g, (w) => {
      if (o.vocab!.isKnown(w) || AMBIG[w] || matWords.has(w)) return w
      const key = 'sim:' + w, p = picks[key]
      if (p === '__none') { unknown.push(w); return w }
      if (p) { steps.push({ kind: 'pick', from: w, to: p }); return p }
      const c = nearest(w, o.vocab!.entries, th)
      if (!c.length) { unknown.push(w); return w }
      // v2.6 2. pont 2.: kétes esetben a tervben / a kezelési csomagban szereplő jelölt az ajánlott (előre kiválasztott), a terven kívüli is választható
      const pref = o.prefer?.length ? c.find(m => o.prefer!.some(p => m.word.startsWith(p.slice(0, 5)) || p.startsWith(m.word.slice(0, 5)))) : undefined
      const cc = pref ? [pref, ...c.filter(m => m !== pref)] : c
      flags.push({ key, kind: 'similar', title: `Nem ismert szó: „${w}”`, detail: pref ? `A szótár legközelebbi kifejezése – a „${pref.label}” a mai tervben / csomagban szerepel, ezért ez az ajánlott.` : 'A szótár legközelebbi kifejezése – nem javítja ki magától.', choices: [...cc.map(m => ({ id: m.word, label: `${m.label}?`, hint: `${Math.round(m.score * 100)}% egyezés${m === pref ? ' · tervben' : ''}` })), { id: '__none', label: 'Egyik sem' }], suggested: pref?.word, data: { word: w, plan: !!pref } })
      return w
    })
    // a választással beírt szó még átmegy az alapszótáron (pl. „polirpasta” → polírpaszta)
    if (steps.some(s => s.kind === 'pick')) t = applyBase(t).text
  }
  // a javított szavakkal (fogszám, művelet) újra tagolva
  t = segd(t, matWords)
  // B-172: az utólag mondott oldal / állcsont a bölcsességfog szava elé
  return { raw, text: wiseSideAfter(t.replace(/\s+/g, ' ').trim()), cleaned, steps, flags, filteredOut: h.removed, unknown: [...new Set(unknown)], sound, contentRemoved: cf.removed, complaints: cf.complaints, advice: cf.advice, contentKept: cf.kept, free: cf.free, doubtful: cf.doubtful, commands: cf.commands }
}
/** a szabad közlés (panasz, tanács, lefolyás, tájékoztatás, diagnózis) külön mondat marad */
const isFree = (s: string) => { const k = freeKind(s); return (!!k && k !== 'shade') || extraKinds(s).some(x => x !== 'anesth') || /(?<![a-z])(?:faj|erzekeny|duzzad|gyullad|panasz)/.test(s) }
/** a „|” helyett a mondatjelek közti szövegrész */
function clauseAround(all: string, off: number): string {
  const a = Math.max(all.lastIndexOf('.', off), all.lastIndexOf(',', off), all.lastIndexOf(';', off)), bIdx = [all.indexOf('.', off), all.indexOf(',', off), all.indexOf(';', off)].filter(i => i >= 0)
  return all.slice(a + 1, bIdx.length ? Math.min(...bIdx) : all.length)
}
export { FILLER_FORMS }
