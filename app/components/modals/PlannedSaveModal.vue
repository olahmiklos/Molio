<script setup lang="ts">
// v2.7d (gyűjtő v2.7 6. pont 6. alpont): mentéskor, ha maradt megerősítetlen tervezett tétel – egyszeri összesítő kérdés (nem ⚠).
// Az „Egyenként” az alapértelmezett gomb; a kérdés mobilon is görgetés nélkül látszik.
import { useUiStore } from '~/stores/ui'
import ModalShell from '~/components/ModalShell.vue'
type Choice = 'done' | 'one' | 'notdone'
const props = defineProps<{ q: { text: string; buttons: { id: Choice; label: string }[]; def: Choice }; onPick: (c: Choice) => void }>()
const ui = useUiStore()
const defBtn = ref<HTMLButtonElement[] | null>(null)
onMounted(() => defBtn.value?.[0]?.focus())
function pick(c: Choice) { ui.close(); props.onPick(c) }
</script>

<template>
  <ModalShell title="Mentés előtt" class="plan-save">
    <p data-test="terv-kerdes" style="margin:0 0 12px"><b>{{ q.text }}</b></p>
    <div class="ps-acts">
      <template v-for="b in q.buttons" :key="b.id">
        <button v-if="b.id === q.def" ref="defBtn" class="btn pri" type="button" :data-test="'terv-' + b.id" @click="pick(b.id)">{{ b.label }}</button>
        <button v-else class="btn" type="button" :data-test="'terv-' + b.id" @click="pick(b.id)">{{ b.label }}</button>
      </template>
    </div>
  </ModalShell>
</template>
