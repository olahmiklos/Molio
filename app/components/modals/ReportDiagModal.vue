<script setup lang="ts">
// v2.26a – gyűjtő v2.26 8. pont 4a.: a jóváhagyáskor hiányzó diagnózis utólagos kiválasztása (a Teendőkből vagy a kartonról); naplózva
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import ModalShell from '~/components/ModalShell.vue'
import { bnoChoices, setReportDiag } from '~/utils/v226'
import { fmtDate } from '~/utils/dates'
const props = defineProps<{ recordId: string; idx: number }>()
const db = computed(() => useDataStore().db), ui = useUiStore()
const r = computed(() => db.value.records.find(x => x.id === props.recordId)), row = computed(() => r.value?.report?.rows[props.idx])
const p = computed(() => db.value.patients.find(x => x.id === r.value?.patientId))
const code = ref(row.value?.bno || '')
function save() {
  const by = db.value.doctors.find(d => d.id === r.value?.doctorId)?.name || ''
  if (setReportDiag(db.value, props.recordId, props.idx, code.value, by)) { ui.toast('Diagnózis rögzítve'); ui.close() }
}
</script>

<template>
  <ModalShell title="Jelentés – diagnózis">
    <template v-if="r && row">
      <p class="small muted" style="margin:0 0 4px">{{ p?.name }} · {{ fmtDate(r.date) }}</p>
      <p style="margin:0 0 10px"><b>{{ row.tooth ? row.tooth + ': ' : '' }}{{ row.typeName }}</b></p>
      <select v-model="code" class="inp" style="width:100%;min-height:44px" data-test="jelentes-diag-valaszto"><option value="">válassz…</option><option v-for="o in bnoChoices([])" :key="o.code" :value="o.code">{{ o.label }}</option></select>
    </template>
    <template #foot><button class="btn go" type="button" :disabled="!code" data-test="jelentes-diag-mentes" @click="save">Mentés</button></template>
  </ModalShell>
</template>
