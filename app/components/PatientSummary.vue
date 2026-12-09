<script setup lang="ts">
// Gyors betegösszefoglaló (spec 2.2.2) – szabályalapú kivonat, nem AI által írt szöveg
import { usePatientStore } from '~/stores/patient'
// v2.12b 3. pont D2: „brief” – 3 sor: legutóbbi kezelés, nyitott teendő, következő időpont (a figyelmeztetés a fejlécben, a kezelt fogak a fogtérképen)
const props = defineProps<{ patientId: string; limit?: number; brief?: boolean }>()
const patients = usePatientStore()
const lines = computed(() => { let l = patients.summary(props.patientId); if (props.brief) l = l.filter(x => ['last', 'todo', 'next'].includes(x.kind)); return props.limit ? l.slice(0, props.limit) : l })
</script>

<template>
  <ul class="sum">
    <li v-if="brief && !lines.length" class="muted">–</li>
    <li v-for="(l, i) in lines" :key="i">
      <template v-if="l.kind === 'base'"><b>{{ l.strong }}</b>, {{ l.text }}.</template>
      <template v-else-if="l.kind === 'warn'"><HealthWarning :text="l.text" compact /></template>
      <template v-else-if="l.kind === 'last'">Legutóbbi kezelés: <b>{{ l.strong }}</b>, {{ l.text }}</template>
      <template v-else-if="l.kind === 'todo'">📌 <template v-if="!brief">Teendő a legutóbbi bejegyzésből: </template><b>{{ l.text }}</b></template>
      <template v-else-if="l.kind === 'next'">{{ l.text }}<template v-if="!brief"> – meg nem jelenési kockázat:</template> <RiskBadge :risk="l.risk!" /></template>
      <template v-else>{{ l.text }}</template>
    </li>
  </ul>
</template>
