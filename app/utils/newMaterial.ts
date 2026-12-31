// Demó v2.20 – gyűjtő v2.20 4. pont 4–8.: a törzsadatok között nem szereplő, de a diktálásban anyagként elhangzó név felismerése és felvétele.
// Szabályalapú, mérsékelt érzékenységű: csak anyagra utaló szövegkörnyezetben jelez (ragasztás …-val, alábélelésnek …, a sebbe …, két adag …), köznapi szóra nem.
import { norm } from './dates'
import type { DB, Item, TreatmentType } from './types'
import { compositeShade } from './v220'
import { cardinalTooth, NUMW, ordinalOf } from './parser'
import { STOP, type Vocab } from './dict/vocab'
import { SOUND_STOP } from './dict/sound'
import { lev, nearest, similarity } from './dict/similar'
import { SITE_ID } from './defaults'
import { FILL_NEW, fillName } from './v222'
import { foreignWord, matNameAt } from './v224'
import { bareName, clinicalWords, COMP_TAIL } from './dict/segment'

export interface MatMention {
  /** a javasolt név (eredeti írásmóddal, rag nélkül) */
  name: string
  /** az elhangzott alak (normalizálva) – a jelzés kulcsa és a szinonima alapja */
  heard: string
  /** a következő alkalomra mondott anyag („Következő ülésben …”): ma nem kerül a felhasznált anyagok közé */
  next: boolean
  /** v2.21 (B-110): az összetett szó, amelynek az anyag az előtagja („parafilmzárás”) */
  word?: string
  /** a nem készleten lévő színű kompozit (pl. A1) */
  shade?: string
  /** v2.22 (B-116): az alapszótárban ismert tömőanyag, amely a törzsadatban nincs (amalgám) */
  fill?: boolean
  /** v2.25 4. pont 3.: ismeretlen márkájú folyékony kompozit – a „flow” szó ne a Gradia Flow-t jelentse */
  flow?: boolean
}
/** irányt, helyet, mennyiséget jelentő szó a „flow” előtt */
const PREP = /^(?:fole|ala|ra|bele|melle|elotte|utana|tetejere|aljara|falara|vegul|kell|kis|keves|nemi|minimal|vekony|vastag|reteg|retegben|fenyre|normal|sima|szines|vilagos|sotet|opak|ujabb|masodik|elso|puszta)/
const FOR = /^(?:alabelel(?:es|o)|belel(?:es|o)|fedes|lefedes|ragasztas|rogzites|cementezes|lezaras|zaras|feltoltes|impregnalas|pulpasapka)(nek|re|hoz|hez|kent)?$/
const PLACE = /^(?:seb|uregebe|ureg|alveolus|csatorna|csatornak|kavitas|pulpakamra|csontdefektus|defektus|mutetiterulet)(?:be|ba|re|ra)?$/
const UNIT = /^(?:darab|db|adag|kapszula|ampulla|csepp|tubus|fiola|lap|csik|ml|gramm|csomag)(?:ot|t|at|nyi)?$/
/** önmagában is anyagot jelentő utótag; illetve (nagybetűs márkanév után) a már ismert anyagnevek */
const NOUN_NEW = /^(?:sealer|siler|liner|biomaterial)/, NOUN_KNOWN = /^(?:cement|paszt|gel|membran|gyanta|lakk|kompozit|tomoanyag|granulatum|anyag|csontpotlo|fonal)/
const GLUE_VERB = /^(?:be|fel|le|ki)?(?:ragaszt|rogzit|cementez|tom(?:t|es)|tolt|fed|zar|alabelel|belel|potol|impregnal)/
const USE_VERB = /^(?:fel)?hasznal|^applikal/, PUT_VERB = /^(?:be|fel|ra)?(?:tettem|tettunk|helyez|kerul|tesz|rak)/
/** itt véget ér az anyagnév: kötőszó, névelő, ige, időhatározó */
const BREAK = new Set('es meg majd a az is illetve valamint ezutan utana kerult lett volt van ma most mar nem csak vagy de hogy mert amit aztan egy ket harom kesz lesz'.split(' '))
const VERBISH = /(?:t(?:am|em|om|unk|uk)|j[ua]k|ni|va|ve|odott|edett)$/, ADVERB = /[a-z]{4,}(?:san|sen|lag|leg|kent|kor)$/
const NOT_MAT = /^(?:mikroszkop|lampa|tukor|szonda|csipesz|fogo|emelo|furo|turbina|lezer|motor|keszulek|muszer|maszk|kamera|szkenner|nagyito|lupe|segitseg|modszer|technika|asszisz|radiogr|operacio|nyomas|vizhut|hutes|ero|kez|ujj)/
/** v2.23 (B-127): művelet, elvont szó a felsorolásban („… és várakozás”) – nem anyagnév */
const ACTION = /[a-z]{3,}(?:as|es|asa|ese|ast|est|asra|esre|assal|essel|sag|seg|elem|alom|szunet)$/
/* B-170: igealak, igéből levágott csonk és műveletnév nem anyagnév-jelölt */
const PARTICLE = 'meg|el|ki|be|le|fel|fol|at|ra|ossze|vissza|oda'
/** egytagú -t végű múlt idők (ragozva is); igekötővel vagy anélkül */
const IRREG = new RegExp(`^(?:${PARTICLE})?(?:volt|lett|ment|jott|tortent|maradt|kerult|sikerult|keszult|folyt|allt|mult|telt|halt|kelt|fajt|szunt|kezdt|hasznalt)(?:a|e|ak|ek|am|em|uk|unk)?$`)
/** szabályos múlt idő („-tt”), illetve „-ult / -ült” */
const PAST = /^[a-z]{2,}(?:tt(?:a|e|ak|ek|am|em|uk|unk)?|ult(?:a|ak|am|unk)?)$/
/** igekötős, egy -t jelű múlt idő („megvizsgalt”, „kimaradt”); a „benzokaint” nem: a tő nem kezdődhet mássalhangzó-torlódással */
const PREFIXED_PAST = new RegExp(`^(?:${PARTICLE})(?=[aeiou]|(?:sz|cs|zs|gy|ny|ty|ly|[b-df-hj-np-tv-z])[aeiou])[a-z]+(?:[ae]l|[aeio]n|[aeo]r|aj|ad)t(?:a|e|ak|ek|am|em|uk|unk)?$`)
const PARTICLE_ONLY = new RegExp(`^(?:${PARTICLE})$`)
/** igekötő, múlt idejű alak vagy annak a -t nélküli csonkja („megvol”, „megtorten”) */
export const isVerbForm = (w: string) => PARTICLE_ONLY.test(w) || IRREG.test(w) || PAST.test(w) || PREFIXED_PAST.test(w) || (w.length >= 5 && IRREG.test(w + 't'))
/** orvosi eljárás neve (az „érzéstelenítő”, „anesztetikum” anyag marad) */
const PROCEDURE = /^(?:anesztez|erzestelenit(?:es|eni|ve)|analgez|[a-z]+(?:tomia|plasztika|szkopia|grafia|terapia))/
const isShade = (w: string) => /^[a-d][1-4]$/.test(w) || (/^[modvblip]{1,5}$/.test(w) && new Set(w).size === w.length)

const stripHy = (w: string) => w.replace(/-[a-z]{1,4}$/, '')
/** a -val / -vel hasonult és a tárgyrag levágása */
export function matStem(w: string, instr: boolean, acc: boolean): string {
  if (/-[a-z]{1,4}$/.test(w)) return stripHy(w)
  if (instr) {
    // v2.25 (B-146): a hibásan hasonult alak is („pluszsal”)
    let m = /^(.{2,})(?:ssz|szs)(?:al|el)$/.exec(w); if (m) return m[1] + 's'
    m = /^(.{2,}(?:cs|gy|ny|ty|ly|zs|[b-df-hj-np-tv-z]))v(?:al|el)$/.exec(w); if (m) return m[1]!
    m = /^(.{2,}?)([b-df-hj-np-tv-z])\2(?:al|el)$/.exec(w); if (m) return m[1]! + m[2]!
    m = /^(.{2,}[aeiou])v(?:al|el)$/.exec(w); if (m) return m[1]!
  }
  if (acc) { const m = /^(.{2,}[aeioulnrsz])t$/.exec(w) || /^(.{3,}[b-df-hj-np-tv-z])(?:ot|et|at)$/.exec(w); if (m) return m[1]! }
  return w
}
/** a névből diktálási kulcsszó: „fuji* plus*” */
export const matKw = (s: string) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(Boolean).map(w => (w.length >= 3 && /[a-z]$/.test(w) ? w + '*' : w)).join(' ')

function knownWord(w0: string, vocab: Vocab): boolean {
  const w = stripHy(w0)
  if (w.length < 2 || /^\d/.test(w) || w.startsWith('qx') || isShade(w) || NUMW[w] !== undefined || ordinalOf(w) || cardinalTooth(w) || STOP.has(w) || SOUND_STOP.has(w)) return true
  if (/^(?:tizen|huszon|harminc|negyven|otven|hatvan|hetven|nyolcvan|fog|tejfog|gyoker|csatorna|extrak|seb|ureg|alveol|kavit|csont|me[sz]i|di[sz]{1,2}t|okklu|bukk|veszt|lingv|palat|alabel|belel|fed)/.test(w)) return true
  if (vocab.parts.some(p => (p.endsWith('*') ? p.length >= 4 && w.startsWith(p.slice(0, -1)) : p.length >= 5 ? w.startsWith(p) : w === p))) return true
  // a félrehallott, de a szótárhoz közeli szót a meglévő egyeztetés kezeli (kérdés / automatikus javítás)
  return w.length >= 6 && nearest(w, vocab.entries, 0.8, 1).length > 0
}
/** v2.21 (B-110): összetett szó, amelynek előtagja anyag („…zárás”, „…fedés”, „…tömés”, „…csík”) */
const COMPOUND = /^([a-z]{4,}?)-?(?:le|be|el)?(?:zaras|fedes|tomes|csik|szalag|folia|(?:ala)?beleles)(?:[a-z]{0,6})$/
/** az előtag nem anyag: hely, irány, jelző, eljárás („fissuratömés”, „harapászárás”, „hézagzárás”) */
const PRE_STOP = /^(?:fedo|gyoker|csatorn|barazd|fi[sz]{1,3}ur|ideiglenes|vegleges|atmeneti|provizori|hezag|diaszt|foghezag|res|resz|reszleges|teljes|perem|szel|szeli|szelzar|ajak|ajk|szaj|arc|arcureg|harapas|seb|bor|nyalkahart|iny|lebeny|perforaci|fisztul|sipoly|kontakt|apex|apik|csucs|koron|kavit|pulpa|dentin|csont|felszin|felulet|nyak|front|orlo|kisorlo|nagyorlo|metszo|szemfog|tejfog|direkt|indirekt|dupla|kett|egy|ket|harom|tobb|also|felso|kulso|belso|bukkal|okkluz|approx|mezial|disztal|teszt|szin|jelzo|mero|polir|csiszol|matrica|elokeszit|hermetik|marginal|eszteti|sajat|elzar|nyom|vakuum|legmentes)/
const OLD_CTX = /^(?:regi|elavult|korabbi|eltavolit|kivet|kiszed|lecser|csere|cserel|kies|letor|eltor|torott|kitor)/
/** az összetett szó ismeretlen anyag-előtagja, különben null */
export function compoundMat(w: string, vocab: Vocab): string | null {
  const p = COMPOUND.exec(w)?.[1]
  return p && !PRE_STOP.test(p) && !NOT_MAT.test(p) && !knownWord(p, vocab) ? p : null
}
/** v2.25: a törzsadatban lévő „… flow” márka félrehallott alakja („Grdia Flow”) – nem új anyag; a márka kulcsszava, különben null */
export function flowBrand(w: string, kws: string[]): string | null {
  const l = [...new Set(kws.map(norm).filter(k => /^[a-z]{5,}\*? flow/.test(k)).map(k => k.split(' ')[0]!.replace(/\*$/, '')))].filter(k => !/^(?:folyekony|kompozit)/.test(k))
  return w.length < 4 ? null : l.map(k => ({ k, d: lev(w, k) })).filter(x => x.d <= (x.k.length > 6 ? 2 : 1)).sort((a, b) => a.d - b.d)[0]?.k || null
}
/** az anyagként elhangzó, a törzsadatok között nem szereplő nevek; `text`: normalizált szöveg (írásjelekkel), `orig`: az eredeti írásmódhoz */
export function findNewMaterials(text: string, orig: string, vocab: Vocab, items: Item[] = [], types: TreatmentType[] = []): MatMention[] {
  const out: MatMention[] = []
  const O = (orig.match(/[\p{L}\d]+(?:-[\p{L}\d]+)*/gu) || []), ON = O.map(w => norm(w))
  const starts = new Set<string>((orig.match(/(?:^|[.!?]\s+)[\p{L}\d]+/gu) || []).map(x => norm(x.replace(/^[^\p{L}\d]+/u, ''))))
  const origOf = (w: string) => { const k = ON.indexOf(w); return k >= 0 ? O[k]! : w }
  const caps = (w: string) => { const o = origOf(w); return /^\p{Lu}{2,}/u.test(o) || (/^\p{Lu}/u.test(o) && !starts.has(w)) }
  const unk = (w: string | undefined) => !!w && !knownWord(w, vocab) && !BREAK.has(w) && !NOT_MAT.test(w) && !PROCEDURE.test(w) && (caps(w) || (!VERBISH.test(w) && !ADVERB.test(w) && !isVerbForm(stripHy(w))))
  /** v2.23 (B-127): a felsorolás ismert (törzsadatban lévő) anyaga */
  const isMat = (w: string) => items.some(it => (it.kw || []).some(k => { const n = norm(k); return n.endsWith('*') ? n.length >= 4 && stripHy(w).startsWith(n.slice(0, -1)) : stripHy(w) === n }))
  for (const sent of text.split(/[.!?;\n]+(?!\d)/)) {
    const next = /kovetkezo alkalom|jovo (?:het|honap)|jovohet/.test(sent)
    let inherit = false
    const segs = sent.split(/[,:]+/).map(s => s.match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) || [])
    segs.forEach((W, si) => {
      if (W.some(w => /^(?:nem|megsem|nelkul|elmarad)/.test(w))) return
      /** v2.24 (B-131): a művelet / anyag utáni mondatrész csak nevek felsorolása („…, Guidor és Fuzykon”) */
      const pure = si > 0 && segs[si - 1]!.some(w => isMat(w) || /huzas|tomes|implant|augment|varr|kezeles/.test(w)) && W.join(' ').split(/ (?:es|meg|valamint|plusz) /).every(g => g.split(' ').every(w => isMat(w) || (caps(w) && unk(w)) || !!matNameAt([w], 0)))
      for (let i = 0; i < W.length; i++) {
        // v2.25 4. pont 3.: ismeretlen márkanév + „flow” külön anyag (nem a Gradia Flow); közönséges szó („fölé flow”, „kevés flow”) nem márkanév
        if (/^flow/.test(W[i + 1] || '') && unk(W[i]) && !flowBrand(W[i]!, vocab.mats || []) && !PREP.test(W[i]!) && !W.some(w => OLD_CTX.test(w))) {
          const b = origOf(W[i]!), heard = `${W[i]} ${W[i + 1]}`
          if (!out.some(m => m.heard === heard)) out.push({ name: `${b.charAt(0).toUpperCase()}${b.slice(1)} Flow`, heard, next, flow: true })
          inherit = true; i++; continue
        }
        // v2.24 (B-131): ismert anyagnév szövegkörnyezet nélkül is („15-ös foghúzás, PRF és sticky bone.”)
        const mn = W.some(w => OLD_CTX.test(w)) ? null : matNameAt(W, i)
        if (mn && !mn.heard.split(' ').every(w => knownWord(w, vocab))) {
          if (!out.some(m => m.heard === mn.heard)) out.push({ name: mn.name, heard: mn.heard, next })
          inherit = true; i = mn.to; continue
        }
        // v2.25 (B-143): különírva is („teflon zárás”)
        const pre = compoundMat(W[i]!, vocab) || (W[i + 1] && COMP_TAIL.test(W[i + 1]!) ? compoundMat(W[i]! + W[i + 1]!.replace(/^(?:le|be|el)(?=zar|fed)/, ''), vocab) : null)
        if (pre) {
          const name = origOf(W[i]!).slice(0, pre.length)
          if (!W.some(w => OLD_CTX.test(w)) && !out.some(m => matKw(m.name) === matKw(name))) out.push({ name: name.charAt(0).toUpperCase() + name.slice(1), heard: pre, next, word: W[i]! })
          inherit = false; continue
        }
        // B-170: a főnevesült művelet („-ás / -és”) csak anyagnévi utótag előtt lehet anyag jelzője („… paszta”)
        const action = !!W[i] && !caps(W[i]!) && ACTION.test(stripHy(W[i]!)) && !NOUN_KNOWN.test(W[i + 1] || '') && !NOUN_NEW.test(W[i + 1] || '')
        if (action || !unk(W[i])) { if (!/^(?:es|meg|valamint|plusz|a|az)$/.test(W[i]!) && !knownWord(W[i]!, vocab)) inherit = false; continue }
        const p1 = W[i - 1] || '', p2 = W[i - 2] || ''
        const before = /^(?:egy|kis|keves|a|az)$/.test(p1) ? p2 : p1
        const strong = FOR.test(before) || PLACE.test(before) || (i === 0 && si > 0 && segs[si - 1]!.length === 1 && FOR.test(segs[si - 1]![0]!))
        let j = i
        while (j + 1 < W.length && j - i < 2 && (unk(W[j + 1]) || NOUN_NEW.test(W[j + 1]!) || (strong && !BREAK.has(W[j + 1]!) && !GLUE_VERB.test(W[j + 1]!) && STOP.has(W[j + 1]!) && j + 2 === W.length))) j++
        const last = W[j]!, n1 = W[j + 1] || ''
        const instr = /(?:val|vel|([b-df-hj-np-tv-z])\1(?:al|el)|(?:ssz|szs)(?:al|el)|[b-df-hj-np-tv-z]v(?:al|el))$/.test(last)
        const glueNear = [W[j + 1], W[j + 2], p1, p2].some(w => !!w && GLUE_VERB.test(w))
        const acc = /t$/.test(last)
        const phraseCaps = W.slice(i, j + 1).some(caps)
        // ismert anyag után „és”-sel: „PRF és sticky bone” – a mondatrész végéig tartó név, művelet / köznapi szó nem
        const listed = /^(?:es|meg|valamint|plusz)$/.test(p1) && isMat(p2) && !W.slice(i, j + 1).some(w => ACTION.test(stripHy(w))) && (!n1 || GLUE_VERB.test(n1) || USE_VERB.test(n1) || PUT_VERB.test(n1) || BREAK.has(n1))
        // v2.24 (B-131): a felsorolás önálló tagja idegen írásképű (márkanévszerű) névvel, kezelést mondó mondatban
        const alone = (i === 0 || /^(?:es|meg|valamint|plusz)$/.test(p1)) && (!n1 || /^(?:es|meg|valamint|plusz)$/.test(n1)) && (W.slice(i, j + 1).some(foreignWord) || (phraseCaps && pure)) && !W.slice(i, j + 1).some(w => ACTION.test(stripHy(w)))
          && segs.some(g => g.some(w => /^(?:\d|.*(?:huzas|tomes|implant|augment|varr|korona|kezeles))/.test(w) || isMat(w)))
        // v2.25 (B-145): önálló, csupa ismeretlen névből álló mondatrész szakmai mondatrész után („…, Guidor.”, „Guidor.”)
        const solo = i === 0 && j === W.length - 1 && bareName(W.join(' '), vocab) && !W.some(w => ACTION.test(stripHy(w))) && si > 0 && segs.slice(0, si).some(g => clinicalWords(g.join(' ').replace(/-/g, ' '), vocab))
        const cue = strong || solo || listed || alone || (inherit && /^(?:es|meg|valamint|plusz)$/.test(p1))
          || (UNIT.test(p1) && (/^\d+$/.test(p2) || NUMW[p2] !== undefined || p2 === 'kis'))
          || W.slice(i, j + 1).some(w => NOUN_NEW.test(w)) || (phraseCaps && NOUN_KNOWN.test(n1))
          || (instr && glueNear)
          || ((acc || /^felhasznalva/.test(n1)) && (USE_VERB.test(n1) || USE_VERB.test(p1)))
          || (phraseCaps && (PUT_VERB.test(n1) || PUT_VERB.test(p1)))
          // önálló mondatrész márkanévvel, anyag / művelet után („…, ragasztás, Fuji Plus.”)
          || (phraseCaps && i === 0 && j === W.length - 1 && si > 0 && segs[si - 1]!.some(w => (w.length > 4 && vocab.parts.some(p => p.endsWith('*') && p.length > 5 && w.startsWith(p.slice(0, -1)))) || GLUE_VERB.test(w)) && !/^(?:doktor|dr|neni|bacsi)/.test(W[j + 1] || ''))
        const noun = phraseCaps && NOUN_KNOWN.test(n1) && !NOUN_NEW.test(last)
        const end = noun ? j + 1 : j
        if (cue) {
          const heard = W.slice(i, end + 1).map(stripHy).join(' ')
          const ws = W.slice(i, end + 1).map((w, k, l) => { const o = origOf(w), st = k === l.length - 1 ? matStem(w, instr || noun, acc && !strong) : stripHy(w); const n = o.slice(0, st.length); return st !== w && /v(?:al|el)$/.test(w) ? n.replace(/á$/, 'a').replace(/é$/, 'e') : n })
          // a mondat közben nagybetűs márkanév további ismeretlen szava is nagybetűs („Fuji pluszsal” → „Fuji Plus”)
          const brand = ws.length > 1 && caps(W[i]!) && !starts.has(W[i]!) && !W.slice(i + 1, end + 1).some(w => NOUN_NEW.test(w) || NOUN_KNOWN.test(w))
          const name = (brand ? ws.map(w => w.charAt(0).toUpperCase() + w.slice(1)) : ws).join(' ')
          if (!out.some(m => m.heard === heard || matKw(m.name) === matKw(name))) out.push({ name: name.charAt(0).toUpperCase() + name.slice(1), heard, next })
          inherit = true
        } else inherit = false
        i = end
      }
    })
  }
  // v2.22 (B-116): kimondott, de a törzsadatban nem szereplő tömőanyag (amalgám); a régi tömés cseréje, eltávolítása nem
  if (items.length) for (const sent of text.split(/[.!?;\n]+(?!\d)/)) for (const seg of sent.split(/[,:]+/)) {
    const W = seg.match(/[a-z0-9]+/g) || []
    if (W.some(w => OLD_CTX.test(w) || /^(?:nem|megsem|nelkul|elmarad)/.test(w))) continue
    for (const [re, name] of FILL_NEW) {
      const heard = norm(name)
      if (!W.some(w => re.test(w)) || out.some(m => matKw(m.name) === matKw(name)) || items.some(i => (i.kw || []).some(k => re.test(norm(k))))) continue
      out.push({ name, heard, next: /kovetkezo alkalom/.test(sent), fill: true })
    }
  }
  // a kompozit diktált színe nincs készleten (pl. A1): ugyanúgy új anyag
  if (items.length) {
    const have = new Set(items.map(compositeShade).filter(Boolean))
    const fill = types.some(t => t.id === 'tomes' && !t.off)
    if (have.size && fill) for (const sent of text.split(/[.!?;\n]+(?!\d)/)) {
      if (!/kompozit|gradia|(?<![a-z])tom(?:es|tem|tuk)/.test(sent) || /koron|(?<![a-z])hid(?![a-z])|hej|veneer|uvegion/.test(sent)) continue
      for (const m of sent.matchAll(/(?<![a-z0-9])([a-d])-?([1-4])([.,]5)?(?![0-9a-z])/g)) {
        const sh = `${m[1]!.toUpperCase()}${m[2]}${m[3] ? ',5' : ''}`
        if (!have.has(sh) && !out.some(x => x.shade === sh)) out.push({ name: `Kompozit tömőanyag ${sh}`, heard: `kompozit ${sh.toLowerCase()}`, next: /kovetkezo alkalom/.test(sent), shade: sh })
      }
    }
  }
  return out
}
/** a legközelebbi meglévő anyagok (félrehallott névhez): hasonló név vagy kulcsszó elöl */
export function nearItems(heard: string, items: Item[], n = 2): Item[] {
  const h = norm(heard).replace(/[^a-z0-9]/g, '')
  return items.map(it => ({ it, s: Math.max(...[norm(it.name).split(/[ ,(]/)[0]!, ...(it.kw || []).map(k => norm(k).replace(/[*\s]/g, ''))].filter(k => k.length >= 4).map(k => similarity(h, k)), 0) }))
    .filter(x => x.s >= 0.5).sort((a, b) => b.s - a.s).slice(0, n).map(x => x.it)
}
const sameName = (a: string, b: string) => norm(a).replace(/\s+/g, ' ').trim() === norm(b).replace(/\s+/g, ' ').trim()
export const NEW_GROUP = 'Új anyagok (diktálásból)'
/** 4. pont 5., 8.: az új anyag a törzsadatba, „adatai hiányosak” jelöléssel (egység, ár, készlet nélkül); azonos nevű meglévő anyagnál csak a szinonima */
export function addHeardMaterial(db: Pick<DB, 'items'>, name: string, heard: string, uid: () => string, shade?: string): Item {
  const ex = db.items.find(i => sameName(i.name, name))
  if (ex) { learnMatSynonym(ex, heard); return ex }
  const base = shade ? db.items.find(i => i.id === 'komp') : undefined
  // v2.22 (B-116): az új tömőanyag a csomag kompozitja helyett fogy
  const fill = !!fillName(norm(heard)), fillGroup = fill ? db.items.find(i => i.id === 'komp')?.group : undefined
  const it: Item = { id: 'i' + uid(), siteId: db.items[0]?.siteId || SITE_ID, group: base?.group || fillGroup || NEW_GROUP, name: name.trim(), unit: base?.unit || 'db', target: 1, stock: 0, lead: 7, price: 0, supplier: '',
    kw: shade ? ['kompozit*', 'gradia*'] : [...new Set([matKw(name), matKw(heard)].filter(Boolean))], generic: false, maxPer: null, replaces: shade || fill ? 'komp' : null, incomplete: true }
  db.items.push(it); return it
}
/** 4. pont 7.: a hallott alak a meglévő anyag szinonimája lesz */
export function learnMatSynonym(it: Item, heard: string) { const k = matKw(heard); if (k && !it.kw.includes(k)) it.kw.push(k) }
