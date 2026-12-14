<script setup lang="ts">
// v2.19a (gyűjtő v2.19 11. pont 3–4., 7.): csoportos, kereshető kezelésválasztó – mindenhol ugyanaz (Új időpont, Kezelés → tétel, „A szokásos”, Diktálás-labor).
// Felül kereső (ékezet nélkül, kulcsszóra is) és „Mondd” gomb; „Gyakori” sor; bal oldalon a csoportok színjellel és darabszámmal, jobb oldalon a tételek
// (név, egység, ár a kiválasztott foghoz számolva, változat); több tétel kijelölhető; alul a kijelöltek, az összeg és a „Hozzáadás (N)”.
// Billentyűzet: gépelés azonnal keres, ↑ / ↓ léptet, Enter kijelöl, Ctrl+Enter hozzáad, Esc bezár. Telefonon teljes képernyős lap, a csoportok felül görgethető sávban.
import { useDataStore } from '~/stores/data'
import { useVoiceStore } from '~/stores/voice'
import { analyze } from '~/utils/parser'
import type { TreatmentType } from '~/utils/types'
import { FEE_CLASS, catalogIndex, frequentTypes, groupMeta, groupOf, isRow, pickerGroups, priceOf, resolveForTooth, rowOf, searchTypes, feeClass, variantsOf } from '~/utils/v219'

const props = withDefaults(defineProps<{ tooth?: number | null; multi?: boolean; preselected?: string[]; title?: string; confirmLabel?: string }>(), { tooth: null, multi: true, preselected: () => [], title: 'Kezelés hozzáadása', confirmLabel: 'Hozzáadás' })
const emit = defineEmits<{ pick: [ids: string[]]; close: [] }>()
const data = useDataStore(), voice = useVoiceStore()
const types = computed(() => data.db.types)
const byId = (id: string) => types.value.find(t => t.id === id)

const q = ref('')
const picked = ref<string[]>(props.preselected.filter(id => byId(id)))
const groups = computed(() => pickerGroups(types.value))
const startGroup = () => { const f = picked.value.map(byId).find(Boolean); const g = f ? groupOf(f) : ''; return groups.value.some(x => x.id === g) ? g : groups.value[0]?.id || '' }
const gid = ref(startGroup())
const searching = computed(() => !!q.value.trim())
const rows = computed<TreatmentType[]>(() => searching.value
  ? searchTypes(types.value, q.value, data.db.settings.synonyms)
  : types.value.filter(t => groupOf(t) === gid.value && isRow(t) && !t.off).sort((a, b) => catalogIndex(a) - catalogIndex(b)))
const freq = computed(() => frequentTypes(data.db).map(byId).filter((t): t is TreatmentType => !!t))
const cur = computed(() => groups.value.find(g => g.id === gid.value))

/* ---------- kijelölés (változatnál a család egy tagja) ---------- */
const family = (r: TreatmentType) => [r.id, ...types.value.filter(t => t.variantOf === r.id).map(t => t.id)]
const pickedOf = (r: TreatmentType) => picked.value.find(id => family(r).includes(id))
function toggle(r: TreatmentType) {
  const p = pickedOf(r)
  if (!props.multi) { picked.value = p ? [] : [r.id]; if (!p) confirm(); return }
  picked.value = p ? picked.value.filter(x => x !== p) : [...picked.value, r.id]
}
function pickVariant(r: TreatmentType, v: TreatmentType) {
  const fam = family(r)
  picked.value = [...picked.value.filter(x => !fam.includes(x)), v.id]
  if (!props.multi) confirm()
}
const unpick = (id: string) => { picked.value = picked.value.filter(x => x !== id) }

/* ---------- ár és jelölések ---------- */
const SUF = ['', 'es', 'es', 'as', 'es', 'ös', 'os', 'es', 'as']
const toothLabel = (n: number) => `${n}-${SUF[n % 10] || 'es'}`
const toothInfo = computed(() => (props.tooth ? `${toothLabel(props.tooth)} fog · ${FEE_CLASS[feeClass(props.tooth)]}` : ''))
const eff = (t: TreatmentType) => byId(resolveForTooth(types.value, t.id, props.tooth)) || t
const price = (t: TreatmentType) => priceOf(eff(t), props.tooth, 1)
const ft = (n: number) => (n ? n.toLocaleString('hu-HU') + ' Ft' : 'díjmentes')
function note(t: TreatmentType): string {
  if (eff(t) !== t) return eff(t).name
  if (t.byTooth) return props.tooth ? `${FEE_CLASS[feeClass(props.tooth)]} ár a ${toothLabel(props.tooth)} foghoz` : `${ft(t.byTooth[0])} – ${ft(t.byTooth[2])}`
  if (t.priceBySurf && t.needsSurface) return `${t.priceBySurf.map(x => (x / 1000).toLocaleString('hu-HU')).join(' / ')} e Ft · 1 / 2 / 3+ felszín`
  return ''
}
const shownPrice = (r: TreatmentType) => { const p = pickedOf(r); return price(p ? byId(p) || r : r) }
const total = computed(() => picked.value.reduce((s, id) => { const t = byId(id); return s + (t ? price(t) : 0) }, 0))
const pickedList = computed(() => picked.value.map(byId).filter((t): t is TreatmentType => !!t))

/* ---------- billentyűzet ---------- */
const active = ref(0)
watch([q, gid], () => { active.value = 0 })
const inp = ref<HTMLInputElement | null>(null)
const listEl = ref<HTMLElement | null>(null)
function move(d: number) {
  if (!rows.value.length) return
  active.value = (active.value + d + rows.value.length) % rows.value.length
  nextTick(() => listEl.value?.querySelector<HTMLElement>(`[data-i="${active.value}"]`)?.scrollIntoView({ block: 'nearest' }))
}
function onKey(e: KeyboardEvent) {
  if (e.key === 'Escape') { e.preventDefault(); emit('close'); return }
  if (e.key === 'ArrowDown') { e.preventDefault(); move(1); return }
  if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); return }
  if (e.key === 'Enter') {
    e.preventDefault()
    if ((e.ctrlKey || e.metaKey) && picked.value.length) { confirm(); return }
    const r = rows.value[active.value]; if (r) toggle(r)
    return
  }
  // gépelés bárhol: azonnal a keresőbe
  if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && document.activeElement !== inp.value) { inp.value?.focus() }
}
function pickGroup(id: string) { gid.value = id; q.value = '' }
function confirm() { if (!picked.value.length) return; emit('pick', [...picked.value]) }

/* ---------- „Mondd”: a kimondott kezelés a keresőbe, a felismert tétel kijelölve ---------- */
async function say() {
  if (voice.recording) { voice.stop(); return }
  q.value = ''
  await voice.start({ get: () => q.value, set: v => {
    const text = v.replace(/[.!?]+$/g, '').trim()
    const found = [...analyze(text, { types: types.value, items: [] }).types].map(byId).filter((t): t is TreatmentType => !!t && !t.off)
    if (found.length) { found.forEach(t => { const r = rowOf(types.value, t); if (!pickedOf(r)) picked.value = props.multi ? [...picked.value, t.id] : [t.id] }); q.value = rowOf(types.value, found[0]!).name }
    else q.value = text
  } }, { prompt: () => '' })
}
onMounted(() => { nextTick(() => inp.value?.focus()) })
onBeforeUnmount(() => { if (voice.recording) voice.stop() })
</script>

<template>
  <Teleport to="body">
    <div class="tp-back" @mousedown.self="emit('close')">
      <div class="tp" role="dialog" aria-modal="true" :aria-label="title" data-test="kezelesvalaszto" @keydown="onKey">
        <div class="tp-head">
          <div class="tp-title">
            <h2>{{ title }}</h2>
            <span v-if="toothInfo" class="tp-tooth"><AppIcon name="tooth" :size="14" />{{ toothInfo }}</span>
          </div>
          <button class="tp-x" type="button" aria-label="Bezárás" @click="emit('close')">×</button>
        </div>
        <div class="tp-top">
          <div class="tp-search" role="search">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
            <input ref="inp" v-model="q" aria-label="Keresés a kezelések között" placeholder="Keress: gyökér, korona, húzás, CBCT…" data-test="kv-kereso" autocomplete="off">
            <button v-if="q" class="tp-clear" type="button" aria-label="Keresés törlése" @click="q = ''; inp?.focus()">×</button>
            <button class="tp-say" :class="{ rec: voice.recording }" type="button" :disabled="voice.processing" data-test="kv-mondd" @click="say"><AppIcon :name="voice.recording ? 'stop' : 'mic'" :size="16" />{{ voice.recording ? 'Kész' : 'Mondd' }}</button>
          </div>
          <div v-if="freq.length" class="tp-freq" data-test="kv-gyakori">
            <span class="tp-lab">Gyakori</span>
            <button v-for="f in freq" :key="f.id" type="button" class="tp-fchip" :class="{ on: !!pickedOf(f) }" :aria-pressed="!!pickedOf(f)" @click="toggle(f)">{{ f.name.replace(/\s*\(.*\)$/, '') }}</button>
          </div>
        </div>
        <div class="tp-body">
          <nav class="tp-groups" aria-label="Kezeléscsoportok" data-test="kv-csoportok">
            <button v-for="g in groups" :key="g.id" type="button" class="tp-g" :class="{ on: g.id === gid && !searching }" :aria-current="g.id === gid && !searching" @click="pickGroup(g.id)">
              <i :style="{ background: g.color }" /><span class="tp-gn">{{ g.name }}</span><b>{{ g.n }}</b>
            </button>
          </nav>
          <section ref="listEl" class="tp-list" data-test="kv-tetelek">
            <div class="tp-lh"><h3>{{ searching ? 'Találatok' : cur?.name }}</h3><span>{{ rows.length }}</span></div>
            <div v-if="!rows.length" class="tp-empty">Nincs találat</div>
            <div v-for="(r, i) in rows" :key="r.id" class="tp-row" :class="{ on: !!pickedOf(r), act: i === active }" :data-i="i" :style="{ '--gc': groupMeta(groupOf(r)).color }">
              <button type="button" class="tp-main" :aria-pressed="!!pickedOf(r)" @click="toggle(r); active = i">
                <span class="tp-cb" aria-hidden="true"><svg v-if="pickedOf(r)" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7" /></svg></span>
                <span class="tp-txt">
                  <span class="tp-name">{{ r.name }}</span>
                  <span class="tp-meta">
                    <span v-if="searching" class="tp-grp"><i />{{ groupMeta(groupOf(r)).name }}</span>
                    <span v-if="r.unit" class="tp-unit">{{ r.unit }}</span>
                    <span v-if="note(r)" class="tp-note">{{ note(r) }}</span>
                  </span>
                </span>
                <span class="tp-price">{{ ft(shownPrice(r)) }}</span>
              </button>
              <div v-if="variantsOf(types, r).length" class="tp-vars" role="group" :aria-label="r.name + ' – változat'">
                <button v-for="v in variantsOf(types, r)" :key="v.id" type="button" class="tp-v" :class="{ on: pickedOf(r) === v.id }" :aria-pressed="pickedOf(r) === v.id" @click="pickVariant(r, v)">{{ v.variantLabel }} <small>{{ ft(price(v)) }}</small></button>
              </div>
            </div>
          </section>
        </div>
        <div class="tp-foot">
          <div class="tp-picked" data-test="kv-kijeloltek">
            <span v-if="!pickedList.length" class="tp-lab">Nincs kijelölt tétel</span>
            <span v-for="t in pickedList" :key="t.id" class="tp-pchip">{{ t.name }}<button type="button" :aria-label="t.name + ' eltávolítása'" @click="unpick(t.id)">×</button></span>
          </div>
          <div class="tp-total"><small>Összesen</small><b data-test="kv-osszeg">{{ total.toLocaleString('hu-HU') }} Ft</b></div>
          <button class="btn" type="button" @click="emit('close')">Mégse</button>
          <button class="btn pri tp-add" type="button" :disabled="!picked.length" data-test="kv-hozzaadas" @click="confirm">{{ confirmLabel }}{{ picked.length ? ` (${picked.length})` : '' }}</button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.tp-back { position: fixed; inset: 0; z-index: 240; background: rgba(30, 34, 38, .5); backdrop-filter: blur(3px); -webkit-backdrop-filter: blur(3px); display: flex; align-items: center; justify-content: center; padding: 20px }
.tp { width: min(1060px, 100%); height: min(720px, calc(100dvh - 40px)); background: #fff; border-radius: 18px; box-shadow: var(--shadow-lg); display: flex; flex-direction: column; overflow: hidden; color: var(--text) }
.tp-head { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 18px 24px 10px }
.tp-title { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; min-width: 0 }
.tp-title h2 { margin: 0; font-size: 21px; font-weight: 800; color: var(--text); letter-spacing: -.2px }
.tp-tooth { display: inline-flex; align-items: center; gap: 6px; background: var(--blue-l); color: var(--blue-d); font-weight: 700; font-size: 13px; padding: 4px 10px; border-radius: 999px }
.tp-x { width: 44px; height: 44px; border-radius: 12px; border: 1px solid var(--line); background: #fff; font-size: 22px; color: var(--slate); flex: 0 0 auto }
.tp-top { padding: 0 24px 12px; display: flex; flex-direction: column; gap: 10px }
.tp-search { display: flex; align-items: center; gap: 10px; height: 52px; padding: 0 8px 0 16px; border: 2px solid var(--teal); border-radius: 14px; color: #0b7a72 }
.tp-search:focus-within { box-shadow: 0 0 0 4px rgba(19, 176, 165, .15) }
.tp-search input { flex: 1; min-width: 0; border: 0; outline: none; font-size: 17px; font-weight: 500; background: transparent; color: var(--text) }
.tp-clear { width: 34px; height: 34px; border: 0; border-radius: 10px; background: #eef0f2; color: var(--slate); font-size: 18px }
.tp-say { height: 40px; padding: 0 14px; border: 0; border-radius: 10px; background: #f1ecfb; color: #6a3cc0; font-weight: 700; display: inline-flex; align-items: center; gap: 6px }
.tp-say.rec { background: var(--red); color: #fff; animation: tp-pulse 1.2s infinite }
@keyframes tp-pulse { 50% { box-shadow: 0 0 0 6px rgba(232, 52, 78, .2) } }
.tp-freq { display: flex; align-items: center; gap: 8px; flex-wrap: wrap }
.tp-lab { font-size: 12.5px; font-weight: 700; color: var(--slate); text-transform: uppercase; letter-spacing: .6px; margin-right: 2px }
.tp-fchip { height: 36px; padding: 0 14px; border-radius: 999px; border: 1.5px solid #cfd7dd; background: #fff; font-weight: 600; font-size: 14px; transition: .15s }
.tp-fchip:hover { border-color: var(--teal) }
.tp-fchip.on { background: #0b7a72; border-color: #0b7a72; color: #fff; box-shadow: 0 5px 12px rgba(11, 122, 114, .28) }
.tp-body { flex: 1; min-height: 0; display: flex; border-top: 1px solid var(--line) }
.tp-groups { width: 270px; flex: 0 0 270px; overflow-y: auto; padding: 10px; background: #f7f9fa; border-right: 1px solid var(--line); display: flex; flex-direction: column; gap: 2px }
.tp-g { display: flex; align-items: center; gap: 10px; min-height: 44px; padding: 0 12px; border: 0; border-radius: 10px; background: transparent; text-align: left; font-weight: 600; font-size: 14.5px; color: var(--text) }
.tp-g i { width: 10px; height: 10px; border-radius: 3px; flex: 0 0 10px }
.tp-g .tp-gn { flex: 1 }
.tp-g b { font-size: 12px; color: var(--slate); background: #eef0f2; border-radius: 999px; padding: 2px 8px }
.tp-g:hover { background: #eef2f5 }
.tp-g.on { background: #fff; font-weight: 800; box-shadow: 0 1px 3px rgba(40, 60, 80, .12) }
.tp-list { flex: 1; min-width: 0; overflow-y: auto; padding: 14px 22px 18px; display: flex; flex-direction: column; gap: 8px }
.tp-lh { display: flex; align-items: baseline; justify-content: space-between; gap: 12px }
.tp-lh h3 { margin: 0; font-size: 17px; font-weight: 800; color: var(--text); text-transform: none; letter-spacing: 0 }
.tp-lh span { font-size: 13px; color: var(--slate); font-weight: 700 }
.tp-empty { padding: 40px 0; text-align: center; color: var(--slate) }
.tp-row { border-radius: 12px; border: 1.5px solid var(--line); background: #fff; border-left: 4px solid var(--gc); transition: .12s }
.tp-row:hover { border-color: #cdd6dd; border-left-color: var(--gc) }
.tp-row.act { box-shadow: 0 0 0 3px rgba(19, 176, 165, .22) }
.tp-row.on { border-color: var(--teal); border-left-color: var(--gc); background: #f0faf9 }
.tp-main { display: flex; align-items: center; gap: 14px; width: 100%; min-height: 58px; padding: 9px 14px; border: 0; background: transparent; text-align: left }
.tp-cb { width: 22px; height: 22px; flex: 0 0 22px; border-radius: 7px; border: 2px solid #b9c2ca; background: #fff; display: flex; align-items: center; justify-content: center }
.tp-row.on .tp-cb { background: #0b7a72; border-color: #0b7a72 }
.tp-txt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px }
.tp-name { font-size: 15px; font-weight: 700 }
.tp-meta { display: flex; gap: 6px; flex-wrap: wrap; font-size: 12px; color: var(--slate) }
.tp-grp { display: inline-flex; align-items: center; gap: 5px; font-weight: 600 }
.tp-grp i { width: 8px; height: 8px; border-radius: 2px; background: var(--gc) }
.tp-unit { background: #eef0f2; border-radius: 6px; padding: 1px 7px; font-weight: 600 }
.tp-note { background: var(--yellow-l); color: #8a4b08; border-radius: 6px; padding: 1px 7px; font-weight: 600 }
.tp-price { font-size: 16px; font-weight: 800; white-space: nowrap }
.tp-vars { display: flex; gap: 6px; flex-wrap: wrap; padding: 0 14px 10px 50px }
.tp-v { height: 32px; padding: 0 12px; border-radius: 999px; border: 1.5px solid #d5dce2; background: #fff; font-weight: 600; font-size: 13px }
.tp-v small { color: var(--slate); font-weight: 600; margin-left: 4px }
.tp-v.on { background: var(--gc); border-color: var(--gc); color: #fff }
.tp-v.on small { color: #fff; opacity: .85 }
.tp-foot { display: flex; align-items: center; gap: 14px; padding: 12px 24px calc(12px + var(--safe-b)); border-top: 1px solid var(--line); background: #fbfcfc }
.tp-picked { flex: 1; min-width: 0; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; max-height: 76px; overflow-y: auto }
.tp-pchip { display: inline-flex; align-items: center; gap: 4px; height: 32px; padding: 0 4px 0 12px; border-radius: 999px; background: #e6f7f5; color: #0b6f68; font-size: 13px; font-weight: 700 }
.tp-pchip button { width: 26px; height: 26px; border: 0; border-radius: 999px; background: transparent; color: inherit; font-size: 16px }
.tp-total { display: flex; flex-direction: column; align-items: flex-end }
.tp-total small { font-size: 12px; color: var(--slate) }
.tp-total b { font-size: 20px; font-weight: 800; white-space: nowrap }
.tp-add { background: #0b7a72; border-color: #0b7a72; min-height: 46px; font-weight: 800 }
/* iOS / telefon: teljes képernyős lap, a csoportok felül vízszintesen görgethető sávban */
@media (max-width: 760px) {
  .tp-back { padding: 0; align-items: stretch }
  .tp { width: 100%; height: 100dvh; border-radius: 0; padding-top: env(safe-area-inset-top, 0px) }
  .tp-head { padding: 12px 14px 8px }
  .tp-top { padding: 0 14px 10px }
  .tp-freq { flex-wrap: nowrap; overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none }
  .tp-fchip { flex: 0 0 auto }
  .tp-body { flex-direction: column }
  .tp-groups { width: auto; flex: 0 0 auto; flex-direction: row; overflow-x: auto; overflow-y: hidden; padding: 8px 10px; border-right: 0; border-bottom: 1px solid var(--line); gap: 6px; scrollbar-width: none; -webkit-overflow-scrolling: touch }
  .tp-g { flex: 0 0 auto; min-height: 40px; border-radius: 999px; background: #fff; border: 1.5px solid var(--line); white-space: nowrap }
  .tp-g.on { border-color: var(--teal) }
  .tp-list { padding: 10px 12px 14px }
  .tp-vars { padding-left: 14px }
  .tp-foot { flex-wrap: wrap; gap: 10px; padding: 10px 14px calc(10px + var(--safe-b)) }
  .tp-picked { flex: 1 1 100% }
  .tp-total { margin-right: auto; align-items: flex-start }
}
</style>
