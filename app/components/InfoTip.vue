<script setup lang="ts">
// v2.12b (gyűjtő v2.12 3. pont): magyarázó szöveg helyett egy ⓘ jel – rámutatásra / koppintásra mutatja a rövid súgót
defineProps<{ text?: string }>()
const open = ref(false)
</script>

<template>
  <span class="itip" :class="{ open }" tabindex="0" role="button" aria-label="Súgó" data-test="info" @click.stop="open = !open" @blur="open = false">
    <span class="itip-i" aria-hidden="true">ⓘ</span>
    <span class="itip-pop" role="tooltip"><slot>{{ text }}</slot></span>
  </span>
</template>
