// Kiinduló törzsadatok: anyagok, kezelési csomagok, értesítési sablonok.
// Forrás: a 07_Demo/index.html defaultItems() és defaultTypes() része, a v1.9 specifikáció kiegészítéseivel
// (felszínenkénti anyagok és díjak, ráhagyási idő, színkód).
// A beszállítók kitaláltak, az egységárak és díjak becsült, bemutató célú értékek.
import { REMIND_SUBJ, REMIND_TPL } from './v213b'
import { catalogMeta, v219Types } from './v219'
import type { Item, MsgTemplate, NotifySettings, PackageLine, TreatmentType } from './types'

export const SITE_ID = 'site-buda'
export const ROOM_ID = 'room-1'

export function defaultItems(): Item[] {
  const DP = 'Dentál Partner Kft.', MD = 'MedDent Nagykereskedés Zrt.', HM = 'Higiénia-Med Kft.', EL = 'Endo-Line Kft.', IM = 'Implant-Med Kft.'
  const I = (id: string, group: string, name: string, unit: string, target: number, stock: number, lead: number, price: number, supplier: string, kw: string[], generic = false): Item =>
    ({ id, siteId: SITE_ID, group, name, unit, target, stock, lead, price, supplier, kw, generic })
  return [
    I('amp', 'Érzéstelenítők', 'Artikain 4% + adrenalin 1:100 000 (1,7 ml)', 'ampulla', 200, 120, 7, 260, DP, ['ampull*', 'erzestelenit*', 'artikain*', 'karpul*'], true),
    I('amp2', 'Érzéstelenítők', 'Artikain 4% + adrenalin 1:200 000 (1,7 ml)', 'ampulla', 100, 60, 7, 270, DP, ['200 000', 'ketszazezr*', 'enyhebb adrenalin*']),
    I('lido', 'Érzéstelenítők', 'Lidokain 2% + adrenalin 1:100 000 (1,8 ml)', 'ampulla', 100, 45, 7, 210, MD, ['lidokain*', 'lidocain*']),
    I('mepi', 'Érzéstelenítők', 'Mepivakain 3%, érösszehúzó nélkül (1,8 ml)', 'ampulla', 60, 30, 10, 290, DP, ['mepivakain*', 'mepivacain*', 'adrenalinmentes*']),
    I('topik', 'Érzéstelenítők', 'Felületi érzéstelenítő gél (benzokain 20%)', 'adag', 100, 70, 7, 45, MD, ['feluleti*', 'benzokain*', 'zsele*']),
    I('tu', 'Injekciós tűk', 'Injekciós tű 27G rövid (0,4 × 25 mm) – infiltrációs', 'db', 100, 8, 5, 35, DP, ['injekcios', 'tu', 'tut', 'tuk', 'tuvel', 'tuket'], true),
    I('tu2', 'Injekciós tűk', 'Injekciós tű 27G hosszú (0,4 × 35 mm) – vezetéses érzéstelenítéshez', 'db', 100, 60, 5, 38, DP, ['hosszu tu', 'hosszu tut', 'hosszu tuvel', 'hosszu injekcios', 'vezeteses*', 'mandibular*']),
    I('tu3', 'Injekciós tűk', 'Injekciós tű 30G extra rövid (0,3 × 12 mm) – palatinális, intraligamentáris', 'db', 100, 40, 14, 42, MD, ['30 g*', '30g*', 'harmincas tu*', 'extra rovid*', 'intraligament*']),
    I('tu4', 'Injekciós tűk', 'Endodonciás öblítőtű 30G, oldalnyílású', 'db', 100, 50, 14, 55, EL, ['oblitotu*', 'endodoncias tu*']),
    I('tamp', 'Kötszerek és tamponok', 'Vattatampon (vattatekercs) Nr. 2', 'db', 500, 380, 5, 6, HM, ['tampon*', 'vattatekercs*', 'vatta*'], true),
    I('gez', 'Kötszerek és tamponok', 'Gézlap 5 × 5 cm, steril', 'db', 300, 150, 5, 18, HM, ['gezlap*', 'gez', 'gezt', 'gezzel', 'gezek*', 'gezes*']),
    I('hemo', 'Kötszerek és tamponok', 'Vérzéscsillapító kollagénszivacs', 'db', 40, 18, 14, 650, DP, ['verzescsillapit*', 'kollagen*', 'szivacs*']),
    I('varrat', 'Kötszerek és tamponok', 'Sebészi varróanyag 4-0, felszívódó', 'db', 36, 14, 14, 900, MD, ['varrat*', 'varro*', 'varrt*', 'varrom*', 'oltes*']),
    I('komp', 'Tömőanyagok és ragasztók', 'Kompozit tömőanyag, univerzális (A2)', 'kapszula', 100, 60, 14, 520, DP, ['kompozit*', 'kapszul*', 'gradia*']),
    I('bond', 'Tömőanyagok és ragasztók', 'Bond (adhezív ragasztó)', 'adag', 100, 55, 14, 180, DP, ['bond*', 'adheziv*']),
    I('sav', 'Tömőanyagok és ragasztók', 'Savazó gél (37% foszforsav)', 'adag', 100, 50, 10, 60, MD, ['savaz*', 'savgel*']),
    I('ideig', 'Tömőanyagok és ragasztók', 'Ideiglenes tömőanyag', 'adag', 50, 4, 7, 120, MD, ['ideiglenes*']),
    I('resz', 'Gyökérkezelés', 'Gyökércsatorna-tágító K-reszelő (25 mm)', 'db', 60, 30, 14, 450, EL, ['reszelo*', 'tagit*']),
    I('gutta', 'Gyökérkezelés', 'Gyökértöltő csúcs (guttapercha)', 'db', 120, 70, 14, 25, EL, ['gutta*', 'gyokertolt*', 'guttacsucs*', 'gyokertomo csucs*']),
    I('obl', 'Gyökérkezelés', 'Gyökérkezelő öblítő oldat (nátrium-hipoklorit 2,5%)', 'ml', 1000, 600, 7, 4, EL, ['oblit*', 'hipoklorit*', 'natriumhipoklorit*', 'natrium hipoklorit*']),
    I('leny', 'Lenyomatanyagok', 'A-szilikon lenyomatanyag', 'adag', 40, 22, 10, 1500, MD, ['lenyomat*', 'szilikon*']),
    I('polir', 'Profilaxis', 'Polírpaszta', 'adag', 200, 25, 21, 90, HM, ['polirpaszt*', 'polir paszt*', 'polirozo paszt*']),
    I('nyal', 'Egyszer használatos eszközök', 'Nyálszívó', 'db', 300, 210, 5, 15, HM, ['nyalsziv*', 'szivo*']),
    I('kesz', 'Egyszer használatos eszközök', 'Nitril kesztyű', 'pár', 500, 300, 5, 45, HM, ['keszty*']),
    I('impl41', 'Implantátumok', 'Titán implantátum Ø 4,1 × 10 mm', 'db', 6, 4, 10, 62000, IM, ['implantatum*', 'implantat*', 'mugyoker*'], true),
    I('impl35', 'Implantátumok', 'Titán implantátum Ø 3,5 × 11 mm (keskeny)', 'db', 4, 3, 10, 62000, IM, ['keskeny implant*', '3,5*', 'harom egesz ot*']),
    I('gyogy', 'Implantátumok', 'Gyógyulási csavar (fejecske)', 'db', 10, 7, 10, 9500, IM, ['gyogyulasi*', 'fejecsk*']),
    // v2.11 2. pont (a), (d): anyagváltozatok és az új kezeléstípusok anyagai (kitalált Cooldent-árak)
    I('gic', 'Tömőanyagok és ragasztók', 'Üvegionomer tömőanyag (kapszula)', 'kapszula', 50, 30, 14, 480, DP, ['uvegionomer*', 'glasionomer*', 'ionomer*']),
    I('fluorlakk', 'Profilaxis', 'Fluoridlakk (nátrium-fluorid 5%)', 'adag', 100, 60, 14, 350, HM, ['fluoridlakk*', 'fluorlakk*', 'fluoridos lakk*']),
    I('cement', 'Tömőanyagok és ragasztók', 'Ragasztócement koronához (kettős kötésű)', 'adag', 40, 20, 14, 1800, DP, ['cement*', 'ragasztocement*']),
    // v2.19b (gyűjtő v2.19 7. pont 4a.): kalcium-hidroxid – Cooldent minta-anyag (kitalált ár), a diktált „kalcium-hidroxid betét” (GY04) ebből von le
    I('caoh', 'Gyökérkezelés', 'Kalcium-hidroxid paszta (gyógyszeres betét)', 'adag', 30, 18, 14, 380, EL, ['kalcium hidroxid*', 'kalciumhidroxid*', 'caoh']),
    // v2.20 (gyűjtő v2.20 4. pont): a diktálásban gyakori tömőanyagok a mintakészletben (kitalált ár); a Fuji Plus, a PRF és a sticky bone szándékosan nincs itt
    I('komp3', 'Tömőanyagok és ragasztók', 'Kompozit tömőanyag A3', 'kapszula', 60, 35, 14, 520, DP, ['kompozit*', 'gradia*']),
    I('kompflow', 'Tömőanyagok és ragasztók', 'Folyékony kompozit (Gradia Flow)', 'adag', 40, 25, 14, 640, DP, ['gradia flow*', 'folyekony kompozit*', 'kompozit* flow*', 'flow kompozit*', 'flow', 'flowt', 'flowval', 'flowwal']),
    // v2.25 (gyűjtő v2.25 4. pont): külön anyag, saját készlettel – a márkanév nélküli „flow” továbbra is a Gradia Flow
    I('brillflow', 'Tömőanyagok és ragasztók', 'Brilliant Flow (folyékony kompozit)', 'adag', 40, 20, 14, 690, DP, ['brilliant* flow*', 'briliant* flow*', 'brillianc* flow*', 'brillanc* flow*', 'brilans* flow*', 'brillian* flow*', 'brillianflow*', 'brilliantflow*']),
    I('ionoseal', 'Tömőanyagok és ragasztók', 'Ionoseal (fényre kötő alábélelő)', 'adag', 40, 25, 14, 590, DP, ['ionoseal*', 'ionosil*']),
  ].map(it => ({ ...it, lotTracked: LOT_TRACKED.includes(it.id), implant: it.group === 'Implantátumok' && it.id !== 'gyogy', safety: SAFETY[it.id] || null, maxPer: MAX_PER[it.id] ?? null, replaces: REPLACES[it.id] ?? null }))
}
/** v2.11 5. pont: szokásos max. / kezelés (kitalált demó-alapérték; a raktárban szerkeszthető) – e fölött életszerűségi jelzés a készletlevonás előtt */
export const MAX_PER: Record<string, number> = {
  amp: 4, amp2: 4, lido: 4, mepi: 4, topik: 3, tu: 4, tu2: 3, tu3: 3, tu4: 4, tamp: 20, gez: 10, hemo: 3, varrat: 3, komp: 6, bond: 6, sav: 6, ideig: 4,
  resz: 12, gutta: 16, obl: 40, leny: 4, polir: 6, nyal: 4, kesz: 6, impl41: 4, impl35: 4, gyogy: 4, gic: 4, fluorlakk: 2, cement: 4, caoh: 3, komp3: 6, kompflow: 6, brillflow: 6, ionoseal: 4,
}
/** v2.11 2. pont (d): anyagváltozat → a felülírt csomag-alapanyag */
export const REPLACES: Record<string, string> = { gic: 'komp', komp3: 'komp' }
/** biztonsági tartalék anyagonként (a demóban néhány tipikus példa; a többinél 0) */
export const SAFETY: Record<string, { mode: 'qty' | 'weeks'; value: number }> = {
  amp: { mode: 'qty', value: 20 }, komp: { mode: 'weeks', value: 1 }, polir: { mode: 'qty', value: 10 }, kesz: { mode: 'weeks', value: 1 }, impl41: { mode: 'qty', value: 1 },
}
/** gyártási szám (LOT) és lejárat szerint nyilvántartott anyagok */
export const LOT_TRACKED = ['amp', 'amp2', 'lido', 'mepi', 'komp', 'bond', 'leny', 'impl41', 'impl35', 'gyogy', 'gic', 'cement']

export function defaultTypes(): TreatmentType[] {
  return [
    { id: 'kontroll', name: 'Állapotfelmérés, kontroll', dur: 30, buffer: 0, price: 15000, recallMonths: 6, consent: 'altalanos', color: '#13b0a5', kw: ['kontroll*', 'allapotfelmer*', 'vizsgal*', 'szures*'],
      mats: [{ item: 'kesz', qty: 2, per: 'visit' }, { item: 'nyal', qty: 1, per: 'visit' }, { item: 'tamp', qty: 2, per: 'visit' }] },
    { id: 'tomes', toothBound: true, name: 'Esztétikus (kompozit) tömés', dur: 60, buffer: 0, price: 25000, priceBySurf: [25000, 32000, 38000], needsSurface: true, statusAfter: 'tomott', consent: 'tomes', color: '#2a8ccc',
      kw: ['tomes*', 'tomt*', 'tomo*', 'tomni*', 'tomunk*'], notAfter: ['ideiglenes*'],
      mats: [{ item: 'amp', qty: 1, per: 'visit' }, { item: 'tu', qty: 1, per: 'visit' }, { item: 'kesz', qty: 2, per: 'visit' }, { item: 'nyal', qty: 1, per: 'visit' },
        { item: 'tamp', qty: 3, per: 'tooth' }, { item: 'sav', qty: 1, per: 'tooth' }, { item: 'bond', qty: 1, per: 'surface' }, { item: 'komp', qty: 1, per: 'surface' }, { item: 'polir', qty: 1, per: 'tooth' }] },
    { id: 'fogko', name: 'Fogkő-eltávolítás és polírozás', dur: 60, buffer: 0, price: 20000, recallMonths: 6, color: '#9aa5b1', kw: ['fogko*', 'depural*', 'ultrahang*'],
      mats: [{ item: 'kesz', qty: 2, per: 'visit' }, { item: 'nyal', qty: 1, per: 'visit' }, { item: 'tamp', qty: 4, per: 'visit' }, { item: 'polir', qty: 3, per: 'visit' }] },
    { id: 'huzas', toothBound: true, name: 'Foghúzás', dur: 30, buffer: 30, price: 22000, statusAfter: 'hianyzik', consent: 'huzas', color: '#e8344e', kw: ['foghuz*', 'huzas*', 'kihuz*', 'huzt*', 'extrakci*'],
      mats: [{ item: 'amp', qty: 1, per: 'visit' }, { item: 'tu', qty: 1, per: 'visit' }, { item: 'kesz', qty: 2, per: 'visit' }, { item: 'nyal', qty: 1, per: 'visit' }, { item: 'tamp', qty: 2, per: 'tooth' }, { item: 'gez', qty: 2, per: 'tooth' }] },
    { id: 'korona', toothBound: true, name: 'Koronához fogelőkészítés és lenyomatvétel', dur: 90, buffer: 30, price: 45000, statusAfter: 'korona', consent: 'korona', color: '#f5b31f', kw: ['koron*', 'csiszol*', 'preparal*'], notBefore: KORONA_NOT_BEFORE,
      mats: [{ item: 'amp', qty: 1, per: 'visit' }, { item: 'tu', qty: 1, per: 'visit' }, { item: 'kesz', qty: 2, per: 'visit' }, { item: 'nyal', qty: 1, per: 'visit' }, { item: 'leny', qty: 2, per: 'visit' },
        { item: 'tamp', qty: 3, per: 'tooth' }, { item: 'ideig', qty: 1, per: 'tooth' }] },
    { id: 'gyoker', toothBound: true, name: 'Gyökérkezelés', dur: 90, buffer: 30, price: 58000, statusAfter: 'gyokerkezelt', consent: 'gyoker', color: '#8b4fe0', kw: ['gyokerkezel*', 'gyokercsatorn*', 'trepanal*'],
      mats: [{ item: 'amp', qty: 1, per: 'visit' }, { item: 'tu', qty: 1, per: 'visit' }, { item: 'kesz', qty: 2, per: 'visit' }, { item: 'nyal', qty: 1, per: 'visit' },
        { item: 'tamp', qty: 3, per: 'tooth' }, { item: 'resz', qty: 3, per: 'tooth' }, { item: 'obl', qty: 10, per: 'tooth' }, { item: 'tu4', qty: 1, per: 'tooth' }, { item: 'gutta', qty: 4, per: 'tooth' }, { item: 'ideig', qty: 1, per: 'tooth' }] },
    { id: 'implant', toothBound: true, name: 'Implantátum beültetése', dur: 90, buffer: 30, price: 280000, statusAfter: 'implantatum', consent: 'implant', color: '#13b0a5', kw: ['beultet*', 'implantal*', 'implantacio*'],
      mats: [{ item: 'amp', qty: 2, per: 'visit' }, { item: 'tu2', qty: 1, per: 'visit' }, { item: 'kesz', qty: 2, per: 'visit' }, { item: 'nyal', qty: 1, per: 'visit' },
        { item: 'impl41', qty: 1, per: 'tooth' }, { item: 'gyogy', qty: 1, per: 'tooth' }, { item: 'varrat', qty: 1, per: 'tooth' }, { item: 'gez', qty: 2, per: 'tooth' }] },
    ...v211Types(),
    ...v214Types(),
  ].map(withCatalog).concat(v219Types(), v220Types())
}
/** v2.19a (gyűjtő v2.19 11. pont): a meglévő 20 típus a díjlista kódjával, csoportjával, egységével és Cooldent minta-árával
 * (pl. kompozit tömés 39 500 / 43 000 / 46 000, foghúzás 33 000, gyökérkezelés fogtípus szerint); az azonosító, a név és a kulcsszavak változatlanok */
function withCatalog(t: TreatmentType): TreatmentType {
  const m = catalogMeta(t.id)
  return m ? { ...t, ...m } : t
}
/** v2.20 (B-104): cirkónium híd – a híd választható változata, illusztratív ár a cirkónium koronával (KO03) azonosan, tagonként */
export function v220Types(): TreatmentType[] {
  const hid = withCatalog(v211Types().find(t => t.id === 'hid')!), kor = v219Types().find(t => t.code === 'KO03')!
  return [{ ...hid, id: 'hid_2', code: 'KO10_2', name: 'Híd (cirkónium), tagonként', price: kor.price, variantOf: 'hid', variantLabel: 'cirkónium', kw: ['cirkon hid*', 'cirkonium hid*', 'cirkonkeramia hid*'], search: ['cirkon hid', 'cirkonium hid', 'cirkonkeramia hid'], mats: hid.mats.map(m => ({ ...m })) }]
}
/** v2.14 8. pont: a vizit fajtája a tervezett kezelésből – „Státuszfelvétel” és „Parodontális státusz” időpont-típus (kitalált Cooldent-árak).
 * Diktálási kulcsszavuk nincs: a státusz- és a parodontális mondatokat a v2.12c 11. pont értelmezője ismeri fel, tételt nem képeznek. */
export function v214Types(): TreatmentType[] {
  return [
    { id: 'statuszfelvetel', name: 'Státuszfelvétel', dur: 30, buffer: 0, price: 12000, color: '#8b4fe0', kw: [], mats: [] },
    { id: 'parostatusz', name: 'Parodontális státusz (Paro-státusz)', dur: 30, buffer: 0, price: 15000, color: '#8b4fe0', kw: [], mats: [] },
  ]
}
/** v2.11: a „korona” után álló „rögzítése / cementezése / felragasztása” a korona rögzítése (cementezés), nem koronaelőkészítés */
export const KORONA_NOT_BEFORE = ['rogzit*', 'cementez*', 'felragaszt*', 'ragaszt*', 'beragaszt*', 'atad*']
/** v2.11 2. pont (a), (d), (e): kezeléstípus nélküli műveletek új kezeléstípusként (kitalált, életszerű Cooldent-árak és -időtartamok) */
export function v211Types(): TreatmentType[] {
  const kesz: PackageLine = { item: 'kesz', qty: 2, per: 'visit' }, nyal: PackageLine = { item: 'nyal', qty: 1, per: 'visit' }
  return [
    { id: 'rtg', toothBound: true, name: 'Intraorális röntgenfelvétel', dur: 15, buffer: 0, price: 6000, color: '#64748b', kw: ['intraoralis rontgen*', 'intraoralis felvetel*', 'periapikalis rontgen*', 'periapikalis felvetel*', 'fogrontgen*', 'rontgen*', 'rtg', 'szarnyas felvetel*', 'bitewing*'], notAfter: ['panorama*'], mats: [] },
    { id: 'opg', name: 'Panorámaröntgen (OPG)', dur: 15, buffer: 0, price: 15000, color: '#64748b', kw: ['panoramarontgen*', 'panorama rontgen*', 'panorama felvetel*', 'panoramafelvetel*', 'opg', 'ortopantomogram*'], mats: [] },
    { id: 'varratszedes', toothBound: true, name: 'Varratszedés', dur: 15, buffer: 0, price: 8000, color: '#9aa5b1', kw: ['varratszed*', 'szalszed*', 'varrat eltavolit*', 'varratot szed*', 'varratokat szed*', 'varratot eltavolit*'], mats: [kesz, { item: 'gez', qty: 1, per: 'visit' }] },
    { id: 'varras', toothBound: true, name: 'Sebvarrás', dur: 20, buffer: 0, price: 12000, color: '#e8344e', kw: ['sebvarr*', 'sebzar*', 'osszevarr*', 'varratot helyez*', 'varratot tett*', 'bevarr*'], mats: [kesz, { item: 'varrat', qty: 1, per: 'tooth' }, { item: 'gez', qty: 1, per: 'tooth' }] },
    { id: 'konzultacio', name: 'Konzultáció', dur: 30, buffer: 0, price: 15000, color: '#13b0a5', kw: ['konzultaci*', 'konzultal*', 'tanacsadas*'], mats: [] },
    { id: 'lenyomat', toothBound: true, name: 'Lenyomatvétel', dur: 30, buffer: 0, price: 15000, color: '#f5b31f', kw: ['lenyomatvetel*', 'lenyomat vetel*', 'lenyomatot vett*', 'lenyomatot vesz*', 'lenyomatot veszek', 'lenyomatot vettem'], mats: [kesz, nyal, { item: 'leny', qty: 2, per: 'visit' }] },
    { id: 'ideigtomes', toothBound: true, name: 'Ideiglenes tömés', dur: 30, buffer: 0, price: 12000, color: '#2a8ccc', kw: ['ideiglenes tom*', 'ideiglenes zar*', 'ideiglenes lezar*', 'ideiglenesen lezar*', 'ideiglenesen tom*'], mats: [kesz, nyal, { item: 'tamp', qty: 2, per: 'tooth' }, { item: 'ideig', qty: 1, per: 'tooth' }] },
    { id: 'vezeteses', name: 'Vezetéses érzéstelenítés', dur: 10, buffer: 0, price: 5000, color: '#8b4fe0', kw: ['vezeteses erzestelenit*', 'vezetesesben*', 'mandibularis erzestelenit*', 'mandibularis blokk*', 'vezetesest'], mats: [{ item: 'amp', qty: 1, per: 'visit' }, { item: 'tu2', qty: 1, per: 'visit' }] },
    { id: 'cementezes', toothBound: true, name: 'Korona rögzítése (cementezés)', dur: 30, buffer: 0, price: 20000, statusAfter: 'korona', consent: 'korona', color: '#f5b31f', kw: ['korona rogzit*', 'koronat rogzit*', 'korona cementez*', 'koronat cementez*', 'korona felragaszt*', 'koronat felragaszt*', 'korona beragaszt*', 'koronat beragaszt*', 'cementez*', 'koronarogzit*'], mats: [kesz, nyal, { item: 'tamp', qty: 2, per: 'tooth' }, { item: 'cement', qty: 1, per: 'tooth' }] },
    { id: 'fluoridalas', name: 'Fluoridálás', dur: 15, buffer: 0, price: 8000, recallMonths: 6, color: '#13b0a5', kw: ['fluorid*', 'fluoridal*', 'fluorlakk*', 'fluorozas*', 'fluoroz*'], mats: [{ item: 'fluorlakk', qty: 1, per: 'visit' }] },
    { id: 'hid', toothBound: true, span: true, variantLabel: 'fémkerámia', name: 'Híd (fémkerámia), tagonként', dur: 90, buffer: 30, price: 110000, statusAfter: 'korona', consent: 'korona', color: '#f5b31f', kw: ['hid', 'hidat', 'hidra', 'hidnak', 'hidpotl*', 'hidpiller*', 'hidelokeszit*'],
      mats: [{ item: 'amp', qty: 1, per: 'visit' }, { item: 'tu', qty: 1, per: 'visit' }, kesz, nyal, { item: 'leny', qty: 2, per: 'visit' }, { item: 'ideig', qty: 1, per: 'tooth' }] },
  ]
}

/** időpont-emlékeztető: a páciensnek alapesetben nem kell válaszolnia, csak ha nem tud jönni („NEM”) – spec v2.1, 9. pont */
/** v2.13 10–11. pont: az időpont-emlékeztető (SMS és e-mail ugyanaz) – cégnév-előtag, csak időpont, kezelés neve nélkül; lemondás telefonon */
export const SMS_TPL = REMIND_TPL
export const MAIL_SUBJ = REMIND_SUBJ
export const MAIL_TPL = 'Kedves {név}!\n\nEzúton emlékeztetjük, hogy {dátum} {idő}-kor {orvos} várja Önt a {klinika} rendelőjében ({cím}).\nKezelés: {kezelés}\n\nNincs teendője, ha jön. Ha nem tud eljönni, kérjük, válaszoljon erre a levélre „Nem tudok jönni” szöveggel (vagy kattintson a levélben a „Nem tudok jönni” gombra), illetve hívja a {telefon} telefonszámot.\n\nÜdvözlettel:\n{klinika}'
export function defaultNotify(): NotifySettings {
  return { sms: true, email: false, timing: '24', smsTpl: SMS_TPL, mailSubj: MAIL_SUBJ, mailTpl: MAIL_TPL }
}

/** kontroll-emlékeztető sablonok (spec v2.1, 8. pont): a kezelés nevét, dátumát és a rendelő telefonszámát a program behelyettesíti */
export function defaultRecallTemplates(): MsgTemplate[] {
  return [
    { id: 'kontroll', name: 'Esedékes felülvizsgálat', text: 'Kedves {név}! {mennyi ideje} ({kezelés dátuma}) {kezelés} kezelésen járt nálunk. Ennek felülvizsgálata ({felülvizsgálat}) miatt javasoljuk, hogy egyeztessen időpontot a {telefon} számon. Üdvözlettel: {klinika}' },
    { id: 'rovid', name: 'Rövid emlékeztető', text: 'Kedves {név}! Esedékes a(z) {felülvizsgálat}, mert legutóbb {kezelés dátuma} napján volt nálunk ({kezelés}). Időpont: {telefon}. {klinika}' },
  ]
}
/** „egyeztessen időpontot” üzenet (kézi indítás, udvarias, kérő hangnem – spec v2.2, 8. pont) */
export const SUGGEST_TPL = 'Kedves {név}! A(z) {forras_kezeles} orvosunk néhány további kezelést javasolt ({javasolt_kezelések}). Szeretnénk segíteni az időpont egyeztetésében, ezért kérjük, szíves kényelmében keresse rendelőnket a {rendelo_telefon} telefonszámon, vagy válaszoljon erre az üzenetre, és munkatársunk felveszi Önnel a kapcsolatot. Köszönjük megértését, jó egészséget kívánunk! {klinika}'
/** tájékoztató a rögzített időpontról és a javasolt kezelésekről (csak rögzített időponttal küldhető – spec v2.2, 8. pont; v2.13 10. pont: csak e-mailben, lemondás telefonon) */
export const INFORM_TPL = 'Kedves {név}! A(z) {forras_kezeles} javasolt kezelések ({javasolt_kezelések}) elvégzésére {kovetkezo_idopont} időpontja van a {klinika} rendelőjében ({orvos}). Ha nem tud jönni, kérjük, jelezze a {rendelo_telefon} telefonszámon. Üdvözlettel: {klinika}'
/** a v2.1-es (felszólító hangnemű) egyeztető sablon, amelyet a migráció udvariasra cserél */
export const OLD_SUGGEST_TPL = 'Kedves {név}! A legutóbbi vizsgálaton javasolt kezelés: {kezelés}{fogak}. Kérjük, egyeztessen időpontot a {telefon} számon. Üdvözlettel: {klinika}'

/** a dokumentumtípusok (2.2.3) */
export const DOC_TYPES: [string, string][] = [
  ['rtg_pa', 'Röntgen – periapikális (fogfelvétel)'],
  ['rtg_bw', 'Röntgen – szárnyas (bitewing) felvétel'],
  ['opg', 'Panorámaröntgen (OPG)'],
  ['cbct', 'CBCT / 3D röntgen (DICOM)'],
  ['scan3d', 'Intraorális 3D szkennelés (STL / PLY)'],
  ['foto_io', 'Intraorális fotó'],
  ['foto_eo', 'Arc- és mosolyfotó (extraorális)'],
  ['lelet', 'Lelet, szakorvosi vélemény'],
  ['labor', 'Laborlelet'],
  ['beutalo', 'Beutaló'],
  ['terv', 'Kezelési terv, árajánlat'],
  ['nyilatkozat', 'Beleegyező nyilatkozat'],
  ['fogtech', 'Fogtechnikai munkalap, megrendelő'],
  ['egyeb', 'Egyéb dokumentum'],
]
export const XRAY_TYPES = ['opg', 'rtg_pa', 'rtg_bw']
export const ATT_ACCEPT = 'image/*,.pdf,.stl,.ply,.obj,.dcm,.dicom,.zip,.doc,.docx,.txt'
export const docTypeName = (k: string) => (DOC_TYPES.find(d => d[0] === k) || [k, k])[1]
export function guessDocType(name: string, sel: string) {
  const ext = (name.split('.').pop() || '').toLowerCase()
  if (['stl', 'ply', 'obj'].includes(ext)) return 'scan3d'
  if (['dcm', 'dicom'].includes(ext)) return 'cbct'
  return sel
}

/** a fogtérkép jelmagyarázata: állapotok színe */
export const STATUS_STYLE: Record<string, { color: string; label: string }> = {
  ep: { color: '#e9eef2', label: 'ép' },
  szuvas: { color: '#f5891f', label: 'szuvas' },
  tomott: { color: '#2a8ccc', label: 'tömött' },
  gyokerkezelt: { color: '#8b4fe0', label: 'gyökérkezelt' },
  korona: { color: '#f5b31f', label: 'korona' },
  hidtag: { color: '#f5b31f', label: 'hídtag' },
  implantatum: { color: '#13b0a5', label: 'implantátum' },
  hianyzik: { color: '#64748b', label: 'hiányzik' },
  gyokermaradvany: { color: '#c08457', label: 'gyökérmaradvány' },
  torott: { color: '#d9534f', label: 'törött / repedt' },
  mozgathato: { color: '#e0a800', label: 'mozgatható' },
  retinalt: { color: '#7c8a99', label: 'retineált' },
}
