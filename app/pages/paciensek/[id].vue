<script setup lang="ts">
import ReportDiagModal from '~/components/modals/ReportDiagModal.vue'
import { DEMO_NOTE, FIN_LABEL, bnoDot } from '~/utils/v226'
// Ügyfélkarton: alapadatok, egészségügyi figyelmeztetés, belső megjegyzés, fogazat, fogtérkép, kezelési előzmények
import { shortMatName } from '~/utils/v222'
import { useDataStore } from '~/stores/data'
import { usePatientStore } from '~/stores/patient'
import { useTreatmentStore } from '~/stores/treatment'
import { useUiStore } from '~/stores/ui'
import { esc, fmtBirth, fmtDate, fmtFt, fmtLong, today, fmtEditAt } from '~/utils/dates'
import type { Dentition } from '~/utils/types'
import { doctorName, suggestBufferFlag, typeNames } from '~/utils/logic'
import { teethStr, toothLabel } from '~/utils/teeth'
import { STATUS_STYLE } from '~/utils/defaults'
import PatientFormModal from '~/components/modals/PatientFormModal.vue'
import BookingModal from '~/components/modals/BookingModal.vue'
import AttachmentViewer from '~/components/modals/AttachmentViewer.vue'
import PatientInfoModal from '~/components/modals/PatientInfoModal.vue'
import ClarifyModal from '~/components/modals/ClarifyModal.vue'
import { clarifyOpen } from '~/utils/clarify'
import EesztModal from '~/components/modals/EesztModal.vue'
import InvoiceModal from '~/components/modals/InvoiceModal.vue'
import ConsentModal from '~/components/modals/ConsentModal.vue'
import { useOfficeStore } from '~/stores/office'
import { tracedFor } from '~/utils/stock'
import { nextRecall } from '~/utils/office'
import { useSuggestionStore } from '~/stores/suggestion'
import { useAppointmentStore } from '~/stores/appointment'
import AppointmentModal from '~/components/modals/AppointmentModal.vue'
import SuggestionModal from '~/components/modals/SuggestionModal.vue'
import { isOverdue, sugFee, sugTotal, SUG_STATUS, URGENCY } from '~/utils/suggest'
import { apptPrice } from '~/utils/logic'
import InformModal from '~/components/modals/InformModal.vue'
import ApptRemoveModal from '~/components/modals/ApptRemoveModal.vue'
import { INFO_ARCH_TEXT, infoState } from '~/utils/v24'
import { reminderLine, reminderState } from '~/utils/v213b'
import ProSummaryView from '~/components/sum/ProSummaryView.vue'
import { visitLabel } from '~/utils/v214b'
import NotifySwitches from '~/components/NotifySwitches.vue'
import { usePerioStore } from '~/stores/perio'
import PerioChart from '~/components/PerioChart.vue'
import { perioCompare, perioLine, trendCounts } from '~/utils/perio'
import { perioOf, perioOn } from '~/utils/v212b'
import { draftDaysLeft, liveDrafts, canRestore, restorableUntil, scheduleRatio, sugSourceText, sugsOfRecord } from '~/utils/v22'

const route = useRoute()
const data = useDataStore()
const patients = usePatientStore()
const tx = useTreatmentStore()
const ui = useUiStore()
const pdf = usePdf()
const office = useOfficeStore()
const sugs = useSuggestionStore()
const ap = useAppointmentStore()
const db = computed(() => data.db)
const id = computed(() => String(route.params.id))
const p = computed(() => patients.byId(id.value))
const recs = computed(() => patients.recordsOf(id.value))
/* ---------- Kezelések almenü: következő és korábbi (13. pont) ---------- */
const fText = ref(''), fType = ref(''), fDoc = ref(''), fFrom = ref(''), fTo = ref('')
const filtered = computed(() => recs.value.filter(r =>
  (!fType.value || r.typeIds.includes(fType.value) || r.items?.some(i => i.typeId === fType.value)) && (!fDoc.value || r.doctorId === fDoc.value) &&
  (!fFrom.value || r.date >= fFrom.value) && (!fTo.value || r.date <= fTo.value) &&
  (!fText.value.trim() || (r.text + ' ' + typeNames(db.value, r.typeIds) + ' ' + r.teeth.join(' ')).toLowerCase().includes(fText.value.trim().toLowerCase()))))
const pending = computed(() => sugs.pending(id.value))
const tname = (tid: string) => db.value.types.find(x => x.id === tid)?.name || tid
const plannedLine = (a: { items?: { tooth: number | null; typeId: string }[]; typeIds: string[] }) =>
  a.items?.length ? a.items.map(i => (i.tooth ? i.tooth + ': ' : '') + tname(i.typeId)).join(' · ') : typeNames(db.value, a.typeIds)
const ORIGIN_B: Record<string, [string, string]> = { planned: ['előjegyzett', 'b-blue'], added: ['hozzáadva', 'b-yellow'], manual: ['', ''] }
const byDay = computed(() => {
  const m: Record<string, typeof recs.value> = {}
  filtered.value.forEach(r => { (m[r.date] = m[r.date] || []).push(r) })
  return Object.keys(m).sort().reverse().map(d => ({ d, list: m[d]!.sort((a, b) => a.time.localeCompare(b.time)) }))
})
const upcoming = computed(() => patients.upcoming(id.value))
const ratio = computed(() => scheduleRatio(db.value, id.value))
const deleted = computed(() => ap.deletedOf(id.value))
function restoreAppt(did: string) { const r = ap.restore(did); ui.toast(r.ok ? 'Időpont visszaállítva' : 'Nem állítható vissza: ' + r.why) }
const dKind: Record<string, string> = { delete: 'törölve', cancel: 'lemondva', merged: 'összevonva' }
const suggested = computed(() => (p.value ? patients.suggestedDentition(p.value.birth) : 'permanent'))
const statuses = computed(() => (p.value ? p.value.statuses.slice().sort((a, b) => b.date.localeCompare(a.date)) : []))
const sessHere = computed(() => tx.active && tx.s?.patientId === id.value)
const attsOf = (rid: string) => db.value.attachments.filter(a => a.recordId === rid)
const implants = computed(() => tracedFor(db.value, id.value, true))
const recall = computed(() => nextRecall(db.value, id.value))
const consents = computed(() => office.consentsOf(id.value))
const INFO: Record<string, [string, string]> = { draft: ['tájékoztató: jóváhagyásra vár', 'b-yellow'], approved: ['tájékoztató: jóváhagyva', 'b-green'], sent: ['tájékoztató elküldve', 'b-blue'] }
const lotsLine = (r: { materials: { item: string; lots?: { lot: string; expired?: boolean }[] }[] }) => r.materials.filter(m => m.lots?.length).map(m => `${shortMatName(db.value.items.find(i => i.id === m.item)?.name || '')}: ${m.lots!.map(l => l.lot + (l.expired ? ' (lejárt)' : '')).join(', ')}`).join(' · ')

async function setDent(d: Dentition) {
  if (!p.value || p.value.dentition === d) return
  const ok = await ui.confirm(`A fogtérkép ${d === 'primary' ? '<b>tejfogazatra</b> (20 fog)' : '<b>maradó fogazatra</b> (32 fog)'} vált. A váltás dátummal mentődik, a korábbi bejegyzések és státuszok megmaradnak.`, 'Váltás')
  if (!ok) return
  patients.setDentition(p.value.id, d); ui.toast('Fogazat átállítva')
}
async function newTreatment() {
  if (tx.active && !sessHere.value) {
    const ok = await ui.confirm(`Egy másik páciens kezelése (${esc(tx.patient?.name)}) még folyamatban van. Elveted, és újat indítasz?`, 'Új kezelés', true)
    if (!ok) return
    tx.cancel()
  }
  if (!sessHere.value) tx.startNew(id.value)
  navigateTo('/kezeles')
}
function edit(rid: string) { tx.editRecord(rid); navigateTo('/kezeles') }
/** v2.4 8. pont 9.: a kezelés a páciens Kezelések soráról is indítható – a „Mai feladat” összefoglaló az időpontból / az előjegyzett tételből készül */
async function startFrom(o: { apptId?: string; sugId?: string }) {
  if (tx.active) {
    if (!(await ui.confirm('Egy másik kezelés még folyamatban van. Elveted, és ezt indítod?', 'Kezelés indítása', true))) return
    tx.cancel()
  }
  if (o.apptId) tx.startFromAppointment(o.apptId); else if (o.sugId) tx.startFromSuggestion(o.sugId)
  navigateTo('/kezeles')
}
/* v2.12b 2. pont: parodontális státusz a kartonon – diagram, összevetés a korábbival (javult / romlott fogonként, színnel) */
const pe = usePerioStore()
const perios = computed(() => perioOf(db.value, id.value))
const perioSel = ref<string | null>(null)
const perioCur = computed(() => perios.value.find(e => e.id === perioSel.value) || perios.value[perios.value.length - 1] || null)
const perioPrev = computed(() => { const i = perios.value.findIndex(e => e.id === perioCur.value?.id); return i > 0 ? perios.value[i - 1]! : null })
const perioCmpOn = ref(true)
const perioCmp = computed(() => (perioCur.value && perioPrev.value ? perioCompare(perioPrev.value.teeth, perioCur.value.teeth) : {}))
const perioTr = computed(() => trendCounts(perioCmp.value))
async function newPerio() { await newTreatment(); if (tx.active) pe.start(id.value) }
/* v2.12b 3. pont D7: a bejegyzés állapotai ikonsorban (rámutatásra a szöveggel); csak a teendőt igénylő kiemelve */
const needsConsent = (r: { id: string; typeIds: string[] }) => !db.value.consents.some(c => c.recordId === r.id) && r.typeIds.some(t => ['tomes', 'gyoker', 'huzas', 'korona', 'implant'].includes(t))
const matsLine = (r: { materials: { item: string; qty: number }[] }) => r.materials.map(m => `${db.value.items.find(i => i.id === m.item)?.name || '?'} ${m.qty} ${db.value.items.find(i => i.id === m.item)?.unit || ''}`).join(' · ')
const statusSummary = (teeth: Record<string, string[]>) => {
  const c: Record<string, number> = {}
  Object.values(teeth).forEach(st => st.forEach(s => { if (s !== 'ep') c[s] = (c[s] || 0) + 1 }))
  return Object.entries(c).map(([k, v]) => `${STATUS_STYLE[k]?.label || k}: ${v}`).join(' · ') || 'minden fog ép'
}
</script>

<template>
  <div v-if="p">
    <div class="pagehead">
      <NuxtLink to="/paciensek" class="btn">‹ Páciensek</NuxtLink>
      <h1>{{ p.name }}</h1>
      <!-- v2.13 10. pont A: a bekapcsolt értesítési csatornák kis ikonja -->
      <span v-if="p.remind?.sms && p.phone" class="badge b-gray" title="SMS-értesítést kér (időpont-emlékeztető)" data-test="ikon-sms">📱</span>
      <span v-if="p.remind?.email && p.email" class="badge b-gray" title="E-mail-értesítést kér" data-test="ikon-email">✉</span>
      <HealthWarning :text="p.healthWarning" />
      <div class="spacer" />
      <button class="btn" @click="ui.open(PatientFormModal, { id: p.id })">Adatok szerkesztése</button>
      <button class="btn" @click="ui.open(BookingModal, { patientId: p.id })">Időpont foglalása</button>
      <button class="btn go" @click="newTreatment"><AppIcon name="tooth" :size="16" />{{ sessHere ? 'Folyamatban lévő kezelés' : 'Új kezelés' }}</button>
    </div>

    <!-- v2.12b 3. pont D2: 3 sor (legutóbbi kezelés, nyitott teendő, következő időpont); a figyelmeztetés csak a fejlécben (D1) -->
    <div class="card sumcard" data-test="gyors-osszefoglalo">
      <h2 style="margin:0 0 6px">✨ Gyors összefoglaló</h2>
      <PatientSummary :patient-id="p.id" brief />
    </div>

    <div v-if="suggestBufferFlag(db, p)" class="warn row">
      <span>A páciens az elmúlt 12 hónapban többször késett. Bekapcsolod a „ráhagyást igényel” jelölést? Ekkor az időpontjai után a naptár tartaléksávot hagy.</span>
      <button class="btn sm" @click="patients.update(p.id, { needsBuffer: true }); ui.toast('Bekapcsolva: ráhagyást igényel')">Bekapcsolom</button>
    </div>

    <div style="display:grid;grid-template-columns:minmax(0,380px) minmax(0,1fr);gap:18px;align-items:start" class="cardgrid">
      <div class="card">
        <h2>Alapadatok</h2>
        <div class="kv" style="grid-template-columns:128px 1fr">
          <div>Kezelő orvos</div>
          <div><b v-if="p.doctorId">{{ doctorName(db, p.doctorId) }}</b><span v-else class="badge b-yellow">nincs megadva</span> <button class="btn sm" style="margin-left:6px" @click="ui.open(PatientFormModal, { id: p.id })">Módosítás</button>
            <div v-for="l in (p.doctorLog || []).slice(-3)" :key="l.at" class="small muted">{{ fmtDate(l.at.slice(0, 10)) }}: {{ l.from ? doctorName(db, l.from) : 'nincs' }} → {{ doctorName(db, l.to) }} ({{ l.reason }})</div></div>
          <div>Születési dátum</div><div>{{ fmtBirth(p.birth) }} <span class="muted">({{ patients.age(p) }} éves)</span></div>
          <div>TAJ-szám</div><div>{{ p.taj || '–' }}</div>
          <div>Telefon</div><div>{{ p.phone }}</div>
          <div>E-mail</div><div>{{ p.email || '–' }}</div>
          <!-- v2.13 10. pont A: két értesítési kapcsoló (naplóval) -->
          <div>Értesítés</div><div><NotifySwitches :patient-id="p.id" /></div>
          <div>Lakcím</div><div>{{ p.address || '–' }}</div>
          <div>Belső megjegyzés</div><div><InternalNote :text="p.internalNote" /></div>
          <div>Ráhagyás</div>
          <div><label class="switch" :class="{ on: p.needsBuffer }" @click.prevent="patients.update(p.id, { needsBuffer: !p.needsBuffer })"><i />{{ p.needsBuffer ? 'ráhagyást igényel' : 'nem igényel' }}</label></div>
          <div>Fogazat</div>
          <div>
            <div class="seg">
              <button :class="{ on: p.dentition === 'primary' }" @click="setDent('primary')">Tejfog</button>
              <button :class="{ on: p.dentition === 'permanent' }" @click="setDent('permanent')">Maradó</button>
            </div>
            <div v-if="suggested !== p.dentition" class="small" style="color:var(--orange);margin-top:4px">A születési dátum alapján {{ suggested === 'primary' ? 'tejfogazat' : 'maradó fogazat' }} javasolt.</div>
            <div v-if="p.dentitionHistory.length > 1" class="small muted" style="margin-top:4px">
              <div v-for="h in p.dentitionHistory" :key="h.date + h.to">{{ fmtDate(h.date) }}: {{ h.to === 'primary' ? 'tejfogazat' : 'maradó fogazat' }}</div>
            </div>
          </div>
          <div>Kontroll</div>
          <div><template v-if="recall">{{ recall.typeName }}: <b :style="recall.due <= today() ? 'color:var(--red)' : ''">{{ fmtDate(recall.due) }}</b><span v-if="recall.due <= today()" class="badge b-red" style="margin-left:4px">esedékes</span></template><span v-else class="muted">–</span></div>
        </div>
      </div>
      <div class="card">
        <h2>Fogtérkép</h2>
        <ChartPanel :patient-id="p.id" />
        <details v-if="statuses.length" style="margin-top:12px">
          <summary class="small" style="cursor:pointer;font-weight:700;color:var(--slate)">Fogazati státuszok ({{ statuses.length }})</summary>
          <div v-for="s in statuses" :key="s.id" class="small" style="padding:6px 0;border-bottom:1px solid #eef1f3">
            <b>{{ fmtDate(s.date) }}</b> · {{ s.dentition === 'primary' ? 'tejfogazat' : 'maradó fogazat' }} – {{ statusSummary(s.teeth) }}<span v-if="s.note" class="muted"> · {{ s.note }}</span>
          </div>
        </details>
      </div>
    </div>

    <!-- v2.12b 2. pont: parodontális státusz (diagram, összevetés a korábbival) -->
    <div v-if="perioOn(db) && (perios.length || p.dentition === 'permanent')" class="card" data-test="karton-paro">
      <div class="row" style="margin-bottom:6px">
        <h2 style="margin:0">Parodontális státusz</h2>
        <span v-if="perioCur" class="sum-info muted" :title="perioLine(perioCur.teeth)">ⓘ</span>
        <div class="spacer" />
        <div v-if="perios.length > 1" class="seg"><button v-for="e in perios" :key="e.id" :class="{ on: e.id === perioCur?.id }" @click="perioSel = e.id">{{ fmtDate(e.date) }}</button></div>
        <span v-else-if="perioCur" class="pill">{{ fmtDate(perioCur.date) }}</span>
        <label v-if="perioPrev" class="switch" :class="{ on: perioCmpOn }" :title="`Összevetés: ${fmtDate(perioPrev.date)}`" data-test="karton-paro-osszevetes" @click.prevent="perioCmpOn = !perioCmpOn"><i /><span style="color:#1f7a3c">▲ {{ perioTr.better }}</span>&nbsp;<span style="color:#a1241a">▼ {{ perioTr.worse }}</span></label>
        <AddButton label="Paro" title="Új parodontális státusz (Kezelés képernyő)" data-test="karton-paro-uj" @click="newPerio" />
      </div>
      <PerioChart v-if="perioCur" :teeth="perioCur.teeth" :missing="perioCur.missing" :compare="perioCmpOn && perioPrev ? perioCmp : undefined" />
      <p v-else class="muted small" style="margin:0">–</p>
    </div>

    <div v-if="implants.length || consents.length" class="cardgrid2">
      <div v-if="implants.length" class="card">
        <h2>Beültetett implantátumok</h2>
        <table class="t"><thead><tr><th>Dátum</th><th>Fog</th><th>Implantátum</th><th>Gyártási szám (LOT)</th></tr></thead><tbody>
          <tr v-for="(m, i) in implants" :key="i"><td class="nowrap">{{ fmtDate(m.date) }}</td><td>{{ m.teeth.join(', ') }}</td><td>{{ m.item.name }}</td><td class="nowrap"><b>{{ m.lot }}</b></td></tr>
        </tbody></table>
        <p class="small muted" style="margin:6px 0 0">Gyártói visszahívásnál a Raktár → Lejárat és nyomon követés lapon a LOT-ra keresve megjelenik a páciens.</p>
      </div>
      <div v-if="consents.length" class="card">
        <h2>Aláírt nyilatkozatok</h2>
        <div v-for="c in consents" :key="c.id" class="row small" style="padding:6px 0;border-bottom:1px solid #eef1f3">
          <span class="badge b-green">✓</span><b>{{ c.title }}</b><span class="muted">{{ new Date(c.signedAt).toLocaleString('hu-HU') }}</span>
          <div class="spacer" /><button class="btn sm" @click="ui.open(AttachmentViewer, { id: c.attachmentId })">PDF</button>
        </div>
      </div>
    </div>

    <div class="card thm th-elozm" id="kezelesek">
      <div class="row" style="margin-bottom:6px"><h2 style="margin:0">Kezelések</h2><div class="spacer" /><button class="btn pri sm" @click="ui.open(BookingModal, { patientId: p.id })"><AppIcon name="plus" :size="14" />Új időpont / kezelés előjegyzése</button></div>
      <h3 class="thm-h th-tetel">Következő kezelések</h3>
      <div v-for="d in liveDrafts(db).filter(x => x.patientId === p!.id)" :key="d.id" class="hint row">Mentetlen diktálási piszkozat ({{ draftDaysLeft(d) }} napig marad meg) <div class="spacer" /><button class="btn sm" @click="d.appointmentId ? tx.startFromAppointment(d.appointmentId) : tx.startNew(p!.id); navigateTo('/kezeles')">Folytatás</button></div>
      <div v-for="a in upcoming" :key="a.id" class="rec" style="cursor:pointer" @click="ui.open(AppointmentModal, { id: a.id })">
        <div class="row">
          <b>{{ fmtDate(a.date) }} {{ a.start }}</b><span>{{ doctorName(db, a.doctorId) }}</span>
          <span v-if="a.cancelSignal" class="badge b-red">lemondást jelzett</span>
          <div class="spacer" /><span class="muted small" title="becsült díj">{{ fmtFt(apptPrice(db, a)) }}</span>
          <!-- v2.12b 3. pont D5: ✎ és 🗑 ikon, egy „Indítás” gomb (v2.4 11. pont: a törlés a teljes időpontot törli) -->
          <button class="btn sm ghost ic-btn" title="Szerkesztés" @click.stop="ui.open(BookingModal, { editId: a.id })">✎</button>
          <button class="btn sm ghost ic-btn" title="Törlés" data-test="sor-torles" @click.stop="ui.open(ApptRemoveModal, { id: a.id, kind: 'delete' })">🗑</button>
          <button class="btn sm go" title="Kezelés indítása" @click.stop="startFrom({ apptId: a.id })">Indítás</button>
        </div>
        <div class="small" style="margin-top:4px">{{ plannedLine(a) }}</div>
        <!-- v2.13 10. pont D: az emlékeztető állapota (ütemezve + dátum + csatorna → kiküldve) -->
        <div class="small muted" data-test="karton-emlekezteto">{{ reminderLine(reminderState(db, a)) }}</div>
        <div v-for="i in (a.items || []).filter(x => x.suggestionId)" :key="i.suggestionId" class="small muted">↳ {{ tname(i.typeId) }}{{ i.tooth ? ' · ' + i.tooth : '' }}: {{ db.suggestions.find(x => x.id === i.suggestionId) ? sugSourceText(db, db.suggestions.find(x => x.id === i.suggestionId)!) : '' }}</div>
      </div>
      <div v-for="g in pending" :key="g.id" class="rec" style="cursor:pointer;border-left:3px solid var(--orange)" @click="ui.open(SuggestionModal, { id: g.id })">
        <div class="row">
          <b>{{ tname(g.typeId) }}{{ g.tooth ? ' · ' + toothLabel(g.tooth) : '' }}</b><span class="badge" :class="URGENCY[g.urgency].cls">{{ URGENCY[g.urgency].label }}</span>
          <span class="badge" :class="SUG_STATUS[g.status].cls">{{ SUG_STATUS[g.status].label }}</span>
          <span v-if="g.due" class="small" :style="isOverdue(g) ? 'color:var(--red);font-weight:700' : ''">határidő: {{ fmtDate(g.due) }}</span>
          <div class="spacer" /><span class="muted small" title="becsült díj">{{ fmtFt(sugFee(db, g)) }}</span>
          <button class="btn sm go" @click.stop="ui.open(BookingModal, { suggestionIds: [g.id] })">Időpont</button>
          <button class="btn sm" title="Kezelés indítása" @click.stop="startFrom({ sugId: g.id })">Indítás</button>
        </div>
        <div class="small muted" style="margin-top:2px" :title="'javasolt kezelés – még nincs időpont · ' + sugSourceText(db, g)">{{ g.note || '' }}</div>
      </div>
      <div v-if="ratio.total > 1" class="small" style="margin:4px 0 8px"><span class="badge b-blue">{{ ratio.total }} javasolt tételből {{ ratio.scheduled }} ütemezve</span><span v-if="ratio.open.length" class="muted"> · {{ ratio.open.length }} még egyeztetendő</span></div>
      <div class="row" style="margin:4px 0 8px"><button v-if="pending.length" class="btn sm" @click="ui.open(InformModal, { patientId: p.id })">Egyeztetést kérő üzenet</button><button v-if="upcoming.some(a => a.items?.some(i => i.suggestionId))" class="btn sm" @click="ui.open(InformModal, { patientId: p.id, apptIds: upcoming.filter(a => a.items?.some(i => i.suggestionId)).map(a => a.id) })">Tájékoztató az időpont(ok)ról</button></div>
      <p v-if="!upcoming.length && !pending.length" class="muted small" style="margin-top:0">–</p>
      <div v-if="pending.length > 1" class="small muted" style="margin:0 0 8px" title="Javasolt, még be nem ütemezett kezelések becsült díja összesen">Σ <b>{{ fmtFt(sugTotal(db, pending)) }}</b></div>
      <template v-if="deleted.length">
        <h3 style="margin-top:16px">Törölt, lemondott és összevont időpontok</h3>
        <div v-for="d in deleted" :key="d.id" class="rec" style="opacity:.9">
          <div class="row"><b>{{ fmtDate(d.appt.date) }} {{ d.appt.start }}</b><span>{{ doctorName(db, d.appt.doctorId) }}</span><span class="badge b-gray">{{ dKind[d.kind] }}</span><span class="small muted">{{ fmtDate(d.at.slice(0, 10)) }}{{ d.by ? ' · ' + d.by : '' }}</span>
            <div class="spacer" /><button v-if="canRestore(d)" class="btn sm" @click="restoreAppt(d.id)">Visszaállítás</button><span v-else class="small muted">lejárt a visszaállítási idő</span></div>
          <div class="small muted">Ok: {{ d.reason }} · {{ d.fate }} · visszaállítható eddig: {{ fmtDate(restorableUntil(d.at)) }}</div>
        </div>
      </template>
      <h3 style="margin-top:16px">Korábbi kezelések</h3>
      <div class="row" style="margin-bottom:10px">
        <input v-model="fText" class="inp" style="max-width:200px" placeholder="Keresés a leírásban…">
        <select v-model="fType" class="inp auto"><option value="">minden kezelés</option><option v-for="t in db.types" :key="t.id" :value="t.id">{{ t.name }}</option></select>
        <select v-model="fDoc" class="inp auto"><option value="">minden orvos</option><option v-for="d in db.doctors" :key="d.id" :value="d.id">{{ d.name }}</option></select>
        <input v-model="fFrom" class="inp auto" type="date" title="-tól"><input v-model="fTo" class="inp auto" type="date" title="-ig">
      </div>
      <template v-if="byDay.length">
        <div v-for="g in byDay" :key="g.d" class="day-grp">
          <div class="dh">{{ fmtLong(g.d) }} <span class="muted small" style="font-weight:500">{{ g.list.length }} kezelés</span><div class="spacer" />
            <button v-if="g.list.some(r => r.fee)" class="btn sm ic-btn" :class="{ pri: !office.invoiceFor(p.id, g.d) }" :title="office.invoiceFor(p.id, g.d) ? 'Számla: ' + office.invoiceFor(p.id, g.d)!.no : 'Számla előkészítése'" data-test="szamla-ikon" @click="ui.open(InvoiceModal, { patientId: p.id, date: g.d })">🧾<template v-if="office.invoiceFor(p.id, g.d)"> {{ office.invoiceFor(p.id, g.d)!.no }}</template></button>
            <button class="btn sm ic-btn" title="PDF ügyfélkarton" data-test="pdf-ikon" @click="pdf.download(p.id, g.d)"><AppIcon name="download" :size="14" />PDF</button></div>
          <div v-for="r in g.list" :key="r.id" class="rec">
            <div class="row">
              <b>{{ r.time }}</b><span>{{ doctorName(db, r.doctorId) }}</span>
              <span class="badge b-gray">{{ typeNames(db, r.typeIds) || 'kezelés' }}</span>
              <span v-for="t in r.teeth" :key="t" class="tchip">{{ teethStr([t], r.surfaces) }}</span>
              <span v-if="r.visitKinds?.length && !(r.visitKinds.length === 1 && r.visitKinds[0] === 'treat')" class="badge b-purple" data-test="karton-vizit-fajta" title="A vizit fajtája (a rögzített tartalomból, a záró összesítőben jóváhagyva)">{{ visitLabel(r.visitKinds) }}</span>
              <span v-if="r.extended" class="badge b-yellow" :title="'kezelés közben bővítve' + (r.planned ? ' · tervezett: ' + teethStr(r.planned.teeth, r.planned.surfaces) : '')">＋</span>
              <div class="spacer" />
              <span v-if="r.fee" class="muted small">{{ fmtFt(r.fee) }}</span>
              <button class="btn sm ghost ic-btn" title="Szerkesztés" @click="edit(r.id)">✎</button>
            </div>
            <div v-if="r.items?.length" class="small" style="margin-top:6px">
              <span v-for="i in r.items" :key="i.id" class="tchip" :style="i.state === 'postponed' ? 'opacity:.55;text-decoration:line-through' : ''" :title="i.state === 'postponed' ? 'elhalasztva' : ''">
                {{ i.tooth ? i.tooth + ': ' : '' }}{{ tname(i.typeId) }}<template v-if="i.shade"> · {{ i.shade }} fogszín</template><template v-if="i.fee && i.state === 'done'"> · {{ fmtFt(i.fee) }}</template>
              </span>
            </div>
            <div v-if="sugsOfRecord(db, r.id).length" class="small" style="margin-top:4px;color:var(--orange)" :title="sugsOfRecord(db, r.id).map(x => tname(x.s.typeId) + (x.s.tooth ? ' · ' + x.s.tooth : '') + ' – ' + x.where).join('\n')">↳ <a v-for="x in sugsOfRecord(db, r.id)" :key="x.s.id" style="cursor:pointer;margin-right:8px" @click="ui.open(SuggestionModal, { id: x.s.id })">{{ tname(x.s.typeId) }}{{ x.s.tooth ? ' · ' + x.s.tooth : '' }}</a></div>
            <div v-for="(n, k) in (r.notDone || [])" :key="'nd' + k" class="small" style="color:#a1241a">Nem történt meg: {{ tname(n.typeId) }}{{ n.tooth ? ' (' + n.tooth + ')' : '' }}{{ n.note ? ' – ' + n.note : '' }}</div>
            <!-- v2.13 9. pont: a jóváhagyott szakmai összefoglaló (AI-jelöléssel) felül; alatta a tételes összefoglaló; 2. pont: jóváhagyási napló -->
            <!-- B-150: utólag változott tételeknél az elavult AI-szöveg nem látszik (újragenerálódik; hibánál a tételes összefoglaló érvényes) -->
            <ProSummaryView v-if="r.summary?.pro || r.summary?.approval" :pro="r.summary.proRegen ? undefined : r.summary.pro" :approval="r.summary.approval" />
            <div v-if="r.summary?.proRegen" class="small muted" data-test="szakmai-osszefoglalo-frissul">{{ r.summary.proRegen === 'run' ? 'Szakmai összefoglaló frissül…' : 'A szakmai összefoglaló nem frissült (AI nem elérhető) – a tételes összefoglaló érvényes.' }}</div>
            <div v-if="r.summary?.text" class="small" style="white-space:pre-line;background:#f6f9fb;border-radius:8px;padding:6px 10px;margin:4px 0" data-test="kezelesi-osszefoglalo-karton">{{ r.summary.text }}</div>
            <p v-else-if="r.text">{{ r.text }}</p>
            <!-- v2.26a 8. pont 6.: a jóváhagyáskor rögzült Jelentés visszanézhető; a hiányzó diagnózis itt is pótolható -->
            <details v-if="r.report?.rows.length" class="small rep-saved" data-test="karton-jelentes">
              <summary>Jelentés ({{ FIN_LABEL[r.report.fin] }}) {{ r.report.rows.some(x => x.missing?.length) ? '⚠' : '✓' }} <span class="muted">· {{ DEMO_NOTE }}</span></summary>
              <div v-for="(x, k) in r.report.rows" :key="k" class="rep-row" :style="x.none ? 'opacity:.55' : ''">
                <b>{{ x.tooth || '–' }}</b>{{ x.surfaces.length ? ' ' + x.surfaces.join('') : '' }} · {{ x.typeName }}
                <template v-if="x.none"> · nem jelentendő kód</template>
                <template v-else>
                  <template v-if="r.report.fin === 'neak'"> · {{ x.neak ? x.neak + ' ' + (x.neakName || '') : '⚠ NEAK-kód hiányzik' }}</template>
                  · <template v-if="x.bno">{{ bnoDot(x.bno) }} {{ x.bnoName }}</template><button v-else class="btn sm" type="button" data-test="karton-jelentes-diag" @click="ui.open(ReportDiagModal, { recordId: r.id, idx: k })">⚠ diagnózis…</button>
                </template>
              </div>
            </details>
            <!-- v2.12b 3. pont D7: állapotok ikonsorban (rámutatásra szöveg); csak a teendőt igénylő kiemelve -->
            <div class="row small rec-ic" style="margin:6px 0 2px;gap:6px" data-test="allapot-ikonsor">
              <button class="badge as-btn" :class="r.eeszt?.status === 'sent' ? 'b-gray' : 'b-yellow'" :title="r.eeszt?.status === 'sent' ? 'EESZT: beküldve' : 'EESZT: beküldésre vár'" @click="ui.open(EesztModal, { recordId: r.id })">EESZT {{ r.eeszt?.status === 'sent' ? '✓' : '⏳' }}</button>
              <NuxtLink v-if="infoState(r) !== 'none'" class="badge" :class="infoState(r) === 'pending' ? 'b-yellow' : 'b-gray'" to="/emlekeztetok?tab=info" :title="infoState(r) === 'pending' ? 'Tájékoztató: az orvos jóváhagyására vár (Teendők)' : infoState(r) === 'sent' ? 'Tájékoztató kiküldve' + (r.patientInfo?.sentAt ? ': ' + fmtDate(r.patientInfo.sentAt.slice(0, 10)) : '') : 'Tájékoztató: ' + INFO_ARCH_TEXT[infoState(r)]">✉ {{ infoState(r) === 'pending' ? '⏳' : '✓' }}</NuxtLink>
              <button v-else class="badge as-btn" :class="r.patientInfo?.status === 'sent' ? 'b-gray' : 'b-yellow'" :title="r.patientInfo?.status === 'sent' ? INFO.sent![0] : 'Páciensnek küldés' + (r.patientInfo ? ' · ' + INFO[r.patientInfo.status]![0] : '')" data-test="paciensnek-kuldes" @click="ui.open(PatientInfoModal, { recordId: r.id })">✉ {{ r.patientInfo?.status === 'sent' ? '✓' : '⏳' }}</button>
              <span v-if="r.sterBatch" class="badge b-gray" :title="'Sterilizálási tétel: ' + r.sterBatch">♨</span>
              <button v-if="needsConsent(r)" class="badge as-btn b-red" title="Nyilatkozat aláíratása" @click="ui.open(ConsentModal, { patientId: p.id, recordId: r.id, typeIds: r.typeIds, teeth: r.teeth, doctorId: r.doctorId })">✍ ⚠</button>
              <span v-else-if="db.consents.some(c => c.recordId === r.id)" class="badge b-gray" title="Nyilatkozat aláírva">✍ ✓</span>
            </div>
            <!-- v2.12b 3. pont D6: anyagok, LOT, anyagköltség és a nyers diktálás összecsukva -->
            <details v-if="r.materials.length || lotsLine(r) || (r.summary?.text && r.text) || r.planned?.teeth.length" class="rec-more">
              <summary class="small muted" title="Anyagok, LOT, anyagköltség, diktálás">…</summary>
              <div class="mats th-anyag" style="margin-top:4px">{{ matsLine(r) || '–' }}</div>
              <div v-if="lotsLine(r)" class="small muted">LOT: {{ lotsLine(r) }}</div>
              <div v-if="r.materials.some(m => m.cost)" class="small muted">anyagköltség: {{ fmtFt(r.materials.reduce((s, m) => s + (m.cost || 0), 0)) }}</div>
              <div v-if="r.planned?.teeth.length" class="small muted">Tervezett: {{ teethStr(r.planned.teeth, r.planned.surfaces) }} · kezelt: {{ teethStr(r.teeth, r.surfaces) }}</div>
              <p v-if="r.summary?.text && r.text" class="small" style="margin:4px 0">{{ r.text }}</p>
            </details>
            <!-- v2.25 5. pont 1a.: tisztázandó tétel az elhangzott szöveggel – díj és készletlevonás nélkül, pótlásig és orvosi jóváhagyásig -->
            <template v-for="c in (r.clarify || [])" :key="c.id">
              <div v-if="clarifyOpen(c)" class="row small clar" data-test="karton-tisztazando"><span class="badge b-yellow">Tisztázandó</span><span><b>{{ c.title }}</b> „{{ c.heard }}”</span><div class="spacer" /><button class="btn sm go" type="button" @click="ui.open(ClarifyModal, { recordId: r.id, id: c.id })">{{ c.filled ? 'Jóváhagyás' : 'Pótlás' }}</button></div>
              <div v-else-if="c.approved" class="small muted" data-test="karton-tisztazva">✓ Orvos jóváhagyta: {{ c.title }} „{{ c.heard }}” · {{ c.approved.by }}</div>
            </template>
            <div v-for="(m, k) in (r.reviewMarks || [])" :key="'rv' + k" class="small" style="color:#8a5a00" data-test="atnezendo">⚑ {{ m }}</div>
            <div v-if="r.editLog?.length" class="small muted">Utólag módosítva: {{ r.editLog.map(e => fmtEditAt(e) + (e.by ? ' · ' + e.by : '')).join('; ') }}</div>
            <div v-if="attsOf(r.id).length" class="att-list">
              <AttachmentCard v-for="a in attsOf(r.id)" :key="a.id" :a="a" @open="ui.open(AttachmentViewer, { id: a.id })" />
            </div>
          </div>
        </div>
      </template>
      <p v-else class="muted">Még nincs rögzített kezelés.</p>
    </div>
  </div>
  <div v-else class="card">Nincs ilyen páciens. <NuxtLink to="/paciensek">Vissza a páciensekhez</NuxtLink></div>
</template>

<style scoped>
@media (max-width: 1000px) { .cardgrid { grid-template-columns: 1fr !important } }
.cardgrid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); gap: 18px }
.clar { gap: 8px; margin: 6px 0; padding: 6px 10px; background: #fffaf0; border-radius: 8px; align-items: center }
.as-btn { border: 0; cursor: pointer; font-family: inherit; line-height: 1.4 }
.ic-btn { min-width: 34px; justify-content: center }
.rep-saved { margin: 4px 0 } .rep-saved > summary { cursor: pointer; font-weight: 700; color: var(--slate) } .rep-row { padding: 3px 0 3px 10px; overflow-wrap: anywhere }
.rec-more > summary { cursor: pointer; list-style: none; display: inline-block; padding: 0 6px; border-radius: 6px }
.rec-more > summary:hover { background: #eef1f4 }
.sum-info { cursor: help; font-size: 15px }
</style>
