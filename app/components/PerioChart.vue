<script setup lang="ts">
// v2.12b (gyűjtő v2.12 2. pont 3.–4.): parodontális diagram fogonként a fogtérkép mintájára – hat pont fogonként (felül / kívül a bukkális,
// belül a lingvális / palatinális oldal), a 4 mm-es és mélyebb tasak színnel, a vérzés ponttal, a mozgathatóság a fogszám mellett;
// összevetésnél a fogszám színe: zöld = javult, piros = romlott. Szöveg alig – a magyarázat az ⓘ jel mögött.
import { PERMANENT_LOWER, PERMANENT_UPPER, onViewerLeft } from '~/utils/teeth'
import { PD_DEEP, type PerioStep, type PerioTeeth, type PerioTrend } from '~/utils/perio'

const props = defineProps<{ teeth: PerioTeeth; missing: number[]; compare?: Record<number, PerioTrend>; cur?: PerioStep | null; editable?: boolean }>()
const emit = defineEmits<{ pd: [n: number, i: number, v: number | null]; bop: [n: number, i: number]; mob: [n: number]; miss: [n: number] }>()

/** a megjelenítés sorrendje: a meziális pont a középvonal felé */
const order = (n: number) => (onViewerLeft(n) ? [2, 1, 0] : [0, 1, 2])
const val = (n: number, i: number) => props.teeth[n]?.pd[i] ?? null
const bop = (n: number, i: number) => !!props.teeth[n]?.bop[i]
const cls = (v: number | null) => (v === null ? '' : v >= 6 ? 'p-hi' : v >= PD_DEEP ? 'p-mid' : 'p-ok')
const miss = (n: number) => props.missing.includes(n)
const isCur = (n: number, side: 0 | 1) => props.cur?.tooth === n && props.cur.side === side
const TREND: Record<PerioTrend, string> = { better: 'javult', worse: 'romlott', same: 'változatlan' }
function input(n: number, i: number, e: Event) {
  const t = (e.target as HTMLInputElement).value.trim()
  emit('pd', n, i, t === '' ? null : Math.max(0, Math.min(15, Math.round(Number(t)) || 0)))
}
const HELP = 'Szám: tasakmélység (mm) – narancs ≥ 4 mm, piros ≥ 6 mm · piros pont: vérzés szondázásra · fogszám melletti szám: mozgathatóság (0–3) · zöld / piros fogszám: javult / romlott a korábbihoz képest. Szerkesztésnél: a pontra kattintva vérzés, a fogszámra kattintva mozgathatóság, dupla kattintással hiányzó fog.'
</script>

<template>
  <div class="perio" data-test="paro-diagram">
    <span class="p-info" :title="HELP">ⓘ</span>
    <div v-for="(arch, ai) in [PERMANENT_UPPER, PERMANENT_LOWER]" :key="ai" class="p-arch" :class="ai ? 'lower' : 'upper'">
      <div v-for="n in arch" :key="n" class="p-tooth" :class="{ miss: miss(n), mid: n % 10 === 1 && onViewerLeft(n) }" :data-tooth="n">
        <template v-for="side in (ai ? [1, 0] : [0, 1]) as (0 | 1)[]" :key="side">
          <div v-if="side === (ai ? 0 : 1)" class="p-num" :class="compare?.[n] ? 't-' + compare[n] : ''" :title="`${n}${teeth[n]?.mob ? ' · mozgathatóság ' + teeth[n]!.mob : ''}${compare?.[n] ? ' · ' + TREND[compare[n]!] : ''}`"
            @click="editable && !miss(n) && emit('mob', n)" @dblclick="editable && emit('miss', n)">
            {{ n }}<sup v-if="teeth[n]?.mob">{{ teeth[n]!.mob }}</sup>
          </div>
          <div class="p-row" :class="{ cur: isCur(n, side) }" :title="side ? 'lingvális / palatinális' : 'bukkális / vesztibuláris'">
            <template v-if="!miss(n)">
              <div v-for="k in order(n)" :key="k" class="p-cell" :class="cls(val(n, side * 3 + k))">
                <input v-if="editable" class="p-in" inputmode="numeric" :value="val(n, side * 3 + k) ?? ''" :aria-label="`${n} ${side ? 'L' : 'B'} ${k}`" @change="input(n, side * 3 + k, $event)">
                <span v-else>{{ val(n, side * 3 + k) ?? '·' }}</span>
                <i class="p-dot" :class="{ on: bop(n, side * 3 + k) }" @click="editable && emit('bop', n, side * 3 + k)" />
              </div>
            </template>
            <div v-else class="p-x">✕</div>
          </div>
        </template>
      </div>
    </div>
  </div>
</template>

<style scoped>
.perio { position: relative; overflow-x: auto; padding: 4px 0 }
.p-info { position: absolute; right: 2px; top: 0; cursor: help; color: var(--slate); font-size: 15px }
.p-arch { display: flex; gap: 2px; justify-content: center; min-width: 760px }
.p-arch.lower { margin-top: 10px; padding-top: 10px; border-top: 2px dashed #e3e8ec }
.p-tooth { display: flex; flex-direction: column; align-items: stretch; width: 44px }
.p-tooth.mid { margin-right: 8px }
.p-tooth.miss { opacity: .45 }
.p-num { text-align: center; font-size: 11px; font-weight: 700; color: var(--slate); padding: 2px 0; border-radius: 4px; cursor: default; user-select: none }
.p-num sup { color: #8b4fe0; margin-left: 1px }
.p-num.t-better { background: #dff5e6; color: #1f7a3c }
.p-num.t-worse { background: #fde6ea; color: #a1241a }
.p-row { display: flex; gap: 1px; border-radius: 5px; padding: 1px }
.p-row.cur { box-shadow: 0 0 0 2px var(--pink) }
.p-cell { flex: 1; display: flex; flex-direction: column; align-items: center; font-size: 12px; line-height: 1.2; border-radius: 3px; background: #f5f7f9; min-height: 26px; padding-top: 2px }
.p-cell.p-ok { background: #eef6fb }
.p-cell.p-mid { background: #ffe3c2; color: #9a4b00; font-weight: 700 }
.p-cell.p-hi { background: #ffc9cf; color: #a1241a; font-weight: 700 }
.p-in { width: 100%; border: 0; background: transparent; text-align: center; font: inherit; color: inherit; padding: 0 }
.p-in:focus { outline: 2px solid var(--blue); border-radius: 3px }
.p-dot { width: 6px; height: 6px; border-radius: 50%; margin: 2px 0 1px; background: transparent; cursor: pointer }
.p-dot.on { background: #e8344e }
.p-x { flex: 1; text-align: center; color: #94a3b8; min-height: 26px; line-height: 26px; font-size: 12px }
</style>
