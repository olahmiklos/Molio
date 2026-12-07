<script setup lang="ts">
// v2.11c 12. pont 3.: gyógyszer – egészségügyi figyelmeztetés ütközési lista (hatóanyag / gyógyszernév → csoport → érzékenység), szerkeszthető törzsadat.
// Demó: kitalált, szemléltető lista. Végleges változat: a listát fogorvos (és gyógyszerész) nézi át; a jelzés csak figyelmeztet, nem dönt.
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import { uid } from '~/utils/dates'
import { DEMO_CONFLICTS } from '~/utils/v211c'
const data = useDataStore(), ui = useUiStore()
const list = computed(() => { const db = data.db; if (!db.conflicts) db.conflicts = DEMO_CONFLICTS.map(c => ({ ...c })); return db.conflicts })
const add = () => { list.value.push({ id: 'c' + uid(), drug: '', group: '', sens: '' }) }
const del = (id: string) => { data.db.conflicts = list.value.filter(c => c.id !== id) }
async function reset() { if (await ui.confirm('Visszaállítod a szemléltető ütközési listát? A módosítások elvesznek.', 'Visszaállítás', true)) { data.db.conflicts = DEMO_CONFLICTS.map(c => ({ ...c })); ui.toast('Visszaállítva') } }
</script>

<template>
  <div class="card" data-test="utkozesi-lista">
    <div class="row"><h2 style="margin:0">Gyógyszer – egészségügyi figyelmeztetés ütközési lista</h2><span class="badge b-yellow">csak szemléltetés</span><div class="spacer" /><button class="btn sm" @click="add">+ Új sor</button><button class="btn sm ghost" @click="reset">Alapértékek</button></div>
    <p class="small muted">Ha a diktálásban felismert gyógyszer vagy a felhasznált anyag (pl. érzéstelenítő) csoportja ütközik a páciens egészségügyi figyelmeztetésével, a Kezelés képernyőn piros jelzés jelenik meg. A jelzés nem dönt az orvos helyett, a mentést nem akadályozza, és nem kerül a páciensnek küldött változatba. <b>Demó: kitalált, szemléltető lista – nem szakmai forrás.</b> Az érzékenység kulcsszavait vesszővel válaszd el; a figyelmeztetés szövegében keresi (pl. „penicillin” → „Penicillin-allergia”).</p>
    <div class="scroll-x"><table class="t ss">
      <thead><tr><th>Hatóanyag / gyógyszernév</th><th>Csoport</th><th>Érzékenység (kulcsszavak)</th><th /></tr></thead>
      <tbody><tr v-for="c in list" :key="c.id">
        <td><input v-model.lazy="c.drug" class="inp" placeholder="pl. ibuprofen"></td>
        <td><input v-model.lazy="c.group" class="inp" placeholder="pl. NSAID"></td>
        <td><input v-model.lazy="c.sens" class="inp" placeholder="pl. aszpirin, vérhígító"></td>
        <td><button class="btn sm ghost" title="Sor törlése" @click="del(c.id)">✕</button></td>
      </tr></tbody>
    </table></div>
  </div>
</template>
