<script setup lang="ts">
// v2.13 10. pont A: két kapcsoló a páciens adatlapján – „SMS-értesítést kér” és „E-mail-értesítést kér”.
// Elérhetőség nélkül a kapcsoló inaktív (tipp jelzi az okát); a módosítás naplózott (ki, mikor, régi → új érték).
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import PatientFormModal from '~/components/modals/PatientFormModal.vue'
import { notifyBlocked, setNotify, type NotifyField } from '~/utils/v213b'
const props = defineProps<{ patientId: string }>()
const data = useDataStore()
const ui = useUiStore()
const p = computed(() => data.db.patients.find(x => x.id === props.patientId))
/** a demóban nincs belépés: a módosítást „asszisztens / orvos” néven naplózzuk */
const BY = 'asszisztens / orvos'
const LABEL: Record<NotifyField, string> = { sms: 'SMS-értesítést kér', email: 'E-mail-értesítést kér' }
function toggle(f: NotifyField) {
  if (!p.value) return
  const on = !p.value.remind?.[f]
  const r = setNotify(data.db, p.value.id, f, on, BY)
  // hiányzó elérhetőségnél a bekapcsolás az adatok szerkesztését nyitja (a hiányzó telefonszámot / e-mail-címet kéri)
  if (!r.ok) { ui.toast(r.why || 'Nem kapcsolható'); if (on) ui.open(PatientFormModal, { id: p.value.id }); return }
  ui.toast(`${LABEL[f]}: ${on ? 'bekapcsolva' : 'kikapcsolva'}${!on && r.affected ? ` – ${r.affected} időpont ütemezett ${f === 'sms' ? 'SMS' : 'e-mail'}-emlékeztetője törölve` : ''}`)
}
const log = computed(() => (p.value?.notifyLog || []).slice(-3).reverse())
</script>

<template>
  <div v-if="p" class="nsw">
    <label v-for="f in (['sms', 'email'] as NotifyField[])" :key="f" class="switch" :class="{ on: !!p.remind?.[f] && !notifyBlocked(p, f), off: !!notifyBlocked(p, f) }"
      :title="notifyBlocked(p, f) || (f === 'sms' ? 'SMS csak időpont-emlékeztetőként megy (3 munkanappal előtte, 10:00)' : 'E-mail: a kezelés közérthető összefoglalója (orvosi jóváhagyás után) és az időpont-emlékeztető')"
      :data-test="'ertesites-' + f" @click.prevent="toggle(f)"><i />{{ f === 'sms' ? '📱' : '✉' }} {{ LABEL[f] }}</label>
    <div v-for="(l, k) in log" :key="k" class="small muted">{{ new Date(l.at).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }} · {{ l.by }}: {{ l.field === 'sms' ? 'SMS' : 'e-mail' }} {{ l.from ? 'be' : 'ki' }} → {{ l.to ? 'be' : 'ki' }}</div>
  </div>
</template>

<style scoped>
.nsw { display: flex; flex-direction: column; gap: 4px }
.switch.off { opacity: .5; cursor: not-allowed }
@media (max-width: 700px) { .nsw .switch { min-height: 44px } }
</style>
