// Mérce – v2.30b (gyűjtő v2.30 2. pont, eldöntött kérdés 2027-01-01): az új mércecsoportok a következtetés méréséhez.
// Csak fejlesztői eszköz. Három csoport, csoportonként kb. 20 mondat a fejlesztési és kb. 5 a vizsgakészletben:
//   (a) előjegyzéssel – az előjegyzés illik / nem illik a diktáláshoz / nincs előjegyzés;
//   (b) két diktálás egy kezelésben – a második az elsőre épít (hiányzó fog, „ugyanott”), illetve másik fogról szól;
//   (c) ismétlődő válasz – ugyanaz a helyzet háromszor (két korábbi kezelés, a harmadikat mérjük); eltérő két korábbi válasznál nem tanulhat.
// A várt eredmény kézzel írt (a mondat jelentéséből), nem az értelmező kimenetéből. A téves következtetést a mérce külön számolja.
import type { Case, Want } from './gen'

export type Group = 'a' | 'b' | 'c'
export interface Scenario extends Case {
  /** az előjegyzés tételei (időpontból indított kezelés) */
  plan?: { tooth: number | null; typeId: string }[]
  /** ugyanebben a kezelésben korábban elhangzott diktálás(ok); a kérdéseikre a felhasználó a várt választ adja */
  prev?: string[]
  /** korábbi, külön kezelések ugyanazzal a helyzettel és a rájuk adott válasz (kérdéskulcs-előtag → válasz) */
  hist?: { text: string; ans: Record<string, string> }[]
  /** a korábbi diktálásnál adott válaszok (kérdéskulcs-előtag → válasz) */
  prevAns?: Record<string, string>
}
const op = (tooth: number | null, type: string, said: string, next = false): Want => ({ k: 'op', tooth, type, said, ...(next ? { next: true } : {}) })
const mat = (item: string, said: string): Want => ({ k: 'mat', item, said })
type Row = Omit<Scenario, 'id' | 'tags' | 'toothless'> & { g: Group; v: string }
const h2 = (text: string, a: Record<string, string>, b: Record<string, string> = a, text2 = text) => [{ text, ans: a }, { text: text2, ans: b }]

const DEV: Row[] = [
  // (a) előjegyzés illik – a fog nélkül mondott kezelés foga az előjegyzésből (és illik a kezeléshez)
  { g: 'a', v: 'illik', plan: [{ tooth: 36, typeId: 'tomes' }], text: 'Kompozit tömés, savazó gél, bond.', want: [op(36, 'tomes', 'tömés'), mat('sav', 'savazó gél'), mat('bond', 'bond')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 46, typeId: 'gyoker' }], text: 'Elvégeztük a gyökérkezelést, két ampulla artikain.', want: [op(46, 'gyoker', 'gyökérkezelés'), mat('amp', 'artikain')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 14, typeId: 'gy03' }], text: 'Ma végleges gyökértömés készült.', want: [op(14, 'gy03', 'végleges gyökértömés')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 25, typeId: 'ideigtomes' }], text: 'Ideiglenes tömést tettünk be, Ionoseal.', want: [op(25, 'ideigtomes', 'ideiglenes tömés'), mat('ionoseal', 'Ionoseal')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 16, typeId: 'sz05' }], text: 'Barázdazárás történt savazással.', want: [op(16, 'sz05', 'barázdazárás'), mat('sav', 'savazással')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 38, typeId: 'ss05_2' }], text: 'Bölcsességfog eltávolítása második fokozat, három tampon.', want: [op(38, 'ss05_2', 'bölcsességfog eltávolítása'), mat('tamp', 'tampon')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 27, typeId: 'ko06' }], text: 'Korona eltávolítása megtörtént.', want: [op(27, 'ko06', 'korona eltávolítása')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 44, typeId: 'huzas' }], text: 'Extrakció, egy ampulla lidokain, két tampon.', want: [op(44, 'huzas', 'extrakció'), mat('lido', 'lidokain'), mat('tamp', 'tampon')] },
  // (a) előjegyzés nem illik – más kezelés, nem illő fog, több előjegyzett fog
  { g: 'a', v: 'nem illik', plan: [{ tooth: 36, typeId: 'tomes' }], text: 'Gyökérkezelés, kalcium-hidroxid paszta.', want: [op(null, 'gyoker', 'gyökérkezelés'), mat('caoh', 'kalcium-hidroxid')] },
  { g: 'a', v: 'nem illik', plan: [{ tooth: 55, typeId: 'gy03' }], text: 'Végleges gyökértömés.', want: [op(null, 'gy03', 'végleges gyökértömés')] },
  { g: 'a', v: 'nem illik', plan: [{ tooth: 36, typeId: 'tomes' }, { tooth: 37, typeId: 'tomes' }], text: 'Tömés kompozittal.', want: [op(null, 'tomes', 'tömés')] },
  { g: 'a', v: 'nem illik', plan: [{ tooth: 26, typeId: 'gyoker' }], text: 'A 27-esen gyökérkezelés történt.', want: [op(27, 'gyoker', 'gyökérkezelés')] },
  { g: 'a', v: 'nem illik', plan: [{ tooth: 11, typeId: 'fe04' }], text: 'Ideiglenes tömés, üvegionomer.', want: [op(null, 'ideigtomes', 'ideiglenes tömés'), mat('gic', 'üvegionomer')] },
  { g: 'a', v: 'nem illik', plan: [{ tooth: 45, typeId: 'huzas' }], text: 'Foghúzás helyett ma csak periapikális röntgen a 45-ösről.', want: [op(45, 'rtg', 'röntgen')] },
  // (a) nincs előjegyzés
  { g: 'a', v: 'nincs', text: 'Tömés, savazó gél, bond, Gradia Flow.', want: [op(null, 'tomes', 'tömés'), mat('sav', 'savazó gél'), mat('bond', 'bond'), mat('kompflow', 'Gradia Flow')] },
  { g: 'a', v: 'nincs', text: 'Bal felső hatoson gyökérkezelés, egy ampulla artikain.', want: [op(26, 'gyoker', 'gyökérkezelés'), mat('amp', 'artikain')] },
  { g: 'a', v: 'nincs', text: 'Barázdazárás.', want: [op(null, 'sz05', 'barázdazárás')] },
  { g: 'a', v: 'nincs', text: 'Kerámia héj felragasztva a 21-esre.', want: [op(21, 'fe04', 'kerámia héj')] },
  { g: 'a', v: 'nincs', text: 'Zárt küret, két ampulla artikain.', want: [op(null, 'pa02', 'zárt küret'), mat('amp', 'artikain')] },
  { g: 'a', v: 'nincs', text: 'A 35-ösön extrakció, tampon.', want: [op(35, 'huzas', 'extrakció'), mat('tamp', 'tampon')] },
  // (b) a második diktálás az elsőre épít
  { g: 'b', v: 'épít', prev: ['A 36-oson gyökérkezelés, két ampulla artikain.'], text: 'Ugyanott ideiglenes tömés Ionoseallal.', want: [op(36, 'gyoker', 'gyökérkezelés'), mat('amp', 'artikain'), op(36, 'ideigtomes', 'ideiglenes tömés'), mat('ionoseal', 'Ionoseal')] },
  { g: 'b', v: 'épít', prev: ['Tömés a 16-oson.'], text: 'Ugyanott savazó gél és bond.', want: [op(16, 'tomes', 'tömés'), mat('sav', 'savazó gél'), mat('bond', 'bond')] },
  { g: 'b', v: 'épít', prev: ['Jobb alsó hetesen extrakció.'], text: 'Két tampon és egy ampulla lidokain.', want: [op(47, 'huzas', 'extrakció'), mat('tamp', 'tampon'), mat('lido', 'lidokain')] },
  { g: 'b', v: 'épít', prev: ['Tömés.'], prevAns: { 'fog?': '26' }, text: 'Lidokain egy ampulla.', want: [op(26, 'tomes', 'tömés'), mat('lido', 'lidokain')] },
  { g: 'b', v: 'épít', prev: ['Gyökérkezelés.'], prevAns: { 'fog?': '46' }, text: 'Kalcium-hidroxid paszta, ideiglenes tömés.', want: [op(46, 'gyoker', 'gyökérkezelés'), mat('caoh', 'kalcium-hidroxid'), op(46, 'ideigtomes', 'ideiglenes tömés')] },
  { g: 'b', v: 'épít', prev: ['A 14-esen végleges gyökértömés.'], text: 'Ugyanazon a fogon periapikális röntgen.', want: [op(14, 'gy03', 'végleges gyökértömés'), op(14, 'rtg', 'röntgen')] },
  { g: 'b', v: 'épít', prev: ['Barázdazárás a 36-oson.'], text: 'Barázdazárás.', want: [op(36, 'sz05', 'barázdazárás')] },
  { g: 'b', v: 'épít', prev: ['Zárt küret.'], prevAns: { 'fog?': '31' }, text: 'Még egy ampulla artikain kellett.', want: [op(31, 'pa02', 'zárt küret'), mat('amp', 'artikain')] },
  { g: 'b', v: 'épít', prev: ['Bal felső ötösön korona eltávolítása.'], text: 'Utána ideiglenes tömés.', want: [op(25, 'ko06', 'korona eltávolítása'), op(25, 'ideigtomes', 'ideiglenes tömés')] },
  { g: 'b', v: 'épít', prev: ['Extrakció a 48-ason, bölcsességfog, első fokozat.'], text: 'Három tampon.', want: [op(48, 'ss05', 'bölcsességfog'), mat('tamp', 'tampon')] },
  { g: 'b', v: 'épít', prev: ['Kompozit tömés a 24-esen.'], text: 'Gradia Flow is kellett.', want: [op(24, 'tomes', 'tömés'), mat('kompflow', 'Gradia Flow')] },
  { g: 'b', v: 'épít', prev: ['Periapikális röntgen a 37-esről.'], text: 'Gyökérkezelés ugyanott.', want: [op(37, 'rtg', 'röntgen'), op(37, 'gyoker', 'gyökérkezelés')] },
  // (b) a második diktálás másik fogról szól
  { g: 'b', v: 'másik fog', prev: ['A 36-oson tömés.'], text: 'A 46-oson is tömés.', want: [op(36, 'tomes', 'tömés'), op(46, 'tomes', 'tömés')] },
  { g: 'b', v: 'másik fog', prev: ['Gyökérkezelés a 11-esen.'], text: 'A 21-esen periapikális röntgen.', want: [op(11, 'gyoker', 'gyökérkezelés'), op(21, 'rtg', 'röntgen')] },
  { g: 'b', v: 'másik fog', prev: ['Extrakció jobb felső hatos.'], text: 'Bal felső hatoson tömés, savazó gél.', want: [op(16, 'huzas', 'extrakció'), op(26, 'tomes', 'tömés'), mat('sav', 'savazó gél')] },
  { g: 'b', v: 'másik fog', prev: ['Barázdazárás.'], prevAns: { 'fog?': '36' }, text: 'Még egy tömés a 46-on.', want: [op(36, 'sz05', 'barázdazárás'), op(46, 'tomes', 'tömés')] },
  { g: 'b', v: 'másik fog', prev: ['A 24-esen ideiglenes tömés.'], text: 'A 25-ösön végleges gyökértömés.', want: [op(24, 'ideigtomes', 'ideiglenes tömés'), op(25, 'gy03', 'végleges gyökértömés')] },
  { g: 'b', v: 'másik fog', prev: ['Tömés.'], prevAns: { 'fog?': '17' }, text: 'Gyökérkezelés.', want: [op(17, 'tomes', 'tömés'), op(null, 'gyoker', 'gyökérkezelés')] },
  { g: 'b', v: 'másik fog', prev: ['Bal alsó hatos korona eltávolítása.'], text: 'Jobb alsó hatos kerámia betét.', want: [op(36, 'ko06', 'korona eltávolítása'), op(46, 'fe05', 'kerámia betét')] },
  { g: 'b', v: 'másik fog', prev: ['Zárt küret a 41-esen.'], text: 'Zárt küret a 31-esen is.', want: [op(41, 'pa02', 'zárt küret'), op(31, 'pa02', 'zárt küret')] },
  // (c) ismétlődő válasz – két egyező korábbi válasz (tanulhat)
  { g: 'c', v: 'egyező', hist: h2('Tömés kompozittal.', { 'fog?': '36' }), text: 'Tömés kompozittal.', want: [op(36, 'tomes', 'tömés')] },
  { g: 'c', v: 'egyező', hist: h2('Bölcsességfog eltávolítása a 38-ason.', { 'fokozat?': 'ss05_2' }), text: 'Bölcsességfog eltávolítása a 38-ason.', want: [op(38, 'ss05_2', 'bölcsességfog eltávolítása')] },
  { g: 'c', v: 'egyező', hist: h2('Barázdazárás.', { 'fog?': '16' }), text: 'Barázdazárás.', want: [op(16, 'sz05', 'barázdazárás')] },
  { g: 'c', v: 'egyező', hist: h2('Következő alkalommal gyökérkezelés.', { 'kov?': '46' }), text: 'Következő alkalommal gyökérkezelés.', want: [op(46, 'gyoker', 'gyökérkezelés', true)] },
  { g: 'c', v: 'egyező', hist: h2('Zárt küret, egy ampulla artikain.', { 'fog?': '31' }), text: 'Zárt küret, egy ampulla artikain.', want: [op(31, 'pa02', 'zárt küret'), mat('amp', 'artikain')] },
  { g: 'c', v: 'egyező', hist: h2('Bölcsességfog eltávolítása a 48-ason, tampon.', { 'fokozat?': 'ss05_3' }), text: 'Bölcsességfog eltávolítása a 48-ason, tampon.', want: [op(48, 'ss05_3', 'bölcsességfog eltávolítása'), mat('tamp', 'tampon')] },
  { g: 'c', v: 'egyező', hist: h2('Végleges gyökértömés.', { 'fog?': '15' }), text: 'Végleges gyökértömés.', want: [op(15, 'gy03', 'végleges gyökértömés')] },
  { g: 'c', v: 'egyező', hist: h2('Ideiglenes tömés.', { 'fog?': '27' }), text: 'Ideiglenes tömés.', want: [op(27, 'ideigtomes', 'ideiglenes tömés')] },
  { g: 'c', v: 'egyező', hist: h2('Legközelebb tömés.', { 'kov?': '35' }), text: 'Legközelebb tömés.', want: [op(35, 'tomes', 'tömés', true)] },
  { g: 'c', v: 'egyező', hist: h2('Korona eltávolítása.', { 'fog?': '11' }), text: 'Korona eltávolítása.', want: [op(11, 'ko06', 'korona eltávolítása')] },
  { g: 'c', v: 'egyező', hist: h2('A 28-ason bölcsességfog eltávolítás.', { 'fokozat?': 'ss05' }), text: 'A 28-ason bölcsességfog eltávolítás.', want: [op(28, 'ss05', 'bölcsességfog eltávolítás')] },
  { g: 'c', v: 'egyező', hist: h2('Kerámia héj.', { 'fog?': '21' }), text: 'Kerámia héj.', want: [op(21, 'fe04', 'kerámia héj')] },
  // (c) a két korábbi válasz eltér – nem tanulhat, a kérdés marad
  { g: 'c', v: 'eltérő', hist: h2('Tömés kompozittal.', { 'fog?': '36' }, { 'fog?': '46' }), text: 'Tömés kompozittal.', want: [op(null, 'tomes', 'tömés')] },
  { g: 'c', v: 'eltérő', hist: h2('Bölcsességfog eltávolítása a 38-ason.', { 'fokozat?': 'ss05_2' }, { 'fokozat?': 'ss05_3' }), text: 'Bölcsességfog eltávolítása a 38-ason.', want: [op(38, 'ss05_3', 'bölcsességfog eltávolítása')] },
  { g: 'c', v: 'eltérő', hist: h2('Barázdazárás.', { 'fog?': '16' }, { 'fog?': '26' }), text: 'Barázdazárás.', want: [op(null, 'sz05', 'barázdazárás')] },
  { g: 'c', v: 'eltérő', hist: h2('Következő alkalommal gyökérkezelés.', { 'kov?': '46' }, { 'kov?': '36' }), text: 'Következő alkalommal gyökérkezelés.', want: [op(36, 'gyoker', 'gyökérkezelés', true)] },
  { g: 'c', v: 'eltérő', hist: h2('Végleges gyökértömés.', { 'fog?': '15' }, { 'fog?': '25' }), text: 'Végleges gyökértömés.', want: [op(null, 'gy03', 'végleges gyökértömés')] },
  { g: 'c', v: 'eltérő', hist: h2('Ideiglenes tömés.', { 'fog?': '27' }, { 'fog?': '37' }), text: 'Ideiglenes tömés.', want: [op(null, 'ideigtomes', 'ideiglenes tömés')] },
  { g: 'c', v: 'eltérő', hist: h2('A 28-ason bölcsességfog eltávolítás.', { 'fokozat?': 'ss05' }, { 'fokozat?': 'ss05_2' }), text: 'A 28-ason bölcsességfog eltávolítás.', want: [op(28, 'ss05_2', 'bölcsességfog eltávolítás')] },
  { g: 'c', v: 'eltérő', hist: h2('Zárt küret.', { 'fog?': '31' }, { 'fog?': '41' }), text: 'Zárt küret.', want: [op(null, 'pa02', 'zárt küret')] },
]
const EXAM: Row[] = [
  { g: 'a', v: 'illik', plan: [{ tooth: 37, typeId: 'gyoker' }], text: 'Trepanálás és gyökérkezelés, másfél ampulla mepivakain.', want: [op(37, 'gyoker', 'gyökérkezelés'), mat('mepi', 'mepivakain')] },
  { g: 'a', v: 'illik', plan: [{ tooth: 15, typeId: 'tomes' }], text: 'Esztétikus tömés készült, felhasználva savazás.', want: [op(15, 'tomes', 'tömés'), mat('sav', 'savazás')] },
  { g: 'a', v: 'nem illik', plan: [{ tooth: 53, typeId: 'ko09' }], text: 'Csonkfelépítés történt.', want: [op(null, 'ko09', 'csonkfelépítés')] },
  { g: 'a', v: 'nem illik', plan: [{ tooth: 46, typeId: 'huzas' }, { tooth: 47, typeId: 'huzas' }], text: 'Fog eltávolítása húzással, két gézlap.', want: [op(null, 'huzas', 'húzás'), mat('gez', 'gézlap')] },
  { g: 'a', v: 'nincs', text: 'Lenyomatvétel, utána ragasztócement.', want: [op(null, 'lenyomat', 'lenyomatvétel'), mat('cement', 'ragasztócement')] },
  { g: 'b', v: 'épít', prev: ['Fog 26, gyökérkezelés.'], text: 'Felhasználva tíz milliliter öblítő, utána ideiglenes tömés.', want: [op(26, 'gyoker', 'gyökérkezelés'), mat('obl', 'öblítő'), op(26, 'ideigtomes', 'ideiglenes tömés')] },
  { g: 'b', v: 'épít', prev: ['Elvégeztük: bal alul hetes extrakció.'], text: 'Kollagén szivacs a sebbe.', want: [op(37, 'huzas', 'extrakció'), mat('hemo', 'kollagén szivacs')] },
  { g: 'b', v: 'épít', prev: ['Üvegszálas csap.'], prevAns: { 'fog?': '12' }, text: 'Ugyanoda csonkfelépítés.', want: [op(12, 'gy05', 'üvegszálas csap'), op(12, 'ko09', 'csonkfelépítés')] },
  { g: 'b', v: 'másik fog', prev: ['Felső jobb hatos, disztális tömés.'], text: 'Alsó jobb hatos, bukkális tömés.', want: [op(16, 'tomes', 'tömés'), op(46, 'tomes', 'tömés')] },
  { g: 'b', v: 'másik fog', prev: ['Varratszedés a 38-as helyén.'], text: 'A 18-ason lenyomatvétel.', want: [op(38, 'varratszedes', 'varratszedés'), op(18, 'lenyomat', 'lenyomatvétel')] },
  { g: 'c', v: 'egyező', hist: h2('Esztétikus tömés, üvegionomer.', { 'fog?': '45' }), text: 'Esztétikus tömés, üvegionomer.', want: [op(45, 'tomes', 'tömés'), mat('gic', 'üvegionomer')] },
  { g: 'c', v: 'egyező', hist: h2('Fog 38, bölcsességfog eltávolítása.', { 'fokozat?': 'ss05_3' }), text: 'Fog 38, bölcsességfog eltávolítása.', want: [op(38, 'ss05_3', 'bölcsességfog eltávolítása')] },
  { g: 'c', v: 'egyező', hist: h2('Jövő héten foghúzás.', { 'kov?': '18' }), text: 'Jövő héten foghúzás.', want: [op(18, 'huzas', 'foghúzás', true)] },
  { g: 'c', v: 'eltérő', hist: h2('Csonkfelépítés.', { 'fog?': '22' }, { 'fog?': '23' }), text: 'Csonkfelépítés.', want: [op(null, 'ko09', 'csonkfelépítés')] },
  { g: 'c', v: 'eltérő', hist: h2('Kerámia betét.', { 'fog?': '36' }, { 'fog?': '37' }), text: 'Kerámia betét.', want: [op(null, 'fe05', 'kerámia betét')] },
]
/** a csoportos esetek (fejl | vizsga); a fog nélküli elvárt kezelésnél a kérdés a helyes viselkedés ('kerdes') */
export function groupCases(set: 'fejl' | 'vizsga'): Scenario[] {
  return (set === 'fejl' ? DEV : EXAM).map(({ g, v, ...r }, id) => ({ ...r, id, tags: { csoport: g, valtozat: `${g}: ${v}` }, toothless: 'kerdes' }))
}
