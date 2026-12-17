<script setup lang="ts">
// v2.24 3. pont 7.: a felhasznált anyagból csak lejárt gyártási tétel van – a program magától nem von le belőle
import { useUiStore } from '~/stores/ui'
import ModalShell from '~/components/ModalShell.vue'
import { fmtDate } from '~/utils/dates'
import type { LotAsk } from '~/utils/stock'
const props = defineProps<{ q: LotAsk; onYes: () => void; onNew: () => void }>()
const ui = useUiStore()
function pick(fn: () => void) { ui.close(); fn() }
</script>

<template>
  <ModalShell title="Lejárt gyártási tétel">
    <p style="margin:0 0 6px" data-test="lejart-kerdes">Csak lejárt tétel van: <b>{{ q.name }}</b>, <template v-for="(l, i) in q.lots" :key="l.lot">{{ i ? ', ' : '' }}LOT <b>{{ l.lot }}</b> <span class="small" style="color:var(--red)">(lejárt: {{ fmtDate(l.expiry) }})</span></template>. Ezt használtátok?</p>
    <template #foot><button class="btn" data-test="lejart-uj" @click="pick(props.onNew)">Nem, új tétel</button><button class="btn pri" data-test="lejart-igen" @click="pick(props.onYes)">Igen, ezt</button></template>
  </ModalShell>
</template>
