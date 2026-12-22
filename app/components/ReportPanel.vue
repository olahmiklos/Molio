<script setup lang="ts">
// v2.26a – gyűjtő v2.26 8. pont: „Jelentés” fül a Kezelés képernyőn – mi kerül lejelentésre, még a jóváhagyás előtt.
// Elvégzett tételenként egy sor (fog, felszín, diagnózis BNO, kezelés NEAK); a lista a Lezárás megnyitásakor frissül. Valódi beküldés nincs (demó).
import { useTreatmentStore } from '~/stores/treatment'
import { DEMO_NOTE, FIN_LABEL, bnoChoices, bnoDot, neakChoices, neakName, rowMissing, type Fin } from '~/utils/v226'
import { bnoName } from '~/utils/dict/base'
import { toothSuffix } from '~/utils/teeth'
const tx = useTreatmentStore()
const rep = computed(() => tx.report)
const fin = computed(() => tx.finNow)
const FROM: Record<string, string> = { said: 'kimondva', status: 'a fogállapotból', picked: 'választva' }
function setFin(f: Fin) { tx.setFin(f) }
</script>

<template>
  <div class="rp" data-test="jelentes">
    <div class="rp-top">
      <div class="seg" role="group" aria-label="Finanszírozás">
        <button v-for="f in (['magan', 'neak'] as Fin[])" :key="f" type="button" class="seg-b" :class="{ on: fin === f }" :data-test="'jelentes-fin-' + f" @click="setFin(f)">{{ FIN_LABEL[f] }}</button>
      </div>
      <span class="badge b-gray" data-test="jelentes-demo">{{ DEMO_NOTE }}</span>
      <InfoTip>{{ fin === 'neak' ? 'NEAK-finanszírozott ellátás: a NEAK-jelentés adatai (diagnózis BNO-kóddal, beavatkozás NEAK fogászati kóddal).' : 'Magánellátás: az EESZT-adatszolgáltatáshoz szükséges adatok (diagnózis BNO-kóddal, elvégzett kezelés).' }} A lista a Lezárás megnyitásakor frissül, csak az elvégzett tételekkel. A diagnózist a program nem találja ki: a kimondott diagnózis vagy a kimondott fogállapot kódja kerül ide; több lehetséges kódnál, vagy ha nem hangzott el, te választasz. Hiányzó diagnózissal is jóváhagyható – a Teendők közé kerül. A finanszírozás alapértéke a Beállításokban.</InfoTip>
    </div>
    <p v-if="!rep" class="small muted" style="margin:8px 0 0" data-test="jelentes-ures">A Lezárás megnyitásakor készül el.</p>
    <template v-else>
      <p v-if="rep.stale" class="small" style="margin:8px 0 0;color:var(--orange)" data-test="jelentes-elavult">⚠ A tételek azóta változtak – a jóváhagyás előtt frissül.</p>
      <p v-if="!rep.rows.length" class="small muted" style="margin:8px 0 0">Nincs elvégzett tétel.</p>
      <div v-else class="rp-t" :class="{ neak: fin === 'neak' }">
        <div class="rp-h"><span>Fog</span><span>Felszín</span><span>Diagnózis (BNO)</span><span>{{ fin === 'neak' ? 'Kezelés (NEAK)' : 'Kezelés' }}</span></div>
        <div v-for="r in rep.rows" :key="r.key" class="rp-r" :class="{ none: r.none, warn: rowMissing(r, fin).length }" data-test="jelentes-sor">
          <span class="rp-c" data-l="Fog"><b>{{ r.tooth ? r.tooth + '-' + toothSuffix(r.tooth) : '–' }}</b></span>
          <span class="rp-c" data-l="Felszín">{{ r.surfaces.join('') || '–' }}</span>
          <span class="rp-c" data-l="Diagnózis">
            <template v-if="r.none"><span class="muted">–</span></template>
            <template v-else>
              <span v-if="r.bnoSel && r.bno.length < 2"><b>{{ bnoDot(r.bnoSel) }}</b> {{ bnoName(r.bnoSel) }} <span class="small muted">· {{ FROM[r.bnoFrom || 'picked'] }}</span></span>
              <label v-else class="rp-sel"><span v-if="!r.bnoSel" class="rp-w" title="Hiányzó vagy több lehetséges diagnózis">⚠</span>
                <select class="inp" :value="r.bnoSel || ''" data-test="jelentes-bno" @change="tx.pickReport(r.key, 'bno', ($event.target as HTMLSelectElement).value)">
                  <option value="">{{ r.bno.length ? 'válassz…' : 'diagnózis…' }}</option>
                  <option v-for="o in bnoChoices(r.bno)" :key="o.code" :value="o.code">{{ o.label }}</option>
                </select>
              </label>
            </template>
          </span>
          <span class="rp-c" data-l="Kezelés">
            <span>{{ r.typeName }}</span>
            <template v-if="fin === 'neak'">
              <span v-if="r.none" class="small muted" data-test="jelentes-nem-jelentendo"> · nem jelentendő kód</span>
              <span v-else-if="r.neakSel && r.neak.length < 2" class="small"> · <b>{{ r.neakSel }}</b> {{ neakName(r.neakSel) }}</span>
              <label v-else class="rp-sel"><span v-if="!r.neakSel" class="rp-w">⚠</span>
                <select class="inp" :value="r.neakSel || ''" data-test="jelentes-neak" @change="tx.pickReport(r.key, 'neak', ($event.target as HTMLSelectElement).value)">
                  <option value="">NEAK-kód…</option>
                  <option v-for="o in neakChoices(r.neak)" :key="o.code" :value="o.code">{{ o.label }}</option>
                </select>
              </label>
            </template>
            <span v-else-if="r.none" class="small muted" data-test="jelentes-nem-jelentendo"> · nem jelentendő kód</span>
          </span>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.rp-top { display: flex; flex-wrap: wrap; gap: 8px; align-items: center }
.seg { display: inline-flex; border: 1.5px solid #cfd8df; border-radius: 10px; overflow: hidden }
.seg-b { border: 0; background: #fff; padding: 8px 14px; min-height: 40px; font: inherit; font-weight: 700; cursor: pointer; color: var(--slate) }
.seg-b.on { background: #eef7fd; color: var(--blue-d) }
.rp-t { margin-top: 10px; display: grid; gap: 0; font-size: 14px }
.rp-h, .rp-r { display: grid; grid-template-columns: 70px 70px minmax(0, 1.3fr) minmax(0, 1.2fr); gap: 8px; align-items: center; padding: 6px 4px; border-bottom: 1px solid #e6ebef }
.rp-h { font-size: 12px; font-weight: 700; color: var(--slate) }
.rp-r.none { opacity: .55 }
.rp-r.warn { background: #fff8ec }
.rp-sel { display: inline-flex; align-items: center; gap: 4px; max-width: 100%; min-width: 0 }
.rp-sel select { min-height: 40px; max-width: 100%; min-width: 0 }
.rp-w { color: var(--orange); font-weight: 700 }
@media (max-width: 640px) {
  /* telefonon soronként kártya */
  .rp-h { display: none }
  .rp-r { grid-template-columns: 1fr 1fr; border: 1px solid #e6ebef; border-radius: 10px; margin-bottom: 8px; padding: 8px 10px }
  .rp-c:nth-child(3), .rp-c:nth-child(4) { grid-column: 1 / -1 }
  .rp-c::before { content: attr(data-l); display: block; font-size: 11px; color: var(--slate); font-weight: 700 }
}
</style>
