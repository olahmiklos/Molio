<script setup lang="ts">
// v2.11c 1. pont 6.: a páciensnek küldött (laikus) változat alapbeállítása – a Kezelés képernyőről ide került;
// 12. pont 1.: a korábbi kezelés sora az összefoglaló „Lelet / státusz” szakaszában (alapból bekapcsolt).
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import { DEFAULT_SUM_PREFS, type SumPrefs } from '~/utils/v211c'
const data = useDataStore(), ui = useUiStore()
const p = computed<SumPrefs>(() => { const st = data.db.settings; if (!st.sumPrefs) st.sumPrefs = { ...DEFAULT_SUM_PREFS }; return st.sumPrefs })
function flip(k: keyof SumPrefs) { p.value[k] = !p.value[k]; ui.toast('Mentve') }
</script>

<template>
  <div class="card" data-test="osszefoglalo-beallitas">
    <h2>Kezelési összefoglaló</h2>
    <div style="display:flex;flex-direction:column;gap:10px;align-items:flex-start">
      <label class="switch on" style="cursor:default;opacity:.75"><i />A tanács a páciensnek küldött tájékoztatóba mindig bekerül</label>
      <label class="switch" :class="{ on: p.layFree }" data-test="beallitas-laikus-lefolyas" @click.prevent="flip('layFree')"><i />A lefolyás / megjegyzés mondatai is kerüljenek a páciensnek küldött tájékoztatóba</label>
      <label class="switch" :class="{ on: p.layDev }" data-test="beallitas-laikus-elteres" @click.prevent="flip('layDev')"><i />Az eltérés-mondatok (pl. a szokásosnál több anyag) is kerüljenek a tájékoztatóba</label>
      <label class="switch" :class="{ on: p.history }" data-test="beallitas-korabbi-kezeles" @click.prevent="flip('history')"><i />Korábbi kezelés ugyanazon a fogon az összefoglalóban („36: 2025-03 MO tömés”)</label>
    </div>
    <p class="small muted" style="margin-bottom:0">A páciensnek küldött változat csak kiküldéskor, az előnézetben látszik – ott javítható, és ott vehető ki vagy tehető be egy-egy mondat. Kiküldés csak orvosi jóváhagyás után (a demóban szimulált).</p>
  </div>
</template>
