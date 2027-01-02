// Demó v2.19b – gyűjtő v2.19 3–10. pont: a diktálás-értelmező életszerű mondatai (szöveg-oldali előkészítés, tiszta függvények).
// A tokenizáló (parser.ts) a normalizált (kisbetűs, ékezet nélküli) szövegen ezeket futtatja a szinonimák előtt; a pipeline (dict/pipeline.ts) a kétértelmű
// „kivettem / leszedtem” igénél ugyanezt a tárgy-felismerést használja. A parserre nem hivatkozik (körkörös import nélkül).
// Szabályalapú – AI-funkciót nem érint; a tervezet + orvosi jóváhagyás szabálya változatlan.
import type { DB } from './types'

/* =====================================================================
 * 4. pont (B-093): „eltávolít / kivesz / levesz / leszed” – a jelentést a tárgy dönti el
 * ===================================================================== */
/** az eltávolítás igéi (ragozott igealak; a főnévi „eltávolítás(a)” a kulcsszavaké: „korona eltávolítása”, „régi gyökértömés eltávolítása”) */
const RM_VERB = /(?<![a-z])(eltavolit(?!as)[a-z]*|eltavolitva|kivett[a-z]*|kivesz[a-z]*|kiveszem|kivettuk|levett[a-z]*|levesz[a-z]*|leved[a-z]*|leszed[a-z]*|kiszed[a-z]*)(?![a-z])/
export type RemovalObject = 'varrat' | 'fogko' | 'gyokertomes' | 'korona' | 'tomes' | 'tooth'
/** a tárgy a mondatrészben (az „azt / ezt” visszautalás az előző mondatrész fogkövére) */
export function removalObject(clause: string, prev = ''): RemovalObject | null {
  const c = ` ${clause} `
  if (/(?<![a-z])(varrat|szal)[a-z]*/.test(c)) return 'varrat'
  if (/fogko/.test(c)) return 'fogko'
  if (/(?<![a-z])(azt|ezt|azokat|ezeket)(?![a-z])/.test(c) && /fogko/.test(prev)) return 'fogko'
  if (/gyokertom|csatornatom/.test(c)) return 'gyokertomes'
  if (/(?<![a-z])koron[a-z]*/.test(c)) return 'korona'
  if (/(?<![a-z])(regi\s+|ideiglenes\s+)?tom(es|est|eset|eseket|ese|eseit|esek)(?![a-z])/.test(c)) return 'tomes'
  // a fog tárgyként (tárgyraggal): „a fogat”, „a nyolcast”, „a 36-ost”, „a gyökeret”; a puszta fogszám („36-os kivettem”) kétes marad (⚠)
  if (/(?<![a-z])(fogat|fogakat|tejfogat|gyokeret|gyokermaradvanyt|radixot|bolcsessegfogat|bolcsessegfogakat)(?![a-z])/.test(c)) return 'tooth'
  if (/(?<![a-z])[a-z]*(egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas)t(?![a-z])/.test(c)) return 'tooth'
  if (/(?<![\d])(?:[1-4][1-8]|[5-8][1-5])[\s-]*(ost|est|ast)(?![a-z])/.test(c)) return 'tooth'
  return null
}
/** a mondatrészek (elválasztóval együtt) */
const pieces = (t: string) => t.split(/([,.;!?:\n]+)/)
/**
 * a normalizált szöveg átírása az eltávolítás tárgya szerint:
 * fogkő → az ige kiesik (a fogkő-eltávolítást a „fogkő” szó adja); varrat → varratszedés; korona → „korona eltávolítása” (KO06, nem koronaelőkészítés,
 * nem „korona” állapot); régi / ideiglenes tömés → „regitomes” jelölő (nem tömés tétel, összefoglaló-megjegyzés); fog / gyökér / bölcsességfog → foghúzás;
 * régi gyökértömés → változatlan (GY06). Tárgy nélkül változatlan.
 */
export function rewriteRemoval(t: string): string {
  if (!RM_VERB.test(t)) return t
  const p = pieces(t)
  for (let i = 0; i < p.length; i += 2) {
    const cl = p[i]!
    const m = RM_VERB.exec(cl); if (!m) continue
    const obj = removalObject(cl, i >= 2 && !/[.!?;\n]/.test(p[i - 1] || '') ? p[i - 2]! : '')
    if (!obj || obj === 'gyokertomes') continue
    const verb = m[1]!
    let c = cl
    const dropVerb = () => { c = c.replace(new RegExp(`(?<![a-z])${verb}(?![a-z])`), ' ') }
    if (obj === 'fogko') dropVerb()
    else if (obj === 'varrat') { if (/varrat[a-z]*\s+(eltavolit|szed)/.test(c)) continue; dropVerb(); c = c.replace(/(?<![a-z])(varrat|szal)[a-z]*/, 'varratszedes') }
    else if (obj === 'korona') { dropVerb(); c = c.replace(/(?<![a-z])koron[a-z]*/, 'korona eltavolitasa') }
    else if (obj === 'tomes') { const ideig = /ideiglenes\s+tom/.test(c); dropVerb(); c = c.replace(/(?<![a-z])(regi\s+|ideiglenes\s+)?tom(es|est|eset|eseket|ese|eseit|esek)(?![a-z])/, ideig ? 'regiideiglenes' : 'regitomes') }
    else if (obj === 'tooth') { if (/^eltavolitva$/.test(verb)) continue; c = c.replace(new RegExp(`(?<![a-z])${verb}(?![a-z])`), 'kihuztam') }
    p[i] = c.replace(/\s{2,}/g, ' ')
  }
  return p.join('')
}
/** a régi / ideiglenes tömés eltávolításának jelölői (a tokenizált szövegben) – összefoglaló-megjegyzés, nem tétel */
export const OLD_FILL_MARK: Record<string, string> = { regitomes: 'régi tömés eltávolítva', regiideiglenes: 'ideiglenes tömés eltávolítva', kiesettideiglenes: 'ideiglenes tömés kiesett', bontottideiglenes: 'ideiglenes tömés megbontva' }

/* =====================================================================
 * 7. pont: a gyökérkezelés lépései és a „kontroll röntgen”
 * ===================================================================== */
/** a lépések kimondott alakja → megjelenített név (sorrendben) */
export const ROOT_STEPS: [RegExp, string][] = [
  [/(?<![a-z])trepanal[a-z]*|(?<![a-z])trepanaci[a-z]*/, 'trepanálás'],
  [/(?<![a-z])csatornafeltar[a-z]*/, 'csatornafeltárás'],
  [/(?<![a-z])csatornatagit[a-z]*/, 'csatornatágítás'],
  [/(?<![a-z])gepi\s+tagit[a-z]*/, 'gépi tágítás'],
  [/(?<![a-z])kalcium[\s-]*hidroxid[a-z]*(\s+betet[a-z]*)?/, 'kalcium-hidroxid betét'],
  [/(?<![a-z])gyogyszeres\s+betet[a-z]*/, 'gyógyszeres betét'],
  // (az alapszótár az „ideiglenes zárás”-t „ideiglenes”-re írja: a mondatrész végén álló „ideiglenes” is)
  [/(?<![a-z])ideiglenes(en)?\s+(le\s+)?((lett|van)\s+)?(le)?zar[a-z]*|(?<![a-z])(le)?zar(tam|tuk|ta|va|t)(\s+le)?\s+ideiglenesen|(?<![a-z])ideiglenes(?=\s*(?:[.,;!?]|$))/, 'ideiglenes zárás'],
  [/(?<![a-z])vegleges\s+gyokertom[a-z]*/, 'végleges gyökértömés'],
  [/(?<![a-z])(?<!vegleges\s)gyokertomes[a-z]*|(?<![a-z])(?<!vegleges\s)gyokertomt[a-z]*/, 'gyökértömés'],
  [/(?<![a-z])csatornatom[a-z]*/, 'csatornatömés'],
]
/** a mondat gyökérkezelési lépései (a kimondás sorrendjében) – a normalizált szövegen */
export function rootStepsOf(n: string): string[] {
  const hits: { at: number; name: string }[] = []
  ROOT_STEPS.forEach(([re, name]) => { const m = new RegExp(re.source, 'g'); let x: RegExpExecArray | null; while ((x = m.exec(n))) { if (!hits.some(h => h.name === name)) hits.push({ at: x.index, name }) } })
  return hits.sort((a, b) => a.at - b.at).map(h => h.name)
}
/* B-175: az „ideiglenes lezárás / zárás”, „ideiglenesen lezártam / lezárva” kimondott alakjai. Gyökérkezelés mellett csak ideiglenes tömőanyag-felhasználás
 * és díj nélküli „ideiglenes zárás” lépés (v2.19 7. pont); gyökérkezelés nélkül, önállóan = ideiglenes tömés (TO03 tétel) */
const TEMP_CLOSE = /(?<![a-z])(?:ideiglenes(?:en)?\s+(?:le\s+)?(?:(?:lett|van)\s+)?(?:le)?zar(?:as[a-z]*|t[a-z]*|va|om|juk|tunk)?(?:\s+le)?|(?:le)?zar(?:tam|tuk|ta|va|t)(?:\s+le)?\s+ideiglenesen)(?![a-z])/g
const ROOT_CTX = /gyoker|csatorn|trepan|kalcium|calxyl|gyogyszeres\s+betet|betet/
/** a meglévő zárás eltávolítása, megbontása, elvesztése – nem ma készült zárás */
const CLOSE_GONE = /eltavolit|kivett|kivesz|kiszed|leszed|levett|felbont|megbont|felnyit|kinyit|megnyit|kifur|kiesett|elveszett|erkezett/
/* B-177: a meglévő ideiglenes zárás / tömés eltávolítása, megbontása, kiesése nem ma készült tömés – jelölő (összefoglaló-megjegyzés), nem tétel.
 * Az ige csak közvetlenül a zárás / tömés mellett számít („a szuvasodást eltávolítottam és ideiglenes zárás” tétel marad). */
const GONE_NOUN = '(?<![a-z])ideiglenes(?:\\s+(?:le)?zaras[a-z]*|\\s+tomes[a-z]*|en\\s+(?:le)?zart)(?![a-z])'
const GONE_GAP = '(?:(?:a|az|mar|is|ki|le|korabbi|regi|\\d\\d(?:[\\s-]*[a-z]+)?|fog[a-z]*)\\s+){0,3}'
const GONE_KIND: [string, string, boolean][] = [
  // [ige, jelölő, csak tárgyraggal („a zárást / tömést”) – a „megnyitás” a fogra is vonatkozhat]
  ['(?:eltavolit|kivett|kivesz|kiszed|leszed|levett|levesz|kifur)[a-z]*', 'regiideiglenes', false],
  ['(?:megbont|felbont)[a-z]*', 'bontottideiglenes', false],
  ['(?:felnyit|kinyit|megnyit)[a-z]*', 'bontottideiglenes', true],
  ['(?:kiesett|kiesik|kiesve|kihullott|leesett|lejott|elveszett|elveszitette)[a-z]*', 'kiesettideiglenes', false],
]
export function rewriteTempGone(t: string): string {
  return t.split(/([,.;!?:\n]+)/).map(c => {
    // pótlás, visszahelyezés: a tömés ma elkészült – a mondatrész változatlan
    if (!/ideiglenes/.test(c) || /(?<![a-z])(potol|potlas|csere|kicserel|vissza|ujra|ujbol)/.test(c)) return c
    for (const [verb, mark, acc] of GONE_KIND) {
      const noun = acc ? `(?=${GONE_NOUN.replace('(?<![a-z])', '')})(?=ideiglenes\\s+[a-z]+t(?![a-z]))${GONE_NOUN}` : GONE_NOUN
      const after = new RegExp(`${noun}(?=\\s+${GONE_GAP}${verb})`), before = new RegExp(`(?<=(?<![a-z])${verb}\\s+${GONE_GAP})${noun}`)
      for (const re of [after, before]) if (re.test(c)) return c.replace(re, mark)
    }
    return c
  }).join('')
}
/** a mondatrész csak az ideiglenes zárás / tömés eltávolítását mondja (a jelölő-sor látszik, nem „nem értett” rész) */
export function goneOnly(n: string): boolean {
  const noun = new RegExp(GONE_NOUN, 'g'), verb = new RegExp(`(?<![a-z])(?:${GONE_KIND.map(k => k[0]).join('|')})(?![a-z])`, 'g')
  return noun.test(n) && verb.test(n) && !n.replace(noun, ' ').replace(verb, ' ').replace(/(?<![a-z])(a|az|mar|is|ki|le|fog[a-z]*|\d\d(?:[\s-]*[a-z]+)?)(?![a-z])|[^a-z0-9]/g, '')
}
/** a mondat csak a zárást mondja (fogszám és új tárgy nélkül) – az előző mondat gyökérkezeléséhez tartozik */
export const closeOnly = (s: string) => s.search(TEMP_CLOSE) >= 0 && !s.replace(TEMP_CLOSE, '').replace(/(?<![a-z])(es|majd|utana|aztan|vegul|(a\s+)?vegen|(a\s+)?fog(at)?)(?![a-z])|[^a-z0-9]/g, '')
/** a mondatok a gyökérkezelési környezet jelölésével */
function rootSentences(t: string): { s: string; root: boolean }[] {
  let prev = false
  return t.split(/(?<=[.!?;\n])/).map(s => { const root = ROOT_CTX.test(s) || (prev && closeOnly(s)); prev = root; return { s, root } })
}
function rewriteTempClose(t: string): string {
  return rootSentences(t).map(({ s, root }) => root
    ? s.replace(TEMP_CLOSE, 'ideiglenes').replace(/(?<![a-z])ideiglenes(en)?\s+(le)?zar[a-z]*/g, 'ideiglenes')
    : s.split(/([,:])/).map(c => (CLOSE_GONE.test(c) ? c : c.replace(TEMP_CLOSE, 'ideiglenes tomes'))).join('')).join('')
}
/** a mondat ma készült, nem tagadott ideiglenes zárása gyökérkezelési környezetben (a normalizált mondaton) */
export function rootTempClose(n: string): boolean {
  return n.split(/[,:]/).some(c => rootStepsOf(c).includes('ideiglenes zárás') && !CLOSE_GONE.test(c) && !/(?<![a-z])(nem|nincs)(?![a-z])/.test(c))
}
export const isRootSentence = (n: string, prevRoot: boolean) => ROOT_CTX.test(n) || (prevRoot && (closeOnly(n) || /^[^a-z0-9]*((a\s+)?vegen\s+|utana\s+|majd\s+)?ideiglenes(\s+zar[a-z]*)?[^a-z0-9]*$/.test(n)))
/** a lépések szavainak átírása az értelmező kulcsszavaira: trepanálás → első ülés (GY01, „csatornafeltárás”); tágítás → gyökérkezelés; „kontroll röntgen” → röntgen */
export function rewriteRootSteps(t: string): string {
  t = rewriteTempClose(rewriteTempGone(t))
  return t
    .replace(/(?<![a-z])(trepanal[a-z]*|trepanaci[a-z]*)(?![a-z])/g, 'csatornafeltaras')
    .replace(/(?<![a-z])(csatornatagit[a-z]*|gepi\s+tagit[a-z]*)(?![a-z])/g, 'gyokerkezeles')
    .replace(/(?<![a-z])(kontroll|ellenorzo)\s+(rontgen[a-z]*|rtg|felvetel[a-z]*)(?![a-z])/g, 'rontgen')
    .replace(/(?<![a-z])(kontrollfelvetel[a-z]*|kontrollrontgen[a-z]*|ellenorzo\s*felvetel[a-z]*)(?![a-z])/g, 'rontgen')
}

/* =====================================================================
 * 8. pont: befejezett alak („kihúzva”, „tömve”, „cementezve”) és jövő idő („majd ki kell húzni”)
 * ===================================================================== */
/** a befejezett alak tokenje (művelet) + állapot-token: kezelésben elvégzett tétel (⚠ megerősítéssel) és fogállapot, státuszfelvételben csak állapot */
export const PERFECT_TOK = /^(kihuzva|tomesve|cementezve)$/
export function rewritePerfect(t: string): string {
  return t
    .replace(/(?<![a-z])(ki\s+lett\s+huzva|kihuzva|extrahalva)(?![a-z])/g, 'kihuzva extrahalt')
    .replace(/(?<![a-z])(be)?tomve(?![a-z])/g, 'tomesve tomott')
    .replace(/(?<![a-z])(fel)?cementezve(?![a-z])/g, 'cementezve koronas')
    // „ki kell húzni”, „majd húzni” – a szétválasztott igekötős főnévi igenév
    .replace(/(?<![a-z])huzni(?![a-z])/g, 'kihuzni')
}

/* =====================================================================
 * 9. pont: ritkább fogszám-alakok és a felismerő szövegtorzításai
 * ===================================================================== */
/** „mind a négy / az összes bölcsességfog / nyolcas” → a négy bölcsességfog */
export function rewriteAllWisdom(t: string): string {
  return t.replace(/(?<![a-z])(mind\s+a\s+(negy|4)|az\s+osszes|mindegyik|mindket\s+oldali\s+(also|felso)?)\s+(nyolcas[a-z]*|bolcsessegfog[a-z]*|bolcsesseg\s+fog[a-z]*)(?![a-z])/g, (m: string, q: string) => (/mindket/.test(q) ? m : 'tizennyolcas huszonnyolcas harmincnyolcas negyvennyolcas'))
}
/** a számnév végén sziszegő torzítás: „hatosz” → „hatos”, „harminchatosz” → „harminchatos” */
export function fixSibilant(t: string): string {
  return t.replace(/(?<![a-z])([a-z]*(?:egyes|kettes|harmas|negyes|otos|hatos|hetes|nyolcas))z(?![a-z])/g, '$1')
}
/** a szétesett szakszó összevonása a szakszó-listával („kom pozit” → „kompozit”): két-három rövid darab, amelyek együtt ismert szakszót adnak,
 * és külön-külön nem ismert szavak; a hangfelismerőt nem hangoljuk, csak a szöveget javítjuk */
export function joinSplitTerms(t: string, isTerm: (w: string) => boolean, isKnown: (w: string) => boolean): { text: string; hits: { from: string; to: string }[] } {
  const hits: { from: string; to: string }[] = []
  const p = t.match(/[a-z0-9]+|[^a-z0-9]+/g) || []
  for (let i = 0; i < p.length; i++) {
    if (!/^[a-z]{2,8}$/.test(p[i]!)) continue
    for (const k of [2, 1]) {
      const ws = [p[i]!]; let ok = true
      for (let j = 1; j <= k; j++) { const sep = p[i + 2 * j - 1], w = p[i + 2 * j]; if (!sep || !/^ +$/.test(sep) || !w || !/^[a-z]{2,8}$/.test(w)) { ok = false; break } ws.push(w) }
      if (!ok) continue
      const joined = ws.join('')
      if (joined.length < 6 || !isTerm(joined) || ws.every(w => isKnown(w))) continue
      hits.push({ from: ws.join(' '), to: joined })
      p.splice(i, 2 * k + 1, joined)
      break
    }
  }
  return { text: p.join(''), hits }
}

/* =====================================================================
 * 3. pont (B-092): tagadás – a tagadó kifejezések (a token-szintű maszkolást a parser végzi)
 * ===================================================================== */
/** a tagadott (nem történt) művelet / anyag jelölője a tokenizált szövegben */
export const NEG_TOK = 'qneg'
/** a tagadás hatókörét lezáró szavak („…, csak ideiglenes tömést kapott”, „…, hanem …”) */
export const NEG_STOP = new Set(['csak', 'de', 'hanem', 'viszont', 'helyette', 'inkabb', 'utana', 'aztan', 'majd'])

/** az összefoglaló megjegyzés-sora a tagadott tételből / anyagból („Érzéstelenítés nem történt.”, „36: tömés nem történt.”) */
export function negNoteText(label: string, tooth?: number | null): string {
  const l = label.charAt(0).toUpperCase() + label.slice(1)
  return tooth ? `${tooth}: ${label} nem történt.` : `${l} nem történt.`
}
/** a tagadott anyag megjelenített neve: az érzéstelenítőnél a művelet („érzéstelenítés”) */
export const negItemLabel = (group: string, name: string) => (/zestelenit/.test(group.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()) ? 'érzéstelenítés' : name.split(/[,(]/)[0]!.trim().toLowerCase())
/** a tagadott anyaggal együtt kieső csomag-anyagok: érzéstelenítésnél az érzéstelenítők és az injekciós tűk (az endodonciás öblítőtű kivételével) */
export function negItemsExpand(ids: string[], items: { id: string; group: string }[]): string[] {
  const out = new Set(ids)
  const anest = ids.some(id => /zestelenit/.test((items.find(i => i.id === id)?.group || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()))
  if (anest) items.forEach(i => { const g = i.group.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase(); if (/zestelenit/.test(g) || (/injekcios tu/.test(g) && i.id !== 'tu4')) out.add(i.id) })
  return [...out]
}

/* =====================================================================
 * adat-összefésülés (korábbi demóhasználók): a kalcium-hidroxid a gyógyszeres betét (GY04) csomagjába
 * (az új anyagot az ensureV211 pótolja; a saját csomag-módosítás megmarad, ha már van benne)
 * ===================================================================== */
export function ensureV219b(db: DB): DB {
  const gy04 = db.types.find(t => t.code === 'GY04')
  if (gy04 && db.items.some(i => i.id === 'caoh') && !gy04.mats.some(m => m.item === 'caoh')) gy04.mats.push({ item: 'caoh', qty: 1, per: 'tooth' })
  return db
}

/* =====================================================================
 * 3. pont 9., 4. pont 3., 7. pont 2.: az összefoglaló kiegészítő sorai (szabályalapú, nem AI)
 * ===================================================================== */
const ORDER = ['Panasz', 'Lelet / státusz', 'Diagnózis', 'Elvégzett kezelés', 'Tanács a páciensnek', 'Terv / következő teendő', 'Megjegyzés', 'Tájékoztatás']
const plainName = (name: string) => name.split(',')[0]!.replace(/\s*\([^)]*\)/g, '').trim().toLowerCase()
/** a tagadott műveletek és anyagok megjegyzés-sorai („36: esztétikus tömés nem történt.”, „Érzéstelenítés nem történt.”); a mégis elvégzett nem */
export function negNotes(neg: { pairs: { tooth: number | null; typeId: string }[]; items: string[] }, types: { id: string; name: string }[], items: { id: string; name: string; group: string }[], done: { tooth: number | null; typeId: string }[] = []): string[] {
  const out: string[] = []
  neg.pairs.filter(p => !done.some(d => d.typeId === p.typeId && (d.tooth === p.tooth || p.tooth === null))).forEach(p => {
    const t = types.find(x => x.id === p.typeId); if (!t) return
    const l = negNoteText(plainName(t.name), p.tooth); if (!out.includes(l)) out.push(l)
  })
  neg.items.forEach(id => { const it = items.find(i => i.id === id); if (!it) return; const l = negNoteText(negItemLabel(it.group, it.name)); if (!out.includes(l)) out.push(l) })
  return out
}
/** kiegészítő sorok beillesztése a szakasz helyére (a szakaszok szokásos rendjében) */
export function insertLines<T extends { section: string; text: string }>(L: T[], extra: T[]): T[] {
  const out = [...L]
  extra.forEach(e => {
    if (out.some(l => l.section === e.section && l.text === e.text)) return
    const k = ORDER.indexOf(e.section)
    let at = out.length
    for (let i = out.length - 1; i >= 0; i--) { if (ORDER.indexOf(out[i]!.section) <= k) { at = i + 1; break } if (i === 0) at = 0 }
    out.splice(at, 0, e)
  })
  return out
}
