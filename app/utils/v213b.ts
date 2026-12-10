// Demó v2.13 (2/2) – gyűjtő v2.13 10. és 11. pont (demó-rész): SMS- és e-mail-értesítés újragondolva.
// Tiszta, tesztelhető függvények:
// – munkanap-számítás (hétvége és magyar munkaszüneti napok kimaradnak, az áthelyezett szombati munkanap munkanap; a rendelő zárvatartása nem számít);
// – időpont-emlékeztető ütemezése: 3 munkanappal a kezelés előtt 10:00-kor, automatikusan, időpontonként egyszer; rövidebb idővel foglalt időpontnál nincs;
// – az emlékeztető szövege: cégnév-előtag, dátum, idő, orvos, lemondás telefonon – a kezelés neve, diagnózis, ár nélkül;
// – SMS-szegmensszámolás (ékezetes / Unicode: 70 karakter, több szegmensnél 67 / szegmens; cél 1, legfeljebb 2);
// – a páciens két értesítési kapcsolója (SMS-értesítést kér, e-mail-értesítést kér) naplóval;
// – a „kiküldve” jelölés (demó: az alkalmazás megnyitásakor; valódi SMS / e-mail nem megy ki).
import { addDays, dow, fromYmd, MON_S, pad, uid, ymd, DAYS } from './dates'
import type { Appointment, DB, Patient } from './types'

/* ---------- munkanapok (2026–2027) ---------- */
/**
 * Munkaszüneti napok (Mt. 102. § (1); a december 24. a 2026. november 3-i törvénymódosítás óta munkaszüneti nap).
 * Húsvét: 2026. ápr. 5., 2027. márc. 28.; pünkösd: 2026. máj. 24., 2027. máj. 16. – a vasárnapok amúgy is pihenőnapok.
 */
export const HU_HOLIDAYS: Record<number, string[]> = {
  2026: ['2026-01-01', '2026-03-15', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-25', '2026-08-20', '2026-10-23', '2026-11-01', '2026-12-24', '2026-12-25', '2026-12-26'],
  2027: ['2027-01-01', '2027-03-15', '2027-03-26', '2027-03-29', '2027-05-01', '2027-05-17', '2027-08-20', '2027-10-23', '2027-11-01', '2027-12-24', '2027-12-25', '2027-12-26'],
}
/**
 * Áthelyezett munkanapok miatti pihenőnapok és ledolgozós szombatok (10/2025. (IV. 30.) NGM rendelet, a 2026. november 14-től hatályos módosítással:
 * a december 12-i szombat már nem munkanap, mert a december 24. munkaszüneti nap lett). 2027-re 2026. december 10-én még nincs munkarend-rendelet –
 * ha megjelenik, ide kell felvenni.
 */
export const HU_REST_DAYS: string[] = ['2026-01-02', '2026-08-21']
export const HU_WORK_SATURDAYS: string[] = ['2026-01-10', '2026-08-08']
const HOL = new Set(Object.values(HU_HOLIDAYS).flat())
const REST = new Set(HU_REST_DAYS)
const WSAT = new Set(HU_WORK_SATURDAYS)
/** munkanap-e (ÉÉÉÉ-HH-NN): hétköznap, nem munkaszüneti nap, nem áthelyezett pihenőnap; vagy áthelyezett szombati munkanap */
export function isWorkday(d: string): boolean {
  if (WSAT.has(d)) return true
  const w = dow(d)
  if (w >= 6) return false
  return !HOL.has(d) && !REST.has(d)
}
/** a dátum előtti n-edik munkanap (a dátum maga nem számít) */
export function workdaysBefore(d: string, n: number): string {
  let cur = d, k = 0
  for (let guard = 0; guard < 400 && k < n; guard++) { cur = addDays(cur, -1); if (isWorkday(cur)) k++ }
  return cur
}

/* ---------- emlékeztető-ütemezés ---------- */
export const REMIND_WORKDAYS = 3
export const REMIND_HOUR = 10
/** az időpont kulcsa (dátum + kezdés) – az áthelyezés után új emlékeztető jár */
export const apptKey = (a: Pick<Appointment, 'date' | 'start'>) => `${a.date} ${a.start}`
/** a kiküldés ideje: 3 munkanappal a kezelés napja előtt, 10:00 (helyi idő) */
export function reminderSendAt(date: string): Date {
  const d = fromYmd(workdaysBefore(date, REMIND_WORKDAYS)); d.setHours(REMIND_HOUR, 0, 0, 0); return d
}
/** a foglalás (vagy az utolsó áthelyezés) ideje; régi adatnál a létrehozás napja 0:00-kor */
export function bookedTime(a: Pick<Appointment, 'created'> & { bookedAt?: string }): Date {
  if (a.bookedAt) return new Date(a.bookedAt)
  return a.created ? fromYmd(String(a.created).slice(0, 10)) : new Date(0)
}
/** jár-e emlékeztető: a foglalás (áthelyezés) a kiküldés ideje előtt történt (különben 3 munkanapnál rövidebb idővel foglalták) */
export function reminderDue(a: Pick<Appointment, 'date' | 'created'> & { bookedAt?: string }): { at: Date; ok: boolean } {
  const at = reminderSendAt(a.date)
  return { at, ok: bookedTime(a).getTime() < at.getTime() }
}
/** az emlékeztető csatornái a páciens kapcsolói és elérhetősége szerint */
export function reminderChannels(p?: Pick<Patient, 'phone' | 'email' | 'remind'> | null): string[] {
  if (!p) return []
  return [p.remind?.sms && p.phone?.trim() && 'SMS', p.remind?.email && p.email?.trim() && 'e-mail'].filter(Boolean) as string[]
}
export interface SentReminder { for: string; at: string; markedAt: string; channels: string[]; demo: true }
export type ReminderStatus = 'none' | 'late' | 'scheduled' | 'due' | 'sent' | 'past'
export interface ReminderState { ch: string[]; at: Date | null; status: ReminderStatus; label: string; cls: string; sent?: SentReminder }
const fmtAt = (d: Date) => `${MON_S[d.getMonth()]} ${d.getDate()}. ${pad(d.getHours())}:${pad(d.getMinutes())}`
/** az időpont emlékeztetőjének állapota (az időponton és a kartonon: „ütemezve + dátum + csatorna → kiküldve”) */
export function reminderState(db: Pick<DB, 'patients'>, a: Appointment, now = new Date()): ReminderState {
  const sent = (a.reminders || []).find(r => r.for === apptKey(a))
  if (sent) return { ch: sent.channels, at: new Date(sent.at), status: 'sent', label: `Kiküldve (demó): ${fmtAt(new Date(sent.markedAt))}`, cls: 'b-blue', sent }
  const p = db.patients.find(x => x.id === a.patientId)
  const ch = reminderChannels(p)
  if (!ch.length) return { ch, at: null, status: 'none', label: 'Nem kér értesítést', cls: 'b-gray' }
  const { at, ok } = reminderDue(a)
  if (!ok) return { ch, at, status: 'late', label: 'Nincs emlékeztető (3 munkanapon belül foglalva)', cls: 'b-gray' }
  if (a.date < ymd(now)) return { ch, at, status: 'past', label: 'Lejárt időpont', cls: 'b-gray' }
  if (at.getTime() <= now.getTime()) return { ch, at, status: 'due', label: 'Esedékes – a következő megnyitáskor kiküldöttnek jelölődik', cls: 'b-yellow' }
  return { ch, at, status: 'scheduled', label: `Ütemezve: ${fmtAt(at)}`, cls: 'b-gray' }
}
/** egy soros leírás: „Emlékeztető: SMS + e-mail, ütemezve: dec. 9. 10:00” */
export function reminderLine(r: ReminderState): string {
  if (r.status === 'none') return 'Emlékeztető: nem kér értesítést'
  if (r.status === 'late') return 'Emlékeztető: nem megy (3 munkanapnál rövidebb idővel foglalva)'
  if (r.status === 'sent') return `Emlékeztető: ${r.ch.join(' + ')}, kiküldve (demó)`
  return `Emlékeztető: ${r.ch.join(' + ')}, ütemezve: ${r.at ? fmtAt(r.at) : '–'}`
}
/**
 * Demó: az esedékes emlékeztetők „kiküldve” állapotba kerülnek (az alkalmazás megnyitásakor). Valódi SMS / e-mail nem megy ki.
 * Csak a mai vagy jövőbeli, még el nem végzett időpontokra; időpontonként (dátum + kezdés) egyszer. Visszaadja a jelölt időpontok számát.
 */
export function markDueReminders(db: DB, now = new Date(), isDone: (a: Appointment) => boolean = a => db.records.some(r => r.appointmentId === a.id)): number {
  let n = 0
  const t = ymd(now)
  db.appointments.forEach(a0 => {
    const a = a0
    if (a.date < t || a.status === 'noshow' || isDone(a)) return
    const st = reminderState(db, a, now)
    if (st.status !== 'due' || !st.at) return
    const markedAt = now.toISOString()
    a.reminders = [...(a.reminders || []), { for: apptKey(a), at: st.at.toISOString(), markedAt, channels: st.ch, demo: true }]
    a.sentAt = markedAt
    a.log = [...(a.log || []), { at: markedAt, by: 'rendszer', note: `emlékeztető kiküldve (demó jelölés): ${st.ch.join(' + ')}` }]
    n++
  })
  return n
}

/* ---------- az emlékeztető szövege (SMS és e-mail ugyanaz) ---------- */
/** 11. pont: cégnév-előtag; 10. pont B: csak időpont – a kezelés neve, diagnózis, ár, orvosi megállapítás nélkül; lemondás telefonon */
// A dátum év nélkül („dec. 12.”): így a spec mintája 2 szegmensbe fér (évvel 136 karakter = 3 szegmens); a {dátum} mező évvel is használható.
export const REMIND_TPL = '{cégnév}: Időpontja {dátum rövid} ({nap}) {idő}, {orvos}. Ha nem tud jönni, kérjük, jelezze a {telefon} telefonszámon.'
export const REMIND_SUBJ = 'Időpont-emlékeztető – {dátum} {idő}'
/** a sablonban nem használható mezők (egészségügyi adat) – a kitöltés üresen hagyja, a Beállítások jelzi */
export const REMIND_FORBIDDEN = ['kezelés', 'diagnózis', 'ár']
/** „2026. dec. 12.” */
export const remindDate = (s: string) => { const d = fromYmd(s); return `${d.getFullYear()}. ${MON_S[d.getMonth()]} ${d.getDate()}.` }
export function fillRemind(db: Pick<DB, 'company' | 'settings' | 'doctors'>, tpl: string, a: Pick<Appointment, 'date' | 'start' | 'doctorId'>): string {
  const map: Record<string, string> = {
    'cégnév': db.company?.name || db.settings.clinic, 'klinika': db.company?.name || db.settings.clinic,
    'dátum': remindDate(a.date), 'dátum rövid': remindDate(a.date).replace(/^\d{4}\. /, ''), 'nap': DAYS[dow(a.date) - 1] || '', 'idő': a.start.replace(/^0(\d)/, '$1'),
    'orvos': db.doctors.find(d => d.id === a.doctorId)?.name || '', 'telefon': db.settings.phone || db.company?.phone || '', 'cím': db.settings.address || '',
  }
  REMIND_FORBIDDEN.forEach(k => { map[k] = '' })
  return String(tpl || REMIND_TPL).replace(/\{([^}]+)\}/g, (m, k: string) => (map[k] !== undefined ? map[k]! : m)).replace(/\s+([,.])/g, '$1').replace(/\s{2,}/g, ' ').trim()
}
/** a sablon tartalmaz-e tiltott (egészségügyi) mezőt */
export const remindTplIssues = (tpl: string) => REMIND_FORBIDDEN.filter(k => String(tpl || '').includes(`{${k}}`))

/* ---------- SMS-szegmensek (11. pont) ---------- */
export const SMS_SEG1 = 70
export const SMS_SEGN = 67
export const SMS_MAX_SEG = 2
export interface SmsCount { chars: number; segments: number; level: 'ok' | 'two' | 'over' }
/** ékezetes (Unicode) SMS: 1 szegmens legfeljebb 70 karakter; több szegmensnél szegmensenként 67. Cél 1, legfeljebb 2 szegmens. */
export function smsSegments(text: string): SmsCount {
  const chars = String(text || '').length
  const segments = chars === 0 ? 0 : chars <= SMS_SEG1 ? 1 : Math.ceil(chars / SMS_SEGN)
  return { chars, segments, level: segments <= 1 ? 'ok' : segments <= SMS_MAX_SEG ? 'two' : 'over' }
}
export function smsCountText(c: SmsCount): string {
  const warn = c.level === 'over' ? ' – több mint ' + SMS_MAX_SEG + ' szegmens, rövidítsd' : ''
  return c.chars + ' karakter · ' + c.segments + ' szegmens' + warn
}

/* ---------- a páciens két kapcsolója (10. pont A) ---------- */
export type NotifyField = 'sms' | 'email'
export interface NotifyLogEntry { at: string; by: string; field: NotifyField; from: boolean; to: boolean }
/** a kapcsoló használható-e (van-e elérhetőség); ha nem, a tipp szövege */
export function notifyBlocked(p: Pick<Patient, 'phone' | 'email'>, f: NotifyField): string {
  if (f === 'sms' && !p.phone?.trim()) return 'Nincs telefonszám megadva – add meg a bekapcsoláshoz'
  if (f === 'email' && !p.email?.trim()) return 'Nincs e-mail-cím megadva – add meg a bekapcsoláshoz'
  return ''
}
/** új páciens alapértéke: SMS be (ha van telefonszám), e-mail ki (az összefoglaló egészségügyi adat – csak kifejezett kérésre) */
export const defaultNotifyChoice = (p: { phone?: string }) => ({ sms: !!p.phone?.trim(), email: false })
/**
 * A kapcsoló átállítása naplóval (ki, mikor, régi → új). Elérhetőség nélkül nem kapcsolható be.
 * Kikapcsoláskor az adott csatornán ütemezett, még ki nem ment emlékeztetők törlődnek (a demóban az ütemezés a kapcsolóból számolódik, így maguktól eltűnnek);
 * a már kiküldöttek a naplóban maradnak. Visszaadja, hány jövőbeli, még ki nem küldött időpontot érint.
 */
export function setNotify(db: DB, pid: string, f: NotifyField, on: boolean, by: string, now = new Date()): { ok: boolean; why?: string; affected: number } {
  const p = db.patients.find(x => x.id === pid)
  if (!p) return { ok: false, why: 'nincs ilyen páciens', affected: 0 }
  const why = on ? notifyBlocked(p, f) : ''
  if (why) return { ok: false, why, affected: 0 }
  const from = !!p.remind?.[f]
  if (from === on) return { ok: true, affected: 0 }
  p.remind = { ...(p.remind || { sms: false, email: false }), [f]: on }
  p.notifyLog = [...(p.notifyLog || []), { at: now.toISOString(), by, field: f, from, to: on }]
  const t = ymd(now)
  const affected = db.appointments.filter(a => a.patientId === pid && a.date >= t && !(a.reminders || []).some(r => r.for === apptKey(a))).length
  return { ok: true, affected }
}
/** v2.4 10. pont helyett: az e-mail-kapcsoló (és e-mail-cím) dönti el, mehet-e e-mail */
export const emailOk = (p?: Pick<Patient, 'email' | 'remind'> | null) => !!p && !!p.remind?.email && !!p.email?.trim()

/* ---------- telefonos megkeresés (10. pont B: e-mail nélkül az asszisztens teendője) ---------- */
export interface PhoneTask { id: string; patientId: string; at: string; reason: string; ref?: string; done?: string }
export function addPhoneTask(db: DB, patientId: string, reason: string, ref?: string, now = new Date()): PhoneTask {
  const t: PhoneTask = { id: uid(), patientId, at: now.toISOString(), reason, ...(ref ? { ref } : {}) }
  db.phoneTasks = [...(db.phoneTasks || []), t]
  return t
}
/**
 * Az időpont módosítása / törlése a már kiküldött emlékeztető után: e-mailben módosítási értesítő (ha a páciens e-mailt kér; SMS-ben nem),
 * különben telefonos megkeresés a Teendők közé. Visszaadja, mi történt (a naplóhoz).
 */
export function changeNotice(db: DB, a: Appointment, what: 'módosítás' | 'törlés' | 'lemondás', now = new Date()): 'email' | 'phone' {
  const p = db.patients.find(x => x.id === a.patientId)
  const rol = { 'módosítás': 'módosításáról', 'törlés': 'törléséről', 'lemondás': 'lemondásáról' }[what]
  if (emailOk(p)) {
    a.log = [...(a.log || []), { at: now.toISOString(), by: 'rendszer', note: `értesítő az időpont ${rol} e-mailben kiküldve (demó jelölés)` }]
    return 'email'
  }
  addPhoneTask(db, a.patientId, `Telefonos értesítés az időpont ${rol} (${remindDate(a.date)} ${a.start})`, a.id, now)
  return 'phone'
}

/* ---------- migráció (egyszer) ---------- */
/**
 * v2.13: a meglévő (demó) pácienseknél SMS be, ha van telefonszám; az e-mail ott marad bekapcsolva, ahol eddig be volt állítva.
 * Az emlékeztető-sablon a régi („NEM”-válaszos, kezelésnevet tartalmazó) alapértékről az új, csak időpontot tartalmazó szövegre vált.
 */
export function ensureV213(db: DB): DB {
  if (!db.v213) {
    db.patients.forEach(p => { p.remind = { sms: !!p.phone?.trim(), email: !!p.remind?.email && !!p.email?.trim() } })
    const n = db.settings.notify
    if (n) {
      if (/NEM|\{kezelés\}|\{név\}/.test(n.smsTpl || '') || !n.smsTpl) n.smsTpl = REMIND_TPL
      if (!n.mailSubj || /\{kezelés\}/.test(n.mailSubj)) n.mailSubj = REMIND_SUBJ
      else if (/^Emlékeztető: fogorvosi időpont/.test(n.mailSubj)) n.mailSubj = REMIND_SUBJ
    }
    // a tájékoztató sablonjából a „NEM”-válaszos lemondás kikerül (lemondás telefonon)
    if (db.settings.informTemplate) db.settings.informTemplate = db.settings.informTemplate.replace('válaszoljon NEM-mel, vagy hívja a {rendelo_telefon} számot', 'jelezze a {rendelo_telefon} telefonszámon')
    db.v213 = true
  }
  return db
}
