// Demó v2.24 – B-128–B-132: javítócsomag a diktálás-értelmezőben. Tiszta, szabályalapú függvények (új AI-funkció nincs).
// A bemenet a normalizált (kisbetűs, ékezet nélküli) szöveg.

/* =====================================================================
 * B-128: rövid (3 betűs) kulcsszó-tő ismert szó – a „kerámia héj” nem olvad „kerámia”-vá
 * ===================================================================== */
const SHORT_SUF = '(?:a|at|ak|akat|t|ra|on|nak|jal|hoz|as|ja|jat|bol)?'
/** a szó egy háromjegyű kulcsszó-tő („hej*”) pontos vagy ragozott alakja */
export const shortStem = (w: string, parts: string[]) => w.length <= 7 && parts.some(p => /^[a-z]{3}\*$/.test(p) && w.startsWith(p.slice(0, 3)) && new RegExp(`^${SHORT_SUF}$`).test(w.slice(3)))

/* =====================================================================
 * B-129: a „nem felszívódó” az anyag jelzője, nem tagadás
 * ===================================================================== */
const NON_ABSORB = /^(?:felszivodo|rezorbealodo|reszorbealodo|rezorbeal?hato)(?:t|k|ak|val|bol|ra|an|s)?$/
export const isMatAdj = (t: string | undefined) => !!t && NON_ABSORB.test(t)

/* =====================================================================
 * B-130: „öltöttem” = varrtam; B-132: a „híd rögzítése” a kész híd beragasztása
 * ===================================================================== */
/** az „oltott”, „oltunk” alak oltás is lehet – csak egyértelmű alak, illetve „össze-” igekötővel bármelyik */
const STITCH = /(?<![a-z])(?:(?:be|ossze)?(?:oltottem|oltve|oltottek)|ossze(?:oltott[a-z]*|oltjuk|oltunk|oltom|oltes[a-z]*)|oltottuk\s+(?:ossze|be)|oltottunk)(?![a-z])/g
/** a híd rögzítésének jelölő-tokenje: a tétel (korona / híd cementezése) csak a kimondott fogakra kerül */
export const BRIDGE_FIX_TOK = 'kesztagq'
const B_MAT = '(?:(?:vegleges|kesz|elkeszult|uj|cirkon[a-z]*|fem[\\s-]*keramia|preselt|keramia|oxid|e[\\s.-]?max)[\\s-]+)*'
const B_HID = 'hid(?:at|ja|jat|nak|potlas[a-z]*)?'
const B_FIX = '(?:(?:be|fel|meg)?(?:rogzit|cementez|ragaszt)|atad)[a-z]*'
const B_AFTER = new RegExp(`(?<![a-z])(?<!ideiglenes\\s)${B_MAT}${B_HID}\\s+(?:az?\\s+)?(?:(?:vegleges|ideiglenes)(?:en)?\\s+)?${B_FIX}(?!\\s+(?:elott|utan))(?![a-z])`, 'g')
const B_BEFORE = new RegExp(`(?<![a-z])${B_FIX}\\s+(?:(?:az?|meg)\\s+)?${B_MAT}${B_HID}(?![a-z])`, 'g')
export function rewriteV224(s: string): string {
  if (/olt/.test(s)) s = s.replace(STITCH, 'varrtam')
  // az ideiglenes hidat a v2.23 (B-121) kezeli
  if (/(?<![a-z])hid/.test(s) && !/ideiglenes\s+(?:[a-z]+\s+)?hid/.test(s)) s = s.replace(B_AFTER, `korona rogzites ${BRIDGE_FIX_TOK}`).replace(B_BEFORE, `korona rogzites ${BRIDGE_FIX_TOK}`)
  return s
}

/* =====================================================================
 * B-131: ismeretlen anyag szövegkörnyezet nélkül, felsorolásban is
 * ===================================================================== */
/** a fogászatban használt, anyagként önmagában is egyértelmű nevek (szavanként, rag nélkül) → a javasolt név */
const MAT_NAMES: [string, string][] = [
  ['sticky bone', 'Sticky bone'], ['a prf', 'A-PRF'], ['i prf', 'i-PRF'], ['l prf', 'L-PRF'], ['prf', 'PRF'], ['prgf', 'PRGF'], ['prp', 'PRP'],
  ['bio oss', 'Bio-Oss'], ['bio gide', 'Bio-Gide'], ['cerabone', 'Cerabone'], ['emdogain', 'Emdogain'], ['jason membran', 'Jason membrán'], ['gelaspon', 'Gelaspon'], ['spongostan', 'Spongostan'],
  ['surgicel', 'Surgicel'], ['tachosil', 'TachoSil'], ['alvogyl', 'Alvogyl'], ['biodentine', 'Biodentine'], ['ledermix', 'Ledermix'],
  ['kollagen kup', 'Kollagén kúp'], ['kollagen szivacs', 'Kollagén szivacs'], ['fibrin ragaszto', 'Fibrinragasztó'], ['fibrinragaszto', 'Fibrinragasztó'], ['hialuronsav', 'Hialuronsav'],
]
const NAME_SUF = /^(?:|t|ot|et|at|val|vel|nal|nel|bol|be|ba|ra|re|[b-df-hj-np-tv-z](?:al|el))$/
/** a W[i]-nél kezdődő ismert anyagnév: a név és az utolsó szó indexe */
export function matNameAt(W: string[], i: number): { name: string; heard: string; to: number } | null {
  // a kötőjeles alak („sticky bone-t”, „a-prf-et”, „bio-oss”) szavakra bontva
  const parts: { w: string; at: number }[] = []
  for (let k = i; k < Math.min(W.length, i + 3); k++) W[k]!.split('-').forEach(w => parts.push({ w, at: k }))
  for (const [k, name] of MAT_NAMES) {
    const ks = k.split(' ')
    if (parts.length < ks.length || !ks.every((x, n) => (n < ks.length - 1 ? parts[n]!.w === x : parts[n]!.w.startsWith(x) && NAME_SUF.test(parts[n]!.w.slice(x.length))))) continue
    // az „a PRF” névelő is lehet: csak kötőjellel „A-PRF”
    if (ks.length > 1 && ks[0]!.length === 1 && parts[1]!.at !== parts[0]!.at) continue
    return { name, heard: k, to: parts[ks.length - 1]!.at }
  }
  return null
}
/** idegen írásképű, márkanévszerű szó (w, q, a „gy / ly / ny / ty”-n kívüli y) – a köznapi jövevényszavak nélkül */
export const foreignWord = (w: string) => w.length >= 4 && /[wq]|(?<![glnt])y/.test(w) && !/^(?:hobby|wifi|weekend|whisky|party|baby|show|jockey|sorry|okay|very|yes|szoftver|software|hardver|word|whatsapp|web|www|twitter|city|story|play|lady|royal|fairy|derby|brandy|sherry|penalty|jersey|hockey|volley|essay|hollywood|windows|wellness|sandwich|szendvics)/.test(w)
