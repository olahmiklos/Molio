// Demó v2.13 (2/2) – gyűjtő v2.13 10. és 11. pont (demó): munkanap-számítás 2026–2027, emlékeztető-ütemezés, szövegsablon,
// SMS-szegmensek, értesítési kapcsolók naplóval, telefonos megkeresés, migráció, „kiküldve” jelölés.
import { describe, expect, it } from 'vitest'
import { apptKey, changeNotice, defaultNotifyChoice, ensureV213, fillRemind, isWorkday, markDueReminders, notifyBlocked, REMIND_TPL, reminderDue, reminderLine, reminderSendAt, reminderState, remindTplIssues, setNotify, smsSegments, workdaysBefore } from '../app/utils/v213b'
import { buildTasks } from '../app/utils/v22'
import { infoChannels } from '../app/utils/v212'
import type { Appointment, DB, Patient } from '../app/utils/types'

const pat = (o: Partial<Patient> = {}): Patient => ({ id: 'p1', name: 'Teszt Elek', birth: '1980-01-01', taj: '', phone: '+36 30 111 2222', email: 'elek@example.hu', address: '', healthWarning: '', internalNote: '', needsBuffer: false, dentition: 'permanent', dentitionHistory: [], statuses: [], created: '2026-01-01', remind: { sms: true, email: false }, ...o })
const appt = (o: Partial<Appointment> = {}): Appointment => ({ id: 'a1', patientId: 'p1', doctorId: 'd1', roomId: 'r', date: '2026-12-28', start: '09:30', dur: 30, buffer: 0, typeIds: ['tomes'], note: '', remind: { sms: true, email: false }, created: '2026-12-01', ...o })
const mkDb = (p: Patient[], a: Appointment[]): DB => ({
  company: { id: 'c', name: 'Cooldent Kft.', address: '', phone: '+36 1 555 0123', email: '' }, settings: { clinic: 'Cooldent', address: '1114 Budapest', phone: '+36 1 555 0123', notify: { sms: true, email: false, timing: '24', smsTpl: REMIND_TPL, mailSubj: '', mailTpl: '' } },
  doctors: [{ id: 'd1', name: 'dr. Kiss Anna' }], patients: p, appointments: a, records: [], suggestions: [], informs: [], types: [], items: [], recallInvites: [], recallSnoozes: [], consents: [], events: [], deleted: [], drafts: [],
} as unknown as DB)

describe('v2.13 10. pont – munkanap (2026–2027 magyar munkaszüneti napok, áthelyezett szombati munkanapok)', () => {
  it('munkaszüneti napok, hétvége, áthelyezett pihenőnap és szombati munkanap', () => {
    for (const d of ['2026-01-01', '2026-03-15', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-25', '2026-08-20', '2026-10-23', '2026-11-01', '2026-12-24', '2026-12-25', '2026-12-26']) expect(isWorkday(d), d).toBe(false)
    for (const d of ['2027-01-01', '2027-03-15', '2027-03-26', '2027-03-29', '2027-05-17', '2027-08-20', '2027-11-01', '2027-12-24']) expect(isWorkday(d), d).toBe(false)
    // áthelyezett pihenőnap (péntek) és ledolgozós szombat
    expect(isWorkday('2026-01-02')).toBe(false); expect(isWorkday('2026-08-21')).toBe(false)
    expect(isWorkday('2026-01-10')).toBe(true); expect(isWorkday('2026-08-08')).toBe(true)
    // a 2026. december 12-i szombat a 2026. novemberi módosítás óta nem munkanap
    expect(isWorkday('2026-12-12')).toBe(false)
    expect(isWorkday('2026-12-14')).toBe(true); expect(isWorkday('2026-12-13')).toBe(false)
  })
  it('3 munkanappal előtte: hétvége és ünnep kimarad, a szombati munkanap számít', () => {
    // hétfő → az előző szerda (a hétvége kimarad)
    expect(workdaysBefore('2026-12-21', 3)).toBe('2026-12-16')
    // karácsony: dec. 28. (hétfő) → dec. 21. (24–26. munkaszüneti nap)
    expect(workdaysBefore('2026-12-28', 3)).toBe('2026-12-21')
    // a jan. 10-i szombati munkanap számít: jan. 12. (hétfő) → jan. 10. (1), jan. 9. (2), jan. 8. (3)
    expect(workdaysBefore('2026-01-12', 3)).toBe('2026-01-08')
    // húsvét 2027: márc. 30. (kedd) → márc. 29. és 26. ünnep → márc. 23.
    expect(workdaysBefore('2027-03-30', 3)).toBe('2027-03-23')
    // aug. 24. (hétfő) 2026: aug. 21. áthelyezett pihenőnap, aug. 20. ünnep → aug. 19., 18., 17.
    expect(workdaysBefore('2026-08-24', 3)).toBe('2026-08-17')
    // aug. 10. (hétfő) 2026: az aug. 8-i szombat munkanap → aug. 8. (1), 7. (2), 6. (3)
    expect(workdaysBefore('2026-08-10', 3)).toBe('2026-08-06')
  })
  it('a kiküldés ideje 10:00 (helyi idő)', () => {
    const d = reminderSendAt('2026-12-28')
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 12, 21, 10, 0])
  })
})

describe('v2.13 10. pont – emlékeztető-ütemezés', () => {
  it('3 munkanapnál rövidebb idővel foglalt időpontra nem megy emlékeztető', () => {
    expect(reminderDue({ date: '2026-12-28', created: '2026-12-01' }).ok).toBe(true)
    // a kiküldés napján 10:00 előtt foglalva még megy, utána már nem
    expect(reminderDue({ date: '2026-12-28', created: '2026-12-21', bookedAt: new Date(2026, 11, 21, 9, 59).toISOString() }).ok).toBe(true)
    expect(reminderDue({ date: '2026-12-28', created: '2026-12-21', bookedAt: new Date(2026, 11, 21, 10, 0).toISOString() }).ok).toBe(false)
    expect(reminderDue({ date: '2026-12-28', created: '2026-12-22' }).ok).toBe(false)
  })
  it('állapot: ütemezve → esedékes → kiküldve (demó jelölés), időpontonként egyszer; csatorna a páciens kapcsolóiból', () => {
    const p = pat({ remind: { sms: true, email: true } }), a = appt()
    const db = mkDb([p], [a])
    const before = new Date(2026, 11, 20, 12, 0)
    const s1 = reminderState(db, a, before)
    expect(s1).toMatchObject({ status: 'scheduled', ch: ['SMS', 'e-mail'] })
    expect(reminderLine(s1)).toBe('Emlékeztető: SMS + e-mail, ütemezve: dec. 21. 10:00')
    const after = new Date(2026, 11, 21, 10, 5)
    expect(reminderState(db, a, after).status).toBe('due')
    expect(markDueReminders(db, after)).toBe(1)
    expect(markDueReminders(db, after)).toBe(0)
    const s2 = reminderState(db, a, after)
    expect(s2.status).toBe('sent'); expect(s2.ch).toEqual(['SMS', 'e-mail'])
    expect(a.reminders).toHaveLength(1); expect(a.reminders![0]).toMatchObject({ for: apptKey(a), demo: true })
    expect(a.sentAt).toBeTruthy()
  })
  it('kapcsoló nélkül / elérhetőség nélkül nincs emlékeztető; a múltbeli időpont nem jelölődik', () => {
    const db = mkDb([pat({ remind: { sms: false, email: false } })], [appt()])
    expect(reminderState(db, db.appointments[0]!, new Date(2026, 11, 20)).status).toBe('none')
    const db2 = mkDb([pat({ phone: '', email: '', remind: { sms: true, email: true } })], [appt()])
    expect(reminderState(db2, db2.appointments[0]!, new Date(2026, 11, 20)).ch).toEqual([])
    const db3 = mkDb([pat()], [appt({ date: '2026-12-01' })])
    expect(markDueReminders(db3, new Date(2026, 11, 10))).toBe(0)
  })
  it('áthelyezés után az új időpontra új emlékeztető jár (a régi a naplóban marad)', () => {
    const p = pat(), a = appt()
    const db = mkDb([p], [a])
    markDueReminders(db, new Date(2026, 11, 21, 11))
    a.date = '2027-01-11'; a.bookedAt = new Date(2026, 11, 21, 12).toISOString()
    const st = reminderState(db, a, new Date(2026, 11, 21, 12))
    expect(st.status).toBe('scheduled')
    expect(a.reminders).toHaveLength(1)
  })
})

describe('v2.13 10–11. pont – az emlékeztető szövege és a szegmensek', () => {
  it('cégnév-előtag, dátum, nap, idő, orvos, lemondás telefonon – a kezelés neve nélkül (a spec mintája)', () => {
    const db = mkDb([pat()], [])
    const t = fillRemind(db, REMIND_TPL, { date: '2026-12-12', start: '09:30', doctorId: 'd1' })
    // a spec mintája év nélkül (évvel 136 karakter = 3 szegmens lenne)
    expect(t).toBe('Cooldent Kft.: Időpontja dec. 12. (szombat) 9:30, dr. Kiss Anna. Ha nem tud jönni, kérjük, jelezze a +36 1 555 0123 telefonszámon.')
    expect(fillRemind(db, '{dátum}', { date: '2026-12-12', start: '09:30', doctorId: 'd1' })).toBe('2026. dec. 12.')
    expect(t).not.toMatch(/tömés|NEM/)
    // a {kezelés} mező (egészségügyi adat) üresen marad, a Beállítások jelzi
    expect(fillRemind(db, '{cégnév}: {dátum} {idő} {kezelés}.', { date: '2026-12-14', start: '10:00', doctorId: 'd1' })).toBe('Cooldent Kft.: 2026. dec. 14. 10:00.')
    expect(remindTplIssues('{cégnév} {kezelés}')).toEqual(['kezelés'])
    expect(remindTplIssues(REMIND_TPL)).toEqual([])
  })
  it('Unicode-szegmensek: 70 karakter 1 szegmens, fölötte 67 / szegmens; 2 fölött figyelmeztetés', () => {
    expect(smsSegments('')).toMatchObject({ chars: 0, segments: 0 })
    expect(smsSegments('á'.repeat(70))).toMatchObject({ segments: 1, level: 'ok' })
    expect(smsSegments('á'.repeat(71))).toMatchObject({ segments: 2, level: 'two' })
    expect(smsSegments('á'.repeat(134))).toMatchObject({ segments: 2, level: 'two' })
    expect(smsSegments('á'.repeat(135))).toMatchObject({ segments: 3, level: 'over' })
    const db = mkDb([pat()], [])
    const t = fillRemind(db, REMIND_TPL, { date: '2026-12-12', start: '09:30', doctorId: 'd1' })
    expect(smsSegments(t)).toMatchObject({ chars: 130, segments: 2, level: 'two' })
    // a spec szövege évvel: 136 karakter → 3 szegmens (figyelmeztetés)
    expect(smsSegments('Cooldent Kft.: Időpontja 2026. dec. 12. (szombat) 9:30, dr. Kiss Anna. Ha nem tud jönni, kérjük, jelezze a +36 1 555 0123 telefonszámon.')).toMatchObject({ chars: 136, segments: 3, level: 'over' })
  })
})

describe('v2.13 10. pont A – a páciens két kapcsolója', () => {
  it('alapérték új páciensnél: SMS be (ha van telefonszám), e-mail ki', () => {
    expect(defaultNotifyChoice({ phone: '+36 30 1' })).toEqual({ sms: true, email: false })
    expect(defaultNotifyChoice({ phone: '' })).toEqual({ sms: false, email: false })
  })
  it('naplózott átállítás; elérhetőség nélkül nem kapcsolható be; kikapcsoláskor az ütemezett emlékeztető megszűnik', () => {
    const p = pat({ email: '' }), a = appt()
    const db = mkDb([p], [a])
    expect(notifyBlocked(p, 'email')).toMatch(/e-mail-cím/)
    expect(setNotify(db, 'p1', 'email', true, 'asszisztens').ok).toBe(false)
    expect(p.remind.email).toBe(false)
    const now = new Date(2026, 11, 10)
    const r = setNotify(db, 'p1', 'sms', false, 'asszisztens', now)
    expect(r).toMatchObject({ ok: true, affected: 1 })
    expect(p.notifyLog).toEqual([{ at: now.toISOString(), by: 'asszisztens', field: 'sms', from: true, to: false }])
    expect(reminderState(db, a, now).status).toBe('none')
    // ugyanarra az értékre nincs új naplóbejegyzés
    setNotify(db, 'p1', 'sms', false, 'asszisztens', now)
    expect(p.notifyLog).toHaveLength(1)
  })
  it('a laikus tájékoztató csak e-mailben, csak ha kéri (infoChannels)', () => {
    expect(infoChannels(pat({ remind: { sms: true, email: true } }))).toEqual(['e-mail'])
    expect(infoChannels(pat({ remind: { sms: true, email: false } }))).toEqual([])
  })
  it('migráció: SMS be, ha van telefonszám; e-mail marad, ahol be volt állítva; a régi „NEM”-es sablon cserélődik', () => {
    const db = mkDb([pat({ id: 'x', remind: { sms: false, email: true } }), pat({ id: 'y', phone: '', remind: { sms: true, email: false } })], [])
    db.settings.notify.smsTpl = 'Kedves {név}! ... válaszoljon NEM-mel {kezelés}'
    ensureV213(db)
    expect(db.patients.map(p => p.remind)).toEqual([{ sms: true, email: true }, { sms: false, email: false }])
    expect(db.settings.notify.smsTpl).toBe(REMIND_TPL)
    // egyszer fut: a későbbi kézi beállítás megmarad
    db.patients[0]!.remind.sms = false; ensureV213(db)
    expect(db.patients[0]!.remind.sms).toBe(false)
  })
})

describe('v2.13 10. pont B – módosítás / törlés a kiküldött emlékeztető után', () => {
  it('e-mailes értesítő, ha kér; különben telefonos megkeresés a Teendők közé', () => {
    const a = appt()
    const db = mkDb([pat({ remind: { sms: true, email: true } })], [a])
    expect(changeNotice(db, a, 'módosítás')).toBe('email')
    expect(a.log?.at(-1)?.note).toMatch(/e-mailben/)
    const b = appt({ id: 'a2' })
    const db2 = mkDb([pat({ remind: { sms: true, email: false } })], [b])
    expect(changeNotice(db2, b, 'törlés')).toBe('phone')
    const tasks = buildTasks(db2).filter(t => t.kind === 'phone')
    expect(tasks).toHaveLength(1); expect(tasks[0]!.title).toMatch(/Telefonos értesítés az időpont törléséről/)
    db2.phoneTasks![0]!.done = new Date().toISOString()
    expect(buildTasks(db2).filter(t => t.kind === 'phone')).toHaveLength(0)
  })
})
