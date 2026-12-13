// Rendelői adminisztráció (spec v2.0, 2.4–2.9): kontroll-meghívók (recall), közérthető páciens-tájékoztató,
// beleegyező nyilatkozat sablonjai, EESZT-jelentés (szemléltetés), számla előkészítése, sterilizálás.
import { addDays, addMonths, dayDiff, fmtDate, fmtLong, today } from './dates'
import type { DB, Patient, TreatmentRecord } from './types'
import { doctorName, typeById } from './logic'
import { isPrimary, quadrant } from './teeth'
import { laySurfaces } from './v210'
import { toSecondPerson } from './v214'
import { withAiFooter } from './v213c'

/* ---------- közérthető fogmegnevezés ---------- */
/** v2.10 3. pont 6.: a fog közérthető neve – „bal alsó első nagyőrlőfog (36)”, tejfognál „bal alsó második tejőrlőfog (75)” */
const NAME = ['', 'középső metszőfog', 'oldalsó metszőfog', 'szemfog', 'első kisőrlőfog', 'második kisőrlőfog', 'első nagyőrlőfog', 'második nagyőrlőfog', 'bölcsességfog']
const NAME_PRIMARY = ['', 'középső tejmetszőfog', 'oldalsó tejmetszőfog', 'tejszemfog', 'első tejőrlőfog', 'második tejőrlőfog']
const SIDE: Record<number, string> = { 1: 'jobb felső', 2: 'bal felső', 3: 'bal alsó', 4: 'jobb alsó', 5: 'jobb felső', 6: 'bal felső', 7: 'bal alsó', 8: 'jobb alsó' }
export const layTooth = (n: number) => `${SIDE[quadrant(n)] || ''} ${(isPrimary(n) ? NAME_PRIMARY : NAME)[n % 10] || 'fog'} (${n})`.trim()
export const layTeeth = (teeth: number[]) => teeth.length ? teeth.map(layTooth).join(', ') : ''

/* ---------- kontroll-meghívó (recall) ---------- */
export interface RecallRow {
  patient: Patient
  typeId: string
  typeName: string
  /** a legutóbbi ilyen kezelés dátuma */
  last: string
  /** a felülvizsgálat esedékessége */
  due: string
  days: number
  state: 'overdue' | 'due' | 'soon'
  invitedAt: string | null
  invitedVia: string[]
  booked: string | null
  /** nincs sem e-mail-cím, sem telefonszám */
  noContact: boolean
  snoozed: { until: string | null; reason: string } | null
}
/** „fél éve”, „7 hónapja”, „2 éve” – a legutóbbi kezelés óta eltelt idő köznyelven */
export function agoText(from: string, to = today()) {
  const d = dayDiff(from, to), m = Math.round(d / 30.4)
  if (d < 45) return `${Math.max(1, d)} napja`
  if (m === 6) return 'fél éve'
  if (m < 12) return `${m} hónapja`
  const y = Math.floor(m / 12), r = m % 12
  return r === 0 ? (y === 1 ? 'egy éve' : `${y} éve`) : r === 6 ? `${y} és fél éve` : `${y} éve és ${r} hónapja`
}
/**
 * Minden páciensre és minden kontrollos kezeléstípusra (recallMonths): a legutóbbi ilyen kezelés + intervallum = esedékesség.
 * Ha a páciensnek van jövőbeli időpontja ugyanerre a típusra, az „foglalva”. A „nem szükséges / később” jelölt sorok rejthetők.
 */
export function recallRows(db: DB, aheadDays = 45): RecallRow[] {
  const t0 = today(), out: RecallRow[] = []
  db.types.filter(t => (t.recallMonths || 0) > 0).forEach(t => {
    db.patients.forEach(p => {
      const last = db.records.filter(r => r.patientId === p.id && r.typeIds.includes(t.id)).map(r => r.date).sort().pop()
      if (!last) return
      const due = addMonths(last, t.recallMonths!)
      const days = dayDiff(t0, due)
      if (days > aheadDays) return
      const sn = (db.recallSnoozes || []).filter(z => z.patientId === p.id && z.typeId === t.id && z.last === last).sort((a, b) => b.date.localeCompare(a.date))[0]
      const snoozed = sn && (sn.until === null || sn.until > t0) ? { until: sn.until, reason: sn.reason } : null
      const fut = db.appointments.filter(a => a.patientId === p.id && a.date >= t0 && a.typeIds.includes(t.id) && a.status !== 'noshow').map(a => a.date).sort()[0] || null
      const inv = db.recallInvites.filter(i => i.patientId === p.id && i.typeId === t.id && i.date >= last).sort((a, b) => a.date.localeCompare(b.date)).pop()
      out.push({ patient: p, typeId: t.id, typeName: t.name, last, due, days, state: days < -14 ? 'overdue' : days <= 0 ? 'due' : 'soon', invitedAt: inv?.date || null, invitedVia: inv?.channels || [], booked: fut, noContact: !p.email && !p.phone, snoozed })
    })
  })
  return out.sort((a, b) => a.due.localeCompare(b.due))
}
export const nextRecall = (db: DB, pid: string) => {
  const list: { typeName: string; due: string }[] = []
  db.types.filter(t => (t.recallMonths || 0) > 0).forEach(t => {
    const last = db.records.filter(r => r.patientId === pid && r.typeIds.includes(t.id)).map(r => r.date).sort().pop()
    if (last) list.push({ typeName: t.name, due: addMonths(last, t.recallMonths!) })
  })
  return list.sort((a, b) => a.due.localeCompare(b.due))[0] || null
}
export const RECALL_SMS = 'Kedves {név}! {mennyi ideje} ({kezelés dátuma}) {kezelés} kezelésen járt nálunk. Ennek felülvizsgálata ({felülvizsgálat}) miatt javasoljuk, hogy egyeztessen időpontot a {telefon} számon. Üdvözlettel: {klinika}'
/** a kontroll-üzenet sablonból: {név}, {mennyi ideje}, {kezelés dátuma}, {kezelés}, {felülvizsgálat}, {telefon}, {klinika} */
export function recallText(db: DB, r: Pick<RecallRow, 'patient' | 'typeName' | 'last' | 'due'>, tplId?: string) {
  const tpl = (db.settings.recallTemplates || []).find(x => x.id === tplId)?.text || db.settings.recallTemplates?.[0]?.text || RECALL_SMS
  const map: Record<string, string> = { 'név': r.patient.name, 'mennyi ideje': agoText(r.last).replace(/^./, c => c.toUpperCase()), 'kezelés dátuma': fmtDate(r.last), 'kezelés': r.typeName.toLowerCase(), 'felülvizsgálat': fmtDate(r.due), 'telefon': db.settings.phone, 'klinika': db.settings.clinic }
  return tpl.replace(/\{([^}]+)\}/g, (m, k) => (map[k] !== undefined ? map[k]! : m))
}

/* ---------- közérthető páciens-tájékoztató ---------- */
export const LAY: Record<string, { name: string; what: string; care: string[] }> = {
  kontroll: { name: 'Állapotfelmérés', what: 'átvizsgáltuk a fogakat és az ínyt.', care: ['Napi kétszeri fogmosás és esti fogselyem- vagy fogköztisztító-kefe-használat javasolt.'] },
  tomes: { name: 'Fogszínű tömés', what: 'a szuvas részt eltávolítottuk, és fogszínű (kompozit) tömést készítettünk.', care: ['Az érzéstelenítés 2–3 óra alatt múlik el; addig ne egyen, és vigyázzon, hogy ne harapja meg az arcát vagy a nyelvét.', 'A tömés azonnal terhelhető. Ha harapáskor magasnak érzi, jelezze, és igazítunk rajta.'] },
  fogko: { name: 'Fogkő-eltávolítás', what: 'eltávolítottuk a fogkövet, és políroztuk a fogfelszíneket.', care: ['Az íny 1–2 napig érzékeny lehet, enyhe vérzés előfordulhat – ez normális.'] },
  huzas: { name: 'Foghúzás', what: 'a fogat eltávolítottuk.', care: ['A sebre tett gézt 30 percig tartsa harapva.', 'Aznap ne öblögessen erősen, ne dohányozzon, ne igyon forró italt, és ne sportoljon.', 'Ha a vérzés nem áll el, vagy erős fájdalom, duzzanat jelentkezik, hívja a rendelőt.'] },
  korona: { name: 'Előkészítés koronához', what: 'a fogat előkészítettük a koronához, lenyomatot vettünk, és ideiglenes koronát kapott.', care: ['Az ideiglenes koronával ne rágjon ragacsos, kemény ételt.', 'Ha az ideiglenes korona leesik, tegye el, és hívja a rendelőt.'] },
  gyoker: { name: 'Gyökérkezelés', what: 'kitisztítottuk és lezártuk a fog gyökércsatornáit.', care: ['Néhány napig enyhe nyomásérzékenység normális; szükség esetén szokásos fájdalomcsillapító szedhető.', 'A végleges ellátásig ne harapjon erősen a fogra.'] },
  implant: { name: 'Implantátum beültetése', what: 'implantátumot (műgyökeret) ültettünk be.', care: ['Az első napokban hidegen borogassa az arcát, és langyos, puha ételt egyen.', 'Ne dohányozzon, és ne öblögessen erősen.', 'A varratszedés kb. 7–10 nap múlva lesz.'] },
}

/** v2.10 3. pont 6.: a szabad közlések laikus mondatai – a tanács az otthoni teendők közé, a lefolyás / megjegyzés külön sorba */
export interface LayExtra {
  advice?: string[]; notes?: string[]
  /** B-056: a lezárással most lefoglalandó időpont(ok) – a „Következő időpontja” a meglévőkkel együtt, egy forrásból számolva */
  book?: { date: string; time: string }[]
  /** B-058: volt-e érzéstelenítés (diktálva, tételként vagy anyagként); ha nincs megadva, a tételekből és az anyagokból számolva */
  anesthesia?: boolean
}
/** B-058: az érzéstelenítésről szóló otthoni tanács – csak érzéstelenítés mellett kerül a tájékoztatóba */
export const ANESTH_CARE_RE = /^Az érzéstelenítés/
/** B-058: érzéstelenítés tétel (pl. vezetéses érzéstelenítés) vagy érzéstelenítő ampulla (artikain, lidokain, mepivakain) a kezelésben */
export function hasAnesthesia(db: DB, typeIds: string[], matIds: string[]): boolean {
  if (typeIds.some(id => /rzéstelenítés/i.test(typeById(db, id)?.name || ''))) return true
  return matIds.some(id => { const it = db.items.find(i => i.id === id); return !!it && ((it.group === 'Érzéstelenítők' && it.unit === 'ampulla') || /artikain|lidokain|mepivakain/i.test(it.name)) })
}
/** B-083: a tétel fogszíne a páciens-változatban („A tömés színe: A2.”) */
const SHADE_OF: Record<string, string> = { tomes: 'A tömés színe', korona: 'A korona színe', hid: 'A híd színe' }
export function layShade(typeId: string, items?: { typeId: string; tooth: number | null; shade?: string; state?: string }[]): string {
  const sh = [...new Set((items || []).filter(i => i.typeId === typeId && i.shade && i.state !== 'postponed').map(i => i.shade!))]
  return sh.length ? ` ${SHADE_OF[typeId] || 'Fogszín'}: ${sh.join(', ')}.` : ''
}
export function patientInfoDraft(db: DB, rec: Pick<TreatmentRecord, 'patientId' | 'doctorId' | 'date' | 'typeIds' | 'teeth'> & { surfaces?: TreatmentRecord['surfaces']; materials?: { item: string }[]; items?: { typeId: string; tooth: number | null; shade?: string; state?: string }[] }, extra: LayExtra = {}) {
  const p = db.patients.find(x => x.id === rec.patientId)
  const anesth = extra.anesthesia ?? hasAnesthesia(db, rec.typeIds, (rec.materials || []).map(m => m.item))
  const lines: string[] = [`Kedves ${p?.name || 'Páciensünk'}!`, '', `Összefoglaló a ${fmtLong(rec.date)} kezeléséről:`]
  const care: string[] = []
  rec.typeIds.forEach(id => {
    const l = LAY[id], t = typeById(db, id)
    const teeth = layTeeth(rec.teeth)
    // v2.10: a tömés felszínei közérthetően („tömés a fog rágófelszínén és két oldalán”)
    const sf = id === 'tomes' && rec.surfaces ? [...new Set(Object.values(rec.surfaces).flatMap(v => [...(v || [])]))] : []
    const where = sf.length ? laySurfaces(sf as string[]) : ''
    if (l) { lines.push(`• ${l.name}${teeth && id !== 'fogko' && id !== 'kontroll' ? ' – ' + teeth : ''}${where ? ' (' + where + ')' : ''}: ${l.what}${layShade(id, rec.items)}`); l.care.forEach(c => { if (!care.includes(c) && (anesth || !ANESTH_CARE_RE.test(c))) care.push(c) }) }
    else if (t) lines.push(`• ${t.name}${teeth ? ' – ' + teeth : ''}.${layShade(id, rec.items)}`)
  })
  ;(extra.advice || []).forEach(a => { const c = toSecondPerson(a.trim()); if (c && !care.includes(c)) care.push(c) })
  if (care.length) { lines.push('', 'Otthoni teendők:'); care.forEach(c => lines.push('• ' + c)) }
  if (extra.notes?.length) lines.push('', `Megjegyzés a kezelésről: ${toSecondPerson(extra.notes.join(' '))}`)
  // v2.13 10. pont C: a laikus kezelési összefoglaló e-mailje időpontról nem tartalmaz információt (a következő időpontról az emlékeztető szól)
  lines.push('', `Ha kérdése van, hívjon minket: ${db.settings.phone}.`, '', 'Üdvözlettel:', doctorName(db, rec.doctorId), db.settings.clinic)
  // v2.13 2. pont: a betegnek szóló laikus összefoglaló alján a jelölés
  return withAiFooter(lines.join('\n'))
}

/* ---------- beleegyező nyilatkozat ---------- */
export const CONSENT_TPL: Record<string, { title: string; body: string }> = {
  altalanos: { title: 'Beleegyező nyilatkozat fogászati kezeléshez', body: 'A tervezett kezelés: {kezelés} ({fogak}).\n\nA kezelőorvos szóban tájékoztatott a kezelés menetéről, várható előnyeiről, lehetséges kockázatairól (pl. érzékenység, fájdalom, gyulladás, az érzéstelenítés mellékhatásai) és az alternatív kezelési lehetőségekről, valamint arról, mi történhet, ha a kezelést nem végezzük el.\n\nKérdéseimet feltehettem, azokra érthető választ kaptam. Az egészségi állapotomra vonatkozó adatokat a legjobb tudásom szerint adtam meg.' },
  tomes: { title: 'Beleegyező nyilatkozat – tömés', body: 'A tervezett kezelés: {kezelés} ({fogak}).\n\nTudomásul veszem, hogy a szuvas fogrész eltávolítása után a fog átmenetileg érzékeny lehet hidegre, melegre és rágásra. Mély szuvasodásnál előfordulhat, hogy a fogbél begyullad, és később gyökérkezelés válik szükségessé. A tömés színe kis mértékben eltérhet a fog színétől.\n\nA kezelőorvos tájékoztatott az alternatívákról (pl. betét, korona) és arról, mi történhet, ha a kezelést nem végezzük el. Kérdéseimre érthető választ kaptam.' },
  gyoker: { title: 'Beleegyező nyilatkozat – gyökérkezelés', body: 'A tervezett kezelés: {kezelés} ({fogak}).\n\nTudomásul veszem, hogy a gyökérkezelés több alkalmat igényelhet, a kezelés után napokig nyomásérzékenység léphet fel, és ritkán műszertörés, a gyökér átfúródása vagy a gyulladás fennmaradása előfordulhat, amely ismételt kezelést, gyökércsúcs-rezekciót vagy a fog eltávolítását teheti szükségessé. A gyökérkezelt fog törékenyebb, ezért korona javasolt.\n\nA kezelőorvos tájékoztatott az alternatívákról (pl. foghúzás) és arról, mi történhet, ha a kezelést nem végezzük el. Kérdéseimre érthető választ kaptam.' },
  huzas: { title: 'Beleegyező nyilatkozat – foghúzás', body: 'A tervezett kezelés: {kezelés} ({fogak}).\n\nTudomásul veszem, hogy a beavatkozás után fájdalom, duzzanat, vérzés, ritkán száraz alveolus (fájdalmas sebgyógyulás), szomszédos fog sérülése, alsó bölcsességfognál átmeneti vagy tartós zsibbadás, felső fogaknál az arcüreg megnyílása fordulhat elő.\n\nA kezelőorvos tájékoztatott a teendőkről és a fog pótlásának lehetőségeiről. Kérdéseimre érthető választ kaptam.' },
  korona: { title: 'Beleegyező nyilatkozat – korona', body: 'A tervezett kezelés: {kezelés} ({fogak}).\n\nTudomásul veszem, hogy a fog csiszolása visszafordíthatatlan, a csiszolt fog érzékeny lehet, és ritkán a fogbél gyulladása miatt gyökérkezelés válhat szükségessé. Az ideiglenes korona leeshet.\n\nA kezelőorvos tájékoztatott az alternatívákról és a várható költségekről. Kérdéseimre érthető választ kaptam.' },
  implant: { title: 'Beleegyező nyilatkozat – implantátum beültetése', body: 'A tervezett kezelés: {kezelés} ({fogak}).\n\nTudomásul veszem, hogy a beavatkozás sebészi műtét, utána duzzanat, fájdalom, bevérzés jelentkezhet. Ritkán az implantátum nem csontosodik be, és el kell távolítani; alsó állcsontban az ideg sérülése miatt zsibbadás, felső állcsontban az arcüreg érintettsége előfordulhat. A dohányzás és egyes betegségek rontják a gyógyulás esélyét.\n\nA beültetett implantátum gyártási száma (LOT) a kartonomba kerül. A kezelőorvos tájékoztatott az alternatívákról (pl. híd, kivehető fogpótlás) és a várható költségekről. Kérdéseimre érthető választ kaptam.' },
}
export function consentFor(db: DB, typeIds: string[], teeth: number[]) {
  const key = typeIds.map(id => typeById(db, id)?.consent).find(Boolean) || 'altalanos'
  const tpl = CONSENT_TPL[key] || CONSENT_TPL.altalanos!
  const names = typeIds.map(id => typeById(db, id)?.name).filter(Boolean).join(', ') || 'fogászati kezelés'
  const body = tpl.body.replace('{kezelés}', names).replace('{fogak}', teeth.length ? layTeeth(teeth) : 'a teljes fogazat')
  return { key, title: tpl.title, text: body + '\n\nA fentiek ismeretében a kezeléshez hozzájárulok.' }
}

/* ---------- EESZT (szemléltetés) ---------- */
export function eesztPayload(db: DB, r: TreatmentRecord) {
  const p = db.patients.find(x => x.id === r.patientId)
  return [
    ['Ellátás típusa', 'Járóbeteg-ellátás – fogászat'],
    ['Ellátás ideje', `${fmtDate(r.date)} ${r.time}`],
    ['Egészségügyi szolgáltató', `${db.company.name} – ${db.sites[0]?.name || ''}`],
    ['Ellátó orvos', `${doctorName(db, r.doctorId)} (pecsétszám: a végleges rendszerben)`],
    ['Páciens', `${p?.name || ''}, TAJ: ${p?.taj || '–'}`],
    ['Beavatkozások', r.typeIds.map(id => typeById(db, id)?.name).filter(Boolean).join(', ') || '–'],
    ['Érintett fogak', r.teeth.join(', ') || '–'],
    ['Dokumentum', 'Ambuláns lap (kezelési leírás)'],
  ] as [string, string][]
}
export const eesztRef = () => 'EESZT-DEMO-' + String(Math.floor(10000000 + Math.random() * 89999999))

/* ---------- számla előkészítése (szemléltetés) ---------- */
export const PAY_METHODS: Record<string, string> = { cash: 'Készpénz', card: 'Bankkártya', transfer: 'Átutalás', fund: 'Egészségpénztári kártya' }
export const FUNDS = ['OTP Egészségpénztár', 'Prémium Egészségpénztár', 'Vasutas Egészségpénztár', 'Patika Egészségpénztár', 'Generali Egészségpénztár', 'Egyéb egészségpénztár']
export function nextInvoiceNo(db: DB, date = today()) {
  const y = date.slice(0, 4)
  const n = db.invoices.filter(i => i.no.includes(`-${y}-`)).length + 1
  return `DEMO-${y}-${String(n).padStart(4, '0')}`
}

/* ---------- sterilizálás ---------- */
export const STER_DEVICES = ['Autokláv 1 (B osztályú)', 'Autokláv 2 (B osztályú)']
export const STER_PROGRAMS = ['134 °C · 5,5 perc (csomagolt)', '121 °C · 20 perc (kímélő)', 'Bowie–Dick-teszt', 'Vákuumteszt']
export const batchNo = (db: DB, date: string) => {
  const n = db.sterCycles.filter(c => c.date === date).length + 1
  return `S-${date.slice(2, 4)}${date.slice(5, 7)}${date.slice(8, 10)}-${n}`
}
/** a ciklus után 30 napig használható a csomag (a végleges rendszerben beállítható) */
export const STER_VALID_DAYS = 30
export const usableBatches = (db: DB) => {
  const t0 = today(), from = addDays(t0, -STER_VALID_DAYS)
  return db.sterCycles.filter(c => c.ok && c.date >= from && c.date <= t0 && !/teszt/i.test(c.program)).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time))
}
export const bowieDickToday = (db: DB) => db.sterCycles.some(c => c.date === today() && c.bowieDick !== null)
