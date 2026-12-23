<script setup lang="ts">
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import { useInventoryStore } from '~/stores/inventory'
import { useTreatmentStore } from '~/stores/treatment'
import { useSuggestionStore } from '~/stores/suggestion'
import { useAppointmentStore } from '~/stores/appointment'
import { useRepository } from '~/repositories'
import { DEMO_LABEL, DEV_TOOLS, VERSION_BADGE, buildInfo } from '~/utils/meta'
import { logVisit } from '~/utils/visit'
import { todoAlerts } from '~/utils/v24'
import { autoUpdateAllowed, checkForUpdate, fetchServedVersion, hardRefresh, isNewer } from '~/utils/updates'

const data = useDataStore()
const ui = useUiStore()
const inv = useInventoryStore()
const sugs = useSuggestionStore()
const ap = useAppointmentStore()
const tx = useTreatmentStore()
const route = useRoute()
const st = computed(() => data.db.settings)

const nav = [
  { to: '/', label: 'Naptár', short: 'Naptár', icon: 'calendar', match: (p: string) => p === '/' },
  { to: '/paciensek', label: 'Páciensek', short: 'Páciensek', icon: 'users', match: (p: string) => p.startsWith('/paciensek') },
  { to: '/kezeles', label: 'Kezelés', short: 'Kezelés', icon: 'tooth', match: (p: string) => p.startsWith('/kezeles') },
  { to: '/emlekeztetok', label: 'Teendők', short: 'Teendők', icon: 'bell', match: (p: string) => p.startsWith('/emlekeztetok') },
  { to: '/raktar', label: 'Raktár', short: 'Raktár', icon: 'box', match: (p: string) => p.startsWith('/raktar') },
  { to: '/sterilizalas', label: 'Sterilizálás', short: 'Steril.', icon: 'shield', match: (p: string) => p.startsWith('/sterilizalas') },
  { to: '/beallitasok', label: 'Beállítások', short: 'Beáll.', icon: 'gear', match: (p: string) => p.startsWith('/beallitasok') || p.startsWith('/nevjegy') || p.startsWith('/sugo') },
]

// PWA: új verzió esetén a teszt ágon a program magától frissít, hogy senki ne ragadjon egy régi verzióban; a main ágon a felugró ablak jelzi (v2.3 6. pont, v2.5 1. pont).
// Ha éppen folyamatban lévő kezelés vagy nyitott ablak van, megvárja a végét (addig a sáv kínálja a kézi újratöltést).
const { $pwa } = useNuxtApp() as any
const busy = computed(() => tx.active || ui.modals.length > 0 || !!ui.confirmState || !!ui.choiceState)
// az új service worker aktiválása; ha a lapot még nem ő vezérli (első látogatás), nincs controllerchange, ezért biztonsági újratöltés
// v2.19a (B-091): ha nincs várakozó új worker (a régi worker a régi programot adja), a worker leregisztrálása és a program-gyorsítótár törlése után tölt újra
function applyUpdate() {
  if (!$pwa?.needRefresh) { void hardRefresh(); return }
  $pwa.updateServiceWorker(true)
  setTimeout(() => window.location.reload(), 2500)
}
/** v2.19a (B-091): a betöltés első pillanataiban (még nincs folyamatban lévő munka) az új verzió magától átvehető – minden ágon */
const startedAt = Date.now()
const justStarted = () => Date.now() - startedAt < 20000
// v2.3 6. pont: a main ágon (nyilvános demó) nincs csendes frissítés – felugró „Új verzió érhető el” ablak, OK után (piszkozatmentéssel) újratöltés;
// a teszt ágon a korábbi működés marad (magától frissít, ha nincs folyamatban lévő munka)
const isMain = buildInfo().env === 'DEMÓ'
const showUpdate = ref(false)
const RESUME = 'molio-resume-v23'
function tryAutoUpdate() {
  if (!$pwa?.needRefresh) return
  if (justStarted() && !busy.value) { applyUpdate(); return }
  if (isMain) { showUpdate.value = true; return }
  if (busy.value) { ui.setUpdate(applyUpdate); return }
  applyUpdate()
}
watch(() => $pwa?.needRefresh, tryAutoUpdate, { immediate: true })
/** v2.19a (B-091): a service workertől független verzió-ellenőrzés (/version.json): betöltéskor magától frissít (munkamenetenként célverziónként egyszer),
 * nyitott programnál a main ágon a felugró ablak, a teszt ágon szabad állapotban a frissítés, folyamatban lévő munkánál a „Frissítés” sáv */
async function versionCheck() {
  const served = await fetchServedVersion()
  if (!served || !isNewer(served, buildInfo())) return
  if (justStarted() && !busy.value && autoUpdateAllowed(served)) { void hardRefresh(); return }
  if (isMain && !busy.value) { showUpdate.value = true; return }
  ui.setUpdate(applyUpdate)
}
// v2.5 1. pont 4. (B-008): hiányzó régi programfájlnál (régi build chunkja már nincs a szerveren) sincs csendes újratöltés navigáció közben –
// a Nuxt automatikus chunk-reload bővítménye ki van kapcsolva (emitRouteChunkError: 'manual'); helyette a felugró ablak jelenik meg,
// és az OK előtt a folyamatban lévő munka piszkozatba kerül (minden ágon, mert ilyenkor a program nem tud tovább dolgozni).
const nuxtApp = useNuxtApp()
nuxtApp.hook('app:chunkError', () => { showUpdate.value = true })
watch(busy, b => { if (!b && !isMain) tryAutoUpdate() })
/** OK: a folyamatban lévő diktálás / szerkesztés piszkozatba kerül, majd az új verzió aktiválódik és az oldal újratöltődik */
async function confirmUpdate() {
  try {
    if (tx.active && tx.s) {
      tx.applyParse(); tx.saveDraft()
      localStorage.setItem(RESUME, JSON.stringify({ patientId: tx.s.patientId, apptId: tx.s.appointmentId }))
      await useRepository().save(data.db)
    }
  } catch { /* a frissítés ettől még lefusson */ }
  applyUpdate()
}
async function offerResume() {
  let j: { patientId: string; apptId: string | null } | null = null
  try { j = JSON.parse(localStorage.getItem(RESUME) || 'null'); localStorage.removeItem(RESUME) } catch { /* nincs */ }
  if (!j) return
  if (await ui.confirm('A frissítés előtt a folyamatban lévő diktálást <b>piszkozatba mentettük</b>. Folytatod ott, ahol abbahagytad?', 'Folytatás', false, 'Később')) {
    if (j.apptId) tx.startFromAppointment(j.apptId); else tx.startNew(j.patientId)
    navigateTo('/kezeles')
  }
}

/** v2.4 7., 10., 21. pont: a Teendők jelvénye – ütközések, jóváhagyásra váró tájékoztatók, beosztáson kívüli időpontok, lemondást jelzők */
const alerts = computed(() => todoAlerts(data.db))
const todoBadge = computed(() => alerts.value.total)
const todoTitle = computed(() => alerts.value.parts.join(' · '))
/** v2.12b 3. pont A2: a raktári figyelmeztetés helyett számjelvény a Raktár menüponton (rámutatásra az anyagnevek) */
// v2.24 4. pont 3.: a közeledő lejárat is itt jelez (a Teendőkbe nem kerül)
const stockBadge = computed(() => inv.badge)
const stockTitle = computed(() => inv.badgeTitle)
/** v2.12b 3. pont A1: a demó-tájékoztató csak az első indításkor (eszközönként egyszer), utána kis „Demó” jelvény a logó mellett */
const INTRO_KEY = 'molio-demo-intro'
const introOpen = ref(false)
const DEMO_TEXT = 'Bemutató verzió. Csak kitalált adatot rögzíts. A módosítások csak ezen az eszközön és ebben a böngészőben frissülnek és látszanak, más eszközön a demó a saját mintaadataival indul. A bemutató a látogatás idejét és az IP-címet naplózza.'
function closeIntro() { introOpen.value = false; try { localStorage.setItem(INTRO_KEY, '1') } catch { /* privát mód */ } }

onMounted(() => {
  try { introOpen.value = !localStorage.getItem(INTRO_KEY) } catch { introOpen.value = true }
  void nextTick(offerResume)
  // v2.4 20. pont: látogatás naplózása (látogatásonként egyszer; a hiba nem zavar más funkciót)
  void logVisit()
  // a main ágon 4 óránként háttér-ellenőrzés a nyitott oldalon (előtérbe kerüléskor és betöltéskor is)
  // v2.5 1. pont: betöltéskor is ellenőriz (az időpont a teszt ági fejlesztői részletekben látszik)
  void checkForUpdate()
  void versionCheck()
  if (isMain) setInterval(() => { void checkForUpdate() }, 4 * 3600 * 1000)
  setInterval(() => { void versionCheck() }, (isMain ? 30 : 5) * 60 * 1000)
  const set = () => { ui.online = navigator.onLine }
  set(); window.addEventListener('online', set); window.addEventListener('offline', set)
  // előtérbe kerüléskor azonnal keres új verziót (telefonon, tableten a háttérből visszatérve)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { void checkForUpdate(); void versionCheck() }
  })
  window.addEventListener('keydown', e => { if (e.key === 'Escape') { if (ui.choiceState) ui.pick(null); else if (ui.confirmState) ui.answer(false); else ui.close() } })
})
</script>

<template>
  <div>
    <!-- v2.4 22. pont: a rendelő adatsora (cím, telefon, rendelési idő, Súgó link) a fejlécből kikerült; a Súgó a Beállításokból érhető el -->
    <header class="hdr">
      <NuxtLink to="/" class="brand">
        <img src="/logo.svg" alt="">
        <div>
          <div class="nm">Mol<b>io</b></div>
          <small>{{ data.db.company.name }}</small>
        </div>
      </NuxtLink>
      <span class="demo-badge" :title="DEMO_TEXT" data-test="demo-jelveny" @click="introOpen = true">Demó</span>
      <!-- v2.12c 9. pont: a „Main-nézet előnézetében” csak ez a jelvény marad a teszt ági elemekből; egy kattintással vissza -->
      <button v-if="DEV_TOOLS && ui.mainPreview" class="mp-badge" type="button" title="Visszatérés a teszt ági nézethez" data-test="main-nezet-jelveny" @click="ui.mainPreview = false">Main-nézet ✕</button>
      <nav class="nav">
        <NuxtLink v-for="n in nav" :key="n.to" :to="n.to" :class="{ on: n.match(route.path) }">
          {{ n.label }}<span v-if="n.to === '/kezeles' && tx.active" class="flagdot" style="margin-left:6px;background:var(--pink)">●</span><span v-if="n.to === '/emlekeztetok' && todoBadge" class="flagdot" style="margin-left:6px" :title="todoTitle" data-test="teendo-jelveny">{{ todoBadge }}</span><span v-if="n.to === '/raktar' && stockBadge" class="flagdot" style="margin-left:6px" :title="stockTitle" data-test="raktar-jelveny">{{ stockBadge }}</span>
        </NuxtLink>
      </nav>
    </header>
    <!-- v2.12b 3. pont A1: a demó-sáv csak első indításkor; A2–A3: a raktári és a teendő-sáv helyett számjelvény a menüponton -->
    <div v-if="introOpen" class="demobar" data-test="demo-sav">
      <b>Bemutató verzió.</b>
      <span>Csak kitalált adatot rögzíts. A módosítások csak <b>ezen az eszközön és ebben a böngészőben</b> frissülnek és látszanak, más eszközön a demó a saját mintaadataival indul.</span>
      <span data-test="latogatas-tajekoztato">A bemutató a látogatás idejét és az IP-címet naplózza.</span>
      <button class="btn sm" type="button" data-test="demo-sav-ok" @click="closeIntro">OK</button>
    </div>
    <div v-if="!ui.online" class="demobar"><span class="badge b-yellow">offline – a diktáláshoz internet kell, a szöveg gépelhető</span></div>
    <NuxtLink v-if="ap.signals.length" to="/emlekeztetok" class="alertbar" style="background:#fdecea;color:#a1241a">
      ✉ {{ ap.signals.length }} páciens lemondást jelzett az emlékeztetőre (NEM válasz) – az asszisztens döntése szükséges →
    </NuxtLink>
    <!-- v2.19a (B-091): rövid, jól látható jelzés; egy kattintással frissít (az adatok megmaradnak); folyamatban lévő munkánál nem indul magától -->
    <div v-if="ui.updateAvailable" class="upd-bar" role="status" data-test="uj-verzio-sav">
      <b>Új verzió érhető el</b>
      <button class="btn sm" data-test="uj-verzio-frissites" @click="ui.applyUpdate()">Frissítés</button>
      <button class="btn sm ghost" @click="ui.updateAvailable = false">Később</button>
    </div>
    <main class="main">
      <slot />
    </main>
    <!-- v2.12b 3. pont A4: a verzió-, spec- és commit-szöveg a Névjegyben; a láblécben csak „Molio · Cooldent Kft.” (teszt ágon a verziójelvény és a Main-nézet előnézete) -->
    <footer class="foot">
      <div>
        <NuxtLink to="/nevjegy" class="fb" style="color:inherit;text-decoration:none" title="Névjegy">Mol<b>io</b> · {{ data.db.company.name }}</NuxtLink>
      </div>
      <div v-if="ui.devView" class="small" style="opacity:.8;display:flex;gap:8px;align-items:center;flex-wrap:wrap" data-test="teszt-verziojelveny">
        <span class="badge b-yellow" :title="VERSION_BADGE">{{ buildInfo().env }} · {{ DEMO_LABEL }}</span>
        <label class="switch" :class="{ on: ui.mainPreview }" data-test="main-nezet-elonezet-lablec" @click.prevent="ui.mainPreview = !ui.mainPreview"><i />Main-nézet előnézete</label>
      </div>
      <div class="dots"><i style="background:#ec2f7b" /><i style="background:#f5891f" /><i style="background:#13b0a5" /><i style="background:#3fa463" /><i style="background:#8b4fe0" /><i style="background:#2a8ccc" /></div>
    </footer>
    <nav class="tabbar">
      <NuxtLink v-for="n in nav" :key="n.to" :to="n.to" :class="{ on: n.match(route.path) }">
        <span class="ic"><AppIcon :name="n.icon" :size="22" /><i v-if="n.to === '/emlekeztetok' && todoBadge" class="tb-badge">{{ todoBadge }}</i><i v-if="n.to === '/raktar' && stockBadge" class="tb-badge">{{ stockBadge }}</i></span>{{ n.short }}
      </NuxtLink>
    </nav>

    <!-- modális ablakok -->
    <template v-for="m in ui.modals" :key="m.id">
      <div class="backdrop" @mousedown.self="ui.close()">
        <component :is="m.component" v-bind="m.props" />
      </div>
    </template>
    <div v-if="showUpdate" class="backdrop" style="z-index:200;align-items:center" role="alertdialog" aria-modal="true" aria-labelledby="upd-h" data-test="uj-verzio">
      <div class="modal" style="width:480px;margin-bottom:env(safe-area-inset-bottom)">
        <div class="mh"><h2 id="upd-h">Új verzió érhető el</h2></div>
        <div class="mb" style="line-height:1.55">Most került kiadásra a Molio új verziója. Az új verzió használatához kattintson az OK gombra – az oldal újratöltődik. A folyamatban lévő munkát (pl. diktálást) előtte piszkozatba mentjük, újratöltés után felajánljuk a folytatást.</div>
        <div class="mf" style="padding-bottom:max(14px, env(safe-area-inset-bottom))"><button class="btn pri" @click="confirmUpdate">OK</button></div>
      </div>
    </div>
    <div v-if="ui.confirmState" class="backdrop" style="z-index:250" @mousedown.self="ui.answer(false)">
      <div class="modal">
        <div class="mh"><h2>Megerősítés</h2></div>
        <div class="mb" style="line-height:1.55" v-html="ui.confirmState.msg" />
        <div class="mf">
          <button class="btn" @click="ui.answer(false)">{{ ui.confirmState.no }}</button>
          <button class="btn" :class="ui.confirmState.danger ? 'danger' : 'pri'" @click="ui.answer(true)">{{ ui.confirmState.yes }}</button>
        </div>
      </div>
    </div>
    <!-- v2.28 1. pont: több választású megerősítés (pl. Kezelés „Mégse”: Törlés / Kilépés, piszkozat marad / Vissza); telefonon a gombok egymás alatt -->
    <div v-if="ui.choiceState" class="backdrop" style="z-index:250" data-test="valasztas-ablak" @mousedown.self="ui.pick(null)">
      <div class="modal" style="width:520px">
        <div class="mh"><h2>{{ ui.choiceState.title }}</h2></div>
        <div class="mb" style="line-height:1.55" v-html="ui.choiceState.msg" />
        <div class="mf choice-btns">
          <button class="btn" data-test="valasztas-vissza" @click="ui.pick(null)">{{ ui.choiceState.back }}</button>
          <button v-for="c in ui.choiceState.choices" :key="c.id" class="btn" :class="c.kind === 'danger' ? 'danger' : c.kind === 'pri' ? 'pri' : ''" :data-test="c.test" @click="ui.pick(c.id)">{{ c.label }}</button>
        </div>
      </div>
    </div>
    <div v-if="ui.toastMsg" class="toast">{{ ui.toastMsg }}<button v-if="ui.toastAction" class="btn sm" style="margin-left:12px" @click="ui.runToastAction()" data-test="toast-gomb">{{ ui.toastAction.label }}</button></div>
  </div>
</template>
