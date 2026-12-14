<script setup lang="ts">
// v2.19a (gyűjtő v2.19 11. pont 1., 5.): a díjlista csoportonként – a rendelő kikapcsolhatja azokat a csoportokat, amelyeket nem végez
// (a kikapcsolt csoport tételei a választóban nem látszanak, és a diktálásban sem keletkeznek). Az árak a „Kezelési csomagok” fülön szerkeszthetők.
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import type { TreatmentType } from '~/utils/types'
import { catalogIndex, groupOf, isRow, pickerGroups, setGroupOn, variantsOf } from '~/utils/v219'

const data = useDataStore(), ui = useUiStore()
const types = computed(() => data.db.types)
const groups = computed(() => pickerGroups(types.value, true))
const open = ref('')
const rows = (gid: string) => types.value.filter(t => groupOf(t) === gid && isRow(t)).sort((a, b) => catalogIndex(a) - catalogIndex(b))
const ft = (n: number) => (n ? n.toLocaleString('hu-HU') : '0')
function priceText(t: TreatmentType) {
  if (t.priceBySurf && t.needsSurface) return t.priceBySurf.map(ft).join(' / ') + ' Ft'
  if (t.byTooth) return t.byTooth.map(ft).join(' / ') + ' Ft'
  const v = variantsOf(types.value, t)
  if (v.length) return v.map(x => ft(x.price)).join(' / ') + ' Ft'
  return t.price ? ft(t.price) + ' Ft' : 'díjmentes'
}
const varText = (t: TreatmentType) => (t.priceBySurf && t.needsSurface ? '1 / 2 / 3+ felszín' : t.byTooth ? 'front / kisőrlő / nagyőrlő' : variantsOf(types.value, t).map(x => x.variantLabel).join(' / '))
function toggle(gid: string, on: boolean, name: string) { setGroupOn(types.value, gid, on); ui.toast(on ? `${name}: bekapcsolva` : `${name}: kikapcsolva – a választóban és a diktálásban nem jelenik meg`) }
const total = computed(() => groups.value.reduce((s, g) => s + g.n, 0))
</script>

<template>
  <div class="card" data-test="dijlista">
    <div class="row" style="margin-bottom:12px"><h2 style="margin:0">Díjlista</h2><span class="badge b-gray">{{ total }} tétel · {{ groups.length }} csoport</span><span class="demo-badge" title="A demó árai Cooldent minta-árak">minta-árak</span>
      <InfoTip>A kikapcsolt csoport tételei a kezelésválasztóban nem látszanak, és a diktálásban sem keletkeznek. Az árak a <b>Kezelési csomagok</b> fülön szerkeszthetők.</InfoTip></div>
    <div class="fl-grid">
      <div v-for="g in groups" :key="g.id" class="fl-g" :class="{ off: !g.on, open: open === g.id }" :style="{ '--gc': g.color }">
        <div class="fl-h">
          <button type="button" class="fl-name" :aria-expanded="open === g.id" @click="open = open === g.id ? '' : g.id"><i />{{ g.name }} <b>{{ g.n }}</b></button>
          <label class="switch" :class="{ on: g.on }" :data-test="'csoport-' + g.id" @click.prevent="toggle(g.id, !g.on, g.name)"><i /></label>
        </div>
        <div v-if="open === g.id" class="scroll-x"><table class="t ss">
          <tbody><tr v-for="t in rows(g.id)" :key="t.id"><td class="small muted nowrap">{{ t.code || '–' }}</td><td><b>{{ t.name }}</b><div v-if="varText(t)" class="small muted">{{ varText(t) }}</div></td><td class="small nowrap">{{ t.unit || '' }}</td><td class="r nowrap"><b>{{ priceText(t) }}</b></td></tr></tbody>
        </table></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.fl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 10px; align-items: start }
.fl-g { border: 1.5px solid var(--line); border-left: 5px solid var(--gc); border-radius: 12px; background: #fff; transition: .15s }
.fl-g.open { grid-column: 1 / -1 }
.fl-g.off { opacity: .55; border-left-color: #cfd8df }
.fl-h { display: flex; align-items: center; gap: 10px; padding: 8px 12px }
.fl-name { flex: 1; display: flex; align-items: center; gap: 10px; border: 0; background: transparent; text-align: left; font-weight: 700; font-size: 14.5px; min-height: 40px; padding: 0 }
.fl-name i { width: 10px; height: 10px; border-radius: 3px; background: var(--gc) }
.fl-name b { font-size: 12px; color: var(--slate); background: #eef0f2; border-radius: 999px; padding: 2px 8px }
.fl-g table { margin: 0 12px 10px; width: calc(100% - 24px) }
</style>
