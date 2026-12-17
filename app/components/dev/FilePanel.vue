<script setup lang="ts">
// v2.24 1. pont: a betöltött hangfelvétel a Kezelés képernyőn – lejátszás, fokozatosan megjelenő szöveg, szünet, folytatás, javítható átirat (csak a teszt ágon)
import { useFileDictStore } from '~/stores/fileDict'
import { useTreatmentStore } from '~/stores/treatment'
import { useUiStore } from '~/stores/ui'
import { useVoiceStore, type DictResult } from '~/stores/voice'
const props = defineProps<{ onDone: (r: DictResult) => void }>()
const fd = useFileDictStore(), tx = useTreatmentStore(), voice = useVoiceStore(), ui = useUiStore()
const on = computed(() => !!fd.sessKey && tx.s?.key === fd.sessKey && !['empty', 'loading'].includes(fd.phase))
onMounted(() => { if (on.value && fd.phase === 'ready') fd.begin({ prompt: () => tx.promptText(), onDone: props.onDone }) })
onBeforeUnmount(() => { if (fd.phase === 'done') fd.clear() })
const mmss = (n: number) => `${Math.floor(n / 60)}:${String(Math.floor(n % 60)).padStart(2, '0')}`
const draft = ref('')
watch(() => fd.result, v => { draft.value = v }, { immediate: true })
const doneN = computed(() => fd.parts.filter(p => p.state === 'done').length)
async function copy() { try { await navigator.clipboard.writeText(draft.value); ui.toast('Másolva') } catch { ui.toast('A másolás nem sikerült') } }
</script>

<template>
  <div v-if="on" class="card" style="margin:8px 0" data-test="hangfelvetel-panel">
    <div class="row">
      <b>{{ fd.name }}</b><span class="small muted">{{ fd.mode === 'live' ? `${mmss(fd.pos)} / ` : '' }}{{ mmss(fd.seconds) }}</span>
      <span class="badge" :class="fd.both ? 'b-green' : 'b-yellow'" data-test="hang-felismero">{{ fd.both ? 'Whisper + böngésző' : 'csak Whisper' }}</span>
      <div class="spacer" />
      <template v-if="fd.phase !== 'done'"><span class="small muted">{{ doneN }} / {{ fd.parts.length }}</span>
        <button v-if="fd.phase === 'run' && fd.mode === 'live' && !fd.ended" class="btn sm" data-test="hang-szunet" @click="fd.pause()">Szünet</button>
        <button v-if="fd.phase === 'pause'" class="btn sm pri" data-test="hang-folytatas" @click="fd.resume()">Folytatás</button>
        <button v-if="fd.phase === 'error'" class="btn sm pri" data-test="hang-ujra" @click="fd.retry()">Folytatás a(z) {{ fd.failed + 1 }}. résztől</button>
        <button v-if="!fd.ended || fd.phase === 'error'" class="btn sm" data-test="hang-leallitas" @click="fd.finish()">Befejezés</button>
      </template>
      <button v-else class="btn sm ghost" aria-label="Bezárás" @click="fd.clear()">×</button>
    </div>
    <div v-if="fd.phase === 'error'" class="err" style="margin-top:6px">{{ fd.error }}</div>
    <div v-if="fd.phase !== 'done'" class="file-live" aria-live="polite" data-test="hang-szoveg">{{ fd.doneText }} <i v-if="fd.both && !fd.ended" class="muted">{{ voice.live }}</i></div>
    <template v-else>
      <textarea v-model="draft" class="inp" rows="4" style="margin-top:8px" aria-label="Átirat" data-test="hang-atirat" />
      <div class="row" style="margin-top:6px"><button class="btn sm" @click="copy">Másolás</button><button class="btn sm" :disabled="!draft.trim()" data-test="hang-ujrafuttatas" @click="fd.rerun(draft, props.onDone)">Újrafuttatás</button></div>
    </template>
    <div v-if="fd.lost.length" class="small warn-l" style="margin-top:6px">⚠ Nem érthető rész: {{ fd.lost.join(', ') }}.</div>
  </div>
</template>

<style scoped>
.file-live { margin-top: 8px; min-height: 22px; max-height: 180px; overflow: auto; line-height: 1.5 }
</style>
