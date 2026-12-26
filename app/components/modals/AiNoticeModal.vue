<script setup lang="ts">
// v2.13 3. pont: egyszeri, rövid AI-tájékoztató az első AI-funkció (diktálás / AI-összefoglaló) használatakor.
// v2.29 5. pont: a „Részletek” link a Súgó „AI a Molióban” blokkját nyitja meg; a tájékoztató látottnak számít
import { useUiStore } from '~/stores/ui'
import ModalShell from '~/components/ModalShell.vue'
import { AI_NOTICE_TEXT, markAiNoticeSeen } from '~/utils/v213'
import { AI_HELP_LINK } from '~/data/aiHelp'
const props = defineProps<{ onOk?: () => void }>()
const ui = useUiStore()
const ok = ref<HTMLButtonElement | null>(null)
onMounted(() => ok.value?.focus())
function done() { ui.close(); props.onOk?.() }
/** „Részletek”: a diktálás nem indul el (az onOk elmarad), a navigációt a link végzi */
function details() { markAiNoticeSeen(typeof localStorage !== 'undefined' ? localStorage : null, new Date().toISOString()); ui.close() }
</script>

<template>
  <ModalShell title="AI a Molióban">
    <p data-test="ai-tajekoztato" style="margin:0 0 14px">{{ AI_NOTICE_TEXT }}</p>
    <div class="row">
      <button ref="ok" class="btn pri" type="button" data-test="ai-tajekoztato-ok" @click="done">Értem</button>
      <NuxtLink class="btn" :to="AI_HELP_LINK" data-test="ai-tajekoztato-reszletek" @click="details">Részletek</NuxtLink>
    </div>
  </ModalShell>
</template>
