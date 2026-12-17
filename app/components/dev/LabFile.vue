<script setup lang="ts">
// v2.24 1. pont: Diktálás-labor → Hangfelvétel betöltése (csak a teszt ágon)
import { useDataStore } from '~/stores/data'
import { useDictStore } from '~/stores/dict'
import { useFileDictStore } from '~/stores/fileDict'
import { useTreatmentStore } from '~/stores/treatment'
import { useUiStore } from '~/stores/ui'
import { useVoiceStore } from '~/stores/voice'
const fd = useFileDictStore(), tx = useTreatmentStore(), ui = useUiStore(), voice = useVoiceStore(), dict = useDictStore()
const patients = computed(() => useDataStore().db.patients.slice(0, 50))
const pid = ref(''), over = ref(false), inp = ref<HTMLInputElement | null>(null)
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`
function take(l: FileList | null | undefined) { const f = l?.[0]; if (f && !voice.recording && !voice.processing) { void fd.load(f); void voice.probe() } if (inp.value) inp.value.value = '' }
async function start() {
  const id = pid.value || patients.value[0]?.id
  if (!id) { ui.toast('Nincs próbabeteg'); return }
  if (!ui.online) { ui.toast('Nincs hálózati kapcsolat.'); return }
  if (tx.active && tx.hasUnsaved) { if (!(await ui.confirm('A folyamatban lévő kezelés szövege piszkozatba kerül. Indítod?', 'Indítás'))) return; tx.saveDraft() }
  if (fd.arm(id)) await navigateTo('/kezeles')
}
</script>

<template>
  <div class="card" data-test="labor-hangfelvetel">
    <h2>Hangfelvétel betöltése <InfoTip>MP3, M4A vagy WAV, legfeljebb 15 perc. A hang nem mentődik; a felismeréshez a Cloudflare Workers AI-hoz kerül (élő módban Chrome-ban / Edge-ben a böngésző felismerőjéhez is).</InfoTip></h2>
    <div class="small warn-l" style="margin-bottom:8px">⚠ Csak betegadat nélküli felvétel tölthető be.</div>
    <div class="file-drop" :class="{ over }" @dragover.prevent="over = true" @dragleave="over = false" @drop.prevent="over = false; take($event.dataTransfer?.files)">
      <button class="btn" type="button" :disabled="fd.phase === 'loading' || voice.fileOn" @click="inp?.click()">Fájl választása</button>
      <span class="small muted">{{ fd.phase === 'loading' ? 'Megnyitás…' : fd.name || 'vagy húzd ide' }}</span>
      <input ref="inp" type="file" accept=".mp3,.m4a,.wav,audio/mpeg,audio/mp4,audio/wav" hidden data-test="labor-hangfajl" @change="take(($event.target as HTMLInputElement).files)">
    </div>
    <div v-if="fd.error && fd.phase === 'empty'" class="err" style="margin-top:8px" data-test="labor-hang-hiba">{{ fd.error }}</div>
    <template v-if="fd.phase === 'ready'">
      <div class="row small" style="margin:10px 0" data-test="labor-hang-becsles"><b>{{ mmss(fd.seconds) }}</b><span>{{ fd.est.requests }} kérés · kb. {{ fd.est.neurons }} neuron (a napi keret kb. {{ Math.max(1, Math.round(fd.est.neurons / 100)) }}%-a)</span><span v-if="dict.aiInfo.leftPct !== null" class="muted">ma maradt: kb. {{ dict.aiInfo.leftPct }}%</span></div>
      <div class="row">
        <div class="seg"><button :class="{ on: fd.mode === 'live' }" @click="fd.mode = 'live'">Élő</button><button :class="{ on: fd.mode === 'fast' }" data-test="labor-hang-gyors" @click="fd.mode = 'fast'">Gyors</button></div>
        <span v-if="fd.mode === 'fast'" class="badge b-yellow">csak Whisper</span>
        <select v-model="pid" class="inp auto" aria-label="Próbabeteg"><option value="">{{ patients[0]?.name }}</option><option v-for="p in patients.slice(1)" :key="p.id" :value="p.id">{{ p.name }}</option></select>
        <button class="btn pri" type="button" data-test="labor-hang-inditas" @click="start">Indítás</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.file-drop { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 14px; border: 2px dashed var(--line); border-radius: 10px }
.file-drop.over { border-color: var(--blue); background: #eef6fb }
</style>
