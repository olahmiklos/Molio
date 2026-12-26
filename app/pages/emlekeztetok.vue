<script setup lang="ts">
// Emlékeztetők: időpont-emlékeztetők és kockázat (2.1.2), kontroll-felülvizsgálatok (8. pont), javasolt további kezelések (12. pont)
import { useDataStore } from '~/stores/data'
import { useAppointmentStore } from '~/stores/appointment'
import { useSuggestionStore } from '~/stores/suggestion'
import { useUiStore } from '~/stores/ui'
import { addDays, DAYS, dow, fmtDate, fmtDT, fmtFt, fmtShort, today } from '~/utils/dates'
import { doctorName, typeNames } from '~/utils/logic'
import ItemModal from '~/components/modals/ItemModal.vue'
import AppointmentModal from '~/components/modals/AppointmentModal.vue'
import MessageModal from '~/components/modals/MessageModal.vue'
import ClarifyModal from '~/components/modals/ClarifyModal.vue'
import ReportDiagModal from '~/components/modals/ReportDiagModal.vue'
import BookingModal from '~/components/modals/BookingModal.vue'
import RecallMessageModal from '~/components/modals/RecallMessageModal.vue'
import RecallSnoozeModal from '~/components/modals/RecallSnoozeModal.vue'
import SuggestionModal from '~/components/modals/SuggestionModal.vue'
import { useOfficeStore } from '~/stores/office'
import { agoText } from '~/utils/office'
import InformModal from '~/components/modals/InformModal.vue'
import LayCands from '~/components/sum/LayCands.vue'
import { buildTasks, TASK_KINDS, type Task, type TaskKind } from '~/utils/v22'
import { isOverdue, needsFollowUp, sinceDays, SUG_STATUS, sugFee, URGENCY } from '~/utils/suggest'
import { approveAndSend, archivedInfos, declineInfo, INFO_ARCH_TEXT, infoState, pendingInfos, restoreInfo } from '~/utils/v24'
import { toothLabel } from '~/utils/teeth'
import { dayDiff } from '~/utils/dates'
import { markSeen, readSeen, watchRows, type WatchRow } from '~/utils/v229'

const data = useDataStore()
const ap = useAppointmentStore()
const sugs = useSuggestionStore()
const ui = useUiStore()
const db = computed(() => data.db)
const list = computed(() => ap.weekList)
const atRisk = computed(() => list.value.reduce((s, x) => s + x.price * x.rk.p, 0))
const high = computed(() => list.value.filter(x => x.rk.level === 'high'))
const pat = (id: string) => db.value.patients.find(p => p.id === id)
const office = useOfficeStore()
const route = useRoute()
type Tab = 'tasks' | 'appt' | 'recall' | 'todo' | 'info'
const tabOf = (v: unknown): Tab => (v === 'recall' ? 'recall' : v === 'todo' ? 'todo' : v === 'appt' ? 'appt' : v === 'info' ? 'info' : 'tasks')
const tab = ref<Tab>(tabOf(route.query.tab))
watch(() => route.query.tab, v => { tab.value = tabOf(v) })
const showBooked = ref(false), showHidden = ref(false)
const recalls = computed(() => office.recalls.filter(r => (showBooked.value || !r.booked) && (showHidden.value || !r.snoozed)))
const openRecalls = computed(() => office.recalls.filter(r => !r.booked && !r.snoozed).length)
const STATE: Record<string, [string, string]> = { overdue: ['lejárt', 'b-red'], due: ['esedékes', 'b-yellow'], soon: ['hamarosan', 'b-gray'] }
const tname = (id: string) => db.value.types.find(x => x.id === id)?.name || id
const sugFilter = ref<'open' | 'all'>('open')
const sugList = computed(() => (sugFilter.value === 'open' ? sugs.open : db.value.suggestions.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt))))
const signals = computed(() => ap.signals)
/* egységes Teendők (spec v2.2, 8. pont): raktári teendők nélkül */
/* v2.12b 3. pont F2–F3: típus-ikon a soronként ismétlődő mondat helyett; a szűrők egy gomb mögött */
const TASK_ICON: Record<TaskKind, string> = { schedule: '📅', inform: '✉', recall: '🔁', cancel: '✖', reply: '💬', late: '⏰', conflict: '‼', offsched: '⛔', approve: '✍', phone: '📞', material: '📦', clarify: '❔', report: '🧾' }
const filterOpen = ref(false)
const fKind = ref<'' | TaskKind>((Object.keys(TASK_KINDS) as string[]).includes(String(route.query.kind)) ? String(route.query.kind) as TaskKind : ''), fDoc = ref(''), fUrg = ref('')
watch(() => route.query.kind, v => { if ((Object.keys(TASK_KINDS) as string[]).includes(String(v))) { fKind.value = String(v) as TaskKind; tab.value = 'tasks' } })
/* v2.4 10. pont: a jóváhagyásra váró tájékoztatók is teendők (az orvosnak) */
const approveTasks = computed<Task[]>(() => pendingInfos(db.value).map(r => ({ key: 'a:' + r.id, kind: 'approve' as TaskKind, patientId: r.patientId, doctorId: r.doctorId, title: `${fmtDate(r.date)} – ${typeNames(db.value, r.typeIds) || 'kezelés'}`, detail: 'A kezelés utáni tájékoztató e-mail az orvos jóváhagyására vár.', urgency: 'recommended' as const, due: r.patientInfo?.deadline || null, overdue: false, status: `vár (${Math.max(0, dayDiff(r.date, today()))} napja)`, ref: r.id, refKind: 'record' as const })))
const allTasks = computed<Task[]>(() => [...buildTasks(db.value), ...approveTasks.value])
const tasks = computed(() => allTasks.value.filter(t => (!fKind.value || t.kind === fKind.value) && (!fDoc.value || t.doctorId === fDoc.value) && (!fUrg.value || t.urgency === fUrg.value)))
const taskCount = computed(() => allTasks.value.length)
const pnm = (aid: string) => { const a = ap.byId(aid); return a ? (pat(a.patientId)?.name || '?') + ' ' + a.start : aid }
function openConflict(t: (typeof allTasks.value)[number]) { const a = ap.byId(t.appts?.[0] || ''); if (!a) return; ap.showInCalendar(t.appts || [], a.date); navigateTo('/') }
function intended(t: (typeof allTasks.value)[number]) {
  const ids = t.appts || []
  ids.forEach(id => { const a = ap.byId(id); if (a) a.overlapOk = [...(a.overlapOk || []), ...ids.filter(x => x !== id && !(a.overlapOk || []).some(o => o.id === x)).map(x => ({ id: x, at: new Date().toISOString(), by: 'asszisztens' }))] })
  ui.toast('Szándékos átfedésként lezárva – a naptárban halványabb jelzés marad')
}
/** v2.13 10. pont B: a telefonos megkeresés lezárása (a páciens értesítve) */
function phoneDone(t: Task) { const pt = (db.value.phoneTasks || []).find(x => x.id === t.ref); if (pt) { pt.done = new Date().toISOString(); ui.toast('Telefonos megkeresés lezárva') } }
function act(t: (typeof allTasks.value)[number]) {
  if (t.kind === 'material') { ui.open(ItemModal, { id: t.ref }); return }
  if (t.kind === 'phone') { phoneDone(t); return }
  // v2.25 5. pont 1a.: tisztázandó tétel – pótlás, majd orvosi jóváhagyás
  if (t.kind === 'clarify') { const [recordId, id] = t.ref.split('|'); ui.open(ClarifyModal, { recordId, id }); return }
  if (t.kind === 'report') { const [recordId, idx] = t.ref.split('|'); ui.open(ReportDiagModal, { recordId, idx: Number(idx) }); return }
  if (t.kind === 'conflict') { openConflict(t); return }
  if (t.kind === 'approve') { tab.value = 'info'; openRec.value = t.ref; return }
  if (t.refKind === 'suggestion') ui.open(BookingModal, { suggestionIds: [t.ref] })
  else if (t.kind === 'inform') ui.open(InformModal, { patientId: t.patientId, apptIds: [t.ref] })
  else if (t.refKind === 'recall') ui.open(BookingModal, { patientId: t.patientId, typeId: t.typeId })
  else ui.open(AppointmentModal, { id: t.ref.split('|')[0]! })
}
function detail(t: (typeof allTasks.value)[number]) {
  if (t.kind === 'material' || t.kind === 'clarify' || t.kind === 'report') { act(t); return }
  if (t.kind === 'phone') return
  if (t.kind === 'conflict') { openConflict(t); return }
  if (t.kind === 'approve') { tab.value = 'info'; openRec.value = t.ref; return }
  if (t.refKind === 'suggestion') ui.open(SuggestionModal, { id: t.ref })
  else if (t.refKind === 'recall') ui.open(RecallMessageModal, { patientId: t.patientId, typeId: t.typeId })
  else act(t)
}
function done(t: (typeof allTasks.value)[number]) { const [a, r] = t.ref.split('|'); if (r) ap.doneReply(a!, r) }
function coord(pid: string) { ui.open(InformModal, { patientId: pid }) }

/* ---------- v2.4 10. pont: jóváhagyásra váró tájékoztatók (orvosi nézet) és Archívum ---------- */
/** a demóban belépés nélkül az orvosi szűrő választható: kiválasztott orvos = orvosi nézet (jóváhagyhat); „asszisztens” = csak az állapot látszik */
const actor = ref<string>(db.value.doctors[0]?.id || '')
const infoView = ref<'pending' | 'archive'>('pending')
const openRec = ref('')
const editing = ref(''), editText = ref('')
const declining = ref(''), declineReason = ref('')
const isDoctor = computed(() => !!actor.value)
const infoList = computed(() => (infoView.value === 'pending' ? pendingInfos(db.value, actor.value || undefined) : archivedInfos(db.value, actor.value || undefined)))
const infoCount = computed(() => pendingInfos(db.value).length)
const recById = (id: string) => db.value.records.find(r => r.id === id)
const dName = (id: string) => db.value.doctors.find(d => d.id === id)?.name || ''
function startEdit(id: string) { editing.value = id; editText.value = recById(id)?.patientInfo?.text || ''; openRec.value = id }
function saveEdit(id: string) { const i = recById(id)?.patientInfo; if (i && editText.value.trim() !== i.text.trim()) { i.text = editText.value; i.edited = true; i.log = [...(i.log || []), { at: new Date().toISOString(), by: dName(actor.value), what: 'a szöveg módosítva küldés előtt' }] } editing.value = '' }
function nextOf(id: string) { const l = infoList.value; const i = l.findIndex(r => r.id === id); const n = l[i + 1] || l.find(r => r.id !== id); openRec.value = n?.id || '' }
function approveSend(id: string) {
  if (!isDoctor.value) { ui.toast('Csak a kezelést végző orvos hagyhatja jóvá (válaszd ki az orvost)'); return }
  if (editing.value === id) saveEdit(id)
  const r = recById(id); const nm = dName(actor.value)
  nextOf(id)
  if (approveAndSend(db.value, id, nm)) ui.toast(`Jóváhagyva és elküldve e-mailben: ${pat(r!.patientId)?.email} (demó: szimulált küldés)`)
}
function decline(id: string) { if (!isDoctor.value) return; nextOf(id); if (declineInfo(db.value, id, dName(actor.value), declineReason.value.trim())) ui.toast('Nem szükséges – a tájékoztató nem megy ki'); declining.value = ''; declineReason.value = '' }
function bringBack(id: string) { if (!isDoctor.value) { ui.toast('Csak az orvos (és az adminisztrátor) hozhatja vissza'); return } if (restoreInfo(db.value, id, dName(actor.value))) ui.toast('Visszahozva a jóváhagyásra váró tájékoztatók közé – új 7 napos határidővel (nem ment ki semmi)') }
function openVisit(r: { id: string; patientId: string }) { navigateTo(`/paciensek/${r.patientId}#kezelesek`) }

/* ---------- v2.29 1. pont: „Mire figyelj ma” – csak mutat és odavisz, semmit nem indít ---------- */
const lsOf = () => (typeof localStorage !== 'undefined' ? localStorage : null)
const seen = ref<Record<string, string>>(readSeen(lsOf()))
const watchList = computed(() => watchRows(db.value, seen.value))
function seenRow(r: WatchRow) { if (markSeen(lsOf(), r)) seen.value = readSeen(lsOf()) }
function goWatch(r: WatchRow) { navigateTo(r.to) }
</script>

<template>
  <div>
    <div class="pagehead"><h1>Teendők</h1><span v-if="tab === 'appt'" class="muted">{{ fmtDate(today()) }} – {{ fmtDate(addDays(today(), 7)) }}</span>
      <div class="spacer" />
      <div class="seg"><button :class="{ on: tab === 'tasks' }" @click="tab = 'tasks'">Minden teendő ({{ taskCount }})</button><button :class="{ on: tab === 'appt' }" @click="tab = 'appt'">Emlékeztetők és kockázat<template v-if="signals.length"> ({{ signals.length }} lemondás)</template></button><button :class="{ on: tab === 'recall' }" @click="tab = 'recall'">Kontroll-felülvizsgálatok ({{ openRecalls }})</button><button :class="{ on: tab === 'todo' }" @click="tab = 'todo'">Javasolt kezelések ({{ sugs.count }})</button><button :class="{ on: tab === 'info' }" data-test="tajekoztatok-ful" @click="tab = 'info'">Jóváhagyásra váró tájékoztatók ({{ infoCount }})</button></div>
    </div>
    <template v-if="tab === 'tasks'">
      <!-- v2.29 1. pont: „Mire figyelj ma” a „Minden teendő” lista fölött; csak ha van mit mutatni, legfeljebb 5 sor -->
      <div v-if="watchList.length" class="card watch" data-test="mire-figyelj">
        <div class="watch-h">Mire figyelj ma</div>
        <div v-for="r in watchList" :key="r.key" class="watch-r click" :class="'w-' + r.kind" :data-test="'figyelj-' + r.kind" @click="goWatch(r)">
          <span class="watch-i">{{ r.icon }}</span><span class="watch-t">{{ r.text }}</span>
          <button v-if="r.hideable" class="btn sm" type="button" data-test="figyelj-lattam" @click.stop="seenRow(r)">Láttam</button>
        </div>
      </div>
      <InfoTip>Egységes teendőlista: időpont-ütközések, beosztáson kívüli időpontok, egyeztetendő időpontok (javasolt kezelések), kiküldendő tájékoztatók, az orvos jóváhagyására váró tájékoztatók, esedékes kontrollok, lemondást jelzett időpontok és a páciensek üzenetei. A raktári teendők (megrendelés, szállítás) a Raktár menüben maradnak; a „Mire figyelj ma” csoport összesítve jelzi őket.</InfoTip>
      <!-- v2.12b 3. pont F3: a szűrők egy „Szűrés” gomb mögött; a fülek maradnak -->
      <div class="row" style="margin-bottom:10px">
        <button class="btn sm" :class="{ pri: fKind || fDoc || fUrg }" type="button" data-test="szures-gomb" @click="filterOpen = !filterOpen">Szűrés<template v-if="fKind || fDoc || fUrg"> ({{ tasks.length }})</template></button>
        <template v-if="filterOpen">
        <select v-model="fKind" class="inp auto"><option value="">minden típus</option><option v-for="(v, k) in TASK_KINDS" :key="k" :value="k">{{ v.label }}</option></select>
        <select v-model="fDoc" class="inp auto"><option value="">minden orvos</option><option v-for="d in db.doctors" :key="d.id" :value="d.id">{{ d.name }}</option></select>
        <select v-model="fUrg" class="inp auto"><option value="">minden sürgősség</option><option value="urgent">sürgős</option><option value="recommended">javasolt</option><option value="later">ráér</option></select>
        </template>
      </div>
      <!-- v2.13 (v2.12 8/4): üres állapotban tömör, középre igazított kártya, nem teljes szélességű sor -->
      <div v-if="!tasks.length" class="card today-card" data-test="teendo-ures"><div class="small muted" style="text-align:center;margin:6px 0">Nincs teendő.</div></div>
      <div v-else class="card flush scroll-x fit thm th-osszef">
        <table class="t">
          <thead><tr><th>Teendő</th><th>Páciens</th><th class="hide-m">Orvos</th><th class="hide-m">Határidő</th><th>Állapot</th><th /></tr></thead>
          <tbody>
            <tr v-for="t in tasks" :key="t.key" class="click" @click="detail(t)">
              <!-- v2.12b 3. pont F2: típus-ikon + egy rövid adat (a részlet rámutatásra); F4: telefonszám rámutatásra / kattintásra (hívás) -->
              <td :title="TASK_KINDS[t.kind].label + (t.detail ? ' – ' + t.detail : '')"><span class="badge" :class="TASK_KINDS[t.kind].cls" data-test="teendo-ikon">{{ TASK_ICON[t.kind] }}</span> <b>{{ t.title }}</b><div v-if="t.kind === 'clarify'" class="small muted" data-test="teendo-elhangzott">{{ t.detail }}</div></td>
              <td><b>{{ pat(t.patientId)?.name }}</b><a v-if="pat(t.patientId)?.phone" class="tel" :href="'tel:' + pat(t.patientId)!.phone.replace(/\s/g, '')" :title="pat(t.patientId)!.phone" data-test="telefon" @click.stop>📞</a></td>
              <td class="hide-m small">{{ t.doctorId ? doctorName(db, t.doctorId) : '–' }}</td>
              <td class="hide-m nowrap" :title="URGENCY[t.urgency].label"><span :style="t.overdue ? 'color:var(--red);font-weight:700' : ''">{{ t.due ? fmtDate(t.due) : '–' }}</span></td>
              <td class="small">{{ t.status }}</td>
              <td class="nowrap" @click.stop>
                <button v-if="t.kind === 'reply'" class="btn sm" @click="done(t)">Kész</button>
                <template v-if="t.kind === 'conflict'">
                  <button class="btn sm go" @click="openConflict(t)">Megnyitás</button>
                  <select class="inp auto" style="margin-left:4px" aria-label="Áthelyezés" @change="($event.target as HTMLSelectElement).value && ui.open(BookingModal, { editId: ($event.target as HTMLSelectElement).value }); ($event.target as HTMLSelectElement).value = ''"><option value="">Áthelyezés…</option><option v-for="id in t.appts" :key="id" :value="id">{{ pnm(id) }}</option></select>
                  <select class="inp auto" style="margin-left:4px" aria-label="Emlékeztető előnézete" @change="($event.target as HTMLSelectElement).value && ui.open(MessageModal, { id: ($event.target as HTMLSelectElement).value }); ($event.target as HTMLSelectElement).value = ''"><option value="">Emlékeztető előnézete…</option><option v-for="id in t.appts" :key="id" :value="id">{{ pnm(id) }}</option></select>
                  <button class="btn sm" style="margin-left:4px" title="Az átfedés szándékos (pl. két szék, két asszisztens) – a feladat lezárul" @click="intended(t)">Szándékos átfedés</button>
                </template>
                <template v-else-if="t.kind === 'offsched'">
                  <button class="btn sm go" @click="ui.open(BookingModal, { editId: t.ref })">Áthelyezés</button>
                  <button class="btn sm" style="margin-left:4px" @click="ui.open(MessageModal, { id: t.ref })">Emlékeztető</button>
                </template>
                <button v-else class="btn sm go" @click="act(t)">{{ t.kind === 'report' ? 'Választás' : t.kind === 'clarify' ? (t.status.startsWith('orvosi') ? 'Jóváhagyás' : 'Pótlás') : t.kind === 'material' ? 'Pótlás' : t.kind === 'phone' ? 'Kész' : t.kind === 'inform' ? 'Tájékoztató' : t.kind === 'approve' ? 'Elolvasás' : t.kind === 'cancel' || t.kind === 'reply' ? 'Megnyitás' : 'Időpont' }}</button>
                <button v-if="t.kind === 'schedule' || t.kind === 'late'" class="btn sm" style="margin-left:4px" title="Kézi, udvarias üzenet: egyeztessen időpontot" @click="coord(t.patientId)">Üzenet</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <template v-else-if="tab === 'info'">
      <InfoTip>A kezelés utáni tájékoztató e-mail csak az orvos jóváhagyása után megy ki, és csak ha a páciens e-mailes értesítést kér. Ha 7 napon belül nincs jóváhagyás, az Archívumba kerül („nem került kiküldésre”) – onnan visszahozható. Tömeges jóváhagyás nincs, hogy az orvos valóban elolvassa, mi megy ki. <span class="small">(Demó: a küldés szimulált, valódi e-mail nem megy ki.)</span></InfoTip>
      <div class="row" style="margin-bottom:10px">
        <label class="small muted">Nézet:</label>
        <select v-model="actor" class="inp auto" data-test="orvos-szuro"><option v-for="d in db.doctors" :key="d.id" :value="d.id">{{ d.name }} (orvos)</option><option value="">Asszisztens – csak az állapot</option></select>
        <div class="seg"><button :class="{ on: infoView === 'pending' }" @click="infoView = 'pending'">Jóváhagyásra vár</button><button :class="{ on: infoView === 'archive' }" @click="infoView = 'archive'">Archívum</button></div>
        <span class="small muted">{{ infoList.length }} tájékoztató</span>
      </div>
      <div v-for="r in infoList" :key="r.id" class="card" style="padding:12px 14px" :data-test="'info-' + infoState(r)">
        <div class="row click" @click="openRec = openRec === r.id ? '' : r.id">
          <b>{{ pat(r.patientId)?.name }}</b><span>{{ fmtDate(r.date) }} · {{ typeNames(db, r.typeIds) || 'kezelés' }}</span><span class="small muted">{{ dName(r.doctorId) }}</span>
          <span v-if="infoState(r) === 'pending'" class="badge b-yellow">vár {{ Math.max(0, dayDiff(r.date, today())) }} napja · határidő: {{ r.patientInfo?.deadline ? fmtDate(r.patientInfo.deadline) : '–' }}</span>
          <span v-else class="badge" :class="infoState(r) === 'sent' ? 'b-green' : 'b-gray'">{{ INFO_ARCH_TEXT[infoState(r)] }}{{ infoState(r) === 'sent' && r.patientInfo?.sentAt ? ': ' + fmtDate(r.patientInfo.sentAt.slice(0, 10)) + ' · e-mail · ' + (r.patientInfo.approvedBy || '') : '' }}</span>
          <div class="spacer" /><span class="small muted">{{ openRec === r.id ? '▴' : '▾' }}</span>
        </div>
        <div v-if="openRec === r.id" style="margin-top:8px">
          <textarea v-if="editing === r.id" v-model="editText" class="inp" rows="12" style="font-size:14px;line-height:1.55" />
          <div v-else class="mail" style="white-space:pre-line;font-size:14px;line-height:1.55">{{ r.patientInfo?.text }}</div>
          <!-- v2.11c 1. pont 6.: a laikus mondatok a kiküldési előnézetben (be / ki, szakszó-jelzés) -->
          <LayCands v-if="infoState(r) === 'pending'" :record-id="r.id" :disabled="!isDoctor || editing === r.id" />
          <div v-if="r.patientInfo?.archived === 'declined' && r.patientInfo.declineReason" class="small muted">Indoklás: {{ r.patientInfo.declineReason }}</div>
          <div v-if="r.patientInfo?.log?.length" class="small muted" style="margin-top:4px"><div v-for="(l, k) in r.patientInfo.log" :key="k">{{ new Date(l.at).toLocaleString('hu-HU') }} · {{ l.by }}: {{ l.what }}</div></div>
          <div class="row" style="margin-top:8px">
            <template v-if="infoState(r) === 'pending'">
              <button class="btn go" :disabled="!isDoctor" :title="isDoctor ? '' : 'Csak az orvos hagyhatja jóvá'" data-test="jovahagyas-kuldes" @click="approveSend(r.id)">Jóváhagyás és küldés</button>
              <button v-if="editing !== r.id" class="btn" :disabled="!isDoctor" @click="startEdit(r.id)">Szerkesztés</button>
              <button v-else class="btn" @click="saveEdit(r.id)">Szerkesztés kész</button>
              <template v-if="declining === r.id"><input v-model="declineReason" class="inp" style="max-width:220px" placeholder="Indoklás (nem kötelező)"><button class="btn danger" @click="decline(r.id)">Nem szükséges – megerősítés</button></template>
              <button v-else class="btn" :disabled="!isDoctor" @click="declining = r.id">Nem szükséges</button>
            </template>
            <button v-else-if="infoState(r) === 'expired' || infoState(r) === 'declined'" class="btn" :disabled="!isDoctor" data-test="visszahozas" @click="bringBack(r.id)">Visszahozás jóváhagyásra</button>
            <button class="btn" @click="openVisit(r)">Megnyitás</button>
            <InfoTip v-if="!isDoctor">Asszisztens nézet: az állapot látszik, a jóváhagyás az orvosé.</InfoTip>
          </div>
        </div>
      </div>
      <p v-if="!infoList.length" class="muted">{{ infoView === 'pending' ? 'Nincs jóváhagyásra váró tájékoztató.' : 'Az archívum üres.' }}</p>
    </template>
    <template v-else-if="tab === 'recall'">
      <InfoTip>
        A program figyeli, kinél esedékes a rendszeres felülvizsgálat: <b>állapotfelmérés és fogkő-eltávolítás is 6 havonta</b> (alapértelmezett, később felülvizsgálandó; kezeléstípusonként a Beállítások / Kezelési csomagok lapon állítható).
        A lista két dátumot mutat: a <b>legutóbbi kezelés</b> és a <b>felülvizsgálat esedékessége</b> napját. Az üzenet sablonja a Beállításokban szerkeszthető. A küldés a demóban szimulált.
      </InfoTip>
      <div class="row" style="margin-bottom:10px"><label class="switch" :class="{ on: showBooked }" @click.prevent="showBooked = !showBooked"><i />a már foglalt időpontúak is</label><label class="switch" :class="{ on: showHidden }" @click.prevent="showHidden = !showHidden"><i />a „nem szükséges / később” jelöltek is</label></div>
      <!-- v2.13 (v2.12 8/4): üres állapotban tömör, középre igazított kártya, nem teljes szélességű sor -->
      <div v-if="!recalls.length" class="card today-card" data-test="recall-ures"><div class="small muted" style="text-align:center;margin:6px 0">Nincs esedékes felülvizsgálat a következő 45 napban.</div></div>
      <div v-else class="card flush scroll-x fit thm th-osszef">
        <table class="t">
          <thead><tr><th>Legutóbbi kezelés</th><th>Felülvizsgálat esedékes</th><th>Páciens</th><th class="hide-m">Kezelés</th><th>Állapot</th><th /></tr></thead>
          <tbody>
            <tr v-for="r in recalls" :key="r.patient.id + r.typeId">
              <td class="nowrap"><b>{{ fmtDate(r.last) }}</b><div class="small muted">{{ agoText(r.last) }}</div></td>
              <td class="nowrap"><b>{{ fmtDate(r.due) }}</b><div class="small muted">{{ r.days < 0 ? `${-r.days} napja lejárt` : r.days === 0 ? 'ma' : `${r.days} nap múlva` }}</div></td>
              <td><NuxtLink :to="`/paciensek/${r.patient.id}`"><b>{{ r.patient.name }}</b></NuxtLink><a v-if="r.patient.phone" class="tel" :href="'tel:' + r.patient.phone.replace(/\s/g, '')" :title="r.patient.phone + (r.patient.email ? ' · ' + r.patient.email : '')">📞</a></td>
              <td class="small hide-m">{{ r.typeName }}</td>
              <td>
                <span v-if="r.booked" class="badge b-green">időpontja van: {{ fmtDate(r.booked) }}</span>
                <span v-else-if="r.snoozed" class="badge b-gray">{{ r.snoozed.until ? 'elhalasztva: ' + fmtDate(r.snoozed.until) : 'nem szükséges' }}</span>
                <span v-else-if="r.noContact" class="badge b-red">Nincs elérhetőség</span>
                <template v-else>
                  <span v-if="r.invitedAt" class="badge b-blue">Kiküldve: {{ fmtDate(r.invitedAt) }} · {{ r.invitedVia.join(' + ') }}</span>
                  <span v-else class="badge" :class="STATE[r.state]![1]">{{ STATE[r.state]![0] }} · nincs kiküldve</span>
                </template>
                <div v-if="r.snoozed?.reason" class="small muted" style="margin-top:3px">{{ r.snoozed.reason }}</div>
              </td>
              <td class="nowrap">
                <template v-if="r.snoozed"><button class="btn sm" @click="office.undoSnooze(r.patient.id, r.typeId, r.last)">Visszaállítás</button></template>
                <template v-else-if="!r.booked">
                  <button class="btn sm" :class="{ pri: !r.invitedAt }" :disabled="r.noContact" :title="r.noContact ? 'Nincs elérhetőség' : ''" @click="ui.open(RecallMessageModal, { patientId: r.patient.id, typeId: r.typeId })">{{ r.invitedAt ? 'Üzenet újra' : 'Üzenet küldése' }}</button>
                  <button class="btn sm go" style="margin-left:4px" @click="ui.open(BookingModal, { patientId: r.patient.id, typeId: r.typeId })">Időpont</button>
                  <button class="btn sm" style="margin-left:4px" @click="ui.open(RecallSnoozeModal, { patientId: r.patient.id, typeId: r.typeId, last: r.last, name: r.patient.name })">Később / nem kell</button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <template v-else-if="tab === 'todo'">
      <InfoTip>
        A kezelés közben „szükséges”, „javasolt”, „kell” jelzéssel diktált, de még be nem ütemezett kezelések gyűjtőlistája az asszisztensnek: időpontot kell egyeztetni.
        Egy javaslat addig nyitott, amíg nincs hozzá időpont; ha {{ 14 }} napig (sürgősnél 3 napig) nincs megkeresés, újra jelez. Az „elvetve” állapotot csak az orvos állíthatja be.
        <span class="small">(Alapértelmezett szabályok, később felülvizsgálandók.)</span>
      </InfoTip>
      <div v-if="signals.length" class="warn" style="margin-bottom:10px">
        <b>Lemondást jelzett időpontok ({{ signals.length }}):</b> a „NEM” válasz csak jelzés, az időpont nem mondódik le automatikusan.
        <div v-for="a in signals" :key="a.id" class="row" style="padding:4px 0"><span>{{ pat(a.patientId)?.name }} · {{ fmtShort(a.date) }} {{ a.start }} · „{{ a.cancelSignal!.text }}”</span><div class="spacer" /><button class="btn sm" @click="ui.open(AppointmentModal, { id: a.id })">Megnyitás</button></div>
      </div>
      <div class="row" style="margin-bottom:10px"><div class="seg"><button :class="{ on: sugFilter === 'open' }" @click="sugFilter = 'open'">Nyitott ({{ sugs.count }})</button><button :class="{ on: sugFilter === 'all' }" @click="sugFilter = 'all'">Összes</button></div>
        <span v-if="sugs.overdueCount" class="badge b-red">{{ sugs.overdueCount }} határidőn túl</span><span v-if="sugs.followUpCount" class="badge b-yellow">{{ sugs.followUpCount }} újra jelez</span></div>
      <!-- v2.13 (v2.12 8/4): üres állapotban tömör, középre igazított kártya, nem teljes szélességű sor -->
      <div v-if="!sugList.length" class="card today-card" data-test="javaslat-ures"><div class="small muted" style="text-align:center;margin:6px 0">Nincs nyitott javasolt kezelés.</div></div>
      <div v-else class="card flush scroll-x fit thm th-osszef">
        <table class="t">
          <thead><tr><th>Páciens</th><th>Kezelés</th><th>Sürgősség</th><th class="hide-m">Határidő</th><th>Állapot</th><th class="hide-m">Becsült díj</th><th /></tr></thead>
          <tbody>
            <tr v-for="g in sugList" :key="g.id" class="click" @click="ui.open(SuggestionModal, { id: g.id })">
              <td><b>{{ pat(g.patientId)?.name }}</b><a v-if="pat(g.patientId)?.phone" class="tel" :href="'tel:' + pat(g.patientId)!.phone.replace(/\s/g, '')" :title="pat(g.patientId)!.phone" @click.stop>📞</a></td>
              <td>{{ tname(g.typeId) }}<div class="small muted">{{ g.tooth ? toothLabel(g.tooth) : '' }}{{ g.note ? ' · ' + g.note : '' }}</div></td>
              <td><span class="badge" :class="URGENCY[g.urgency].cls">{{ URGENCY[g.urgency].label }}</span></td>
              <td class="hide-m nowrap"><span :style="isOverdue(g) ? 'color:var(--red);font-weight:700' : ''">{{ g.due ? fmtDate(g.due) : '–' }}</span><div class="small muted">{{ sinceDays(g) }} napja javasolva</div></td>
              <td><span class="badge" :class="SUG_STATUS[g.status].cls">{{ SUG_STATUS[g.status].label }}</span><div v-if="needsFollowUp(g)" class="small" style="color:var(--orange)">újra megkeresendő</div><div v-if="g.callback" class="small">📞 visszahívást kért</div></td>
              <td class="hide-m nowrap">{{ fmtFt(sugFee(db, g)) }}</td>
              <td class="nowrap" @click.stop><button class="btn sm go" :disabled="g.status === 'booked' || g.status === 'done'" @click="ui.open(BookingModal, { suggestionIds: [g.id] })">Időpont</button></td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>
    <template v-else>
    <div class="kpis">
      <div class="kpi"><div class="kv-v" style="color:var(--green)">{{ list.length }}</div><div class="kv-l">időpont a következő 7 napban</div></div>
      <div class="kpi"><div class="kv-v" style="color:var(--blue)">{{ list.filter(x => x.ri.ch.length).length }}</div><div class="kv-l">kér emlékeztetőt</div></div>
      <div class="kpi"><div class="kv-v" style="color:var(--orange)">{{ list.filter(x => !!x.a.cancelSignal).length }}</div><div class="kv-l">lemondást jelzett</div></div>
      <div class="kpi"><div class="kv-v" style="color:var(--red)">{{ high.length }}</div><div class="kv-l">magas kockázatú időpont</div></div>
      <div class="kpi"><div class="kv-v" style="color:var(--pink)">{{ fmtFt(atRisk) }}</div><div class="kv-l">bevételi kitettség (díj × kockázat)</div></div>
    </div>
    <InfoTip>
      A program minden időpontra megbecsüli, mekkora eséllyel marad el: a páciens korábbi kimaradásai, 24 órán belüli lemondásai és késései, a foglalás előtti idő,
      valamint az emlékeztető alapján. Az emlékeztető <b>automatikus</b>: 3 munkanappal a kezelés előtt 10:00-kor megy (SMS és / vagy e-mail a páciens kapcsolói szerint), csak az időpontot tartalmazza, választ nem kér – a lemondás telefonon történik. Kézi küldés nincs. A <b>magas kockázatú</b> pácienseket érdemes telefonon is megkeresni.
      <span class="small">(Demó: szabályalapú becslés; az üzenetek nem mennek ki ténylegesen – az esedékes emlékeztető az alkalmazás megnyitásakor „kiküldve” jelölést kap.)</span>
    </InfoTip>
    <!-- v2.13 (v2.12 8/4): üres állapotban tömör, középre igazított kártya, nem teljes szélességű sor -->
    <div v-if="!list.length" class="card today-card" data-test="idopont-ures"><div class="small muted" style="text-align:center;margin:6px 0">Nincs időpont a következő 7 napban.</div></div>
    <div v-else class="card flush scroll-x fit thm th-osszef">
      <table class="t">
        <thead><tr><th>Időpont</th><th>Páciens</th><th class="hide-m">Kezelés</th><th class="hide-m">Díj</th><th>Értesítés</th><th>Állapot</th><th>Meg nem jelenés</th><th /></tr></thead>
        <tbody>
          <tr v-for="{ a, rk, ri, price } in list" :key="a.id" class="click" @click="ui.open(AppointmentModal, { id: a.id })">
            <td class="nowrap"><b>{{ fmtShort(a.date) }} {{ DAYS[dow(a.date) - 1]!.slice(0, 3) }}.</b> {{ a.start }}<div class="small muted">{{ doctorName(db, a.doctorId) }}</div></td>
            <td><b>{{ pat(a.patientId)?.name }}</b><a v-if="pat(a.patientId)?.phone" class="tel" :href="'tel:' + pat(a.patientId)!.phone.replace(/\s/g, '')" :title="pat(a.patientId)!.phone" @click.stop>📞</a></td>
            <td class="small hide-m">{{ typeNames(db, a.typeIds) }}</td>
            <td class="nowrap hide-m">{{ fmtFt(price) }}</td>
            <td class="small"><template v-if="ri.ch.length">{{ ri.ch.join(' + ') }}<div v-if="ri.at" class="muted">{{ fmtDT(ri.at) }}</div></template><span v-else class="muted">nem kér</span></td>
            <td><span class="badge" :class="ri.cls">{{ ri.label }}</span></td>
            <td><RiskBadge :risk="rk" /><div v-if="rk.level === 'high'" class="small" style="color:var(--red);margin-top:3px">📞 telefonos megerősítés javasolt</div></td>
            <td class="nowrap" @click.stop>
              <!-- v2.13 10. pont B: kézi emlékeztető-küldés nincs – csak az előnézet -->
              <button v-if="ri.ch.length" class="btn sm" title="Az automatikus emlékeztető előnézete" @click="ui.open(MessageModal, { id: a.id })">Előnézet</button>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    </template>
  </div>
</template>

<style scoped>
.tel { margin-left: 6px; text-decoration: none; cursor: pointer }
/* v2.29 1. pont: „Mire figyelj ma”; mobilon (iOS) kártyás nézet, a sorok egymás alatt */
.watch { padding: 10px 14px; margin-bottom: 12px }
.watch-h { font-weight: 700; margin-bottom: 4px }
.watch-r { display: flex; align-items: center; gap: 8px; padding: 6px 0; border-top: 1px solid #eef1f3 }
.watch-r:first-of-type { border-top: 0 }
.watch-i { width: 22px; text-align: center; flex: none }
.watch-t { flex: 1; min-width: 0 }
.watch-r.w-health .watch-t { color: var(--red); font-weight: 600 }
@media (max-width: 640px) {
  .watch { background: none; box-shadow: none; padding: 0; border: 0 }
  .watch-r { background: #fff; border: 1px solid #e3e8ec; border-radius: 10px; padding: 10px 12px; margin-bottom: 8px; box-shadow: var(--shadow, none) }
  .watch-r:first-of-type { border-top: 1px solid #e3e8ec }
  .watch-r.w-health { border-left: 4px solid var(--red) }
  .watch-r .btn { min-height: 36px }
}
</style>
