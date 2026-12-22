<script setup lang="ts">
// Beállítások négy lapon: Klinika, Értesítések, Kezelési csomagok, Anyag-törzsadatok (spec 2.3.2)
import { useDataStore } from '~/stores/data'
import { useInventoryStore } from '~/stores/inventory'
import { useUiStore } from '~/stores/ui'
import { useTreatmentStore } from '~/stores/treatment'
import { fmtDate, fmtFt, fmtPrice, parseKw, today } from '~/utils/dates'
import { defaultNotify } from '~/utils/defaults'
import { fillRemind, remindTplIssues, smsCountText, smsSegments } from '~/utils/v213b'
import { fillTpl, futureAppts } from '~/utils/logic'
import { APP_VERSION, SPEC } from '~/utils/meta'
import { CONSENT_TPL } from '~/utils/office'
import { codeTables, DEFAULT_SYNONYMS, setSynonyms } from '~/utils/codesets'
import { defaultRecallTemplates, SUGGEST_TPL } from '~/utils/defaults'
import { uid } from '~/utils/dates'
import ItemModal from '~/components/modals/ItemModal.vue'
import NewItemModal from '~/components/modals/NewItemModal.vue'
import CodesPanel from '~/components/dict/CodesPanel.vue'
import DictSettings from '~/components/dict/DictSettings.vue'
import DictTrain from '~/components/dict/DictTrain.vue'
import ClinicSchedule from '~/components/clinic/ClinicSchedule.vue'
import SumSettings from '~/components/sum/SumSettings.vue'
import ConflictList from '~/components/sum/ConflictList.vue'
import { REQ_FIELDS, REQ_LABEL, type ReqField } from '~/utils/v211b'
import { GROUPS, OWN_GROUP, FEE_CLASS, catalogIndex, groupOf } from '~/utils/v219'
// v2.4 12. pont D: a Diktálás-labor csak a teszt / fejlesztői buildben létezik (a main buildből a kód kimarad)
const DictLab = __MOLIO_DEV__ ? defineAsyncComponent(() => import('~/components/dev/DictLab.vue')) : null

// v2.20 1. pont: a demóadatok gombjai – csak a teszt / fejlesztői buildben
const DemoData = __MOLIO_DEV__ ? defineAsyncComponent(() => import('~/components/dev/DemoData.vue')) : null
const data = useDataStore()
const inv = useInventoryStore()
const ui = useUiStore()
const tx = useTreatmentStore()
const db = computed(() => data.db)
const st = computed(() => db.value.settings)
const route = useRoute()
const TABS = ['clinic', 'notify', 'pkg', 'codes', 'dict', 'train', 'lab', 'master', 'integr'] as const
const okTab = (v: unknown) => (TABS as readonly string[]).includes(String(v)) && (v !== 'lab' || ui.devView)
const tab = ref<typeof TABS[number]>(okTab(route.query.tab) ? String(route.query.tab) as typeof TABS[number] : 'clinic')
watch(() => ui.devView, on => { if (!on && tab.value === 'lab') tab.value = 'clinic' })
watch(() => route.query.tab, v => { if (okTab(v)) tab.value = String(v) as typeof TABS[number] })
const pkgSel = ref(db.value.types[0]?.id || '')
/** v2.19a: a kezeléstípusok a díjlista csoportjai szerint (a változatok is külön szerkeszthetők) */
const pkgGroups = computed(() => [...GROUPS, OWN_GROUP].map(g => ({ ...g, types: db.value.types.filter(x => groupOf(x) === g.id).sort((a, b) => catalogIndex(a) - catalogIndex(b)) })).filter(g => g.types.length))
const t = computed(() => db.value.types.find(x => x.id === pkgSel.value))
const hours = Array.from({ length: 17 }, (_, i) => i + 6)
const saved = () => ui.toast('Mentve')

const sample = computed(() => futureAppts(db.value)[0] || { patientId: db.value.patients[0]!.id, doctorId: db.value.doctors[0]!.id, date: today(), start: '10:00', typeIds: [db.value.types[0]!.id] })
function resetTpl() { const d = defaultNotify(); Object.assign(st.value.notify, { smsTpl: d.smsTpl, mailSubj: d.mailSubj, mailTpl: d.mailTpl }); saved() }
void fillTpl

function addRecallTpl() { st.value.recallTemplates.push({ id: uid(), name: 'Új sablon', text: 'Kedves {név}! ' }); saved() }
function delRecallTpl(id: string) { if (st.value.recallTemplates.length <= 1) { ui.toast('Legalább egy sablon kell.'); return } st.value.recallTemplates = st.value.recallTemplates.filter(x => x.id !== id); saved() }
function resetRecallTpl() { st.value.recallTemplates = defaultRecallTemplates(); st.value.suggestTemplate = SUGGEST_TPL; saved() }
/** v2.11b 9. pont 1.: a kezeléstípus elvárt adatai (teljességi ellenőrzés) */
function toggleReq(t: { required?: ReqField[] }, f: ReqField) { const l = t.required || []; t.required = l.includes(f) ? l.filter(x => x !== f) : [...l, f]; saved() }
function setKw(obj: { kw: string[] }, v: string) { obj.kw = parseKw(v); saved() }
function addType() { const n = inv.addType(); pkgSel.value = n.id; ui.toast('Új kezeléstípus létrehozva – add meg a nevét és a csomagját') }
async function delType(id: string) {
  const err = inv.deleteTypeCheck(id); if (err) { ui.toast(err); return }
  if (!(await ui.confirm('Törlöd ezt a kezeléstípust?', 'Törlés', true))) return
  inv.deleteType(id); pkgSel.value = db.value.types[0]?.id || ''
}
function addMat(id: string) { if (!t.value || !id) return; t.value.mats.push({ item: id, qty: 1, per: 'visit' }); saved() }
function togglePriceBySurf(on: boolean) {
  if (!t.value) return
  if (on) { t.value.priceBySurf = [t.value.price || 25000, Math.round((t.value.price || 25000) * 1.28), Math.round((t.value.price || 25000) * 1.52)]; t.value.needsSurface = true }
  else { t.value.priceBySurf = null; t.value.needsSurface = false }
  saved()
}
async function delItem(id: string) {
  const err = inv.deleteItemCheck(id); if (err) { ui.toast(err); return }
  const it = inv.itemById(id)
  if (!(await ui.confirm(`Törlöd ezt az anyagot a törzsadatokból: <b>${it?.name}</b>?`, 'Törlés', true))) return
  inv.deleteItem(id); ui.toast('Anyag törölve')
}
async function resetDemo() {
  if (!(await ui.confirm('Minden adat visszaáll a kiinduló mintaadatokra. A saját felvitt páciensek, időpontok, kezelések és csatolmányok törlődnek. Folytatod?', 'Visszaállítás', true))) return
  tx.cancel(); await data.reset(); ui.toast('Visszaállítva alaphelyzetbe'); navigateTo('/')
}
</script>

<template>
  <div>
    <div class="pagehead">
      <h1>Beállítások</h1>
      <div class="spacer" />
      <div class="seg scroll-x" style="max-width:100%">
        <button :class="{ on: tab === 'clinic' }" @click="tab = 'clinic'">Klinika</button>
        <button :class="{ on: tab === 'notify' }" @click="tab = 'notify'">Értesítések</button>
        <button :class="{ on: tab === 'pkg' }" @click="tab = 'pkg'">Kezelési csomagok</button>
        <button :class="{ on: tab === 'codes' }" @click="tab = 'codes'">Kódtáblák és szinonimák</button>
 <button :class="{ on: tab === 'dict' }" @click="tab = 'dict'">Diktálás</button>
        <button :class="{ on: tab === 'train' }" @click="tab = 'train'">Diktálás betanítása</button>
        <button v-if="DictLab && ui.devView" :class="{ on: tab === 'lab' }" data-test="labor-ful" @click="tab = 'lab'">Diktálás-labor</button>
        <button :class="{ on: tab === 'master' }" @click="tab = 'master'">Anyag-törzsadatok</button>
        <button :class="{ on: tab === 'integr' }" @click="tab = 'integr'">Kapcsolatok</button>
      </div>
    </div>

    <!-- v2.4 1. pont: a bemutató-tájékoztató felirat csak a Diktálás lapon jelenik meg (a betanítás és a súgó képernyőkről kikerült) -->
    <!-- v2.4 22. pont: a Súgó és kézikönyv a fejléc helyett innen, egy sorból érhető el -->
    <NuxtLink to="/sugo" class="card row" style="text-decoration:none;color:inherit;padding:10px 14px;margin-bottom:12px" data-test="sugo-sor"><b>? Súgó és kézikönyv</b><div class="spacer" /><span>→</span></NuxtLink>

    <!-- klinika -->
    <template v-if="tab === 'clinic'">
      <div class="card">
        <h2>Klinika</h2>
        <div class="grid3">
          <div class="field"><label class="f">Név</label><input v-model.lazy="st.clinic" class="inp" @change="saved"></div>
          <div class="field"><label class="f">Cím</label><input v-model.lazy="st.address" class="inp" @change="saved"></div>
          <div class="field"><label class="f">Telefon</label><input v-model.lazy="st.phone" class="inp" @change="saved"></div>
          <div class="field"><label class="f">Naptár első sávja <InfoTip>A rendelési időt a beosztás adja.</InfoTip></label><select v-model.number="st.startHour" class="inp" @change="saved"><option v-for="h in hours" :key="h" :value="h">{{ h }}:00</option></select></div>
          <div class="field"><label class="f">Naptár utolsó sávja</label><select v-model.number="st.endHour" class="inp" @change="saved"><option v-for="h in hours" :key="h" :value="h">{{ h }}:00</option></select></div>
          <div class="field"><label class="f">Előrejelzési ablak</label><input class="inp" value="60 nap (2 hónap)" disabled></div>
          <div class="field"><label class="f">Tejfogazat javaslata ennyi éves kor alatt</label><input v-model.number="st.primaryAgeLimit" class="inp" type="number" min="1" max="18" @change="saved"></div>
          <div class="field"><label class="f">Ráhagyás a megjelölt pácienseknél</label><select v-model.number="st.patientBuffer" class="inp" @change="saved"><option :value="30">30 perc</option><option :value="60">60 perc</option></select></div>
          <div v-if="db.sites[0]" class="field"><label class="f">Finanszírozás alapértéke (telephely) <InfoTip>A Kezelés képernyő „Jelentés” füle ennek megfelelően mutatja az EESZT-hez (magán) vagy a NEAK-jelentéshez szükséges adatokat; a kezelésnél egy kattintással átváltható.</InfoTip></label><select v-model="db.sites[0].fin" class="inp" data-test="beallitas-finanszirozas" @change="saved"><option value="magan">magán</option><option value="neak">NEAK</option></select></div>
          <div class="field"><label class="f">Szervezet</label><input class="inp" :value="`${db.company.name} · ${db.sites[0]?.name} · ${(db.rooms.find(r => r.active !== false) || db.rooms[0])?.name}`" disabled></div>
        </div>
        <InfoTip>A cím és a telefonszám az értesítő üzenetek sablonjaiban szerepel. A demó egy céget és egy telephelyet kezel; a több telephely a későbbi verzió része (az adatmodell már előkészített).</InfoTip>
      </div>
      <ClinicSchedule />
      <SumSettings />
      <component :is="DemoData" v-if="DemoData && ui.devView" />
      <div class="card">
        <h2>Demó adatai</h2>
        <InfoTip>A mintaadatok {{ fmtDate(db.seededAt) }}-án készültek ehhez a böngészőhöz. Az adatok csak ezen az eszközön és ebben a böngészőben tárolódnak.</InfoTip>
        <div class="row"><button class="btn danger" @click="resetDemo">Visszaállítás alaphelyzetbe</button><NuxtLink to="/nevjegy" class="btn">Névjegy és verzió</NuxtLink><NuxtLink to="/sugo" class="btn">Kézikönyv (PDF)</NuxtLink><span class="small muted">Molio {{ APP_VERSION }} · {{ SPEC.title }}</span></div>
      </div>
      <div class="card">
        <h2>Névjegy / Verzió</h2>
        <VersionBlock />
      </div>
    </template>

    <!-- értesítések -->
    <template v-else-if="tab === 'notify'">
      <div class="card">
        <h2>Időpont-emlékeztető</h2>
        <!-- v2.13 10–11. pont: automatikus, 3 munkanappal előtte 10:00-kor; a csatornát a páciens két kapcsolója dönti el -->
        <InfoTip>Az emlékeztető <b>automatikus</b>: a tervezett kezelés előtt <b>3 munkanappal, 10:00-kor</b> megy ki, időpontonként egyszer (a hétvége és a munkaszüneti napok kimaradnak, az áthelyezett szombati munkanap munkanapnak számít). 3 munkanapnál rövidebb idővel foglalt időpontra nem megy. A csatornát a páciens adatlapján lévő két kapcsoló dönti el (SMS-értesítést kér / e-mail-értesítést kér); új páciensnél SMS be (ha van telefonszám), e-mail ki. Az SMS csak időpont-emlékeztető; a szöveg a cég nevével kezdődik, a kezelés nevét nem tartalmazza, lemondás telefonon. <span class="small">(Demó: valódi SMS / e-mail nem megy ki.)</span></InfoTip>
      </div>
      <div class="card">
        <h2>Üzenetsablon – emlékeztető</h2>
        <InfoTip>Mezők: {cégnév} {dátum} (évvel) {dátum rövid} (év nélkül) {nap} {idő} {orvos} {telefon} {cím}. A {kezelés} (egészségügyi adat) nem használható – a kitöltés üresen hagyja.</InfoTip>
        <div class="grid2">
          <div>
            <div class="field"><label class="f">Emlékeztető szövege (SMS és e-mail) <span class="n">({{ smsCountText(smsSegments(fillRemind(db, st.notify.smsTpl, sample))) }} a mintával)</span></label><textarea v-model.lazy="st.notify.smsTpl" class="inp" rows="4" data-test="emlekezteto-sablon" @change="saved" /></div>
            <div v-if="remindTplIssues(st.notify.smsTpl).length" class="warn">A sablonban egészségügyi adat mező van: {{ remindTplIssues(st.notify.smsTpl).map(k => '{' + k + '}').join(', ') }} – az emlékeztető csak időpontot tartalmazhat, ezért ez üresen marad.</div>
            <div v-if="smsSegments(fillRemind(db, st.notify.smsTpl, sample)).level === 'over'" class="warn" data-test="sms-tul-hosszu">Több mint 2 SMS-szegmens – rövidítsd a szöveget (cél 1, legfeljebb 2 szegmens).</div>
            <div class="field"><label class="f">E-mail tárgya</label><input v-model.lazy="st.notify.mailSubj" class="inp" @change="saved"></div>
          </div>
          <div>
            <label class="f">Előnézet (a következő időpont adataival)</label>
            <div class="sms">{{ fillRemind(db, st.notify.smsTpl, sample) }}</div>
            <div class="small muted">{{ smsCountText(smsSegments(fillRemind(db, st.notify.smsTpl, sample))) }}</div>
            <div class="mail" style="margin-top:12px"><b>{{ fillRemind(db, st.notify.mailSubj, sample) }}</b><hr><span style="white-space:pre-line">{{ fillRemind(db, st.notify.smsTpl, sample) }}</span></div>
          </div>
        </div>
        <div class="row"><div class="spacer" /><button class="btn sm" @click="resetTpl">Sablonok visszaállítása</button></div>
      </div>
      <div class="card">
        <div class="row"><h2 style="margin:0">Kontroll-felülvizsgálati üzenetsablonok</h2><div class="spacer" /><AddButton label="Új sablon" @click="addRecallTpl" /><button class="btn sm" @click="resetRecallTpl">Alapértékek</button></div>
        <InfoTip>Mezők: {név} {mennyi ideje} {kezelés dátuma} {kezelés} {felülvizsgálat} {telefon} {klinika}. A küldéskor sablon választható és a szöveg javítható. (Admin beállítás.)</InfoTip>
        <div v-for="tp in st.recallTemplates" :key="tp.id" class="field" style="border-top:1px solid #eef1f3;padding-top:8px">
          <div class="row"><input v-model.lazy="tp.name" class="inp" style="max-width:300px;font-weight:700" @change="saved"><div class="spacer" /><button class="btn sm danger" @click="delRecallTpl(tp.id)">Törlés</button></div>
          <textarea v-model.lazy="tp.text" class="inp" rows="3" style="margin-top:6px" @change="saved" />
        </div>
        <div class="field"><label class="f">Javasolt kezelés – időpontegyeztetés üzenete <span class="n">({név} {kezelés} {fogak} {telefon} {klinika})</span></label><textarea v-model.lazy="st.suggestTemplate" class="inp" rows="3" @change="saved" /></div>
      </div>
    </template>

    <!-- kódtáblák és szinonimák (v2.1 5. pont; v2.3 2–5., 10., 13., 15. pont) -->
    <template v-else-if="tab === 'codes'"><CodesPanel /><ConflictList /></template>
    <template v-else-if="tab === 'dict'">
      <!-- v2.12b 2. pont 0.: a parodontális státusz nem kötelező funkció – kikapcsolva a mód nem jelenik meg -->
      <div class="card row" data-test="paro-beallitas">
        <b>Parodontális státusz</b><InfoTip>Külön diktálási mód a Kezelés képernyőn („Paro-státusz” gomb vagy a „parodontális státusz” parancs): tasakmélység hat ponton, vérzés, mozgathatóság. Kikapcsolva a mód és a karton parodontális kártyája nem jelenik meg.</InfoTip>
        <div class="spacer" />
        <label class="switch" :class="{ on: st.perioEnabled !== false }" @click.prevent="st.perioEnabled = st.perioEnabled === false; saved()"><i />{{ st.perioEnabled !== false ? 'be' : 'ki' }}</label>
      </div>
      <DictSettings />
    </template>
    <template v-else-if="tab === 'train'"><DictTrain /></template>
    <template v-else-if="tab === 'lab' && DictLab && ui.devView"><component :is="DictLab" /></template>

    <!-- kezelési csomagok -->
    <template v-else-if="tab === 'pkg'">
      <div class="card">
        <div class="row" style="margin-bottom:14px">
          <h2 style="margin:0">Kezelési csomag</h2>
          <select v-model="pkgSel" class="inp auto" style="min-width:260px;font-weight:700"><optgroup v-for="g in pkgGroups" :key="g.id" :label="g.name"><option v-for="x in g.types" :key="x.id" :value="x.id">{{ x.name }}</option></optgroup></select>
          <div class="spacer" />
          <AddButton label="Új kezeléstípus" @click="addType" />
          <button v-if="t" class="btn danger" @click="delType(t.id)">Törlés</button>
        </div>
        <InfoTip><b>Alkalmanként</b>: egyszer kerül a javaslatba (pl. kesztyű). <b>Foganként</b>: a kezelt fogak számával szorzódik. <b>Felszínenként</b>: a kezelt felszínek számával szorzódik (pl. kompozit, bond).</InfoTip>
        <div v-if="t" class="pkg-card" :style="`border-left-color:${t.color}`">
          <div class="grid3">
            <div class="field"><label class="f">Kezelés neve</label><input v-model.lazy="t.name" class="inp" @change="saved"></div>
            <div class="field"><label class="f">Alapidő</label><select v-model.number="t.dur" class="inp" @change="saved"><option v-for="m in [10, 15, 20, 30, 45, 60, 90, 120, 150, 180]" :key="m" :value="m">{{ m }} perc</option></select></div>
            <div class="field"><label class="f">Ráhagyási idő utána</label><select v-model.number="t.buffer" class="inp" @change="saved"><option :value="0">nincs</option><option :value="30">30 perc</option><option :value="60">60 perc</option></select></div>
            <div class="field">
              <label class="f">Díj</label>
              <label class="switch" :class="{ on: !!t.priceBySurf }" style="margin-bottom:6px" @click.prevent="togglePriceBySurf(!t.priceBySurf)"><i />felszínszám szerint (felszín kötelező)</label>
              <input v-if="!t.priceBySurf && !t.byTooth" v-model.number="t.price" class="inp" type="number" min="0" step="1000" @change="saved">
            </div>
            <template v-if="t.byTooth && !t.priceBySurf">
              <div v-for="(l, k) in FEE_CLASS" :key="l" class="field"><label class="f">{{ l }} (Ft)</label><input v-model.number="t.byTooth[k]" class="inp" type="number" step="1000" @change="saved"></div>
            </template>
            <template v-if="t.priceBySurf">
              <div class="field"><label class="f">1 felszín (Ft)</label><input v-model.number="t.priceBySurf[0]" class="inp" type="number" step="1000" @change="saved"></div>
              <div class="field"><label class="f">2 felszín (Ft)</label><input v-model.number="t.priceBySurf[1]" class="inp" type="number" step="1000" @change="saved"></div>
              <div class="field"><label class="f">3 vagy több felszín (Ft)</label><input v-model.number="t.priceBySurf[2]" class="inp" type="number" step="1000" @change="saved"></div>
            </template>
            <div class="field"><label class="f">Kontroll-meghívó (recall)</label><select v-model.number="t.recallMonths" class="inp" @change="saved"><option :value="0">nincs</option><option v-for="m in [3, 4, 6, 9, 12, 18, 24]" :key="m" :value="m">{{ m }} hónap múlva</option></select></div>
            <div class="field"><label class="f">Beleegyező nyilatkozat sablonja</label><select v-model="t.consent" class="inp" @change="saved"><option :value="undefined">általános</option><option v-for="(c, k) in CONSENT_TPL" :key="k" :value="k">{{ c.title.replace('Beleegyező nyilatkozat – ', '') }}</option></select></div>
            <div class="field"><label class="f">Szín a fogtérképen</label><input v-model.lazy="t.color" class="inp" type="color" style="padding:4px;height:40px" @change="saved"></div>
            <div class="field" style="grid-column:1 / -1" data-test="elvart-adatok"><label class="f">Elvárt adatok a kezelési összefoglalóban <InfoTip>Ha hiányzik, az összefoglaló alján „Hiányzik:” sor jelzi; a mentést nem akadályozza.</InfoTip></label>
              <div class="row" style="gap:6px;flex-wrap:wrap"><label v-for="f in REQ_FIELDS" :key="f" class="switch" :class="{ on: (t.required || []).includes(f) }" @click.prevent="toggleReq(t, f)"><i />{{ REQ_LABEL[f] }}</label></div></div>
            <div class="field" style="grid-column:1 / -1"><label class="f">Kulcsszavak a diktáláshoz <InfoTip>Vesszővel elválasztva; a * minden ragozott alakra illik.</InfoTip></label><input class="inp" :value="t.kw.join(', ')" @change="setKw(t, ($event.target as HTMLInputElement).value)"></div>
          </div>
          <div class="scroll-x">
            <table class="t">
              <thead><tr><th>Anyag</th><th class="hide-m">Csoport</th><th>Mennyiség</th><th>Mód</th><th class="hide-m">Becsült költség</th><th /></tr></thead>
              <tbody>
                <tr v-for="(m, i) in t.mats" :key="m.item + i">
                  <td><b>{{ inv.itemById(m.item)?.name || '?' }}</b></td>
                  <td class="small muted hide-m">{{ inv.itemById(m.item)?.group }}</td>
                  <td class="nowrap"><input v-model.number="m.qty" class="inp" style="width:84px" type="number" min="0" @change="saved"> {{ inv.itemById(m.item)?.unit }}</td>
                  <td><select v-model="m.per" class="inp auto" @change="saved"><option value="visit">alkalmanként</option><option value="tooth">foganként</option><option value="surface">felszínenként</option></select></td>
                  <td class="hide-m">{{ fmtFt(m.qty * (inv.itemById(m.item)?.price || 0)) }}</td>
                  <td><button class="btn sm danger" @click="t.mats.splice(i, 1); saved()">Törlés</button></td>
                </tr>
                <tr v-if="!t.mats.length"><td colspan="6" class="muted">A csomag még üres.</td></tr>
              </tbody>
            </table>
          </div>
          <div class="row" style="margin-top:10px">
            <select class="inp auto" @change="addMat(($event.target as HTMLSelectElement).value); ($event.target as HTMLSelectElement).value = ''">
              <option value="">+ Anyag hozzáadása a csomaghoz…</option>
              <optgroup v-for="g in inv.groups" :key="g" :label="g"><option v-for="i in db.items.filter(x => x.group === g && !t!.mats.some(m => m.item === x.id))" :key="i.id" :value="i.id">{{ i.name }} ({{ i.unit }})</option></optgroup>
            </select>
            <div class="spacer" /><span class="muted">Becsült anyagköltség (1 fog, 1 felszín): <b>{{ fmtFt(inv.pkgCost(t)) }}</b></span>
          </div>
        </div>
      </div>
    </template>

    <!-- külső kapcsolatok (szemléltetés) -->
    <template v-else-if="tab === 'integr'">
      <div class="card">
        <div class="row"><h2 style="margin:0">EESZT – Elektronikus Egészségügyi Szolgáltatási Tér</h2><span class="badge b-yellow">demó: szimulált</span></div>
        <InfoTip>A végleges rendszerben a kezelés jóváhagyásakor a Molio automatikusan beküldi az ellátási eseményt és az ambuláns lapot, így az orvosnak és az asszisztensnek nem kell külön felületen rögzítenie. A kartonban kezelésenként látszik az állapot (beküldésre vár / beküldve).</InfoTip>
        <InfoTip>Éles bekötéshez szükséges: EESZT-csatlakozási engedély és tanúsítás, intézményi azonosító, orvosi pecsétszámok, a szerveroldali tanúsítványkezelés. Most beküldésre vár: <b>{{ db.records.filter(r => r.eeszt?.status === 'pending').length }}</b> kezelés.</InfoTip>
      </div>
      <div class="card">
        <div class="row"><h2 style="margin:0">Számlázó program</h2><span class="badge b-yellow">demó: szimulált</span></div>
        <InfoTip>A Molio a nap kezeléseiből összeállítja a számla tételeit (kezelés, fog, díj), a fizetési módot és – egészségpénztári fizetésnél – a pénztárat. A számlát a csatolt számlázó program (pl. Számlázz.hu vagy Billingo) állítja ki és jelenti a NAV Online Számla rendszerébe; a Molio nem saját számlázó.</InfoTip>
        <div class="grid3">
          <div class="field"><label class="f">Számlázó</label><select class="inp" disabled><option>Számlázz.hu (a végleges verzióban választható)</option></select></div>
          <div class="field"><label class="f">API-kulcs</label><input class="inp" disabled placeholder="a végleges verzióban adható meg"></div>
          <div class="field"><label class="f">Áfa</label><input class="inp" disabled value="könyvelővel egyeztetve állítandó be"></div>
        </div>
        <InfoTip>Demóban kiállított (szimulált) számlák: <b>{{ db.invoices.length }}</b>.</InfoTip>
      </div>
      <div class="card">
        <div class="row"><h2 style="margin:0">Mesterséges intelligencia</h2><span class="badge b-gray">későbbi verzió</span></div>
        <InfoTip>A páciens-tájékoztató a demóban sablon alapján készül. A végleges verzióban az AI írja a diktálásból, de a küldés előtt az orvos jóváhagyása ott is kötelező. Az orvos a saját Anthropic API-kulcsát a beállításokban adja meg.</InfoTip>
      </div>
    </template>

    <!-- anyag-törzsadatok -->
    <template v-else>
      <div class="row" style="margin-bottom:16px;align-items:stretch">
        <InfoTip>Anyagonként a beszállító, a beszerzési idő, az átlagár (bevételezéskor számolódik), a célkészlet és a diktáláshoz tartozó kulcsszavak. A mintában szereplő beszállítók kitaláltak, az árak becsült, tájékoztató értékek. <b>Teljes készletérték: {{ fmtFt(inv.stockValue) }}</b></InfoTip>
        <AddButton label="Új anyag / csoport" @click="ui.open(NewItemModal, {})" />
      </div>
      <div v-for="g in inv.groups" :key="g" class="card thm th-anyag">
        <div class="row" style="margin-bottom:10px">
          <h2 style="margin:0">{{ g }}</h2><span class="badge b-gray">{{ db.items.filter(i => i.group === g).length }} típus</span>
          <div class="spacer" /><AddButton label="Új típus ebbe a csoportba" @click="ui.open(NewItemModal, { group: g })" />
        </div>
        <div class="scroll-x">
          <table class="t">
            <thead><tr><th>Megnevezés</th><th>Egység</th><th>Beszállító</th><th>Beszerzési idő</th><th>Átlagár</th><th>Célkészlet</th><th>Készlet</th><th /></tr></thead>
            <tbody>
              <tr v-for="i in db.items.filter(x => x.group === g)" :key="i.id">
                <td><input v-model.lazy="i.name" class="inp" style="min-width:260px" @change="saved"></td>
                <td><input v-model.lazy="i.unit" class="inp" style="width:84px" @change="saved"></td>
                <td><input v-model.lazy="i.supplier" class="inp" style="min-width:160px" @change="saved"></td>
                <td class="nowrap"><input v-model.number="i.lead" class="inp" type="number" min="0" style="width:70px" @change="saved"> nap</td>
                <td class="nowrap" title="Bevételezéskor számolódik (gördülő súlyozott átlag)">{{ fmtPrice(i.price) }}</td>
                <td><input v-model.number="i.target" class="inp" type="number" min="1" style="width:84px" @change="saved"></td>
                <td class="nowrap">{{ i.stock }} {{ i.unit }}</td>
                <td class="nowrap"><button class="btn sm" @click="ui.open(ItemModal, { id: i.id })">Részletek</button> <button class="btn sm danger" @click="delItem(i.id)">×</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </div>
</template>
