<script setup lang="ts">
// v2.13 9. pont: az AI által írt szakmai kezelési összefoglaló a Kezelési összefoglaló tetején (és a záró összesítőben) – folyó szöveg, szerkeszthető.
// A változatlan AI-mondat kis ✦ jelölést kap (rámutatva „AI-javaslat”); az átírt mondat orvosi szövegnek számít (jelölés nélkül).
// Az ellenőrző szabály a tételekkel és a diktálással veti össze (szám, fog, új klinikai tartalom) – eltérésnél jelzés, nem blokkol.
// Ha az AI nem elérhető, a kartonba a tételes (sablonos) összefoglaló kerül – nincs blokkoló hiba.
import { useTreatmentStore } from '~/stores/treatment'
import { AI_TIP, markSentences } from '~/utils/v213c'
const props = defineProps<{ compact?: boolean }>()
const tx = useTreatmentStore()
const pro = computed(() => tx.s?.pro)
const editing = ref(false)
const draft = ref('')
const parts = computed(() => (pro.value?.text ? markSentences(pro.value.text, pro.value.ai) : []))
function start() { draft.value = pro.value?.text || ''; editing.value = true }
function save() { tx.setProText(draft.value); editing.value = false }
</script>

<template>
  <div class="pro-box" data-test="szakmai-osszefoglalo">
    <div class="row" style="gap:6px;margin-bottom:4px">
      <b class="small">Szakmai összefoglaló</b>
      <span v-if="pro?.state === 'run'" class="small muted">készül…</span>
      <span v-else-if="pro && !pro.text" class="small muted" data-test="szakmai-tartalek">AI nélkül – a kartonba a tételes összefoglaló kerül</span>
      <!-- v2.14 7. pont (B-075): ha a módosult diktálás / tételek miatt újra elkészült, jól látható jelölés -->
      <span v-if="pro?.refreshed && pro.state !== 'run'" class="badge b-yellow" data-test="szakmai-frissult" title="A korábbi összefoglaló elkészülte után a diktálás / a tételek / az anyagok módosultak – az AI újraírta. Ellenőrizd a szöveget a jóváhagyás előtt.">↻ frissült – ellenőrizd</span>
      <!-- v2.14 6. pont (B-074): lezárt kezelés szerkesztésekor a kartonba mentett szöveg -->
      <span v-if="pro?.saved && tx.s?.recordId" class="small muted" data-test="szakmai-mentett">a kartonba mentett szöveg</span>
      <div class="spacer" />
      <button v-if="pro?.text && !editing" class="btn sm ghost" type="button" data-test="szakmai-atir" @click="start">Átír</button>
      <button v-if="pro?.edited && pro.ai && !editing" class="btn sm ghost" type="button" title="Az AI eredeti szövegének visszaállítása" @click="tx.resetProText()">Eredeti</button>
      <button v-if="!editing && pro?.state !== 'run' && !props.compact" class="btn sm ghost" type="button" title="Újraírás AI-val a mostani diktálásból és tételekből (csak erre a gombra – a mentés nem írja újra)" data-test="szakmai-ujrair" @click="tx.runProSum(true)">↻</button>
    </div>
    <template v-if="editing">
      <textarea v-model="draft" class="inp" rows="5" data-test="szakmai-szerkeszt" />
      <div class="row" style="margin-top:4px"><div class="spacer" /><button class="btn sm" type="button" @click="editing = false">Mégse</button><button class="btn sm pri" type="button" data-test="szakmai-kesz" @click="save">Kész</button></div>
    </template>
    <p v-else-if="pro?.text" class="pro-t" @click="start"><template v-for="(s, i) in parts" :key="i"><span v-if="s.ai" class="ai-mark" :title="AI_TIP" data-test="ai-jeloles">✦</span>{{ s.text }}{{ i < parts.length - 1 ? ' ' : '' }}</template></p>
    <div v-if="pro?.fixes?.length && pro.text" class="small muted" data-test="szakmai-csere">
      Szakkifejezés a tétel szerint javítva: {{ pro.fixes.map(f => `„${f.from}” → ${f.to}`).join('; ') }}
    </div>
    <div v-if="tx.proCheck && !tx.proCheck.ok && pro?.text" class="small warn-l" data-test="szakmai-ellenorzes">
      ⚠ Eltérés a tételektől / a diktálástól – ellenőrizd: {{ tx.proCheck.flags.join('; ') }}
    </div>
  </div>
</template>

<style scoped>
.pro-box { border: 1px solid #e3eaf0; border-radius: 10px; padding: 8px 10px; margin-bottom: 10px; background: #fbfdff }
.pro-t { margin: 0; line-height: 1.55; cursor: text }
.ai-mark { color: var(--blue); font-size: 11px; margin-right: 2px; cursor: help; vertical-align: super }
.warn-l { color: #8a5a00; margin-top: 4px }
</style>
