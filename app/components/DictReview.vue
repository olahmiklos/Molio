<script setup lang="ts">
// A diktálás ellenőrzése (spec v2.3, 5., 9., 10., 13., 15., 17. pont; v2.4 2., 4., 6., 12., 13., 15. pont):
// a „Diktálás és jegyzet” kártyán belül, a diktált szöveg alatt – csak akkor jelenik meg valami, ha van ellenőrizendő (⚠) sor.
// v2.25 5. pont 1a.: a kérdések az AskBlock komponensben, egy helyen.
// ⚠ csak kockázatos eltérésnél (v2.4 2. pont); a kisebb AI-eltérés halvány jelzés a soron. A tanult javítás (fogszám / művelet / anyag) első
// alkalmazásakor jelölést kap és egy koppintással visszavonható. A nyers szöveg és a feldolgozás lépései csak a teszt ágon, a fejlesztői panelben.
import { useTreatmentStore } from '~/stores/treatment'
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import AskBlock from '~/components/dict/AskBlock.vue'
const DevDiag = __MOLIO_DEV__ ? defineAsyncComponent(() => import('~/components/dev/DevDiag.vue')) : null
const tx = useTreatmentStore()
const ui = useUiStore()
const data = useDataStore()
const s = computed(() => tx.s!)
const ai = computed(() => s.value.ai)
const learned = computed(() => tx.learnedApplied.filter(l => l.risky && l.first))
const omitted = computed(() => tx.macroHits.flatMap(h => h.lines.map((l, i) => ({ h, l, i })).filter(x => tx.lineOmitted(x.h, x.i))))
const interp = computed(() => ({
  // v2.11 3. pont 5.: hangzás szerinti cserék (eredeti → csere, hangzáskulcs, távolság); 4. pont 4.: a jelöltek és pontszámuk; 5. pont: életszerűségi jelzések
  hangzas: (tx.pipe.sound || []).map(w => ({ eredeti: w.from, csere: w.to, hangzaskulcs: `${w.key} → ${w.toKey}`, tavolsag: w.dist, ok: w.reason })),
  jeloltek: tx.ambHits.map(h => ({ kifejezes: h.phrase, elojegyzes: h.ctx, egyertelmu: h.clear, gyoztes: h.winner, jeloltek: h.cands.map(c => ({ jelolt: c.label, pont: Math.round(c.score * 100) / 100, indok: c.reasons.join('; ') })) })),
  eletszeruseg: tx.lifeNotes.map(n => ({ szabaly: n.kind, jelzes: n.text, elfogadva: s.value.lifeOk?.[n.key] || null })),
  tanultSzabalyok: tx.learnedApplied.map(l => ({ fajta: l.interp ? 'értelmezési' : 'szó', mit: l.rule.from, mire: l.rule.to, kategoria: l.rule.cat, lefutott: l.rule.uses || 0, elsoAlkalmazas: l.first })), visszavonva: s.value.undoRules, szabaly: tx.doneItems.map(i => ({ fog: i.tooth, muvelet: i.typeId })), anyagok: tx.rows.filter(r => r.checked).map(r => ({ anyag: r.id, db: r.qty, allapot: r.st })), ai: ai.value.state === 'done' ? { tetelek: ai.value.items, anyagok: ai.value.materials, modell: ai.value.model } : ai.value.state, jelzesek: tx.flags.map(f => f.key), rovidites: tx.macroHits.map(h => ({ nev: h.name, fogak: h.teeth })) }))
const typeName = (id: string) => data.db.types.find(t => t.id === id)?.name || id
</script>

<template>
  <div>
    <div v-if="s.dict.noSpeech" class="warn">Nem sikerült megérteni – kérjük, mondja újra.</div>
    <!-- v2.25 5. pont 1a.: minden kérdés (fogszám-eltérés, kétértelmű szó, életszerűség, ismeretlen anyag, AI-eltérés, hiányzó adat) egy blokkban -->
    <AskBlock />
    <div v-if="ai.state === 'err' && ui.devView" class="hint small">AI-értelmezés: {{ ai.error }} – a szabályalapú eredmény érvényes.</div>
    <!-- tanult javítás első alkalmazása (v2.4 6. pont, v2.5 4. pont 3.): jelölés „Korábbi javításod alapján” (a main ági egyszerű nézetben is)
         és egykoppintásos visszavonás; értelmezési szabálynál is (kifejezés → tétel / anyag / fogszám / mennyiség) -->
    <div v-for="l in learned" :key="l.rule.id" class="small row" style="gap:6px;margin:6px 0" data-test="tanult-javitas">
      <span class="learned-mark">Korábbi javításod alapján</span> „{{ l.rule.from }}” → <b>{{ l.interp ? l.rule.to : '„' + l.rule.to + '”' }}</b><span v-if="ui.devView" class="muted"> · {{ l.interp ? 'értelmezési szabály' : 'szószabály' }}, {{ l.rule.cat || '–' }}, első alkalmazás</span>
      <button class="btn sm" type="button" data-test="tanult-visszavonas" @click="tx.undoLearned(l.rule.id)">Visszavonás</button>
    </div>
    <!-- rövidítésből elhagyott sorok (v2.4 15. pont 4.): halványan, áthúzva megmaradnak, egy koppintással visszaállíthatók -->
    <div v-for="o in omitted" :key="o.h.key + o.i" class="small row" style="gap:6px;margin:4px 0;opacity:.7">
      <s>{{ tx.lineName(o.l) }}</s><span class="badge b-gray">elhagyva · „{{ o.h.name }}”</span>
      <button class="btn sm" type="button" @click="tx.restoreMacroLine(o.h, o.i)">Visszaállítás</button>
    </div>
    <!-- v2.7 5. pont: rövidítés ↔ katalógustétel – honnan jött a tétel, egy koppintással átváltható (a kétes eset kérdése a kérdésblokkban) -->
    <div v-for="c in tx.macroConflicts.filter(v => !v.ask)" :key="c.key" class="small row srcrow" data-test="rovidites-forras">
        <span class="badge b-gray">{{ c.chosen === 'macro' ? 'rövidítésből: ' + c.macroName : 'katalógusból: ' + c.itemLabel }}</span>
        <button class="btn sm" type="button" data-test="forras-atvaltas" @click="tx.setMacroSource(c, c.chosen === 'macro' ? 'item' : 'macro')">{{ c.chosen === 'macro' ? 'Inkább egy tétel: ' + c.itemLabel : 'Inkább a rövidítés: ' + c.macroName }}</button>
    </div>
    <div v-if="tx.macroHits.length" class="small muted" style="margin-top:4px">Rövidítés: {{ tx.macroHits.map(h => '„' + h.name + '”' + (h.teeth.length ? ' (' + h.teeth.join(', ') + ')' : '')).join(', ') }} – a tételek normál sorként szerkeszthetők.</div>
    <component :is="DevDiag" v-if="DevDiag && ui.devView" title="diktálás" :pipe="tx.pipe" :interp="interp" :extra="{ felismero: s.dict.recognizer, tartalek: s.dict.fallback, elterElonezettol: s.dict.differs, aiAllapot: ai.state, aiModell: ai.model, tervezett: s.planItems.map(p => (p.tooth ? p.tooth + ' ' : '') + typeName(p.typeId)) }" />
  </div>
</template>

<style scoped>
.srcrow { gap: 6px; margin: 4px 0; flex-wrap: wrap }
.srcrow .btn { min-height: 36px }
</style>
