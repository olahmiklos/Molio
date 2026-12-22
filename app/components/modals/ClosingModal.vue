<script setup lang="ts">
// v2.12 1. pont: a kezelés lezárása egy mozdulattal – záró összesítő a Mentéskor.
// Soronként egy ikon + egy rövid adat és egy pipa (alapból bepipálva); „Lezárás”: minden bepipált lépés lefut.
// Számla nem része. A tájékoztató kiküldése a demóban csak szemléltetés (valós SMS / e-mail nincs).
import { useUiStore } from '~/stores/ui'
import ModalShell from '~/components/ModalShell.vue'
import { closingPick, type ClosingPick, type ClosingRow } from '~/utils/v212'
import { useTreatmentStore } from '~/stores/treatment'
import ProSummaryEdit from '~/components/sum/ProSummaryEdit.vue'
import { VISIT_KINDS, VISIT_LABEL, visitLine, visitMismatch, type VisitKind } from '~/utils/v214b'
const props = defineProps<{ rows: ClosingRow[]; preview: string; previewFor?: (p: ClosingPick) => string; onClose: (p: ClosingPick) => void; /** v2.26a 8. pont 3.: a Jelentés fül egy kattintással */ onReport?: () => void }>()
const ui = useUiStore()
const tx = useTreatmentStore()
// v2.13 9. pont: a záró összesítőben a szakmai összefoglaló látszik és szerkeszthető (a Lezárás egyben jóváhagyás); 10. pont C: a laikus e-mail szövege is
const hasPro = computed(() => !!tx.s && !tx.s.recordId)
const infoDraft = ref<string | null>(null)
function editInfo() { infoDraft.value = tx.s?.infoEdit ?? prevText.value; showPrev.value = true }
function saveInfo() { if (infoDraft.value !== null) tx.setInfoEdit(infoDraft.value); infoDraft.value = null }
const checked = reactive<Record<string, boolean>>(Object.fromEntries(props.rows.map(r => [r.id, r.checked])))
const showPrev = ref(props.rows.some(r => r.kind === 'info'))
const goBtn = ref<HTMLButtonElement | null>(null)
onMounted(() => goBtn.value?.focus())
function toggle(r: ClosingRow) { if (!r.locked && !r.kept && !(r.kind === 'stock' && r.text === '–')) checked[r.id] = !checked[r.id] }
// B-056: az előnézet a pipák szerint – a „Következő időpontja” a ténylegesen lefoglalt / megtartott időpont
const prevText = computed(() => tx.s?.infoEdit ?? (props.previewFor ? props.previewFor(closingPick(props.rows, checked)) : props.preview))
// v2.14 8. pont: a vizit fajtája egy sorban, itt javítható (a karton bejegyzésének fajtája); eltérésnél jelzés
const visitEdit = ref(false)
const visitText = computed(() => visitLine(tx.visitNow))
const visitWarn = computed(() => visitMismatch(tx.planKinds, tx.visitNow)?.text || '')
function toggleKind(k: VisitKind) {
  const cur = new Set(tx.visitNow)
  if (cur.has(k)) cur.delete(k); else cur.add(k)
  tx.setVisitKinds(VISIT_KINDS.filter(v => cur.has(v)))
}
// v2.14 7. pont: amíg a szakmai összefoglaló készül, a Lezárás vár – a kartonba pontosan az itt látott szöveg kerül
// v2.18 (B-090): a „frissül…” (wait) állapot és a késleltetés is várakozás
const proRunning = computed(() => tx.s?.pro?.state === 'run' || tx.s?.pro?.state === 'wait' || (tx.proTimerOn && !tx.s?.recordId))
/** v2.18 (B-090): hibaág – az AI-összefoglaló nem készült el: a tényrész mentődik, az AI-bekezdés üres */
const proFailed = computed(() => hasPro.value && tx.s?.pro?.state === 'err')
function close() { if (infoDraft.value !== null) saveInfo(); const p = closingPick(props.rows, checked); ui.close(); props.onClose(p) }
</script>

<template>
  <ModalShell title="Lezárás" class="closing">
    <ProSummaryEdit v-if="hasPro" compact />
    <div v-if="proFailed" class="small warn-l" data-test="zaro-ai-hiany">⚠ Az AI-összefoglaló nem készült el ({{ tx.s?.pro?.error || 'az AI nem érhető el' }}) – a kartonba a tényrész (tételes összefoglaló) kerül, az AI-bekezdés üres marad.</div>
    <ul class="cl-rows" data-test="zaro-osszesito">
      <li v-for="r in rows" :key="r.id" class="cl-row" :class="{ off: !r.locked && !r.kept && !checked[r.id], kept: r.kept }" :data-test="'zaro-' + r.kind">
        <label class="cl-lab">
          <input type="checkbox" class="cl-chk" :checked="r.locked || (!r.kept && checked[r.id])" :disabled="r.locked || r.kept || (r.kind === 'stock' && r.text === '–')" @change="toggle(r)">
          <span class="cl-ico" aria-hidden="true">{{ r.icon }}</span>
          <span v-if="r.kind === 'visit'" class="cl-txt" data-test="zaro-vizit-szoveg">{{ visitText }}<span v-if="visitWarn" class="cl-held" data-test="zaro-vizit-elteres"> · ⚠ {{ visitWarn }}</span></span>
          <span v-else class="cl-txt">{{ r.text }}<span v-if="r.held" class="cl-held" data-test="zaro-jelzett" title="jelzett mennyiség – elfogadásig nem vonódik le"> · ⚠ {{ r.held }}</span><span v-if="r.warn" class="cl-held" data-test="zaro-statusz-jelzes" title="a korábbi státusszal ellentmondó fog – ellenőrizd"> · ⚠ {{ r.warn }}</span></span>
        </label>
        <button v-if="r.kind === 'visit'" class="btn sm ghost" type="button" data-test="zaro-vizit-javit" @click="visitEdit = !visitEdit">{{ visitEdit ? 'Kész' : 'Javít' }}</button>
        <button v-if="r.kind === 'info' && preview" class="btn sm" type="button" data-test="zaro-elonezet" @click="showPrev = !showPrev">{{ showPrev ? 'Elrejtés' : 'Előnézet' }}</button>
      </li>
      <!-- v2.26a 8. pont 3.: a Jelentés fül egy kattintással (a lista most frissült) -->
      <li v-if="tx.report && onReport" class="cl-row" data-test="zaro-jelentes">
        <span class="cl-lab"><span class="cl-chk" aria-hidden="true" /><span class="cl-ico" aria-hidden="true">🧾</span><span class="cl-txt">Jelentés: {{ tx.report.rows.length }} sor · {{ tx.report.ok ? '✓' : '⚠ hiányzik kód vagy diagnózis' }}</span></span>
        <button class="btn sm" type="button" data-test="zaro-jelentes-megnyit" @click="ui.close(); onReport()">Megnyitás</button>
      </li>
    </ul>
    <div v-if="visitEdit" class="row cl-kinds" data-test="zaro-vizit-valaszto">
      <button v-for="k in VISIT_KINDS" :key="k" type="button" class="btn sm" :class="{ pri: tx.visitNow.includes(k) }" :data-test="'zaro-vizit-' + k" @click="toggleKind(k)">{{ VISIT_LABEL[k] }}</button>
      <button v-if="tx.s?.visitKinds" type="button" class="btn sm ghost" title="Vissza a rögzített tartalomból adódó fajtára" @click="tx.setVisitKinds(undefined)">↺</button>
    </div>
    <template v-if="showPrev">
      <textarea v-if="infoDraft !== null" v-model="infoDraft" class="inp cl-prev" rows="12" data-test="zaro-email-szerkeszt" />
      <pre v-else class="cl-prev" data-test="zaro-elonezet-szoveg">{{ prevText }}</pre>
      <div class="row" style="margin-top:4px">
        <span class="small muted">A betegnek szóló e-mail (időpont nélkül) – a Lezárás egyben jóváhagyás és küldés.</span><div class="spacer" />
        <button v-if="infoDraft === null" class="btn sm" type="button" data-test="zaro-email-atir" @click="editInfo">Szerkesztés</button>
        <button v-else class="btn sm pri" type="button" @click="saveInfo">Kész</button>
      </div>
    </template>
    <template #foot>
      <button class="btn" type="button" @click="ui.close()">Vissza</button>
      <div class="spacer" />
      <button ref="goBtn" class="btn go" type="button" data-test="lezaras" :disabled="proRunning" :title="proRunning ? 'A szakmai összefoglaló készül – a kartonba az itt látott szöveg kerül' : ''" @click="close">{{ proRunning ? 'Összefoglaló készül…' : 'Lezárás' }}</button>
    </template>
  </ModalShell>
</template>

<style scoped>
.cl-rows { list-style: none; margin: 0; padding: 0 }
.cl-row { display: flex; align-items: center; gap: 8px; border-bottom: 1px solid #eef1f3; padding: 2px 0 }
.cl-row.off .cl-txt { color: var(--slate); text-decoration: line-through }
.cl-lab { display: flex; align-items: center; gap: 10px; flex: 1; min-height: 44px; cursor: pointer }
.cl-chk { width: 22px; height: 22px; flex: none }
.cl-ico { font-size: 18px; width: 24px; text-align: center; flex: none }
.cl-txt { flex: 1; min-width: 0 }
.cl-held { color: #8a5a00 }
.cl-row.kept .cl-txt { color: var(--slate) }
.cl-kinds { gap: 6px; flex-wrap: wrap; margin: 6px 0 0 }
.cl-prev { white-space: pre-wrap; font: inherit; font-size: 14px; line-height: 1.5; background: #f6f8fa; border-radius: 8px; padding: 10px 12px; margin: 10px 0 0; max-height: 40vh; overflow: auto }
@media (max-width: 700px) { .cl-lab { min-height: 52px } .cl-chk { width: 26px; height: 26px } }
</style>
