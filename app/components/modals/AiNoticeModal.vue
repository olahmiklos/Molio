<script setup lang="ts">
// v2.13 3. pont: egyszeri, rövid AI-tájékoztató az első AI-funkció (diktálás / AI-összefoglaló) használatakor – „Részletek” link nélkül (teszt kiadás)
import { useUiStore } from '~/stores/ui'
import ModalShell from '~/components/ModalShell.vue'
import { AI_NOTICE_TEXT } from '~/utils/v213'
const props = defineProps<{ onOk?: () => void }>()
const ui = useUiStore()
const ok = ref<HTMLButtonElement | null>(null)
onMounted(() => ok.value?.focus())
function done() { ui.close(); props.onOk?.() }
</script>

<template>
  <ModalShell title="AI a Molióban">
    <p data-test="ai-tajekoztato" style="margin:0 0 14px">{{ AI_NOTICE_TEXT }}</p>
    <button ref="ok" class="btn pri" type="button" data-test="ai-tajekoztato-ok" @click="done">Értem</button>
  </ModalShell>
</template>
