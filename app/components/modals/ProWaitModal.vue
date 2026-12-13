<script setup lang="ts">
// v2.18 (B-090): Mentés / Lezárás közben az AI-összefoglaló még készül – felugró várakozó ablak; a kész szöveggel magától továbblép
// (a hívó zárja be). Ha a felhasználó bezárja, a mentés nem folytatódik.
import ModalShell from '~/components/ModalShell.vue'
const props = defineProps<{ onClose?: () => void }>()
onUnmounted(() => props.onClose?.())
</script>

<template>
  <ModalShell title="Összefoglaló">
    <div class="pw" data-test="osszefoglalo-var-ablak" role="status" aria-live="polite">
      <span class="pw-spin" aria-hidden="true" />
      <span>Az összefoglaló generálása folyamatban, kérem, várjon…</span>
    </div>
  </ModalShell>
</template>

<style scoped>
.pw { display: flex; align-items: center; gap: 12px; font-size: 16px; padding: 6px 0 10px }
.pw-spin { width: 22px; height: 22px; border: 3px solid #d7e3ee; border-top-color: var(--blue, #2a8ccc); border-radius: 50%; animation: pw-rot .8s linear infinite; flex: none }
@keyframes pw-rot { to { transform: rotate(360deg) } }
</style>
