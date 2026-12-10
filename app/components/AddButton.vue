<script setup lang="ts">
// v2.12c (gyűjtő v2.12 10. pont 1.): egységes hozzáadás-gomb mindenhol – „+ Hozzáad” (vagy az elem nevével: „+ Tétel”, „+ Anyag”, „+ Javaslat”).
// Nagy, félkövér „+” jel és felirat; a lista / sor végén, jobbra igazítva használandó (a szülő `add-row` sora + `add-end` osztály). Felirat nélküli kis „+” sehol.
withDefaults(defineProps<{ label?: string }>(), { label: 'Hozzáad' })
</script>

<template>
  <button class="btn add" type="button" :aria-label="`Hozzáadás: ${label}`"><span class="plus" aria-hidden="true">+</span>{{ label }}</button>
</template>
