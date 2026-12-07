<script setup lang="ts">
// v2.11c 1. pont 6.: a páciensnek küldött (laikus) változat szabad mondatai – csak kiküldéskor, az előnézetben látszanak;
// egyenként kivehetők / betehetők (a vázlat újra elkészül), a szakszó-ellenőrzés jelzése (átnézendő mondat) itt jelenik meg.
import { useDataStore } from '~/stores/data'
import { useOfficeStore } from '~/stores/office'
import { useUiStore } from '~/stores/ui'
import { LAY_CAT_LABEL } from '~/utils/v211c'
const props = defineProps<{ recordId: string; disabled?: boolean }>()
const data = useDataStore(), office = useOfficeStore(), ui = useUiStore()
const info = computed(() => data.db.records.find(r => r.id === props.recordId)?.patientInfo)
const cands = computed(() => info.value?.lay?.cands || [])
async function toggle(id: string, on: boolean) {
  const i = info.value; if (!i) return
  const manual = i.lay?.gen !== undefined && i.text.trim() !== i.lay.gen.trim()
  if (manual && !(await ui.confirm('A vázlatot kézzel módosítottad. A mondat be- / kivételével a vázlat újra elkészül, és a kézi módosítások elvesznek. Folytatod?', 'Folytatás'))) return
  office.setLayCand(props.recordId, id, on)
}
</script>

<template>
  <div v-if="cands.length" class="small lay-cands" data-test="laikus-mondatok">
    <b>A kezelésnél diktált mondatok a tájékoztatóban</b> <span class="muted">– kattintással kivehető / betehető (a tanács alapból bekerül; az alapbeállítás a Beállításokban)</span>
    <label v-for="c in cands" :key="c.id" class="lay-c" :class="{ off: !c.on }" data-test="laikus-mondat">
      <input type="checkbox" :checked="c.on" :disabled="disabled" @change="toggle(c.id, ($event.target as HTMLInputElement).checked)">
      <span class="lay-t">{{ c.text }} <span class="muted">({{ LAY_CAT_LABEL[c.cat] }})</span></span>
      <span v-if="c.flag.length" class="badge b-yellow" data-test="laikus-szakszo">szakszó: {{ c.flag.join(', ') }} – átnézendő</span>
    </label>
  </div>
</template>

<style scoped>
.lay-cands { margin-top: 8px; padding: 8px 10px; background: #f6f9fb; border-radius: 8px }
.lay-c { display: flex; gap: 8px; align-items: flex-start; padding: 6px 0; min-height: 32px; cursor: pointer; border-top: 1px solid #eef1f3; flex-wrap: wrap }
.lay-c input { width: 20px; height: 20px; flex: none; margin-top: 1px }
.lay-t { flex: 1; min-width: 0 }
.lay-c.off .lay-t { color: var(--slate); text-decoration: line-through }
</style>
