<script setup lang="ts">
// v2.25 5. pont 1a.: tisztázandó tétel – pótlás (az asszisztens is), majd külön lépésben „Orvos jóváhagyta”; díj és készletlevonás csak a jóváhagyással, egyszer
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import { useSuggestionStore } from '~/stores/suggestion'
import ModalShell from '~/components/ModalShell.vue'
import ApproveResultModal from './ApproveResultModal.vue'
import { approveClarify, clarifyEffect, clarifyOpen, dropClarify, fillClarify, missingOf } from '~/utils/clarify'
import { addHeardMaterial } from '~/utils/newMaterial'
import { fmtDate, fmtFt, uid } from '~/utils/dates'
import { selectTeeth } from '~/utils/teeth'
import { useDictStore } from '~/stores/dict'
import { regenRecordPro } from '~/utils/v226'
import { proInput } from '~/utils/v213c'
const props = defineProps<{ recordId: string; id: string }>()
const db = computed(() => useDataStore().db), ui = useUiStore()
const r = computed(() => db.value.records.find(x => x.id === props.recordId)), c = computed(() => r.value?.clarify?.find(x => x.id === props.id))
const p = computed(() => db.value.patients.find(x => x.id === r.value?.patientId))
const tooth = ref<number | ''>(c.value?.tooth ?? ''), type = ref(c.value?.typeIds[0] || ''), item = ref(c.value?.item || ''), qty = ref(c.value?.qty || 1)
const teeth = computed(() => selectTeeth(p.value?.dentition || 'permanent'))
const bound = computed(() => (c.value?.typeIds.length ? c.value.typeIds : [type.value]).some(id => db.value.types.find(t => t.id === id)?.toothBound))
const doctor = computed(() => db.value.doctors.find(d => d.id === r.value?.doctorId)?.name || '')
const tname = (id: string) => db.value.types.find(t => t.id === id)?.name || id
const eff = computed(() => (r.value && c.value ? clarifyEffect(db.value, r.value, c.value) : { fee: 0, mats: [] }))
const matText = computed(() => eff.value.mats.map(m => { const i = db.value.items.find(v => v.id === m.item); return `${i?.name.split(/[,(]/)[0]!.trim()} ${m.qty} ${i?.unit || ''}` }).join(', '))
function fill() {
  if (!c.value) return
  const ok = fillClarify(db.value, props.recordId, props.id, c.value.kind === 'anyag' ? { item: item.value, qty: Number(qty.value) } : { tooth: tooth.value === '' ? null : Number(tooth.value), ...(c.value.typeIds.length > 1 ? {} : { typeIds: type.value ? [type.value] : [] }) }, 'asszisztens')
  ui.toast(ok ? 'Pótolva – orvosi jóváhagyásra vár' : `Hiányzik: ${missingOf(db.value, c.value)}`)
}
function takeNew() { if (c.value?.name) item.value = addHeardMaterial(db.value, c.value.name, c.value.name, uid).id }
function approve() {
  const done = c.value?.typeIds.map(typeId => ({ tooth: c.value!.tooth, typeId })) || [], rec = r.value!, res = approveClarify(db.value, props.recordId, props.id, doctor.value)
  if (!res) return
  if (!c.value?.next && c.value?.kind !== 'anyag') useSuggestionStore().completeFor(rec.patientId, rec.appointmentId, done)
  ui.toast(res.fee ? `Orvos jóváhagyta – díj: ${fmtFt(res.fee)}` : 'Orvos jóváhagyta'); ui.close()
  // B-150: az elavult AI-összefoglaló újragenerálása (a karton addig a frissített tényrészt mutatja, a régi szöveget nem)
  const dict = useDictStore()
  void regenRecordPro(db.value, rec.id, { ai: !!dict.s.prefs.ai && (typeof navigator === 'undefined' || navigator.onLine), device: dict.s.deviceId, by: doctor.value, input: src => proInput(src, p.value) })
  if (Object.keys(res.statusOffer).length) ui.open(ApproveResultModal, { warns: [], statusOffer: res.statusOffer, patientId: rec.patientId })
}
function drop() { dropClarify(db.value, props.recordId, props.id, doctor.value); ui.toast('Tisztázandó tétel lezárva'); ui.close() }
</script>

<template>
  <ModalShell title="Tisztázandó tétel">
    <template v-if="r && c">
      <p class="small muted" style="margin:0 0 4px">{{ p?.name }} · {{ fmtDate(r.date) }} · {{ doctor }}</p>
      <p style="margin:0 0 10px"><b>{{ c.title }}</b><br><span class="muted" data-test="tisztazando-elhangzott">„{{ c.heard }}”</span></p>
      <div v-if="clarifyOpen(c)" class="cl-f">
        <template v-if="c.kind === 'anyag'">
          <label class="cl-w">Anyag<select v-model="item" class="inp" data-test="tisztazando-anyag"><option value="">válassz…</option><option v-for="i in db.items" :key="i.id" :value="i.id">{{ i.name }}</option></select></label>
          <label>Mennyiség<input v-model="qty" class="inp" style="width:90px" type="number" min="0" step="any"></label>
          <button v-if="c.name && !item" class="btn" type="button" @click="takeNew">Új anyag: {{ c.name }}</button>
        </template>
        <template v-else>
          <label v-if="c.typeIds.length < 2" class="cl-w">Kezelés<select v-model="type" class="inp" data-test="tisztazando-kezeles"><option value="">válassz…</option><option v-for="t in db.types.filter(v => !v.off)" :key="t.id" :value="t.id">{{ t.name }}</option></select></label>
          <span v-else class="cl-w">{{ c.typeIds.map(tname).join(', ') }}</span>
          <label v-if="bound">Fog<select v-model="tooth" class="inp" data-test="tisztazando-fog"><option value="">válassz…</option><option v-for="n in teeth" :key="n" :value="n">{{ n }}{{ c.teeth?.includes(n) ? ' ✓' : '' }}</option></select></label>
        </template>
        <button class="btn" :class="{ pri: !c.filled }" type="button" data-test="tisztazando-mentes" @click="fill">Pótlás</button>
      </div>
      <p v-if="c.filled && clarifyOpen(c)" class="small" style="margin:10px 0 0" data-test="tisztazando-hatas">Pótolva ({{ c.filled.by }}). Jóváhagyás után: <b>{{ c.next ? 'a következő teendő foga' : fmtFt(eff.fee) }}</b><template v-if="matText"> · {{ matText }}</template></p>
      <p v-else-if="c.approved" class="small">Orvos jóváhagyta: {{ c.approved.by }}</p>
    </template>
    <template #foot><button class="btn" type="button" data-test="tisztazando-nem-kell" :disabled="!c || !clarifyOpen(c)" @click="drop">Nem kell</button><button class="btn go" type="button" :disabled="!c?.filled || !clarifyOpen(c)" data-test="tisztazando-jovahagyas" @click="approve">Orvos jóváhagyta</button></template>
  </ModalShell>
</template>

<style scoped>
.cl-f { display: flex; flex-wrap: wrap; gap: 8px; align-items: flex-end }
.cl-f label, .cl-w { min-width: 0; max-width: 100% }
.cl-w { flex: 1 1 200px }
.cl-f select { width: 100%; max-width: 100%; min-height: 44px }
.cl-f .btn { min-height: 44px }
</style>
