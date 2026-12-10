<script setup lang="ts">
// v2.12b (gyűjtő v2.12 3. pont): magyarázó szöveg helyett egy ⓘ jel – rámutatásra / koppintásra mutatja a rövid súgót
// v2.12c (10. pont (c), B-064): a buborék a body-ba teleportálva, fix pozícióval jelenik meg, így a lenyitható szakaszok (overflow: hidden) nem vágják le,
// és mindig a képernyőn belül marad (szükség esetén a jel fölött / balra nyílik)
import { placeTip } from '~/utils/v212c'
defineProps<{ text?: string }>()
const open = ref(false), hover = ref(false), focus = ref(false)
const show = computed(() => open.value || hover.value || focus.value)
const root = ref<HTMLElement | null>(null), pop = ref<HTMLElement | null>(null)
const pos = reactive({ left: 0, top: 0, maxWidth: 360 })
function place() {
  const el = root.value; if (!el) return
  const r = el.getBoundingClientRect(), vw = window.innerWidth, vh = window.innerHeight
  const sz = pop.value ? { w: pop.value.offsetWidth, h: pop.value.offsetHeight } : { w: 240, h: 60 }
  Object.assign(pos, placeTip(r, sz, vw, vh))
}
watch(show, async v => { if (v) { place(); await nextTick(); place() } })
function close() { open.value = false; hover.value = false; focus.value = false }
onMounted(() => { window.addEventListener('scroll', close, true); window.addEventListener('resize', close) })
onBeforeUnmount(() => { window.removeEventListener('scroll', close, true); window.removeEventListener('resize', close) })
</script>

<template>
  <span ref="root" class="itip" :class="{ open }" tabindex="0" role="button" aria-label="Súgó" data-test="info"
    @click.stop="open = !open" @mouseenter="hover = true" @mouseleave="hover = false" @focus="focus = true" @blur="open = false; focus = false">
    <span class="itip-i" aria-hidden="true">ⓘ</span>
    <ClientOnly>
      <Teleport to="body">
        <span v-if="show" ref="pop" class="itip-pop" role="tooltip" :style="{ left: pos.left + 'px', top: pos.top + 'px', maxWidth: pos.maxWidth + 'px' }"><slot>{{ text }}</slot></span>
      </Teleport>
    </ClientOnly>
  </span>
</template>
