<script setup lang="ts">
// v2.13 9. és 2. pont: a kartonba mentett szakmai összefoglaló – a változatlan AI-mondaton kis ✦ jelölés (rámutatva „AI-javaslat, orvos által jóváhagyva”),
// az orvos által átírt mondaton nincs jelölés; alatta a lenyitható „Jóváhagyás” sor (ki, mikor hagyta jóvá, mit írt át – az eredeti AI-mondat megmarad).
import { AI_TIP_SAVED, approvalText, markSentences, type ApprovalLog, type ProSummarySaved } from '~/utils/v213c'
const props = defineProps<{ pro?: ProSummarySaved; approval?: ApprovalLog }>()
const parts = computed(() => (props.pro ? markSentences(props.pro.text, props.pro.ai) : []))
</script>

<template>
  <div>
    <div v-if="pro" class="pro-saved" data-test="szakmai-osszefoglalo-karton">
      <template v-for="(s, i) in parts" :key="i"><span v-if="s.ai" class="ai-mark" :title="AI_TIP_SAVED" data-test="ai-jeloles">✦</span>{{ s.text }}{{ i < parts.length - 1 ? ' ' : '' }}</template>
    </div>
    <details v-if="approval" class="small appr" data-test="jovahagyas-naplo">
      <summary>Jóváhagyás: {{ approvalText(approval) }}</summary>
      <div v-for="it in approval.items.filter(x => x.edited)" :key="it.id" class="appr-it">
        <span class="muted">AI eredeti:</span> {{ it.ai }}<br>
        <span class="muted">{{ it.final === null ? 'törölve' : 'átírva:' }}</span> {{ it.final ?? '' }}
      </div>
      <!-- v2.14 6. pont (B-074): a lezárt kezelés utólagos átírásai -->
      <div v-for="(l, k) in approval.later || []" :key="'l' + k" class="appr-it" data-test="jovahagyas-utolag">
        <span class="muted">Utólag átírva ({{ l.by }}, {{ new Date(l.at).toLocaleString('hu-HU', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }) }}):</span> {{ l.final }}<br>
        <span v-if="l.ai" class="muted">AI eredeti:</span> {{ l.ai }}
      </div>
    </details>
  </div>
</template>

<style scoped>
.pro-saved { font-size: 14px; line-height: 1.5; background: #f6f9fb; border-radius: 8px; padding: 6px 10px; margin: 4px 0 }
.ai-mark { color: var(--blue); font-size: 11px; margin-right: 2px; cursor: help; vertical-align: super }
.appr { margin: 2px 0 4px; color: var(--slate) }
.appr summary { cursor: pointer }
.appr-it { border-left: 2px solid #e2e8f0; padding: 2px 8px; margin: 4px 0 }
</style>
