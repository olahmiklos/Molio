// Demó v2.10 – gyűjtő v2.10 2. pont: a diktálási lefedettségi lista (LF-001–LF-028) a Diktálás-labor tesztkészletébe (szöveges, „hang nélkül” tételek)
// és a lefedettség-összesítő (✓ / részben / ✗ / téves darabszám és arány, kategóriánként és fejlesztési körönként). Tiszta, tesztelhető függvények.
// Forrás: Molio_diktalasi_lefedettseg (Google Sheets: Összesítő + Lefedettség lap); a „jelenlegi eredmény” oszlop a v2.9 (a60e217) állapota.
// v2.11a (gyűjtő v2.11 2. pont): a v2.10 helyőrző azonosítói a végleges kezeléstípus- / anyag- / állapot-azonosítókra cserélve
// (pl. panoramarontgen → opg, uvegionomer → gic, korona-rogzites → cementezes); LF-010: a fluoridlakk fluoridálás is (2. pont (d)); LF-027 a (e) körbe került.
import type { Item, StatusDef, TreatmentType } from './types'
import type { SetFacts, SetItem } from './labSet'
import { analyze, analyzeItems, analyzeStatus } from './parser'
import { preprocess } from './dict/pipeline'
import type { Vocab } from './dict/vocab'
import { contentFilter } from './v26'
import { freeStatements, type FreeCat } from './v210'
// v2.11c (gyűjtő v2.11 13. és 14. pont): +3 példamondat a több diktálás összefűzéséhez (LF-035–037); minden sorhoz elvárt összefoglaló-sor (`sum`),
// a pontosítás („nem, a 37-es”, „mégis három ampulla”) a felismerésben is érvényes; `lfSummary`: az összefoglaló a kezeléssel azonos lánccal (AI nélkül).
import { rangePairKey, treatStatus } from './v211'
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
  sum?: SumExpect }
/** a tesztkészlet-tételhez csatolt lefedettségi adatok */
export interface LfMeta { id: string; cat: string; expect: string; target: string; round: string; baseline: LfVerdict; facts: LfFacts; sum?: SumExpect }

const R = (id: string, cat: string, text: string, expect: string, target: string, baseline: LfVerdict, baselineNote: string, round: string, facts: LfFacts): LfRow => ({ id, cat, text, expect, target, baseline, baselineNote, round, facts })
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
  // v2.19a (gyűjtő v2.19 11. pont 6.): a díjlista gyakoribb új tételei – diktálási kulcsszó a táblázat szerint, ütközés nélkül
  R('LF-053', 'Díjlista (új tétel)', 'Harminchat, végleges gyökértömés.', '36: végleges gyökértömés (nagyőrlő ár)', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['36'], elvégzett: ['36:gy03'] }),
  R('LF-054', 'Díjlista (új tétel)', 'Negyvenhat, korona eltávolítása.', '46: korona eltávolítása (nem koronaelőkészítés)', 'kezelési tétel', 'téves', 'koronaelőkészítés lett', 'v2.19a (11. pont)', { fogszám: ['46'], elvégzett: ['46:ko06'] }),
  R('LF-055', 'Díjlista (tejfog)', 'Tejfog hetvenöt, foghúzás.', '75: tejfog eltávolítása', 'kezelési tétel', 'részben', 'foghúzás (maradó fog díjával)', 'v2.19a (11. pont)', { fogszám: ['75'], elvégzett: ['75:ss02'] }),
  R('LF-056', 'Díjlista (új tétel)', 'Huszonhat, a régi gyökértömés eltávolítása, revízió.', '26: régi gyökértömés eltávolítása (revízió)', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['26'], elvégzett: ['26:gy06'] }),
  R('LF-057', 'Díjlista (új tétel)', 'CBCT felvétel készült.', 'CBCT (3D) felvétel', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { elvégzett: ['vd11'] }),
  R('LF-058', 'Díjlista (új tétel)', 'Barázdazárás a harminchatoson.', '36: barázdazárás', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['36'], elvégzett: ['36:sz05'] }),
  R('LF-059', 'Díjlista (változat)', 'Harmincnyolc, bölcsességfog eltávolítása, harmadik fokozat.', '38: bölcsességfog eltávolítása – III. fokozat', 'kezelési tétel', '✗', 'a v2.18-ban nem volt ilyen kezeléstípus', 'v2.19a (11. pont)', { fogszám: ['38'], elvégzett: ['38:ss05_3'] }),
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
  'LF-053': S(E, '36: végleges gyökértömés', ['36', 'vegleges gyokertomes']),
  'LF-054': S(E, '46: korona eltávolítása', ['46', 'korona eltavolitasa']),
  'LF-055': S(E, '75: tejfog eltávolítása', ['75', 'tejfog eltavolitasa']),
  'LF-056': S(E, '26: régi gyökértömés eltávolítása', ['26', 'gyokertomes eltavolitasa']),
  'LF-057': S(E, 'CBCT (3D) felvétel', ['cbct']),
  'LF-058': S(E, '36: barázdazárás', ['36', 'barazdazaras']),
  'LF-059': S(E, '38: bölcsességfog eltávolítása, III. fokozat', ['38', 'bolcsessegfog', 'iii. fokozat']),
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
    lf: { id: r.id, cat: r.cat, expect: r.expect, target: r.target, round: r.round, baseline: r.baseline, facts: r.facts, sum: r.sum },
    ...(r.sum ? { sumExp: r.sum } : {}),
  }))
}
/** B-045: a tétel lefedettségi adatai a lista aktuális sorából (a korábban – pl. v2.10 helyőrző azonosítókkal – betöltött tételnél is) */
export function lfMetaOf(it: Pick<SetItem, 'lf'>): LfMeta | undefined {
  if (!it.lf) return undefined
  const r = LF_ROWS.find(x => x.id === it.lf!.id)
  return r ? { id: r.id, cat: r.cat, expect: r.expect, target: r.target, round: r.round, baseline: r.baseline, facts: r.facts, sum: r.sum } : it.lf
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
    const same = JSON.stringify([x.lf, x.expected, x.sumExp]) === JSON.stringify([a.lf, a.expected, a.sumExp])
    if (same) return x
    updated++
    return { ...x, lf: a.lf, expected: a.expected, ...(a.sumExp ? { sumExp: a.sumExp } : {}) }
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
  const corr = corrections(preprocess(text, { vocab: c.vocab, contentFilter: false }).text, sentFacts(c))
  // v2.12c 11. pont 3.: a státusz-mondat nem jelöl ki kezelést (a kezelési tételek a többi mondatból)
  const sp = splitStatus(corr.text, { types: c.types, items: c.items, statusDict: c.statusDict })
  const t = sp.treat
  const r = analyze(t, st)
  Object.assign(r.qty, corr.qty)
  const ip = analyzeItems(t, st)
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
    return !!(a.teeth.length || a.types.length || Object.keys(a.qty).length || (a.typeMat || []).length || Object.keys(analyzeStatus(u, c.statusDict, 'permanent', { explicitOnly: true }).teeth).length || analyzeItems(u, st).suggested.length)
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
    return !!(a.teeth.length || a.types.length || Object.keys(a.qty).length || (a.typeMat || []).length || Object.keys(analyzeStatus(u, c.statusDict, 'permanent', { explicitOnly: true }).teeth).length || analyzeItems(u, st).suggested.length)
  }
  const tn = (id: string) => c.types.find(t => t.id === id)?.name.split(',')[0] || id
  const anesthL = anesthFacts(kept.text, teethOf)
  const done = dropAnesthDone([...new Map(ip.done.map(p => ({ ...p, tooth: p.tooth ? sub(p.tooth) : p.tooth })).map(p => [pairKey(p), p])).values()], c.types, anesthL.length)
  // B-083: a fogszám nélküli fogszín a fogszínt igénylő tételhez (nem a státusz-mondat fogához); a tételhez rendelt fogszín mondata nem Megjegyzés
  const dfacts = detailFacts(text, teethOf, shadePlan(text, teethOf, done.filter(p => p.tooth && wantsShade(p.typeId, c.types)).map(p => p.tooth!)).to)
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
    done: done.map((p, k) => withShade(`${p.range && p.range.length > 1 ? `${p.range[0]}–${p.range[p.range.length - 1]} ` : p.tooth ? p.tooth + '-es fog – ' : ''}${tn(p.typeId)}${p.tooth && r.surfaces[p.tooth]?.length ? ' (' + [...r.surfaces[p.tooth]!].join('') + ')' : ''}.`, shades[k])),
    anesth: anesthL.map(a => a.text),
    // a diktált mennyiség, és a kezeléstípus diktált anyagváltozata (pl. üvegionomer tömés) – mint a kezelés anyagsorai
    mats: [...Object.entries(r.qty), ...(r.typeMat || []).filter(id => r.qty[id] === undefined).map(id => [id, 1] as [string, number])].map(([id, q]) => { const it = c.items.find(i => i.id === id); return { name: it?.name || id, qty: q, unit: it?.unit || '' } }),
    advice: dedupeTexts(cf.advice.filter(a => !freeTexts.has(a))),
    info: infoFacts(kept.text).map(i => i.text),
    next: ip.suggested.map(p => `${p.next ? 'Következő teendő' : 'Javasolt'}: ${p.tooth ? p.tooth + '-es fog – ' : ''}${tn(p.typeId)}${p.dueDays !== null ? ` (${p.dueDays} napon belül)` : ''}.`),
  }, [], [...freeLines, ...eventExtra])
  const cl = [...corr.list, ...kept.list]
  const unitOf = (id: string) => c.items.find(i => i.id === id)?.unit || ''
  if (cl.length) L.forEach(l => { if (!l.ai && ['Elvégzett kezelés', 'Diagnózis', 'Lelet / státusz'].includes(l.section) && correctedLine(l.text, cl, unitOf)) { l.ai = true; l.mark = 'corr' } })
  return L
}
/** az összefoglaló összevetése az elvárt sorral (✓ / részben / ✗) */
export function lfSumVerdict(e: SumExpect, text: string, c: LfCtx) { return sumVerdict(e, lfSummary(text, c)) }
export const lfSumCoverage = (v: SumVerdict[]): SumCounts => sumCoverage(v)

/** a téves eredményt jelző kategóriák: ha ezekben olyan adat jön ki, ami nincs az elvártak között (pl. elvégzettként rögzül a következő teendő) */
const WRONG_CATS: LfCat[] = ['elvégzett', 'javaslat', 'állapot', 'diagnózis']
/** ✓: minden elvárt adat megvan; részben: egy része; ✗: semmi; téves: olyan kezelési / állapot / javaslat adat jött ki, ami nincs az elvártak között */
export function lfVerdict(expected: LfFacts, got: LfFacts): { verdict: LfVerdict; found: number; total: number; missing: string[]; wrong: string[] } {
  const exp = LF_CATS.flatMap(c => (expected[c] || []).map(v => `${c}:${v}`))
  const g = new Set(LF_CATS.flatMap(c => (got[c] || []).map(v => `${c}:${v}`)))
  const missing = exp.filter(x => !g.has(x))
  const wrong = WRONG_CATS.flatMap(c => (got[c] || []).filter(v => !(expected[c] || []).includes(v)).map(v => `${c}:${v}`))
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
