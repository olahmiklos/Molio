// A Molio adatmodellje (a böngészős demóban és a végleges rendszerben azonos szerkezet).
// A végleges PostgreSQL-séma: prisma/schema.prisma

export type Surface = 'M' | 'O' | 'D' | 'V' | 'L'
export type Dentition = 'primary' | 'permanent'
export type PerMode = 'visit' | 'tooth' | 'surface'
export type SurfaceMap = Record<string, Surface[]>

export interface NotifySettings {
  sms: boolean
  email: boolean
  timing: '24' | '48' | '24+2'
  smsTpl: string
  mailSubj: string
  mailTpl: string
}

export interface StatusDef {
  id: string
  name: string
  kw: string[]
}

export interface Company { id: string; name: string; address: string; phone: string; email: string }
export interface Site { id: string; companyId: string; name: string; address: string; phone: string; startHour: number; endHour: number; /** v2.26a 8. pont 4b.: a finanszírozás alapértéke (NEAK / magán); a régi adatoknál hiányzik – betöltéskor „magán” */ fin?: import('./v226').Fin }
/** v2.5 3. pont: az inaktív rendelő az alaprajzról és a választókból eltűnik, a múltbeli adatokban megmarad */
export interface Room { id: string; siteId: string; name: string; active?: boolean }

export interface Settings {
  clinic: string
  address: string
  phone: string
  startHour: number
  endHour: number
  notify: NotifySettings
  primaryAgeLimit: number
  patientBuffer: number
  statusDict: StatusDef[]
  /** kontroll-emlékeztető üzenetsablonok (2.1.2; admin/beállítások menüben szerkeszthető) */
  recallTemplates: MsgTemplate[]
  /** „javasolt kezelés – egyeztessen időpontot” üzenetsablon (udvarias, kérő hangnem – spec v2.2, 8. pont) */
  suggestTemplate: string
  /** tájékoztató a páciensnek a rögzített időpontról és a javasolt kezelésekről (spec v2.2, 8. pont) */
  informTemplate?: string
  /** szinonimatábla a diktálás értelmezéséhez (5. pont) */
  synonyms?: Synonym[]
  /** v2.11c 1. és 12. pont: a kezelési összefoglaló beállításai (laikus változat alapértéke, korábbi kezelés sora) */
  sumPrefs?: import('./v211c').SumPrefs
  /** v2.12b (gyűjtő v2.12 2. pont): a parodontális státusz diktálási módja (kikapcsolva a mód nem jelenik meg; alapból be) */
  perioEnabled?: boolean
}

export interface Synonym { id: string; from: string; to: string; group: string }

export interface MsgTemplate { id: string; name: string; text: string }

export interface Doctor {
  id: string
  name: string
  /** v2.4 21. pont: megjelenő szín a naptárban és a beosztásban, kijelölt rendelő, hozzárendelt asszisztensek, inaktív orvos */
  color?: string
  roomId?: string
  assistantIds?: string[]
  active?: boolean
}

/* ---------- v2.4 21. pont: beosztás ---------- */
/** egy időszak 30 perces rácson: ['10:00', '20:00'] */
export type Period = [string, string]
/** heti sablon: a hét napja (1 = hétfő … 7 = vasárnap) → időszakok; üres lista = szabad nap */
export type WeekTpl = Record<string, Period[]>
export interface StaffPerson { id: string; name: string; active: boolean }
/** napi eltérés a sablontól: az adott napra a sablon helyett érvényes (üres lista = nincs rendelés / nincs műszak) */
export interface DayOverride { personId: string; kind: 'doctor' | 'reception' | 'assistant'; date: string; periods: Period[]; at: string }
/** asszisztens napi beosztása egy orvos mellé (ha nincs megadva: az orvoshoz rendelt asszisztens a rendelési időben) */
export interface AssistantDay { assistantId: string; doctorId: string; date: string; periods: Period[] }
export interface Schedule {
  doctor: Record<string, WeekTpl>
  reception: Record<string, WeekTpl>
  overrides: DayOverride[]
  assistantDays: AssistantDay[]
  /** a beosztáson kívüli foglalás sürgős felülbírálásainak naplója */
  overrideLog: { at: string; apptId: string; by: string; reason: string }[]
}
export interface Staff {
  assistants: StaffPerson[]
  receptionists: StaffPerson[]
  waiting: { id: string; name: string }[]
}

export interface Item {
  id: string
  siteId: string
  group: string
  name: string
  unit: string
  target: number
  stock: number
  lead: number
  price: number
  supplier: string
  kw: string[]
  generic: boolean
  /** kiszerelés-változatok (pl. 6, 8 → „6-os”, „8-as”): a „három hatos injekció” = 3 db a 6-os változatból (spec v2.3, 5. pont) */
  variants?: number[]
  /** gyártási szám (LOT) és lejárat nyilvántartása kötelező */
  lotTracked?: boolean
  /** implantátum: a beültetett darab LOT-ja a páciens kartonjába kerül */
  implant?: boolean
  /** a legutóbbi bevételezés egységára (a `price` a gördülő súlyozott átlagár) */
  lastPrice?: number
  /** biztonsági tartalék: mennyiség (db) vagy hét fogyása; ha nincs megadva, 0 */
  safety?: { mode: 'qty' | 'weeks'; value: number } | null
  /** v2.11 5. pont: szokásos max. / kezelés – e fölött életszerűségi jelzés, a készletlevonás csak elfogadás után */
  maxPer?: number | null
  /** v2.24 4. pont: lejárati előjelzés – a sárga és a piros jelzés ennyi nappal a lejárat előtt (üres: 60 / 30) */
  expWarn?: number | null
  expRed?: number | null
  /** v2.11 2. pont (d): anyagváltozat – a csomag ezen alapanyagát felülírja (pl. üvegionomer → kompozit) */
  replaces?: string | null
  /** v2.20 4. pont 8.: a diktálásból felvett új anyag – mértékegysége, ára, készlete hiányzik (az asszisztens pótolja); addig nincs készletlevonás */
  incomplete?: boolean
}

/** gyártási tétel (LOT) a raktárban: a kiadás lejárat szerint történik (ami előbb lejár, az fogy előbb) */
export interface Lot { id: string; item: string; lot: string; expiry: string; qty: number; received: string; unitPrice: number }
export interface LotUse { lot: string; expiry: string; qty: number; /** v2.24 3. pont: lejárt tételből, megerősítéssel használták fel */ expired?: boolean }

export interface PackageLine { item: string; qty: number; per: PerMode }

/** v2.29 6. pont: a kezelés érvényes fogai – csak nyolcas (18, 28, 38, 48) / csak tejfog (51–85) / csak maradó fog (11–48) / maradó fog, tartomány (legalább 2 fog) */
export type ToothScope = 'wisdom' | 'primary' | 'permanent' | 'permanentRange'

export interface TreatmentType {
  id: string
  name: string
  dur: number
  buffer: number
  price: number
  /** felszínszám szerinti díj: [1 felszín, 2 felszín, 3+ felszín] */
  priceBySurf?: [number, number, number] | null
  needsSurface?: boolean
  kw: string[]
  notAfter?: string[]
  /** v2.11: a kulcsszó nem számít, ha ez követi („korona” + „rögzítése” = cementezés, nem koronaelőkészítés) */
  notBefore?: string[]
  /** v2.11 2. pont (e): tartományra vonatkozó tétel (híd): egy tétel a tartomány fogaira */
  span?: boolean
  /** v2.11b 9. pont: a kezeléshez elvárt adatok (teljességi ellenőrzés; szerkeszthető, fogorvosi átnézésre) */
  required?: ('fog' | 'felszin' | 'anyag' | 'fogszin' | 'erz' | 'csatorna' | 'munkahossz' | 'toltoanyag' | 'varrat' | 'utasitas')[]
  mats: PackageLine[]
  /** v2.7d (6. pont 9.): a csomag előtöltött anyagának módosításai („anyag:mennyiség” → hányszor) – a frissítési javaslathoz */
  matMods?: Record<string, number>
  color: string
  /** a jóváhagyás után felajánlott fogállapot */
  statusAfter?: string | null
  /** kontroll-meghívó (recall) ennyi hónap múlva; 0 / üres = nincs */
  recallMonths?: number
  /** beleegyező nyilatkozat sablonja (CONSENT_TPL kulcsa) */
  consent?: string
  /** fogra (nem a teljes szájra) végzett művelet: a kezelési tétel foghoz kötött */
  toothBound?: boolean
  /** v2.19a (gyűjtő v2.19 11. pont): díjlista-kód (pl. „GY02”), csoport (kódelőtag, pl. „GY”) és egység (alkalom, fog, kvadráns…) */
  code?: string
  group?: string
  unit?: string
  /** fogtípus szerinti ár: [frontfog 1–3, kisőrlő 4–5, nagyőrlő 6–8] – az ár a fogszámból automatikusan */
  byTooth?: [number, number, number] | null
  /** választható változat: az alaptétel azonosítója és a változat neve (a választó rákérdez; diktálásnál a kimondott változat dönt) */
  variantOf?: string
  variantLabel?: string
  /** csak a választó keresőjében használt szinonimák (a diktálásban nem keletkeztetnek tételt) */
  search?: string[]
  /** a rendelő kikapcsolta a csoportját: a választóban nem látszik, a diktálásban nem keletkezik */
  off?: boolean
  /** v2.29 6. pont: milyen fogra érvényes a kezelés (a díjlista adata; üres = nincs korlátozás) – a diktálás közös záróellenőrzése ez alapján kérdez rá */
  toothScope?: ToothScope
  /** v2.19a: a díjlistával érkezett új tétel (a kulcsszó-elsőbbség csak ezeket érinti; a meglévő 20 típus viselkedése változatlan) */
  v219?: boolean
}

export interface RemindChoice { sms: boolean; email: boolean; timing?: NotifySettings['timing'] }

export interface Patient {
  id: string
  name: string
  birth: string
  taj: string
  phone: string
  email: string
  address: string
  healthWarning: string
  internalNote: string
  needsBuffer: boolean
  dentition: Dentition
  dentitionHistory: { date: string; to: Dentition }[]
  statuses: StatusSnapshot[]
  created: string
  remind: RemindChoice
  /** kezelő (fő-) orvos (spec v2.2, 5. pont); a v2.2 előtt felvett páciensnél hiányozhat */
  doctorId?: string | null
  /** a kezelő orvos módosításainak naplója */
  doctorLog?: { at: string; by: string; from: string | null; to: string; reason: string }[]
  /** v2.13 10. pont A: az értesítési kapcsolók (remind.sms / remind.email) módosításainak naplója – a páciens kérését rögzíti */
  notifyLog?: import('./v213b').NotifyLogEntry[]
}

export interface Planned { teeth: number[]; surfaces: SurfaceMap }

export interface Appointment {
  id: string
  patientId: string
  doctorId: string
  roomId: string
  date: string
  start: string
  dur: number
  buffer: number
  typeIds: string[]
  note: string
  remind: RemindChoice
  created: string
  confirmed?: boolean
  sentAt?: string
  status?: 'noshow'
  late?: number
  planned?: Planned | null
  /** a foglalt kezelési tételek (fog, művelet, felszín) – a kezelés indításakor „előjegyzett” tételek */
  items?: PlannedItem[]
  /** a páciens „NEM” választ küldött az emlékeztetőre: lemondást jelzett, az asszisztens zárja le */
  cancelSignal?: { at: string; text: string }
  /** a páciens egyéb válaszai az emlékeztetőre (üzenet az asszisztensnek, v2.1 9. pont); lezárásig a Teendők között */
  replies?: { id: string; at: string; text: string; done?: boolean }[]
  /** összevonás: a ide beolvasztott időpontok azonosítói (spec v2.2, 2. pont) */
  mergedFrom?: string[]
  /** v2.4 7. pont: „szándékos átfedés” – ezekkel az időpontokkal az átfedést valaki jóváhagyta */
  overlapOk?: { id: string; at: string; by: string }[]
  /** v2.4 9., 21. pont: az időpont naplója (összevonás, visszavonás, sürgős felülbírálás) */
  log?: { at: string; by: string; note: string }[]
  /** v2.4 21. pont: sürgős eset – a beosztáson kívüli foglalás indoklással felülbírálva */
  urgent?: { reason: string; by: string; at: string }
  /** v2.13 10. pont: a foglalás / utolsó áthelyezés ideje (ISO) – 3 munkanapnál rövidebb idővel foglalt időpontra nem megy emlékeztető */
  bookedAt?: string
  /** v2.13 10. pont: a kiküldött (demóban: kiküldöttnek jelölt) emlékeztetők naplója (időpont-kulcsonként egyszer) */
  reminders?: import('./v213b').SentReminder[]
}

/** foglalt tétel: fog, művelet, felszín; javasolt eredetű tételnél a javaslat azonosítója és a végző orvos (spec v2.2, 6–7. pont) */
export interface PlannedItem { tooth: number | null; typeId: string; surfaces: Surface[]; suggestionId?: string; doctorId?: string | null }

/** törölt vagy lemondott jövőbeli időpont: „törölve” állapotban megmarad, 30 napig visszaállítható (spec v2.2, 2. pont) */
export interface DeletedAppt {
  id: string
  appt: Appointment
  kind: 'delete' | 'cancel' | 'merged'
  reason: string
  at: string
  by: string
  /** a törlés után a tételekkel történtek (naplóhoz) */
  fate: string
  /** az érintett javaslatok azonosítói, visszaállításkor újra az időponthoz kötődnek */
  suggestionIds: string[]
  notified?: boolean
}

/** a diktálás nem mentett piszkozata: 7 napig marad meg, készletet nem von le (spec v2.2, 4. pont) */
export interface Draft {
  id: string
  patientId: string
  appointmentId: string | null
  recordId: string | null
  doctorId: string
  text: string
  savedAt: string
  expires: string
  /** v2.24 1. pont: betöltött hangfelvételből – öntanulás nincs */
  fromFile?: boolean
  /** v2.25 (B-137): a betöltött felvétel kezelésének saját piszkozata (a munkamenet kulcsa) – a korábbi piszkozatot nem írja felül */
  sess?: string
}

/** páciens-tájékoztató (időpont + javasolt kezelések) kiküldésének vagy mellőzésének naplója (spec v2.2, 8. pont) */
export interface InformLog {
  id: string
  patientId: string
  appointmentIds: string[]
  at: string
  kind: 'sent' | 'skipped'
  channel: string
  text: string
  reason?: string
}

/** kezelési tétel egy vizitben (2. pont): egy fog + egy művelet */
export type ItemOrigin = 'planned' | 'added' | 'manual'
export interface VisitItem {
  id: string
  tooth: number | null
  typeId: string
  surfaces: Surface[]
  /** előjegyzett / kezelés közben hozzáadott */
  origin: ItemOrigin
  /** elvégzett vagy elhalasztott (a javasolt tétel külön, Suggestion) */
  state: 'done' | 'postponed'
  fee: number
  note?: string
  /** B-083: a tételhez rendelt (diktált / pótolt) fogszín, pl. „A2” */
  shade?: string
  /** v2.26a 8. pont: a tétel diagnózisa (BNO, 5 karakteres NEAK-alak) – kimondva, az állapotból vagy az orvos választotta; a régi tételeknél hiányzik */
  diag?: { code: string; name: string; from: 'said' | 'status' | 'picked' }
}

export interface MaterialUse { item: string; qty: number; lots?: LotUse[]; cost?: number; /** v2.20 4. pont 8.: hiányos adatú új anyag volt – készletlevonás nem történt */ noStock?: boolean }

export interface TreatmentRecord {
  id: string
  patientId: string
  appointmentId: string | null
  doctorId: string
  date: string
  time: string
  typeIds: string[]
  teeth: number[]
  surfaces: SurfaceMap
  planned?: Planned | null
  extended?: boolean
  text: string
  materials: MaterialUse[]
  fee: number
  /** sterilizálási tétel (műszercsomag) azonosítója */
  sterBatch?: string | null
  /** EESZT-jelentés állapota (a demóban szimulált) */
  eeszt?: { status: 'pending' | 'sent'; sentAt?: string; ref?: string }
  /** közérthető tájékoztató a páciensnek – csak orvosi jóváhagyás után küldhető */
  patientInfo?: PatientInfo
  /** a vizit kezelési tételei (foganként, műveletenként); a régi rekordoknál hiányzik */
  items?: VisitItem[]
  /** utólagos módosítások naplója (ki, mikor) */
  editLog?: { at: string; by: string; note: string }[]
  /** v2.14 8. pont: a karton bejegyzésének fajtája (Kezelés / Státuszfelvétel / Paro-státusz, vagy ezek együtt) – a rögzített tartalomból, a záró összesítőben javítható */
  visitKinds?: import('./v214b').VisitKind[]
  /** v2.11 7. pont: megválaszolatlan kétértelműség – a legvalószínűbb jelölt került be, átnézésre jelölve */
  reviewMarks?: string[]
  /** v2.25 5. pont 1a.: tisztázandó tételek – díj és készletlevonás nélkül, pótlásig és orvosi jóváhagyásig */
  clarify?: import('./clarify').ClarifyItem[]
  /** v2.26a 8. pont 6.: a jóváhagyáskor rögzült „Jelentés” lista (demó: nem kerül beküldésre) */
  report?: import('./v226').ReportSaved
  /** v2.4 8. pont: a tervezett, de szándékosan el nem végzett tételek („Nem történt meg”) – a következő alkalom „következő lépése” */
  notDone?: { tooth: number | null; typeId: string; note: string }[]
  /** v2.6 8. pont: a véglegesített kezelési összefoglaló (az orvos jóváhagyásával, jelölés nélkül); hány eltérés-mondat került bele; a laikus változatba bekerült-e */
  summary?: { text: string; aiLines: number; layDev: boolean; /** v2.13 9. pont: az AI által írt (orvos által jóváhagyott) szakmai összefoglaló */ pro?: import('./v213c').ProSummarySaved; /** v2.13 2. pont: jóváhagyási napló */ approval?: import('./v213c').ApprovalLog
    /** B-150: a tételek utólag változtak (Tisztázandó jóváhagyása) – az AI-összefoglaló újragenerálódik; addig (és hibánál) a régi szöveg nem látszik */
    proRegen?: 'run' | 'err' }
}

export interface PatientInfo {
  text: string
  status: 'draft' | 'approved' | 'sent'
  approvedBy?: string
  approvedAt?: string
  sentAt?: string
  channels?: string[]
  /** v2.4 10. pont: jóváhagyási feladat keletkezett (a páciens e-mailes értesítést kér, és van e-mail-címe) */
  queued?: boolean
  /** a jóváhagyás határideje (a kezelés napjától / a visszahozás napjától számított 7 nap) */
  deadline?: string
  /** archívum: lejárt jóváhagyás nélkül / az orvos nem tartotta szükségesnek */
  archived?: 'expired' | 'declined'
  archivedAt?: string
  declineReason?: string
  /** az orvos küldés előtt módosította a szöveget */
  edited?: boolean
  /** napló: ki, mikor, mit (jóváhagyás, küldés, mellőzés, visszahozás) */
  /** v2.11c 1. pont 6.: a páciensnek küldött változat szabad mondatai (a kiküldési előnézetben vehetők ki / tehetők be) */
  lay?: import('./v211c').LayState
  log?: { at: string; by: string; what: string }[]
}

export interface StatusSnapshot {
  id: string
  date: string
  dentition: Dentition
  teeth: Record<string, string[]>
  note: string
  /** a pillanatképben változott fogak: korábbi → új állapot (a fog előzményeihez) */
  changes?: Record<string, { from: string[]; to: string[] }>
  source?: 'dictation' | 'status' | 'manual' | 'treatment'
}

export interface Movement {
  id: string
  item: string
  date: string
  qty: number
  /** scrap: v2.24 4. pont – lejárt tétel selejtezése */
  kind: 'in' | 'use' | 'corr' | 'scrap'
  recordId?: string
  patientId?: string
  note: string
  /** bevételezésnél: egységár és a bevételezés utáni átlagár */
  unitPrice?: number
  avgAfter?: number
  lot?: string
  expiry?: string
  lots?: LotUse[]
}

export interface Attachment {
  id: string
  patientId: string
  recordId: string | null
  sessKey: string | null
  type: string
  name: string
  mime: string
  size: number
  date: string
  note: string
}

export interface AttendanceEvent {
  id: string
  patientId: string
  date: string
  kind: 'attended' | 'noshow' | 'latecancel' | 'cancel' | 'late'
  min: number
}

/** sterilizációs ciklus (autokláv) */
export interface SterCycle {
  id: string
  date: string
  time: string
  device: string
  program: string
  batch: string
  operator: string
  packs: number
  contents: string
  chem: boolean
  bowieDick: boolean | null
  bio: boolean | null
  ok: boolean
  note: string
}

/** megrendelés: a program javasolja, de mindig munkatárs adja le */
export interface Order {
  id: string
  date: string
  supplier: string
  lines: { item: string; qty: number; received?: number }[]
  orderedBy: string
  /** leadva → részben beérkezett → beérkezett (automatikus) / lezárt (kézi) / visszavont */
  status: 'ordered' | 'partial' | 'received' | 'closed' | 'cancelled'
  note: string
  /** rendelésszám / megjegyzés */
  ref?: string
  /** várható beérkezés (megrendelés dátuma + beszerzési idő) */
  expected?: string
  receivedDate?: string
  closedNote?: string
  cancelReason?: string
}

/** javasolt, de még be nem ütemezett kezelés (12. pont) */
export type SuggestionStatus = 'new' | 'contacted' | 'booked' | 'done' | 'postponed' | 'declined' | 'dropped'
export interface Suggestion {
  id: string
  patientId: string
  recordId: string | null
  doctorId: string
  createdAt: string
  tooth: number | null
  typeId: string
  surfaces: Surface[]
  note: string
  urgency: 'urgent' | 'recommended' | 'later'
  /** mikorra javasolt (határidő) */
  due: string | null
  status: SuggestionStatus
  /** elhalasztva: ekkor jelez újra */
  remindAt?: string | null
  contacts: { date: string; channel: string; note: string }[]
  appointmentId?: string | null
  callback?: boolean
  droppedBy?: string
  closedNote?: string
  /** végző orvos (spec v2.2, 7. pont); alapértelmezés: a páciens kezelő orvosa */
  performerId?: string | null
  /** „újra megerősítve” bejegyzések: ugyanazt javasolta egy későbbi vizit is (spec v2.2, 6. pont) */
  confirms?: { date: string; recordId: string | null; doctorId: string }[]
}

/** kontroll-emlékeztető: a „nem szükséges” és az elhalasztás nyilvántartása (8. pont) */
export interface RecallSnooze { id: string; patientId: string; typeId: string; last: string; until: string | null; reason: string; date: string }

export interface SavedFilter { id: string; name: string; filters: StockFilters; builtin?: boolean }
export interface StockFilters {
  q: string
  stockMin: number | null; stockMax: number | null
  priceMin: number | null; priceMax: number | null
  useMin: number | null; useMax: number | null
  leadMin: number | null; leadMax: number | null
  byFrom: string; byTo: string
  quick: '' | 'overdue' | 'today' | 'week' | 'month'
  belowReserve: boolean
  notOrdered: boolean
  siteId: string
}

export interface RecallInvite { id: string; patientId: string; typeId: string; date: string; channels: string[] }

export interface Consent {
  id: string
  patientId: string
  recordId: string | null
  sessKey: string | null
  typeIds: string[]
  teeth: number[]
  title: string
  text: string
  doctorId: string
  signedAt: string
  attachmentId: string
}

export interface InvoiceLine { name: string; qty: number; price: number }
export interface Invoice {
  id: string
  no: string
  date: string
  patientId: string
  recordIds: string[]
  payerName: string
  payerAddress: string
  method: 'cash' | 'card' | 'transfer' | 'fund'
  fund: string
  lines: InvoiceLine[]
  total: number
}

export interface DB {
  version: number
  seededAt: string
  company: Company
  sites: Site[]
  rooms: Room[]
  settings: Settings
  doctors: Doctor[]
  items: Item[]
  types: TreatmentType[]
  patients: Patient[]
  appointments: Appointment[]
  records: TreatmentRecord[]
  movements: Movement[]
  attachments: Attachment[]
  events: AttendanceEvent[]
  lots: Lot[]
  orders: Order[]
  sterCycles: SterCycle[]
  recallInvites: RecallInvite[]
  consents: Consent[]
  invoices: Invoice[]
  suggestions: Suggestion[]
  recallSnoozes: RecallSnooze[]
  savedFilters: SavedFilter[]
  /** törölt / lemondott / összevont jövőbeli időpontok (spec v2.2) */
  deleted: DeletedAppt[]
  drafts: Draft[]
  informs: InformLog[]
  /** v2.4 21. pont: személyzet (asszisztensek, recepciósok, várótermek) és beosztás; a régi adatoknál hiányzik (betöltéskor pótlódik) */
  staff?: Staff
  schedule?: Schedule
  /** v2.11c 12. pont: gyógyszer – egészségügyi figyelmeztetés ütközési lista (szerkeszthető törzsadat; a demóban szemléltető) */
  conflicts?: import('./v211c').ConflictRow[]
  /** v2.12b (gyűjtő v2.12 2. pont): parodontális státuszok (páciensenként időrendben; a régi adatoknál hiányzik – betöltéskor pótlódik) */
  perio?: import('./perio').PerioExam[]
  /** v2.13 10. pont B: telefonos megkeresés az asszisztensnek (e-mail-értesítés nélkül) */
  phoneTasks?: import('./v213b').PhoneTask[]
  /** v2.13: az egyszeri migráció megtörtént (értesítési kapcsolók, emlékeztető-sablon) */
  v213?: boolean
  /** v2.20: az egyszeri migráció megtörtént (téves gyári kulcsszavak, híd-változat) */
  v220?: boolean
  /** v2.20 1. pont: a demóadatok állapota („Üres indulás” / „Feltöltés”) – a mintaidőpontok újratöltéskor nem jönnek vissza */
  demoState?: { kind: 'empty' | 'random'; at: string }
  /** v2.26a: az egyszeri migráció megtörtént (finanszírozás alapértéke a telephelyen) */
  v226?: boolean
}
