// Demó v2.10 – gyűjtő v2.10 2. pont: a diktálási lefedettségi lista (LF-001–LF-028) a Diktálás-labor tesztkészletébe (szöveges, „hang nélkül” tételek)
// és a lefedettség-összesítő (✓ / részben / ✗ / téves darabszám és arány, kategóriánként és fejlesztési körönként). Tiszta, tesztelhető függvények.
// Forrás: Molio_diktalasi_lefedettseg (Google Sheets: Összesítő + Lefedettség lap); a „jelenlegi eredmény” oszlop a v2.9 (a60e217) állapota.
// v2.11a (gyűjtő v2.11 2. pont): a v2.10 helyőrző azonosítói a végleges kezeléstípus- / anyag- / állapot-azonosítókra cserélve
// (pl. panoramarontgen → opg, uvegionomer → gic, korona-rogzites → cementezes); LF-010: a fluoridlakk fluoridálás is (2. pont (d)); LF-027 a (e) körbe került.
import { toothLabel } from './teeth'
import type { Item, StatusDef, TreatmentType } from './types'
import type { SetFacts, SetItem } from './labSet'
import { analyze, analyzeItems, analyzeStatus, negatedFacts, removalNotes, rootStepLines } from './parser'
import { insertLines, negNotes } from './v219b'
import { preprocess } from './dict/pipeline'
import type { Vocab } from './dict/vocab'
import { contentFilter } from './v26'
import { freeStatements, type FreeCat } from './v210'
// v2.11c (gyűjtő v2.11 13. és 14. pont): +3 példamondat a több diktálás összefűzéséhez (LF-035–037); minden sorhoz elvárt összefoglaló-sor (`sum`),
// a pontosítás („nem, a 37-es”, „mégis három ampulla”) a felismerésben is érvényes; `lfSummary`: az összefoglaló a kezeléssel azonos lánccal (AI nélkül).
import { rangeLabel, rangePairKey, treatStatus } from './v211'
import { toothShades } from './v221'
import { anesthFacts, detailFacts, doneShades, dropAnesthDone, diagLine, withShade, diagnoses, eventSentences, extraKinds, infoFacts, isShadeOnly, sentenceDetails, shadePlan, wantsShade } from './v211b'
import { freeLine, freeSection, stmtId } from './v210'
import { statusFindingLine, summarySkeleton, type SummaryLine } from './v26'
// v2.12b (gyűjtő v2.12 2. pont): parodontális státusz – az egymondatos lelet (LF-021) és a parodontális diktálás (LF-038–041)
import { mentionFacts, mentionLine, perioFacts, perioLine, perioMentions, perioRun } from './perio'
import { routeDictation, splitStatus, statusOfSentences } from './v212c'
import { corrections, correctedLine, dedupeStmts, dedupeTexts, statusNameOf, sumCoverage, sumVerdict, type SumCounts, type SumExpect, type SumVerdict } from './v211c'

/** a lefedettség értékelésének kategóriái (a labor fogászati adat-kategóriáinál bővebb: elvégzett ↔ javasolt, diagnózis, összefoglaló / jegyzet) */
export const LF_CATS = ['fogszám', 'felszín', 'elvégzett', 'javaslat', 'anyag', 'mennyiség', 'állapot', 'diagnózis', 'összefoglaló'] as const
export type LfCat = typeof LF_CATS[number]
export type LfFacts = Partial<Record<LfCat, string[]>>
export type LfVerdict = '✓' | 'részben' | '✗' | 'téves'
export const LF_VERDICTS: LfVerdict[] = ['✓', 'részben', '✗', 'téves']
export interface LfRow { id: string; cat: string; text: string; expect: string; target: string; baseline: LfVerdict; baselineNote: string; round: string; facts: LfFacts
  /** v2.11c 14. pont: elvárt összefoglaló-sor (szakasz + tartalom + kulcsadatok) */
  sum?: SumExpect
  /** v2.19b (10. pont): a nem várt (téves) adatok – ha kijön, a sor „téves” (pl. a tagadott foghúzás, a levont érzéstelenítő) */
  absent?: LfFacts }
/** a tesztkészlet-tételhez csatolt lefedettségi adatok */
export interface LfMeta { id: string; cat: string; expect: string; target: string; round: string; baseline: LfVerdict; facts: LfFacts; sum?: SumExpect; absent?: LfFacts }

const R = (id: string, cat: string, text: string, expect: string, target: string, baseline: LfVerdict, baselineNote: string, round: string, facts: LfFacts, absent?: LfFacts): LfRow => ({ id, cat, text, expect, target, baseline, baselineNote, round, facts, ...(absent ? { absent } : {}) })
/** a 28 példamondat (azonosító | kategória | példamondat | elvárt eredmény | hová kerül | jelenlegi eredmény a v2.9-ben | fejlesztési kör) + elvárt adatok */
export const LF_ROWS: LfRow[] = [
  R('LF-001', 'Művelet (kezeléstípussal)', 'Fog harminchat, extrakció.', '36: foghúzás', 'kezelési tétel', '✓', '', '–', { fogszám: ['36'], elvégzett: ['36:huzas'] }),
  R('LF-002', 'Fogszám (kvadránssal)', 'Jobb alsó hatos, gyökérkezelés.', '46: gyökérkezelés', 'kezelési tétel', '✓', '', '–', { fogszám: ['46'], elvégzett: ['46:gyoker'] }),
  R('LF-003', 'Állapot kezelés közben', 'Tejfog hetvenöt, szuvas, tömés.', '75: állapot szuvas; 75: tömés', 'fogállapot + kezelési tétel', 'részben', '75: tömés; a szuvas nem jön ki', '(b)', { fogszám: ['75'], állapot: ['75:szuvas'], elvégzett: ['75:tomes'] }),
  R('LF-004', 'Felszín, anyag, mennyiség', 'Huszonhatos, okkluzális kompozit tömés, két kompozit.', '26 O: tömés; kompozit 2', 'kezelési tétel + anyag', '✓', '', '–', { fogszám: ['26'], felszín: ['26O'], elvégzett: ['26:tomes'], anyag: ['komp'], mennyiség: ['komp=2'] }),
  R('LF-005', 'Anyagváltozat', 'Fog tizenegy, üvegionomer tömés.', '11: tömés, anyag üvegionomer', 'kezelési tétel + anyag', 'részben', 'anyag nélkül', '(d)', { fogszám: ['11'], elvégzett: ['11:tomes'], anyag: ['gic'] }),
  R('LF-006', 'Művelet (kezeléstípus nélkül)', 'Fog harminchat, ideiglenes tömés.', '36: ideiglenes tömés', 'kezelési tétel', 'részben', '36; anyag ideiglenes tömőanyag 1; tétel nincs', '(a)', { fogszám: ['36'], elvégzett: ['36:ideigtomes'] }),
  R('LF-007', 'Művelet (kezeléstípus nélkül)', 'Két ampulla érzéstelenítő, vezetéses érzéstelenítés.', 'vezetéses érzéstelenítés; érzéstelenítő 2', 'kezelési tétel + anyag', 'részben', 'anyag érzéstelenítő 2, tű 1; tétel nincs', '(a)', { elvégzett: ['vezeteses'], anyag: ['amp'], mennyiség: ['amp=2'] }),
  R('LF-008', 'Művelet (kezeléstípus nélkül)', 'Fog harminchat, intraorális röntgen.', '36: intraorális röntgenfelvétel', 'kezelési tétel', 'részben', 'csak 36', '(a)', { fogszám: ['36'], elvégzett: ['36:rtg'] }),
  R('LF-009', 'Művelet (kezeléstípus nélkül)', 'Panorámaröntgen készült.', 'panorámaröntgen (fogtól független)', 'kezelési tétel', '✗', '', '(a)', { elvégzett: ['opg'] }),
  R('LF-010', 'Művelet + anyag', 'Fogkő-eltávolítás, polírozás, fluoridlakk.', 'fogkő-eltávolítás és polírozás; fluoridálás, anyag fluoridlakk', 'kezelési tétel + anyag', 'részben', 'fluoridlakk nem jön ki', '(d)', { elvégzett: ['fogko', 'fluoridalas'], anyag: ['fluorlakk'] }),
  R('LF-011', 'Művelet (kezeléstípus nélkül)', 'Fog tizennégy, lenyomatvétel.', '14: lenyomatvétel', 'kezelési tétel + anyag', 'részben', '14; lenyomatanyag 1; tétel nincs', '(a)', { fogszám: ['14'], elvégzett: ['14:lenyomat'] }),
  R('LF-012', 'Művelet (kezeléstípus nélkül)', 'Fog negyvenhat, varratszedés.', '46: varratszedés', 'kezelési tétel', 'részben', 'csak 46', '(a)', { fogszám: ['46'], elvégzett: ['46:varratszedes'] }),
  R('LF-013', 'Művelet (kezeléstípus nélkül)', 'Fog harminchat, sebvarrás.', '36: sebvarrás', 'kezelési tétel + anyag', 'részben', 'csak 36', '(a)', { fogszám: ['36'], elvégzett: ['36:varras'] }),
  R('LF-014', 'Művelet (kezeléstípus nélkül)', 'Konzultáció.', 'konzultáció (fogtól független)', 'kezelési tétel', '✗', '', '(a)', { elvégzett: ['konzultacio'] }),
  R('LF-015', 'Korona / híd', 'Fog tizenhat, korona rögzítése.', '16: korona rögzítése (cementezés)', 'kezelési tétel + anyag', 'téves', '16: koronaelőkészítés és lenyomatvétel', '(a)', { fogszám: ['16'], elvégzett: ['16:cementezes'] }),
  R('LF-016', 'Állapot kezelés közben', 'Fog huszonegy, törött.', '21: állapot törött / repedt', 'fogállapot', 'részben', 'csak 21', '(b)', { fogszám: ['21'], állapot: ['21:torott'] }),
  R('LF-017', 'Állapot kezelés közben', 'Fog harmincegy, mozgatható.', '31: állapot mozgatható', 'fogállapot', 'részben', 'csak 31', '(b)', { fogszám: ['31'], állapot: ['31:mozgathato'] }),
  R('LF-018', 'Állapot kezelés közben', 'Fog harmincnyolc, retineált.', '38: állapot retineált', 'fogállapot', 'részben', 'csak 38', '(b)', { fogszám: ['38'], állapot: ['38:retinalt'] }),
  R('LF-019', 'Diagnózis', 'Fog harminchat, pulpitisz.', '36: diagnózis pulpitis', 'diagnózis, összefoglaló', 'részben', 'csak 36', 'később', { fogszám: ['36'], diagnózis: ['36:pulpitis'] }),
  R('LF-020', 'Diagnózis', 'Fog harminchat, periapikális elváltozás.', '36: diagnózis periapikális elváltozás', 'diagnózis, összefoglaló', 'részben', 'csak 36', 'később', { fogszám: ['36'], diagnózis: ['36:periapikalis-elvaltozas'] }),
  R('LF-021', 'Parodontológia', 'Fog harminchat, tasakmélység öt milliméter, vérzés.', '36: tasakmélység 5 mm, vérzés', 'parodontális státusz', 'részben', 'csak 36', 'később', { fogszám: ['36'], állapot: ['36:tasakmelyseg-5mm', '36:verzes'] }),
  R('LF-022', 'Fogszín', 'Fogszín A2.', 'fogszín A2', 'kezelési tétel adata, jegyzet', '✗', 'a tartalmi szűrő el is dobja', 'összefoglaló (3. pont)', { összefoglaló: ['egyéb'] }),
  R('LF-023', 'Panasz', 'A páciens hideg-meleg érzékenységre panaszkodik.', 'panasz: hideg-meleg érzékenység', 'jegyzet, összefoglaló', '✓', 'panaszként, összefoglaló „Panasz” sor', 'összefoglaló', { összefoglaló: ['panasz'] }),
  R('LF-024', 'Gyógyszer / utasítás', 'Ibuprofent javasoltam, napi háromszor.', 'gyógyszer-javaslat: ibuprofen, napi 3×', 'jegyzet, összefoglaló, betegtájékoztató', '✗', 'tanácsként nem ismeri fel', 'összefoglaló (3. pont)', { összefoglaló: ['tanács'] }),
  R('LF-025', 'Következő teendő', 'Két hét múlva kontroll.', 'következő teendő: kontroll 14 nap múlva (nem elvégzett)', 'emlékeztető / időpont-javaslat', 'téves', 'elvégzett kontrollként rögzül', '(c)', { javaslat: ['kontroll'] }),
  R('LF-026', 'Javasolt kezelés határidővel', 'A 26-os gyökérkezelése szükséges két héten belül.', 'javaslat: 26 gyökérkezelés, 14 napon belül', 'javasolt kezelés', '✓', '', '–', { fogszám: ['26'], javaslat: ['26:gyoker'] }),
  R('LF-027', 'Korona / híd, fogtartomány', 'Híd tizennégytől tizenhatig.', 'híd 14–16 (pillér 14 és 16, hídtag 15)', 'kezelési tétel, fogállapot', '✗', '', '(e)', { fogszám: ['14', '15', '16'], elvégzett: ['14-16:hid'], állapot: ['15:hidtag'] }),
  R('LF-028', 'Lefolyás / megjegyzés', 'A páciens jól tűrte a beavatkozást.', 'megjegyzés: jól tűrte', 'jegyzet, összefoglaló', '✗', 'a tartalmi szűrő el is dobja', 'összefoglaló (3. pont)', { összefoglaló: ['lefolyás'] }),
  // v2.11b (gyűjtő v2.11 11. pont 7.): új példamondatok – érzéstelenítés részletei, diagnózis, szövődmény, tájékoztatás; „jelenlegi eredmény” = a v2.11a (ea69090) állapota
  R('LF-029', 'Érzéstelenítés', 'Vezetéses érzéstelenítés a negyvenhatoshoz, két ampulla artikain.', 'vezetéses érzéstelenítés (46), artikain 2 ampulla', 'kezelési tétel + anyag, összefoglaló', 'részben', 'tétel és anyag igen; a részletek nem kerülnek az összefoglalóba', 'v2.11b (11. pont)', { fogszám: ['46'], elvégzett: ['vezeteses'], anyag: ['amp'], mennyiség: ['amp=2'], összefoglaló: ['érzéstelenítés'] }),
  R('LF-030', 'Érzéstelenítés', 'Infiltrációs érzéstelenítés a huszonegyes fognál, egy ampulla artikain.', 'infiltrációs érzéstelenítés (21), artikain 1 ampulla', 'anyag, összefoglaló', 'részben', 'anyag igen; a részletek nem kerülnek az összefoglalóba', 'v2.11b (11. pont)', { fogszám: ['21'], anyag: ['amp'], mennyiség: ['amp=1'], összefoglaló: ['érzéstelenítés'] }),
  R('LF-031', 'Diagnózis', 'Fog harminchét, mély szuvasodás.', '37: diagnózis mély szuvasodás (állapot: szuvas)', 'diagnózis, fogállapot, összefoglaló', 'részben', '37: szuvas; diagnózis nincs', 'v2.11b (11. pont)', { fogszám: ['37'], állapot: ['37:szuvas'], diagnózis: ['37:szuvasodas-mely'] }),
  R('LF-032', 'Szövődmény', 'Foghúzás közben letört a gyökércsúcs.', 'foghúzás; megjegyzés (rendkívüli esemény): letört a gyökércsúcs', 'kezelési tétel, összefoglaló', 'részben', 'foghúzás; a szövődmény nem jelölt', 'v2.11b (11. pont)', { elvégzett: ['huzas'], összefoglaló: ['szövődmény'] }),
  R('LF-033', 'Szövődmény', 'A páciens rosszul lett, erősen vérzett.', 'megjegyzés (rendkívüli esemény): rosszul lett, erősen vérzett', 'összefoglaló', '✗', 'csak lefolyásként, szövődményként nem jelölt', 'v2.11b (11. pont)', { összefoglaló: ['szövődmény'] }),
  R('LF-034', 'Tájékoztatás', 'Tájékoztattam a kockázatokról, a páciens beleegyezett.', 'tájékoztatás: a kockázatokról, beleegyezett', 'összefoglaló (Tájékoztatás sor)', '✗', 'a tartalmi szűrő eldobja', 'v2.11b (11. pont)', { összefoglaló: ['tájékoztatás'] }),
  // v2.11c (gyűjtő v2.11 13. pont): több diktálás egy kezelésen belül – pontosítás és ismétlés; „jelenlegi eredmény” = a v2.11b (85b05d3) állapota
  R('LF-035', 'Pontosítás (több diktálás)', 'Fog harminchat, kompozit tömés. Nem, a harminchetes.', '37: tömés (a későbbi pontosítás érvényes)', 'kezelési tétel, összefoglaló', 'téves', '36: tömés marad, a 37 külön fog', 'v2.11c (13. pont)', { fogszám: ['37'], elvégzett: ['37:tomes'] }),
  R('LF-036', 'Pontosítás (több diktálás)', 'Két ampulla artikain. Mégis három ampulla artikain.', 'artikain 3 ampulla (nem 5)', 'anyag, összefoglaló', 'részben', 'a két mennyiség összeadódik (5)', 'v2.11c (13. pont)', { anyag: ['amp'], mennyiség: ['amp=3'] }),
  R('LF-037', 'Ismétlés (több diktálás)', 'Ibuprofent javasoltam, napi kétszer. Ibuprofent javasoltam, napi háromszor.', 'tanács: ibuprofen, napi 3× (egyszer, a későbbi érvényes)', 'összefoglaló, betegtájékoztató', '✓', 'a felismerés rendben; az összefoglalóban kétszer szerepelt', 'v2.11c (13. pont)', { összefoglaló: ['tanács'] }),
  // v2.12b (gyűjtő v2.12 2. pont 7.): parodontális diktálás – sorrend, továbblépés, mozgathatóság, „vissza”; „jelenlegi eredmény” = a v2.12a (436a949) állapota
  R('LF-038', 'Parodontológia', 'Parodontális státusz. Tizenhat bukkális: három kettő három, vérzik.', '16 bukkális: 3-2-3 mm, vérzés', 'parodontális státusz', '✗', 'nincs parodontális mód', 'v2.12b (2. pont)', { fogszám: ['16'], állapot: ['16:tasak-b-3-2-3', '16:verzes'] }),
  R('LF-039', 'Parodontológia', 'Parodontális státusz. Tizenhat: három kettő három, négy három három. Három kettő kettő, kettő kettő három.', '16: 3-2-3 / 4-3-3; 15: 3-2-2 / 2-2-3 (magától a következő fogra lép)', 'parodontális státusz', '✗', 'nincs parodontális mód', 'v2.12b (2. pont)', { fogszám: ['15', '16'], állapot: ['15:tasak-b-3-2-2', '15:tasak-l-2-2-3', '16:tasak-b-3-2-3', '16:tasak-l-4-3-3'] }),
  R('LF-040', 'Parodontológia', 'Parodontális státusz. Harmincegy: kettő kettő három, mozgathatóság kettő.', '31 bukkális: 2-2-3 mm; mozgathatóság 2', 'parodontális státusz', '✗', 'nincs parodontális mód', 'v2.12b (2. pont)', { fogszám: ['31'], állapot: ['31:tasak-b-2-2-3', '31:mozgathatosag-2'] }),
  R('LF-041', 'Parodontológia', 'Parodontális státusz. Negyvenhat bukkális: öt négy öt. Vissza. Öt négy négy.', '46 bukkális: 5-4-4 mm (a „vissza” utáni érték érvényes)', 'parodontális státusz', '✗', 'nincs parodontális mód', 'v2.12b (2. pont)', { fogszám: ['46'], állapot: ['46:tasak-b-5-4-4'] }),
  // v2.12c (gyűjtő v2.12 11. pont 8.): státusz-mondat kezelési diktálás közben; parodontális státusz szóbeli jelzéssel be és ki; vegyes diktálás – „jelenlegi eredmény” = a v2.12c (1/2) (9d996f1) állapota
  R('LF-042', 'Státusz kezelés közben', 'Fog harminchat, kompozit tömés. Tizennyolc és huszonnyolc hiányzik, tizenhat korona.', '36: tömés; állapot: 18, 28 hiányzik, 16 korona (16-on nincs kezelés)', 'kezelési tétel + fogállapot (vázlat)', 'téves', '16: korona kezelési tételként is rögzül', 'v2.12c (11. pont)', { fogszám: ['16', '18', '28', '36'], elvégzett: ['36:tomes'], állapot: ['16:korona', '18:hianyzik', '28:hianyzik'] }),
  R('LF-043', 'Státusz kezelés közben', 'Tizenháromtól huszonháromig ép.', 'állapot: 13–23 ép (vázlat)', 'fogállapot (vázlat)', '✓', 'a szimulátorban ✓; a Kezelés képernyőn a tartalmi szűrő eldobta', 'v2.12c (11. pont)', { fogszám: ['11', '12', '13', '21', '22', '23'], állapot: ['11:ep', '12:ep', '13:ep', '21:ep', '22:ep', '23:ep'] }),
  R('LF-044', 'Parodontológia (szóbeli jelzés)', 'Most a paro. Tizenhat bukkális: három kettő három. Paro kész. Fog harminchat, okkluzális tömés.', '16 bukkális: 3-2-3 mm; vissza a kezeléshez: 36 O tömés', 'parodontális státusz + kezelési tétel', 'részben', 'a „most a paro” nem vált át, a mérés nem kerül a diagramra', 'v2.12c (11. pont)', { fogszám: ['16', '36'], felszín: ['36O'], elvégzett: ['36:tomes'], állapot: ['16:tasak-b-3-2-3'] }),
  R('LF-045', 'Vegyes diktálás', 'Harminchét szuvas, tömés. Tizennyolc hiányzik. Tasakmérés. Negyvenhat bukkális: négy három négy. Vissza a kezeléshez. Kérek két tampont.', '37: szuvas, tömés; 18: hiányzik; 46 bukkális: 4-3-4 mm; tampon 2', 'kezelési tétel + fogállapot + parodontális státusz + anyag', 'részben', 'a „tasakmérés” nem vált át, a mérés nem kerül a diagramra', 'v2.12c (11. pont)', { fogszám: ['18', '37', '46'], elvégzett: ['37:tomes'], állapot: ['37:szuvas', '18:hianyzik', '46:tasak-b-4-3-4'], anyag: ['tamp'], mennyiség: ['tamp=2'] }),
  // v2.14 (gyűjtő v2.14 8. pont 6.): a vizit fajtájának felismerése gombnyomás nélkül – kiinduló nézet a tervezett kezelésből, nézetváltás a diktálásból
  R('LF-046', 'Vizit fajtája (időpontból)', 'Tizennyolc és huszonnyolc hiányzik, harminchat tömött.', 'időpont: Státuszfelvétel → státusz-nézet gombnyomás nélkül; állapot: 18, 28 hiányzik, 36 tömött; „Ez a vizit: Státuszfelvétel”', 'fogállapot (vázlat), vizit fajtája', '✗', 'a státuszfelvételhez a gombot kellett megnyomni; vizit-fajta nincs', 'v2.14 (8. pont)', { fogszám: ['18', '28', '36'], állapot: ['18:hianyzik', '28:hianyzik', '36:tomott'] }),
  R('LF-047', 'Vizit fajtája (időpontból)', 'Tizenhat bukkális: három kettő három, vérzik.', 'időpont: Paro-státusz → parodontális diagram nyitva gombnyomás nélkül; 16 bukkális: 3-2-3 mm, vérzés; „Ez a vizit: Paro-státusz”', 'parodontális státusz, vizit fajtája', '✗', 'a parodontális diagramhoz a gombot kellett megnyomni; vizit-fajta nincs', 'v2.14 (8. pont)', { fogszám: ['16'], állapot: ['16:tasak-b-3-2-3', '16:verzes'] }),
  R('LF-048', 'Vizit fajtája (időpont nélkül)', 'Tizenhat korona, a többi ép.', 'időpont nélkül: kezelési nézet → a diktálásra státusz-nézet; állapot: 16 korona, a többi ép; „Ez a vizit: Státuszfelvétel”', 'fogállapot (vázlat), vizit fajtája', '✗', 'nézetváltás és vizit-fajta nincs', 'v2.14 (8. pont)', { fogszám: ['16'], állapot: ['16:korona'] }),
  R('LF-049', 'Vizit fajtája (eltérés a tervezettől)', 'Tizennyolc hiányzik. Fog harminchat, okkluzális tömés.', 'időpont: Státuszfelvétel; 18 hiányzik; nézetváltás → 36 O tömés; „Ez a vizit: Státuszfelvétel + Kezelés” ⚠ eltér a tervezettől', 'fogállapot + kezelési tétel, vizit fajtája, összesítő-jelzés', '✗', 'eltérés-jelzés nincs', 'v2.14 (8. pont)', { fogszám: ['18', '36'], felszín: ['36O'], elvégzett: ['36:tomes'], állapot: ['18:hianyzik'] }),
  // v2.15 1. pont (B-076): a „<fogszám>-as fog <állapot>” alak státusz után fogállapot (a „korona” nem koronaelőkészítés), a kezelés a „Most a kezelés” után
  R('LF-050', 'Státusz és kezelés (fogszám + „fog” + állapot)', '18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés.', 'állapot: 18 hiányzik, 17 tömött, 16 ép, 46 korona; 36 MO kompozit tömés (koronaelőkészítés nincs)', 'fogállapot (vázlat) + kezelési tétel', 'téves', 'a „46-os fog korona” koronaelőkészítés lett (a 36-os fogra is), a státusz nem rögzült', 'v2.15 (1. pont)', { fogszám: ['16', '17', '18', '36', '46'], felszín: ['36M', '36O'], elvégzett: ['36:tomes'], állapot: ['18:hianyzik', '17:tomott', '16:ep', '46:korona'] }),
  // v2.16 (B-081): a nézetváltó szavak („Státuszfelvétel.”, „Most a kezelés.”) csak a nézetet váltják – nem Megjegyzés-jelölt, nem kerül a páciens-változatba;
  // időpont nélkül a kimondott „Státuszfelvétel” Státuszfelvétel tétel (v2.18, B-089; korábban „Állapotfelmérés, kontroll” – B-082)
  R('LF-051', 'Státusz és kezelés (váltószavakkal)', 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés.', 'állapot: 18 hiányzik, 17 tömött, 16 ép, 46 korona; 36 MO kompozit tömés; időpont nélkül Státuszfelvétel tétel; a „Most a kezelés.” nem Megjegyzés', 'fogállapot (vázlat) + kezelési tétel', '✓', 'a tételek rendben; az összefoglalóban a „Most a kezelés.” Megjegyzés-jelölt lett, a páciens-változatban AI-átírással „Most kezdődik a kezelése.”', 'v2.16 (B-081)', { fogszám: ['16', '17', '18', '36', '46'], felszín: ['36M', '36O'], elvégzett: ['statuszfelvetel', '36:tomes'], állapot: ['18:hianyzik', '17:tomott', '16:ep', '46:korona'] }),
  // v2.17 (B-083): a fogszám nélküli fogszín a kezelés fogszínt igénylő tételéhez (a közbeiktatott státusz-mondat foga nem), nem külön Megjegyzés
  R('LF-052', 'Fogszín (tételhez, státusz-mondat után)', 'Státuszfelvétel. 18-as fog hiányzik. 17-es fog tömött. 16-os fog ép. 46-os fog korona. Most a kezelés. 36-os fog, meziális okkluzális kompozit tömés. 47-es fog szuvas. A2-es fogszín. A beteg két óráig ne egyen.', '36 MO kompozit tömés, fogszín A2 (a tételen); 47 szuvas; nincs „Hiányzik: fogszín”, nincs külön Megjegyzés', 'kezelési tétel adata + fogállapot', 'részben', 'a fogszín a 47-es foghoz került: „Hiányzik: fogszín (36)”, a fogszín Megjegyzés sor lett', 'v2.17 (B-083)', { fogszám: ['16', '17', '18', '36', '46', '47'], felszín: ['36M', '36O'], elvégzett: ['statuszfelvetel', '36:tomes'], állapot: ['18:hianyzik', '17:tomott', '16:ep', '46:korona', '47:szuvas'] }),
  // v2.19b (gyűjtő v2.19 3–10. pont): életszerű diktálási mondatok – tagadás, eltávolítás-igék, felsorolás, távirati diktálás, gyökérkezelés lépései,
  // jövő / befejezett alak, ritka fogszám-alakok és felismerő-torzítás; „jelenlegi eredmény” = a v2.19a (df2a91b) állapota. A `absent` a téves (nem várt) adat.
  R('LF-053', 'Tagadás', 'A 36-ost nem húztuk ki, csak ideiglenes tömést kapott.', '36: ideiglenes tömés; foghúzás nincs', 'kezelési tétel', 'téves', '36: foghúzás és ideiglenes tömés', 'v2.19b (3. pont)', { fogszám: ['36'], elvégzett: ['36:ideigtomes'] }, { elvégzett: ['36:huzas'] }),
  R('LF-054', 'Tagadás', 'Nem kellett érzésteleníteni.', 'érzéstelenítés nem történt (nincs anyaglevonás; összefoglaló-megjegyzés)', 'anyag, összefoglaló', 'téves', 'érzéstelenítő 1 ampulla', 'v2.19b (3. pont)', {}, { anyag: ['amp'] }),
  R('LF-055', 'Tagadás', 'Érzéstelenítés nélkül dolgoztunk.', 'érzéstelenítés nem történt (nincs anyaglevonás)', 'anyag, összefoglaló', 'téves', 'érzéstelenítő 1 ampulla', 'v2.19b (3. pont)', {}, { anyag: ['amp'] }),
  R('LF-056', 'Tagadás', 'A páciens nem kért érzéstelenítést, a 36-ost nem tömtük.', '36: tömés nincs, érzéstelenítő nincs', 'kezelési tétel + anyag', 'téves', '36: tömés + érzéstelenítő 1 ampulla', 'v2.19b (3. pont)', { fogszám: ['36'] }, { elvégzett: ['36:tomes'], anyag: ['amp'] }),
  R('LF-057', 'Eltávolítás-ige', 'Akkor kezdjük, a páciens panaszmentes, a negyvenhatoson fogkő van, azt eltávolítottuk, utána polírozás.', 'fogkő-eltávolítás és polírozás; foghúzás nincs', 'kezelési tétel', 'téves', '46: foghúzás, a fogkő-eltávolítás nem jön ki', 'v2.19b (4. pont)', { fogszám: ['46'], elvégzett: ['fogko'] }, { elvégzett: ['46:huzas'] }),
  R('LF-058', 'Eltávolítás-ige', 'A régi tömést eltávolítottam a 36-osból.', '36: új tömés tétel nincs; megjegyzés: régi tömés eltávolítva', 'összefoglaló (megjegyzés)', 'téves', '36: tömés elvégezve', 'v2.19b (4. pont)', { fogszám: ['36'] }, { elvégzett: ['36:tomes', '36:huzas'] }),
  R('LF-059', 'Eltávolítás-ige', 'A 21-es fogon a régi koronát levettük.', '21: korona eltávolítása (KO06); az állapot nem „korona”', 'kezelési tétel', 'téves', '21: koronaelőkészítés + „korona” állapot', 'v2.19b (4. pont)', { fogszám: ['21'], elvégzett: ['21:ko06'] }, { elvégzett: ['21:korona'], állapot: ['21:korona'] }),
  R('LF-060', 'Felsorolt fogak', '36, 37 okkluzális tömés.', '36 O és 37 O tömés (fogonként külön tétel)', 'kezelési tétel', 'részben', 'csak 37 O tömés', 'v2.19b (5. pont)', { fogszám: ['36', '37'], felszín: ['36O', '37O'], elvégzett: ['36:tomes', '37:tomes'] }),
  R('LF-061', 'Felsorolt fogak', 'Harminchat, harminchét, tömés.', '36 és 37 tömés', 'kezelési tétel', 'részben', 'csak 37 tömés', 'v2.19b (5. pont)', { fogszám: ['36', '37'], elvégzett: ['36:tomes', '37:tomes'] }),
  R('LF-062', 'Felsorolt fogak', 'A 36-os és a 37-es fogon okkluzális kompozit tömés.', '36 O és 37 O kompozit tömés', 'kezelési tétel + anyag', 'részben', 'a felszín csak a 37-en', 'v2.19b (5. pont)', { fogszám: ['36', '37'], felszín: ['36O', '37O'], elvégzett: ['36:tomes', '37:tomes'], anyag: ['komp'] }),
  R('LF-063', 'Felsorolt fogak (állapot)', 'A tizennyolc, huszonnyolc, harmincnyolc, negyvennyolc hiányzik.', '18, 28, 38, 48 hiányzik', 'fogállapot (vázlat)', 'részben', 'csak a 48 hiányzik', 'v2.19b (5. pont)', { fogszám: ['18', '28', '38', '48'], állapot: ['18:hianyzik', '28:hianyzik', '38:hianyzik', '48:hianyzik'] }),
  R('LF-064', 'Ritka fogszám-alak (tejfog betűjele)', 'Jobb alsó D tejfog, extrakció.', '84: tejfog eltávolítása', 'kezelési tétel', 'részben', 'foghúzás fogszám nélkül', 'v2.19b (9. pont)', { fogszám: ['84'], elvégzett: ['84:ss02'] }),
  R('LF-065', 'Távirati diktálás', 'Na jó, a 36-os, az MO, kompozit, A3-as színnel.', '36 MO tömés, kompozit, fogszín A3', 'kezelési tétel + anyag', 'részben', '36, kompozit 1; nincs tömés tétel, felszín, fogszín', 'v2.19b (6. pont)', { fogszám: ['36'], felszín: ['36M', '36O'], elvégzett: ['36:tomes'], anyag: ['komp3'] }),
  R('LF-066', 'Távirati diktálás', 'Fog harminchat, MO, kompozit.', '36 MO tömés, kompozit', 'kezelési tétel + anyag', 'részben', '36 MO, kompozit 1; nincs tömés tétel', 'v2.19b (6. pont)', { fogszám: ['36'], felszín: ['36M', '36O'], elvégzett: ['36:tomes'], anyag: ['komp'] }),
  R('LF-067', 'Gyökérkezelés lépései', 'Fog harminchat, gyökértömés.', '36: végleges gyökértömés (GY03)', 'kezelési tétel', '✓', 'a v2.19a óta végleges gyökértömés', 'v2.19b (7. pont)', { fogszám: ['36'], elvégzett: ['36:gy03'] }),
  R('LF-068', 'Gyökérkezelés lépései', 'Fog harminchat, trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás.', '36: első ülés / trepanálás (GY01), gyökérkezelés, gyógyszeres betét (GY04); kalcium-hidroxid és ideiglenes tömőanyag; ideiglenes tömés tétel nincs', 'kezelési tétel + anyag, összefoglaló', 'részben', '36: gyökérkezelés + GY04, ideiglenes anyag 1; a lépések és a kalcium-hidroxid nem jönnek ki', 'v2.19b (7. pont)', { fogszám: ['36'], elvégzett: ['36:gy01', '36:gyoker', '36:gy04'], anyag: ['caoh', 'ideig'] }, { elvégzett: ['36:ideigtomes'] }),
  R('LF-069', 'Gyökérkezelés lépései', 'Fog harminchat, végleges gyökértömés, kontroll röntgen.', '36: végleges gyökértömés, intraorális röntgen; „Állapotfelmérés, kontroll” nincs', 'kezelési tétel', 'téves', '„Állapotfelmérés, kontroll” tétel + 36 röntgen', 'v2.19b (7. pont)', { fogszám: ['36'], elvégzett: ['36:gy03', '36:rtg'] }, { elvégzett: ['kontroll'] }),
  R('LF-070', 'Jövő idő', 'A 26-ost majd ki kell húzni.', 'javaslat: 26 foghúzás (nem elvégzett)', 'javasolt kezelés', 'részben', 'csak a 26-os fogszám', 'v2.19b (8. pont)', { fogszám: ['26'], javaslat: ['26:huzas'] }, { elvégzett: ['26:huzas'] }),
  R('LF-071', 'Befejezett alak', 'Jobb alsó ötös tejfog kihúzva.', '85: tejfog eltávolítása (⚠ megerősítéssel), állapot: hiányzik', 'kezelési tétel + fogállapot', 'részben', '85 hiányzik; tétel nincs', 'v2.19b (8. pont)', { fogszám: ['85'], elvégzett: ['85:ss02'], állapot: ['85:hianyzik'] }),
  R('LF-072', 'Ritka fogszám-alak (lent / balra)', 'Lent balra a hatost kihúztuk.', '36: foghúzás', 'kezelési tétel', 'részben', 'foghúzás fogszám nélkül', 'v2.19b (9. pont)', { fogszám: ['36'], elvégzett: ['36:huzas'] }),
  R('LF-073', 'Ritka fogszám-alak (mind a négy)', 'Mind a négy bölcsességfog hiányzik.', '18, 28, 38, 48 hiányzik', 'fogállapot (vázlat)', '✗', '', 'v2.19b (9. pont)', { fogszám: ['18', '28', '38', '48'], állapot: ['18:hianyzik', '28:hianyzik', '38:hianyzik', '48:hianyzik'] }),
  R('LF-074', 'Felismerő-torzítás', '36-os kom pozit tömés.', '36: tömés, kompozit', 'kezelési tétel + anyag', 'részben', '36, kompozit; nincs tömés tétel', 'v2.19b (9. pont)', { fogszám: ['36'], elvégzett: ['36:tomes'], anyag: ['komp'] }),
  R('LF-075', 'Felismerő-torzítás', 'Harminc hatosz MOD.', '36 MOD (tömés ⚠ megerősítéssel)', 'kezelési tétel', '✗', '', 'v2.19b (9. pont)', { fogszám: ['36'], felszín: ['36M', '36O', '36D'], elvégzett: ['36:tomes'] }),
  R('LF-076', 'Töltelékszavak', 'Szóval ugye a 46-oson, izé, MOD kompozit tömés.', '46 MOD kompozit tömés', 'kezelési tétel', '✓', '', 'v2.19b (10. pont)', { fogszám: ['46'], felszín: ['46M', '46O', '46D'], elvégzett: ['46:tomes'], anyag: ['komp'] }),
  R('LF-077', 'Tagadás (javító „nem”)', 'Három, nem, négy tampon.', 'tampon 4 (a javító „nem” nem tagadás)', 'anyag', '✓', '', 'v2.19b (3. pont)', { anyag: ['tamp'], mennyiség: ['tamp=4'] }),
  R('LF-078', 'Tagadás (tervezett tétel)', 'A tömést ma nem csináltuk meg.', 'tömés nem elvégzett (előjegyzett tételnél „nem végeztük el” állapot, díj nélkül)', 'kezelési tétel állapota', 'téves', 'tömés elvégezve', 'v2.19b (3. pont)', {}, { elvégzett: ['tomes'] }),
  R('LF-079', 'Eltávolítás-ige (fog)', 'Kivettem a nyolcast alul balra.', '38: foghúzás', 'kezelési tétel', '✗', 'a „kivettem” kétértelmű, a fogszám nem jön ki', 'v2.19b (4. pont)', { fogszám: ['38'], elvégzett: ['38:huzas'] }),
  // v2.19a (gyűjtő v2.19 11. pont 6.): a díjlista gyakoribb új tételei – diktálási kulcsszó a táblázat szerint, ütközés nélkül
  R('LF-080', 'Díjlista (új tétel)', 'Harminchat, végleges gyökértömés.', '36: végleges gyökértömés (nagyőrlő ár)', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['36'], elvégzett: ['36:gy03'] }),
  R('LF-081', 'Díjlista (új tétel)', 'Negyvenhat, korona eltávolítása.', '46: korona eltávolítása (nem koronaelőkészítés)', 'kezelési tétel', 'téves', 'koronaelőkészítés lett', 'v2.19a (11. pont)', { fogszám: ['46'], elvégzett: ['46:ko06'] }),
  R('LF-082', 'Díjlista (tejfog)', 'Tejfog hetvenöt, foghúzás.', '75: tejfog eltávolítása', 'kezelési tétel', 'részben', 'foghúzás (maradó fog díjával)', 'v2.19a (11. pont)', { fogszám: ['75'], elvégzett: ['75:ss02'] }),
  R('LF-083', 'Díjlista (új tétel)', 'Huszonhat, a régi gyökértömés eltávolítása, revízió.', '26: régi gyökértömés eltávolítása (revízió)', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['26'], elvégzett: ['26:gy06'] }),
  R('LF-084', 'Díjlista (új tétel)', 'CBCT felvétel készült.', 'CBCT (3D) felvétel', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { elvégzett: ['vd11'] }),
  R('LF-085', 'Díjlista (új tétel)', 'Barázdazárás a harminchatoson.', '36: barázdazárás', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['36'], elvégzett: ['36:sz05'] }),
  R('LF-086', 'Díjlista (változat)', 'Harmincnyolc, bölcsességfog eltávolítása, harmadik fokozat.', '38: bölcsességfog eltávolítása – III. fokozat', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['38'], elvégzett: ['38:ss05_3'] }),
  // v2.20 (gyűjtő v2.20 5. pont 5., B-094–B-105): a gyári szinonimapárok és a javított hibák próbamondatai (kitalált mondatok)
  R('LF-087', 'Gyári szinonima', 'Jobb fenn hatos, foghúzás.', '16: foghúzás', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['16'], elvégzett: ['16:huzas'] }),
  R('LF-088', 'Gyári szinonima', 'Bal fönt ötös, foghúzás.', '25: foghúzás', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['25'], elvégzett: ['25:huzas'] }),
  R('LF-089', 'Gyári szinonima', 'Jobb fönn hetes, foghúzás.', '17: foghúzás', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['17'], elvégzett: ['17:huzas'] }),
  R('LF-090', 'Gyári szinonima', 'Jobb felül négyes, foghúzás.', '14: foghúzás', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['14'], elvégzett: ['14:huzas'] }),
  R('LF-091', 'Gyári szinonima', 'Bal lenn hetes, foghúzás.', '37: foghúzás', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['37'], elvégzett: ['37:huzas'] }),
  R('LF-092', 'Gyári szinonima', 'Jobb alul hatos, foghúzás.', '46: foghúzás', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['46'], elvégzett: ['46:huzas'] }),
  R('LF-093', 'Gyári szinonima', 'Harmincötös, okkluzodisztális tömés.', '35 OD: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['35'], felszín: ['35O', '35D'], elvégzett: ['35:tomes'] }),
  R('LF-094', 'Gyári szinonima', 'Harminchetes, diszto-okkluzális tömés.', '37 OD: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['37'], felszín: ['37O', '37D'], elvégzett: ['37:tomes'] }),
  R('LF-095', 'Gyári szinonima', 'Huszonhatos, okkluzomeziális tömés.', '26 MO: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['26'], felszín: ['26M', '26O'], elvégzett: ['26:tomes'] }),
  R('LF-096', 'Gyári szinonima', 'Negyvennégyes, mezio-okkluzális tömés.', '44 MO: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['44'], felszín: ['44M', '44O'], elvégzett: ['44:tomes'] }),
  R('LF-097', 'Gyári szinonima', 'Huszonhetes, disztookkluzomeziális tömés.', '27 MOD: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['27'], felszín: ['27M', '27O', '27D'], elvégzett: ['27:tomes'] }),
  R('LF-098', 'Gyári szinonima', 'Negyvenhetes, okkluzo-bukkális tömés.', '47 OV: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['47'], felszín: ['47O', '47V'], elvégzett: ['47:tomes'] }),
  R('LF-099', 'Gyári szinonima', 'Fog tizenöt, OD tömés.', '15 OD: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['15'], felszín: ['15O', '15D'], elvégzett: ['15:tomes'] }),
  R('LF-100', 'Gyári szinonima', 'Fog harminchat, DOM tömés.', '36 MOD: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['36'], felszín: ['36M', '36O', '36D'], elvégzett: ['36:tomes'] }),
  R('LF-101', 'Gyári szinonima', '24-es, D-O tömés.', '24 OD: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['24'], felszín: ['24O', '24D'], elvégzett: ['24:tomes'] }),
  R('LF-102', 'Gyári szinonima', '47-es, B tömés.', '47 V: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['47'], felszín: ['47V'], elvégzett: ['47:tomes'] }),
  R('LF-103', 'Gyári szinonima', '26-os, P tömés.', '26 L: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['26'], felszín: ['26L'], elvégzett: ['26:tomes'] }),
  R('LF-104', 'Gyári szinonima', '36-os, L tömés.', '36 L: tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['36'], felszín: ['36L'], elvégzett: ['36:tomes'] }),
  R('LF-105', 'Gyári szinonima', 'OP felvétel készült.', 'panorámaröntgen', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { elvégzett: ['opg'] }),
  R('LF-106', 'Gyári szinonima', 'Panoráma készült.', 'panorámaröntgen', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { elvégzett: ['opg'] }),
  R('LF-107', 'Gyári szinonima', 'CT felvétel készült.', 'CBCT felvétel', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { elvégzett: ['vd11'] }),
  R('LF-108', 'Gyári szinonima', 'Kúpsugaras CT készült.', 'CBCT felvétel', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { elvégzett: ['vd11'] }),
  R('LF-109', 'Gyári szinonima', 'Harminchatos, kisröntgen.', '36: intraorális röntgen', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['36'], elvégzett: ['36:rtg'] }),
  R('LF-110', 'Gyári szinonima', 'Negyvennyolcas, exó.', '48: foghúzás', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['48'], elvégzett: ['48:huzas'] }),
  R('LF-111', 'Gyári szinonima', 'Huszonhatos, gyk. folytatása.', '26: gyökérkezelés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['26'], elvégzett: ['26:gyoker'] }),
  R('LF-112', 'Gyári szinonima', 'Harmincnyolcas foghúzás, szutúra.', '38: foghúzás; sebvarrás; sebészi varróanyag', 'kezelési tétel + anyag', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['38'], elvégzett: ['38:huzas', '38:varras'], anyag: ['varrat'] }),
  R('LF-113', 'Gyári szinonima', 'Huszonötös, fedőtömés.', '25: kompozit tömés', 'kezelési tétel', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['25'], elvégzett: ['25:tomes'] }),
  R('LF-114', 'Gyári szinonima', 'Következő ülésben a harminchatos gyökérkezelése.', 'következő teendő: 36 gyökérkezelés', 'következő teendő', '✗', 'a v2.19b-ben nem ismert alak', 'v2.20 (5. pont)', { fogszám: ['36'], javaslat: ['36:gyoker'] }),
  R('LF-115', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Huszonhatos okkluzális tömés, alábélelésnek Ionoseal.', '26 O: tömés; Ionoseal; fogsor-tétel nincs', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-094)', { fogszám: ['26'], felszín: ['26O'], elvégzett: ['26:tomes'], anyag: ['ionoseal'] }, { elvégzett: ['ki08', '26:to04'] }),
  R('LF-116', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Felső fogsor alábélelése.', 'fogsor alábélelése', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-094)', { elvégzett: ['ki08'] }),
  R('LF-117', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Negyvenhetes gyökérkezelés, harmincötös csúcsig tágítva.', '47: gyökérkezelés; a 35 tágítóméret', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-097)', { fogszám: ['47'], elvégzett: ['47:gyoker'] }, { fogszám: ['35'], anyag: ['gutta', 'resz'] }),
  R('LF-118', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Harminchatos gyökérkezelés, kalcium-hidroxid paszta.', '36: gyökérkezelés; kalcium-hidroxid; polírpaszta nincs', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-098)', { fogszám: ['36'], elvégzett: ['36:gyoker', '36:gy04'], anyag: ['caoh'] }, { anyag: ['polir'] }),
  R('LF-119', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Tizenötös végleges gyökértömés, guttapercha, Gradia A3 fedőtömés.', '15: végleges gyökértömés; 15: kompozit tömés, A3', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-099)', { fogszám: ['15'], elvégzett: ['15:gy03', '15:tomes'], anyag: ['gutta', 'komp3'] }, { anyag: ['komp'] }),
  R('LF-120', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Jobb alsó 5-ös, 7-es okkluzális tömés.', '45 O és 47 O: tömés', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-103)', { fogszám: ['45', '47'], felszín: ['45O', '47O'], elvégzett: ['45:tomes', '47:tomes'] }),
  R('LF-121', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Jobb felső 3-as, 5-ös cirkónium híd.', '13, 14, 15: cirkónium híd (egy tétel; pillér 13 és 15, hídtag 14)', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-104)', { fogszám: ['13', '14', '15'], elvégzett: ['13+14+15:hid_2'], állapot: ['14:hidtag'] }, { elvégzett: ['13:ko03', '15:ko03', '13+14+15:hid'] }),
  R('LF-122', 'Hibajavítás (valós mondatok nyelvi jelenségei)', 'Következő alkalommal korona átadás, ragasztás.', 'következő teendő: korona rögzítése; ma nincs tétel', 'kezelési tétel', 'téves', 'téves vagy hiányos tétel', 'v2.20 (B-105)', { javaslat: ['cementezes'] }, { anyag: ['bond', 'cement'] }),
]
/** v2.11c 14. pont: az elvárt összefoglaló-sor soronként (szakasz, tartalom, kulcsadatok – a Drive-lista „Elvárt összefoglaló-sor” oszlopa) */
const E = 'Elvégzett kezelés', L = 'Lelet / státusz', D = 'Diagnózis', T = 'Tanács a páciensnek', P = 'Terv / következő teendő', M = 'Megjegyzés'
const S = (section: string, text: string, keys: string[], not?: string[]): SumExpect => ({ section, text, keys, ...(not ? { not } : {}) })
export const LF_SUM: Record<string, SumExpect> = {
  'LF-001': S(E, '36: foghúzás', ['36', 'foghuzas']),
  'LF-002': S(E, '46: gyökérkezelés', ['46', 'gyokerkezel']),
  'LF-003': S(L, '75: szuvas', ['75', 'szuvas']),
  'LF-004': S(E, '26 O: tömés, kompozit 2 kapszula', ['26', '(o)', 'kompozit', '2 kapszula']),
  'LF-005': S(E, '11: tömés, üvegionomer', ['11', 'tomes', 'uvegionomer']),
  'LF-006': S(E, '36: ideiglenes tömés', ['36', 'ideiglenes tomes']),
  'LF-007': S(E, 'vezetéses érzéstelenítés, 2 ampulla', ['vezeteses', '2 ampulla']),
  'LF-008': S(E, '36: intraorális röntgen', ['36', 'rontgen']),
  'LF-009': S(E, 'panorámaröntgen', ['panoramarontgen']),
  'LF-010': S(E, 'fogkő-eltávolítás, fluoridálás, fluoridlakk', ['fogko', 'fluoridalas', 'fluoridlakk']),
  'LF-011': S(E, '14: lenyomatvétel', ['14', 'lenyomat']),
  'LF-012': S(E, '46: varratszedés', ['46', 'varratszed']),
  'LF-013': S(E, '36: sebvarrás', ['36', 'sebvarras']),
  'LF-014': S(E, 'konzultáció', ['konzultacio']),
  'LF-015': S(E, '16: korona rögzítése', ['16', 'korona rogzites']),
  'LF-016': S(L, '21: törött', ['21', 'torott']),
  'LF-017': S(L, '31: mozgatható', ['31', 'mozgathato']),
  'LF-018': S(L, '38: retineált', ['38', 'retine']),
  'LF-019': S(D, '36: pulpitis', ['36', 'pulpitis']),
  'LF-020': S(D, '36: periapikális elváltozás', ['36', 'periapikalis']),
  'LF-021': S(L, '36: tasakmélység 5 mm, vérzés', ['36', '5 mm', 'verzes']),
  'LF-022': S(M, 'fogszín A2', ['a2']),
  'LF-023': S('Panasz', 'hideg-meleg érzékenység', ['hideg', 'meleg', 'erzekeny']),
  'LF-024': S(T, 'ibuprofen, napi 3×', ['ibuprofen', '3']),
  'LF-025': S(P, 'kontroll 14 nap múlva', ['kontroll|allapotfelmeres', '14']),
  'LF-026': S(P, '26: gyökérkezelés 14 napon belül', ['26', 'gyokerkezel', '14']),
  'LF-027': S(E, 'híd 14–16', ['14', '16', 'hid']),
  'LF-028': S(M, 'jól tűrte', ['jol turte']),
  'LF-029': S(E, 'vezetéses érzéstelenítés (46), artikain 2 ampulla', ['vezeteses', '46', 'artikain', '2 ampulla']),
  'LF-030': S(E, 'infiltrációs érzéstelenítés (21), artikain 1 ampulla', ['infiltracios', '21', 'artikain', '1 ampulla']),
  'LF-031': S(D, '37: mély szuvasodás', ['37', 'mely szuvasodas']),
  'LF-032': S(M, 'rendkívüli esemény: letört a gyökércsúcs', ['letort', 'gyokercsucs']),
  'LF-033': S(M, 'rendkívüli esemény: rosszul lett, erősen vérzett', ['rosszul lett', 'verzett']),
  'LF-034': S('Tájékoztatás', 'kockázatokról tájékoztatva, beleegyezett', ['kockazat', 'beleegyez']),
  'LF-035': S(E, '37: tömés (a 36 nem)', ['37', 'tomes'], ['36']),
  'LF-036': S(E, 'artikain 3 ampulla (nem 5, nem 2)', ['artikain', '3 ampulla'], ['5 ampulla', '2 ampulla']),
  'LF-037': S(T, 'ibuprofen, napi 3× (egyszer)', ['ibuprofen', 'haromszor|3x'], ['ketszer']),
  'LF-038': S(L, 'Parodontális státusz felvéve; 4 mm-es vagy mélyebb tasak nincs; vérzés: 3 ponton', ['parodontalis statusz', 'verzes: 3']),
  'LF-039': S(L, 'Parodontális státusz felvéve; legalább 4 mm-es tasak: 16', ['parodontalis statusz', 'tasak: 16']),
  'LF-040': S(L, 'Parodontális státusz felvéve; mozgathatóság: 31 (2)', ['parodontalis statusz', 'mozgathatosag: 31']),
  'LF-041': S(L, 'Parodontális státusz felvéve; legalább 4 mm-es tasak: 46', ['parodontalis statusz', 'tasak: 46']),
  'LF-042': S(L, '18, 28: hiányzik; 16: korona', ['18', 'hianyzik', '16', 'korona']),
  'LF-043': S(L, '13: ép … 23: ép', ['13', '23', 'ep']),
  'LF-044': S(L, 'Parodontális státusz felvéve (16)', ['parodontalis statusz']),
  'LF-045': S(L, 'Parodontális státusz felvéve; legalább 4 mm-es tasak: 46', ['parodontalis statusz', 'tasak: 46']),
  'LF-046': S(L, '18, 28: hiányzik; 36: tömött', ['18', '28', 'hianyzik', '36', 'tomott']),
  'LF-047': S(L, 'Parodontális státusz felvéve; vérzés: 3 ponton', ['parodontalis statusz']),
  'LF-048': S(L, '16: korona', ['16', 'korona']),
  'LF-049': S(E, '36 O: tömés', ['36', '(o)', 'tomes']),
  'LF-050': S(L, '16: ép; 17: tömött; 18: hiányzik; 46: korona', ['18', 'hianyzik', '17', 'tomott', '46', 'korona']),
  'LF-051': S(L, '16: ép; 17: tömött; 18: hiányzik; 46: korona', ['18', 'hianyzik', '17', 'tomott', '46', 'korona'], ['kezeles']),
  'LF-052': S(E, '36 MO: tömés, fogszín A2', ['36', '(mo)', 'tomes', 'fogszin a2']),
  'LF-053': S(E, '36: ideiglenes tömés (foghúzás nem)', ['36', 'ideiglenes tomes'], ['foghuzas']),
  'LF-054': S(M, 'érzéstelenítés nem történt', ['erzestelenites nem tortent']),
  'LF-055': S(M, 'érzéstelenítés nem történt', ['erzestelenites nem tortent']),
  'LF-056': S(M, '36: tömés nem történt; érzéstelenítés nem történt', ['tomes nem tortent', 'erzestelenites nem tortent']),
  'LF-057': S(E, 'fogkő-eltávolítás és polírozás (foghúzás nem)', ['fogko'], ['foghuzas']),
  'LF-058': S(M, '36: régi tömés eltávolítva', ['36', 'regi tomes eltavolitva']),
  'LF-059': S(E, '21: korona eltávolítása', ['21', 'korona eltavolitasa']),
  'LF-060': S(E, '36 O: tömés; 37 O: tömés', ['36', '37', '(o)', 'tomes']),
  'LF-061': S(E, '36: tömés; 37: tömés', ['36', '37', 'tomes']),
  'LF-062': S(E, '36 O: tömés; 37 O: tömés', ['36', '37', '(o)', 'tomes']),
  'LF-063': S(L, '18, 28, 38, 48: hiányzik', ['18', '28', '38', '48', 'hianyzik']),
  'LF-064': S(E, '84: tejfog eltávolítása', ['84', 'tejfog eltavolitasa']),
  'LF-065': S(E, '36 MO: tömés, fogszín A3', ['36', '(mo)', 'tomes', 'fogszin a3']),
  'LF-066': S(E, '36 MO: tömés', ['36', '(mo)', 'tomes']),
  'LF-067': S(E, '36: végleges gyökértömés', ['36', 'vegleges gyokertomes']),
  'LF-068': S(E, '36: gyökérkezelés lépései: trepanálás, csatornatágítás, kalcium-hidroxid betét, ideiglenes zárás', ['36', 'trepanalas', 'csatornatagitas', 'kalcium-hidroxid', 'ideiglenes zaras']),
  'LF-069': S(E, '36: végleges gyökértömés; 36: intraorális röntgen', ['36', 'vegleges gyokertomes', 'rontgen'], ['allapotfelmeres']),
  'LF-070': S(P, 'Javasolt: 26: foghúzás', ['26', 'foghuzas']),
  'LF-071': S(E, '85: tejfog eltávolítása', ['85', 'tejfog eltavolitasa']),
  'LF-072': S(E, '36: foghúzás', ['36', 'foghuzas']),
  'LF-073': S(L, '18, 28, 38, 48: hiányzik', ['18', '28', '38', '48', 'hianyzik']),
  'LF-074': S(E, '36: tömés', ['36', 'tomes']),
  'LF-075': S(E, '36 MOD: tömés', ['36', '(mod)', 'tomes']),
  'LF-076': S(E, '46 MOD: tömés', ['46', '(mod)', 'tomes']),
  'LF-077': S(E, 'tampon 4 db', ['tampon', '4 db']),
  'LF-078': S(M, 'tömés nem történt', ['tomes nem tortent']),
  'LF-079': S(E, '38: foghúzás', ['38', 'foghuzas']),
  'LF-080': S(E, '36: végleges gyökértömés', ['36', 'vegleges gyokertomes']),
  'LF-081': S(E, '46: korona eltávolítása', ['46', 'korona eltavolitasa']),
  'LF-082': S(E, '75: tejfog eltávolítása', ['75', 'tejfog eltavolitasa']),
  'LF-083': S(E, '26: régi gyökértömés eltávolítása', ['26', 'gyokertomes eltavolitasa']),
  'LF-084': S(E, 'CBCT (3D) felvétel', ['cbct']),
  'LF-085': S(E, '36: barázdazárás', ['36', 'barazdazaras']),
  'LF-086': S(E, '38: bölcsességfog eltávolítása, III. fokozat', ['38', 'bolcsessegfog', 'iii. fokozat']),
  'LF-087': S(E, '16: foghúzás', ['16', 'foghuzas']),
  'LF-088': S(E, '25: foghúzás', ['25', 'foghuzas']),
  'LF-089': S(E, '17: foghúzás', ['17', 'foghuzas']),
  'LF-090': S(E, '14: foghúzás', ['14', 'foghuzas']),
  'LF-091': S(E, '37: foghúzás', ['37', 'foghuzas']),
  'LF-092': S(E, '46: foghúzás', ['46', 'foghuzas']),
  'LF-093': S(E, '35 OD: tömés', ['35', 'tomes']),
  'LF-094': S(E, '37 OD: tömés', ['37', 'tomes']),
  'LF-095': S(E, '26 MO: tömés', ['26', 'tomes']),
  'LF-096': S(E, '44 MO: tömés', ['44', 'tomes']),
  'LF-097': S(E, '27 MOD: tömés', ['27', 'tomes']),
  'LF-098': S(E, '47 OB: tömés', ['47', 'tomes']),
  'LF-099': S(E, '15 OD: tömés', ['15', 'tomes']),
  'LF-100': S(E, '36 DOM: tömés', ['36', 'tomes']),
  'LF-101': S(E, '24 D-O: tömés', ['24', 'tomes']),
  'LF-102': S(E, '47 B: tömés', ['47', 'tomes']),
  'LF-103': S(E, '26 P: tömés', ['26', 'tomes']),
  'LF-104': S(E, '36 L: tömés', ['36', 'tomes']),
  'LF-105': S(E, 'panorámaröntgen', ['panoramarontgen']),
  'LF-106': S(E, 'panorámaröntgen', ['panoramarontgen']),
  'LF-107': S(E, 'CBCT felvétel', ['cbct']),
  'LF-108': S(E, 'CBCT felvétel', ['cbct']),
  'LF-109': S(E, '36: intraorális röntgen', ['36', 'rontgen']),
  'LF-110': S(E, '48: foghúzás', ['48', 'foghuzas']),
  'LF-111': S(E, '26: gyökérkezelés', ['26', 'gyokerkezeles']),
  'LF-112': S(E, '38: foghúzás', ['38', 'foghuzas']),
  'LF-113': S(E, '25: tömés', ['25', 'tomes']),
  'LF-114': S(P, 'Következő teendő: 36: gyökérkezelés', ['36', 'gyokerkezeles']),
  'LF-115': S(E, '26 O: tömés', ['26', 'tomes']),
  'LF-116': S(E, 'fogsor alábélelése', ['fogsor alabelelese']),
  'LF-117': S(E, '47: gyökérkezelés', ['47', 'gyokerkezeles']),
  'LF-118': S(E, '36: gyökérkezelés', ['36', 'gyokerkezeles']),
  'LF-119': S(E, '15: végleges gyökértömés; 15: tömés, fogszín A3', ['15', 'vegleges gyokertomes', 'fogszin a3']),
  'LF-120': S(E, '45: tömés; 47: tömés', ['45', '47', 'tomes']),
  'LF-121': S(E, '13, 14, 15: híd (cirkónium)', ['13', '14', '15', 'hid']),
  'LF-122': S(P, 'Következő teendő: korona rögzítése', ['korona rogzitese']),
}
LF_ROWS.forEach(r => { r.sum = LF_SUM[r.id] })
export const LF_TAG = 'lefedettség'
const FREE_TAG: Record<FreeCat, string> = { tanacs: 'tanács', lefolyas: 'lefolyás', egyeb: 'egyéb' }

/** az LF-tétel elvárt adatai a labor fogászati adat-kategóriáiban (fogászati adat %) – a diagnózis és az összefoglaló csak a lefedettségben számít */
export function lfSetFacts(f: LfFacts): SetFacts {
  const typeOf = (x: string) => x.split(':').pop()!
  return {
    fogszám: [...(f.fogszám || [])], felszín: [...(f.felszín || [])],
    művelet: [...new Set([...(f.elvégzett || []), ...(f.javaslat || [])].map(typeOf))],
    anyag: [...(f.anyag || [])], mennyiség: [...(f.mennyiség || [])],
    állapot: (f.állapot || []).map(x => x.replace(':', ': ')),
  }
}
const lfTag = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').slice(0, 30)
/** a lefedettségi mondatok (v2.11b: 34) szöveges tesztkészlet-tételként (hang nélkül; címkék: hang nélkül, lefedettség, LF-azonosító, kategória, fejlesztési kör) */
export function lfItems(version: string, now = new Date().toISOString()): SetItem[] {
  return LF_ROWS.map(r => ({
    id: r.id.toLowerCase(), createdAt: now, ref: r.text, kind: 'sajat' as const, secNo: null, expected: lfSetFacts(r.facts),
    tags: [...new Set(['hang nélkül', LF_TAG, r.id.toLowerCase(), lfTag('kat: ' + r.cat), lfTag('kör: ' + r.round)])],
    quality: { level: '–', speechRatio: 0, peak: 0, seconds: 0, speechDb: null, noiseDb: null },
    whisper: r.text, browser: '', hasAudio: false, device: '', version,
    lf: { id: r.id, cat: r.cat, expect: r.expect, target: r.target, round: r.round, baseline: r.baseline, facts: r.facts, sum: r.sum, ...(r.absent ? { absent: r.absent } : {}) },
    ...(r.sum ? { sumExp: r.sum } : {}),
  }))
}
/** B-045: a tétel lefedettségi adatai a lista aktuális sorából (a korábban – pl. v2.10 helyőrző azonosítókkal – betöltött tételnél is) */
export function lfMetaOf(it: Pick<SetItem, 'lf'>): LfMeta | undefined {
  if (!it.lf) return undefined
  const r = LF_ROWS.find(x => x.id === it.lf!.id)
  return r ? { id: r.id, cat: r.cat, expect: r.expect, target: r.target, round: r.round, baseline: r.baseline, facts: r.facts, sum: r.sum, ...(r.absent ? { absent: r.absent } : {}) } : it.lf
}
/** v2.19b (10. pont): a v2.19a díjtétel-sorainak eredeti (LF-053–059 azonosítójú) szövege – az így bent lévő tétel az új sorra (és szövegre) cserélődik,
 * az új helyén (LF-080–086) új tételként jön be; a kézzel átírt szövegű tétel nem változik */
export const RENUMBERED: Record<string, string> = {
  'LF-053': 'Harminchat, végleges gyökértömés.', 'LF-054': 'Negyvenhat, korona eltávolítása.', 'LF-055': 'Tejfog hetvenöt, foghúzás.',
  'LF-056': 'Huszonhat, a régi gyökértömés eltávolítása, revízió.', 'LF-057': 'CBCT felvétel készült.', 'LF-058': 'Barázdazárás a harminchatoson.',
  'LF-059': 'Harmincnyolc, bölcsességfog eltávolítása, harmadik fokozat.',
}
/** egyszeri, idempotens betöltés: a már bent lévő (azonos azonosítójú) tétel nem duplikálódik és szövege nem íródik felül; a meglévő készlet változatlan.
 * B-045: a már bent lévő LF-tételek elvárt értékei (lf, expected, sumExp) a lista aktuális sorára frissülnek; a felhasználói (nem LF) tétel nem változik. */
export function mergeLf(cur: SetItem[], add: SetItem[]): { list: SetItem[]; added: number; skipped: number; updated: number } {
  const have = new Set(cur.map(x => x.id))
  const nw = add.filter(x => !have.has(x.id))
  const byId = new Map(add.map(x => [x.id, x]))
  let updated = 0
  const list = cur.map(x => {
    const a = byId.get(x.id)
    if (!x.lf || !a?.lf || x.lf.id !== a.lf.id) return x
    // v2.19b (10. pont): az átszámozott sor (a v2.19a díjtétel-sorai LF-053–059 → LF-080–086) – a hang nélküli LF-tétel szövege is a lista soráé
    const moved = !x.hasAudio && x.ref !== a.ref && RENUMBERED[x.lf.id] === x.ref
    const same = !moved && JSON.stringify([x.lf, x.expected, x.sumExp]) === JSON.stringify([a.lf, a.expected, a.sumExp])
    if (same) return x
    updated++
    return { ...x, lf: a.lf, expected: a.expected, ...(a.sumExp ? { sumExp: a.sumExp } : {}), ...(moved ? { ref: a.ref, whisper: a.whisper } : {}) }
  })
  return { list: [...list, ...nw], added: nw.length, skipped: add.length - nw.length, updated }
}

/* ---------- a kinyert adatok a lefedettség kategóriáiban ---------- */
export interface LfCtx { items: Item[]; types: TreatmentType[]; vocab?: Vocab; statusDict: StatusDef[] }
const pairKey = rangePairKey
/** v2.12c 11. pont: egy diktálás, három fajta tartalom – a kezelési rész és a parodontális rész szétosztva (a kétértelmű mondat a kezelési részben marad) */
function lfRoute(text: string, c: LfCtx) {
  const r = routeDictation(text, { types: c.types, items: c.items, statusDict: c.statusDict }, {})
  return { treat: [r.treat, ...r.ask].filter(Boolean).join(' '), perio: r.perio }
}
export function lfFacts(text: string, c: LfCtx): LfFacts {
  // v2.12b 2. pont: a „parodontális státusz” parancs után parodontális diktálás következik (nem kezelési tétel)
  // v2.12c 11. pont: a parodontális mérés szóbeli jelzéssel (be és ki) vagy magától; a kezelési és a státusz-mondat a maga helyére
  const rt = lfRoute(text, c)
  if (!rt.perio) return lfFactsTreat(text, c)
  const pf = perioFacts(perioRun(rt.perio).teeth)
  if (!rt.treat.trim()) return pf
  const f = lfFactsTreat(rt.treat, c)
  return { ...f, fogszám: [...new Set([...(f.fogszám || []), ...pf.fogszám])], állapot: [...(f.állapot || []), ...pf.állapot] }
}
function lfFactsTreat(text: string, c: LfCtx): LfFacts {
  const st = { items: c.items, types: c.types }
  // v2.11c 13. pont: a későbbi pontosítás érvényes (ugyanaz a lépés, mint a kezelés feldolgozásában)
  const pp = preprocess(text, { vocab: c.vocab, contentFilter: false })
  const corr = corrections(pp.text, sentFacts(c))
  // v2.12c 11. pont 3.: a státusz-mondat nem jelöl ki kezelést (a kezelési tételek a többi mondatból)
  const sp = splitStatus(corr.text, { types: c.types, items: c.items, statusDict: c.statusDict })
  const t = sp.treat
  const r = analyze(t, st)
  Object.assign(r.qty, corr.qty)
  // B-148: a nem értett szövegrész utáni művelet nem örökli az előző fogat (mint a kezelésben)
  const ip = analyzeItems(t, st, { unknown: pp.unknown })
  const sub = (n: number) => corr.toothSub[n] ?? n
  r.teeth = [...new Set(r.teeth.map(sub))]
  ip.done = ip.done.map(p => ({ ...p, tooth: p.tooth ? sub(p.tooth) : p.tooth }))
  // v2.18 (B-089): a kimondott „Státuszfelvétel” Státuszfelvétel tétel (a kezelés feldolgozásával azonosan)
  if (sp.cmds.includes('statusIn') && c.types.some(x => x.id === 'statuszfelvetel') && !ip.done.some(p => p.typeId === 'statuszfelvetel')) ip.done.push({ tooth: null, typeId: 'statuszfelvetel' })
  // v2.11 2. pont (b): a kezelési diktálás fogállapotai (leletszó a mondat előző fogára, a híd köztes tagja)
  const stat = treatStatus(t, c.statusDict, st)
  Object.entries(statusOfSentences(sp.status, c.statusDict).teeth).forEach(([n, l]) => { stat[n] = [...new Set([...(stat[n] || []), ...l])] })
  // a státusz-mondat fogai is elhangzott fogszámok
  Object.keys(stat).forEach(n => { if (!r.teeth.includes(Number(n))) r.teeth.push(Number(n)) })
  const hasFacts = (s: string) => {
    const u = preprocess(s, { vocab: c.vocab, contentFilter: false }).text
    const a = analyze(u, st)
    const ng = negatedFacts(u, st)
    return !!(a.teeth.length || a.types.length || Object.keys(a.qty).length || (a.typeMat || []).length || Object.keys(analyzeStatus(u, c.statusDict, 'permanent', { explicitOnly: true }).teeth).length || analyzeItems(u, st).suggested.length || ng.pairs.length || ng.items.length || removalNotes(u, st).length)
  }
  const cf = contentFilter(text)
  // v2.11b 11. pont: a tájékoztatás és a diagnózis saját szakaszba kerül (a kezelés összefoglalójával azonosan)
  const free = freeStatements(cf.kept.filter(k => !cf.commands.includes(k) && !extraKinds(k).some(x => x === 'info' || x === 'diag')), { hasFacts, complaints: cf.complaints, advice: cf.advice })
  // v2.11b 11. pont: diagnózis fogszámmal, érzéstelenítés részletei, szövődmény, tájékoztatás (a tartalmi szűrőn átment mondatokból)
  const teethOf = (s: string) => analyze(preprocess(s, { vocab: c.vocab, contentFilter: false }).text, st).teeth
  const keptText = cf.kept.join(' ')
  const extra = [...(anesthFacts(keptText, teethOf).length ? ['érzéstelenítés'] : []), ...(eventSentences(keptText).length ? ['szövődmény'] : []), ...(infoFacts(keptText).length ? ['tájékoztatás'] : [])]
  return {
    fogszám: [...r.teeth].map(String),
    felszín: Object.entries(r.surfaces).flatMap(([n, s]) => [...s].map(x => `${n}${x}`)),
    elvégzett: [...new Set(ip.done.map(pairKey))],
    javaslat: [...new Set(ip.suggested.map(pairKey))],
    anyag: [...Object.keys(r.qty), ...(r.typeMat || []).filter(id => r.qty[id] === undefined)],
    mennyiség: Object.entries(r.qty).map(([k, v]) => `${k}=${v}`),
    állapot: [...Object.entries(stat).flatMap(([n, l]) => l.map(code => `${n}:${code}`)), ...perioMentions(t).flatMap(mentionFacts)],
    diagnózis: [...new Set(diagnoses(keptText, teethOf).map(d => (d.tooth ? `${d.tooth}:${d.code}` : d.code)))],
    összefoglaló: [...new Set([...(cf.complaints.length ? ['panasz'] : []), ...free.map(f => FREE_TAG[f.cat]), ...extra])],
  }
}
/** egy mondat fogszámai és mennyiségei (a pontosítás felismeréséhez) */
const sentFacts = (c: LfCtx) => (s: string) => { const a = analyze(preprocess(s, { vocab: c.vocab, contentFilter: false }).text, { items: c.items, types: c.types }); return { teeth: a.teeth, qty: a.qty } }

/* ---------- v2.11c 14. pont: az összefoglaló a kezelés összefoglalójával azonos lánccal (AI nélkül, a szöveges szimulátorhoz) ---------- */
export function lfSummary(text: string, c: LfCtx): SummaryLine[] {
  const rt = lfRoute(text, c)
  if (!rt.perio) return lfSummaryTreat(text, c)
  const pl: SummaryLine = { id: 'perio', section: 'Lelet / státusz', text: perioLine(perioRun(rt.perio).teeth), ai: false }
  return rt.treat.trim() ? [...lfSummaryTreat(rt.treat, c), pl] : [pl]
}
function lfSummaryTreat(text: string, c: LfCtx): SummaryLine[] {
  const st = { items: c.items, types: c.types }
  const facts = sentFacts(c)
  const corr = corrections(preprocess(text, { vocab: c.vocab, contentFilter: false }).text, facts)
  const sub = (n: number) => corr.toothSub[n] ?? n
  const sp = splitStatus(corr.text, { types: c.types, items: c.items, statusDict: c.statusDict })
  const r = analyze(sp.treat, st); Object.assign(r.qty, corr.qty)
  const ip = analyzeItems(sp.treat, st)
  const stat = treatStatus(sp.treat, c.statusDict, st)
  Object.entries(statusOfSentences(sp.status, c.statusDict).teeth).forEach(([n, l]) => { stat[n] = [...new Set([...(stat[n] || []), ...l])] })
  const cf = contentFilter(text)
  const kept = corrections(cf.kept.join(' '), facts)
  const teethOf = (s: string) => [...new Set(analyze(preprocess(s, { vocab: c.vocab, contentFilter: false }).text, st).teeth.map(n => kept.toothSub[n] ?? n))]
  const hasFacts = (s: string) => {
    const u = preprocess(s, { vocab: c.vocab, contentFilter: false }).text
    const a = analyze(u, st)
    const ng = negatedFacts(u, st)
    return !!(a.teeth.length || a.types.length || Object.keys(a.qty).length || (a.typeMat || []).length || Object.keys(analyzeStatus(u, c.statusDict, 'permanent', { explicitOnly: true }).teeth).length || analyzeItems(u, st).suggested.length || ng.pairs.length || ng.items.length || removalNotes(u, st).length)
  }
  const tn = (id: string) => c.types.find(t => t.id === id)?.name.split(',')[0] || id
  const anesthL = anesthFacts(kept.text, teethOf)
  const done = dropAnesthDone([...new Map(ip.done.map(p => ({ ...p, tooth: p.tooth ? sub(p.tooth) : p.tooth })).map(p => [pairKey(p), p])).values()], c.types, anesthL.length)
  // B-083: a fogszám nélküli fogszín a fogszínt igénylő tételhez (nem a státusz-mondat fogához); a tételhez rendelt fogszín mondata nem Megjegyzés
  const dfacts = detailFacts(text, teethOf, shadePlan(text, teethOf, done.filter(p => p.tooth && wantsShade(p.typeId, c.types)).map(p => p.tooth!)).to, sent => Object.fromEntries(Object.entries(toothShades(preprocess(sent, { vocab: c.vocab, contentFilter: false }).text, st)).map(([n, v]) => [kept.toothSub[Number(n)] ?? n, v])))
  const doneL = done.map(p => ({ tooth: p.tooth ?? null, typeId: p.typeId }))
  const used = new Set(doneShades(doneL, dfacts, [], c.types).filter(Boolean))
  const freeAll = freeStatements(cf.kept.filter(k => !cf.commands.includes(k) && !extraKinds(k).some(x => x === 'info' || x === 'diag')), { hasFacts, complaints: cf.complaints, advice: cf.advice })
    .filter(f => !(isShadeOnly(f.text) && used.has(sentenceDetails(f.text).fogszin)))
  const free = dedupeStmts(freeAll)
  // a szabad közlésként kezelt (az ismétlés-szűréssel kiesett) mondat sem kerül vissza tanácsként
  const freeTexts = new Set(freeAll.map(f => f.text))
  const freeLines = free.map(f => { const l = freeLine(f); return eventSentences(f.text).length ? { ...l, mark: 'event' as const } : f.corr ? { ...l, mark: 'corr' as const } : l })
  const eventExtra = eventSentences(kept.text).filter(t => !freeTexts.has(t.trim())).map(t => ({ id: stmtId(t), section: freeSection('lefolyas'), text: t.trim(), mark: 'event' as const, src: t }))
  const shades = doneShades(doneL, dfacts, [...free.map(f => f.text), ...freeLines.map(l => l.text)], c.types)
  const L = summarySkeleton({
    complaints: dedupeTexts(cf.complaints),
    findings: [...statusFindingLine(Object.entries(stat).map(([n, l]) => ({ tooth: Number(n), to: l })), x => statusNameOf(c.statusDict, x)), ...perioMentions(corr.text).map(mentionLine)],
    diagnoses: diagnoses(kept.text, teethOf).map(diagLine),
    // B-047: a fogszámos fogszín a kezelési soron (mint a kezelés összefoglalójában)
    done: done.map((p, k) => withShade(`${p.range && p.range.length > 1 ? `${rangeLabel(p)} ` : p.tooth ? toothLabel(p.tooth) + ' – ' : ''}${tn(p.typeId)}${p.tooth && r.surfaces[p.tooth]?.length ? ' (' + [...r.surfaces[p.tooth]!].join('') + ')' : ''}.`, shades[k])),
    anesth: anesthL.map(a => a.text),
    // a diktált mennyiség, és a kezeléstípus diktált anyagváltozata (pl. üvegionomer tömés) – mint a kezelés anyagsorai
    mats: [...Object.entries(r.qty), ...(r.typeMat || []).filter(id => r.qty[id] === undefined).map(id => [id, 1] as [string, number])].map(([id, q]) => { const it = c.items.find(i => i.id === id); return { name: it?.name || id, qty: q, unit: it?.unit || '' } }),
    advice: dedupeTexts(cf.advice.filter(a => !freeTexts.has(a))),
    info: infoFacts(kept.text).map(i => i.text),
    next: ip.suggested.map(p => `${p.next ? 'Következő teendő' : 'Javasolt'}: ${p.tooth ? toothLabel(p.tooth) + ' – ' : ''}${tn(p.typeId)}${p.dueDays !== null ? ` (${p.dueDays} napon belül)` : ''}.`),
  }, [], [...freeLines, ...eventExtra])
  const cl = [...corr.list, ...kept.list]
  const unitOf = (id: string) => c.items.find(i => i.id === id)?.unit || ''
  if (cl.length) L.forEach(l => { if (!l.ai && ['Elvégzett kezelés', 'Diagnózis', 'Lelet / státusz'].includes(l.section) && correctedLine(l.text, cl, unitOf)) { l.ai = true; l.mark = 'corr' } })
  // v2.19b (gyűjtő v2.19 3. pont 9., 4. pont 3., 7. pont 2.): a tagadott lépés, a régi tömés eltávolítása és a gyökérkezelés lépései (a kezelés összefoglalójával azonosan)
  return insertLines(L, v219bLines(sp.treat, st, c, done))
}
/** v2.20 (B-105): a következő alkalomra mondott anyagok sora */
function nextMatLine(t: string, st: { items: Item[]; types: TreatmentType[] }): SummaryLine[] {
  const l = analyze(t, st).nextMats || []
  return l.length ? [{ id: 'nxt:mat', section: 'Terv / következő teendő', text: `Anyag a következő alkalomra: ${l.map(id => st.items.find(i => i.id === id)!.name.split(' (')[0]!.split(',')[0]!).join(', ')}.`, ai: false }] : []
}
/** v2.19b: az összefoglaló kiegészítő sorai a kezelési szövegből */
export function v219bLines(t: string, st: { items: Item[]; types: TreatmentType[] }, c: { items: Item[]; types: TreatmentType[] }, done: { tooth: number | null; typeId: string }[], tempFree?: number[]): SummaryLine[] {
  return [
    ...rootStepLines(t, st, tempFree).map((r, k) => ({ id: 'gyl:' + k, section: 'Elvégzett kezelés', text: r.text, ai: false })),
    ...removalNotes(t, st).map((x, k) => ({ id: 'rm:' + k, section: 'Megjegyzés', text: x, ai: false })),
    ...nextMatLine(t, st),
    ...negNotes(negatedFacts(t, st), c.types, c.items, done).map((x, k) => ({ id: 'neg:' + k, section: 'Megjegyzés', text: x, ai: false })),
  ]
}
/** az összefoglaló összevetése az elvárt sorral (✓ / részben / ✗) */
export function lfSumVerdict(e: SumExpect, text: string, c: LfCtx) { return sumVerdict(e, lfSummary(text, c)) }
export const lfSumCoverage = (v: SumVerdict[]): SumCounts => sumCoverage(v)

/** a téves eredményt jelző kategóriák: ha ezekben olyan adat jön ki, ami nincs az elvártak között (pl. elvégzettként rögzül a következő teendő) */
const WRONG_CATS: LfCat[] = ['elvégzett', 'javaslat', 'állapot', 'diagnózis']
/** ✓: minden elvárt adat megvan; részben: egy része; ✗: semmi; téves: olyan kezelési / állapot / javaslat adat jött ki, ami nincs az elvártak között */
export function lfVerdict(expected: LfFacts, got: LfFacts, absent: LfFacts = {}): { verdict: LfVerdict; found: number; total: number; missing: string[]; wrong: string[] } {
  const exp = LF_CATS.flatMap(c => (expected[c] || []).map(v => `${c}:${v}`))
  const g = new Set(LF_CATS.flatMap(c => (got[c] || []).map(v => `${c}:${v}`)))
  const missing = exp.filter(x => !g.has(x))
  const wrong = WRONG_CATS.flatMap(c => (got[c] || []).filter(v => !(expected[c] || []).includes(v)).map(v => `${c}:${v}`))
  // v2.19b (10. pont): a sor kifejezetten nem várt adata (pl. a tagadott anyag) a nem-tételes kategóriában is téves
  LF_CATS.forEach(c => (absent[c] || []).forEach(v => { if (g.has(`${c}:${v}`) && !wrong.includes(`${c}:${v}`)) wrong.push(`${c}:${v}`) }))
  const found = exp.length - missing.length
  const verdict: LfVerdict = wrong.length ? 'téves' : !missing.length ? '✓' : found ? 'részben' : '✗'
  return { verdict, found, total: exp.length, missing, wrong }
}

/* ---------- lefedettség-összesítő ---------- */
export interface Counts { n: number; '✓': number; 'részben': number; '✗': number; 'téves': number }
const zero = (): Counts => ({ n: 0, '✓': 0, 'részben': 0, '✗': 0, 'téves': 0 })
export interface Coverage { all: Counts; byCat: [string, Counts][]; byRound: [string, Counts][] }
export function coverage(rows: { cat: string; round: string; verdict: LfVerdict }[]): Coverage {
  const all = zero(), cat = new Map<string, Counts>(), round = new Map<string, Counts>()
  for (const r of rows) {
    for (const c of [all, cat.get(r.cat) || cat.set(r.cat, zero()).get(r.cat)!, round.get(r.round) || round.set(r.round, zero()).get(r.round)!]) { c.n++; c[r.verdict]++ }
  }
  return { all, byCat: [...cat.entries()], byRound: [...round.entries()] }
}
export const pctOf = (x: number, n: number) => (n ? Math.round(x / n * 100) : 0)
/** „8 / 28 teljesen felismerve (29%)” */
export const coverageHeadline = (c: Counts) => `${c['✓']} / ${c.n} teljesen felismerve (${pctOf(c['✓'], c.n)}%)`
/** a lista „jelenlegi eredmény” oszlopának frissítéséhez: tabulátorral tagolt sorok (LF-azonosító, eredmény, hiányzó, téves) */
export function coverageTsv(rows: { id: string; verdict: LfVerdict; missing: string[]; wrong: string[] }[]): string {
  return ['azonosító\tjelenlegi eredmény\thiányzó\ttéves', ...rows.map(r => `${r.id}\t${r.verdict}\t${r.missing.join(', ')}\t${r.wrong.join(', ')}`)].join('\n')
}
