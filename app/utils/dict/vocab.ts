// A felismert szavak szókészlete: mit ismer a program (kulcsszavak, szótár, kódtáblák), és mi kerül az „Ismeretlen kifejezések” közé / a hasonlósági egyeztetésbe.
import { norm } from '../dates'
import { kwPartMatch, NUMW } from '../parser'
import { baseWords, FILLER_FORMS } from './base'
import type { Item, StatusDef, TreatmentType } from '../types'
import type { VocabEntry } from './similar'

/** v2.20 (B-106): köznapi szavak (ékezet nélkül) */
const COMMON_WORDS = 'egyutt egyuttal egyszerre egyszer ketszer haromszor kulon kulonben kozosen ossze vissza tovabb tovabba ismet ujra ujbol szepen gyorsan lassan finoman alaposan megfeleloen megfelelo teljesen teljes reszben egesz egeszen korabban korabbi kesobb kesobbi jelenleg jelenlegi azonnal rogton folyamatosan pedig ugyanis ugyanakkor ugyancsak ugyanolyan ugyanaz ugyanott peldaul altalaban valoszinuleg esetleg esetben eseten miatt mellett kozul kozott korul ellen alapjan segitsegevel kereszttul keresztul '
  + 'amely amelyet amelyik amikor ameddig amennyiben ahogy ahol ilyen olyan ennek annak ebben abban ehhez ahhoz ezert azert ekkor ezzel azzal ezek azok ezeket azokat mindez valami valamennyi barmi senki mindenki masik masikat tobbi tobbit osszes mindharom '
  + 'reggel delelott delutan este hetfo kedd szerda csutortok pentek szombat vasarnap januar februar marcius aprilis majus junius julius augusztus szeptember oktober november december '
  + 'allapot allapota helyzet helyen helyere felirat kerdes kerdeztem mondta mondtam beszeltunk megbeszeltuk tajekoztattam elmondtam latszik lathato lattam ereztem erezte szeretne szeretnenk kivanja kerte kertem varjuk vartunk vartam indult folytattuk kezdtuk kezdjuk befejezett sikeres sikeresen sikerult komplikacio '
  + 'asszony ferfi gyerek gyermek szulo szuloje anyuka apuka csalad orvosnal rendeloben rendelobe rendelo idopont idopontot idopontra ulesben ulesen ulesre ules atadas atadasa atadjuk kodjelu jelu kodu jelzesu szamu gondosan ovatosan szukseg hianyaban fajdalom fajdalmat fajdalmas fajdalmatlan erzekeny erzekenyseg duzzanat '
  + 'beteg beteget betegnek kontrollra visszajon visszarendeltem receptet gyogyszert antibiotikum antibiotikumot fajdalomcsillapito fajdalomcsillapitot oblogetes hideg meleg puha kemeny etel italt enni inni dohanyzas dohanyozni naponta hetente orankent fogmosas '
  + 'kihelyezve eltavolitva felhelyezve behelyezve elkeszult keszult elkeszitve keszitettunk keszitettem vizsgalat vizsgalatot megvizsgaltam ellenoriztem ellenoriztuk beallitottam beallitottuk igazitottam becsiszoltam becsiszoltuk kiszaritottam izolaltam izolalas jelentkezik jelentkezett erkezett '
  + 'csatorna csatornak csatornat csatornakat csatornaban csatornaba csatornaja kerult kerultek kedves pulpa pulpat pulpara pulpaban '
  + 'szinnel szinu szinben fognal fogszinnel kapcsolat beszed pulpitisz pulpitis periodontitis gingivitis parodontitis diagnozis '
  + 'tagmeret gyokernev kitagitva beleles potlassal'
export interface VocabCtx { items: Item[]; types: TreatmentType[]; statusDict: StatusDef[] }

const SURFACE_WORDS = ['mezialis', 'mesialis', 'disztalis', 'distalis', 'okkluzalis', 'occlusalis', 'incisalis', 'inciziv', 'vesztibularis', 'bukkalis', 'buccalis', 'labialis', 'lingualis', 'palatinalis', 'oralis', 'ragofelszin', 'metszoel']
const LATIN_TOOTH = ['bolcsessegfog', 'tejfog', 'jobb', 'bal', 'felso', 'also', 'romai', 'kisorlo', 'nagyorlo', 'metszofog', 'szemfog', 'egyes', 'kettes', 'harmas', 'negyes', 'otos', 'hatos', 'hetes', 'nyolcas']
/** gyakori magyar (nem szakmai) szavak: ezeket sosem tekintjük ismeretlen kifejezésnek */
export const STOP = new Set(('hogy akkor aztan ezutan utana majd mert mint vagy illetve valamint tehat viszont azonban szinten mindket minden semmi nincs nincsen volt lett lesz van vannak kell kellett kellene lehet fogok fogot fogat fogon fogra fogak fogakat fogaknal fogazat panasz panaszt panaszmentes panaszos paciens paciensnek paciensnel orvos kezeles kezelest kezelesre kezelesben kezelt kezelnek '
  + 'alkalom alkalommal alkalmazva alkalmaztam csinaltam csinaltunk csinaltuk elvegeztem elvegeztuk elvegeztunk megcsinaltam megcsinaltuk tortent kezdodott befejeztem befejeztuk folytatjuk folytatom jovo jovoheten hetek napon belul mulva honap honapon utan elott kozben alatt felett mellett mellett '
  + 'szamara reszere resz resze reszen reszet oldal oldalon oldalt oldali felszin felszinen felszinre felszinek felszint kerem kerek kertem kerunk kerjuk koszonom egeszseges rendben jol jobb jobban rosszabb enyhe erosen eros kisebb nagyobb nagyon eleg kicsit sokat keveset tobbet darab darabot adag adagot kozepso elso masodik harmadik negyedik otodik hatodik hetedik nyolcadik '
  // v2.20 (B-106): gyakori köznapi szavak – nem indítanak szó-egyeztető kérdést, és nem számítanak új anyagnak sem
  + COMMON_WORDS)
  .split(/\s+/))

export interface Vocab {
  entries: VocabEntry[]
  parts: string[]
  isKnown(tok: string): boolean
  /** v2.25: a kezeléstípusok és az anyagok teljes (több szavas) kulcsszavai – a tagoláshoz */
  ops?: string[]
  mats?: string[]
}
let cache: { key: string; v: Vocab } | null = null

export function buildVocab(ctx: VocabCtx): Vocab {
  const key = ctx.items.map(i => i.id + (i.kw || []).join()).join('|') + ctx.types.map(t => t.id + (t.off ? '-' : '') + (t.kw || []).join()).join('|') + ctx.statusDict.map(d => d.id + d.kw.join()).join('|')
  if (cache?.key === key) return cache.v
  const parts = new Set<string>(), exact = new Set<string>()
  const entries: VocabEntry[] = []
  const add = (raw: string, label: string, cat: string) => norm(raw).trim().split(/\s+/).forEach((p, _i, all) => {
    if (!p) return
    // B-044: a számmal kezdődő többszavas kulcsszó („30 g*”) csak egészként illeszkedik (az értelmezőben) – a szóelemei nem tesznek ismertté
    // önálló szavakat (a „g*” minta minden g-vel kezdődő szót ismertnek venne, és elmaradna a félrehallott szó ⚠ jelzése);
    // többszavas kulcsszóban a 3 betűnél rövidebb tövű mintarész („harmincas tu*” → „tu*”) sem
    if (all.length > 1 && (/^\d/.test(all[0]!) || (p.endsWith('*') && p.length - 1 < 3))) return
    parts.add(p)
    const w = p.replace(/\*$/, '')
    if (w.length >= 5) entries.push({ word: w, label: label || w, cat })
  })
  ctx.items.forEach(i => (i.kw || []).forEach(k => add(k, k.replace(/\*$/, ''), 'anyag')))
  ctx.types.filter(t => !t.off).forEach(t => (t.kw || []).forEach(k => add(k, k.replace(/\*$/, ''), 'művelet')))
  ctx.statusDict.forEach(d => d.kw.forEach(k => add(k, k.replace(/\*$/, ''), 'fogállapot')))
  SURFACE_WORDS.forEach(w => add(w, w, 'felszín'))
  LATIN_TOOTH.forEach(w => add(w, w, 'fogszám'))
  baseWords(ctx.types.filter(t => !t.off).map(t => t.name)).forEach(b => { parts.add(b.word); entries.push({ word: b.word, label: b.label, cat: b.cat }) })
  FILLER_FORMS.forEach(f => f.split(/\s+/).forEach(p => exact.add(p)))
  Object.keys(NUMW).forEach(w => exact.add(w))
  STOP.forEach(w => exact.add(w))
  const list = [...parts]
  const v: Vocab = {
    entries, parts: list,
    ops: ctx.types.filter(t => !t.off).flatMap(t => (t.kw || []).map(norm)), mats: ctx.items.flatMap(i => (i.kw || []).map(norm)),
    isKnown(tok) {
      if (tok.length < 5 || /\d/.test(tok) || tok.startsWith('qx') || exact.has(tok)) return true
      return list.some(p => (p.endsWith('*') ? tok.startsWith(p.slice(0, -1)) : kwPartMatch(tok, p)))
    },
  }
  cache = { key, v }
  return v
}
