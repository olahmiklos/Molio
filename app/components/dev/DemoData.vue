<script setup lang="ts">
// Demó v2.20 – gyűjtő v2.20 1. pont: a demóadatok két gombja (csak a teszt ágon; a main buildből és a „Main-nézet előnézetéből” kimarad)
import { useDataStore } from '~/stores/data'
import { useTreatmentStore } from '~/stores/treatment'
import { useUiStore } from '~/stores/ui'
const data = useDataStore(), tx = useTreatmentStore(), ui = useUiStore()
const busy = ref(false)
async function run(kind: 'empty' | 'random') {
  if (busy.value) return
  const ok = await ui.confirm(kind === 'empty' ? 'Minden időpont, kezelés, fogstátusz és csatolmány törlődik ebből a böngészőből. A páciensek megmaradnak. Folytatod?' : 'A mostani időpontok és kezelések törlődnek, és minden páciens új, véletlenszerű időpontokat kap. Folytatod?', kind === 'empty' ? 'Törlés' : 'Feltöltés', true)
  if (!ok) return
  busy.value = true
  try {
    tx.cancel()
    const r = await data.demo(kind)
    ui.toast(kind === 'empty' ? 'Kész: üres naptár' : `Kész: ${r.count} időpont${r.later ? ` (${r.later} négy héten túl)` : ''}${r.skipped ? ` – ${r.skipped} nem fért el` : ''}`)
  } finally { busy.value = false }
}
</script>

<template>
  <div class="card" data-test="demoadatok">
    <h2>Demóadatok <InfoTip><b>Üres indulás:</b> minden időpont és kezelés törlődik, a páciensek, a beosztás és a beállítások megmaradnak, a raktár a kiinduló mintakészletre áll vissza.<br><b>Feltöltés:</b> előbb ugyanez a törlés, utána minden pácienshez 2–4 előjegyzett kezelés a következő 4 hétre. Csak ennek a böngészőnek az adatait érinti.</InfoTip></h2>
    <div class="row">
      <button class="btn" type="button" style="min-height:44px" :disabled="busy" data-test="demo-ures" @click="run('empty')">Üres indulás</button>
      <button class="btn pri" type="button" style="min-height:44px" :disabled="busy" data-test="demo-feltoltes" @click="run('random')">Feltöltés véletlenszerű kezelésekkel</button>
    </div>
  </div>
</template>
