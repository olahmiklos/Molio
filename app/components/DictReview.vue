<script setup lang="ts">
// A diktálás ellenőrzése (spec v2.3, 5., 9., 10., 13., 15., 17. pont; v2.4 2., 4., 6., 12., 13., 15. pont):
// a „Diktálás és jegyzet” kártyán belül, a diktált szöveg alatt – csak akkor jelenik meg valami, ha van ellenőrizendő (⚠) sor.
// ⚠ csak kockázatos eltérésnél (v2.4 2. pont); a kisebb AI-eltérés halvány jelzés a soron. A tanult javítás (fogszám / művelet / anyag) első
// alkalmazásakor jelölést kap és egy koppintással visszavonható. A nyers szöveg és a feldolgozás lépései csak a teszt ágon, a fejlesztői panelben.
import { useTreatmentStore } from '~/stores/treatment'
import { useDataStore } from '~/stores/data'
import { useUiStore } from '~/stores/ui'
import { selectTeeth } from '~/utils/teeth'
const DevDiag = __MOLIO_DEV__ ? defineAsyncComponent(() => import('~/components/dev/DevDiag.vue')) : null
const tx = useTreatmentStore()
const ui = useUiStore()
const data = useDataStore()
const s = computed(() => tx.s!)
const KIND: Record<string, string> = { similar: 'Szó-egyeztetés', ambig: 'Kétértelmű szó', repeat: 'Ismétlés', dense: 'Sűrű átirat', chart: 'Fogtérkép', prebooked: 'Előjegyzés', qty: 'Mennyiség', ai: 'AI-eltérés', life: 'Életszerűség', macro: 'Rövidítés', learn: 'Tanult javaslat', material: 'Ismeretlen anyag' }
const done = (k: string) => s.value.resolved[k]
const ai = computed(() => s.value.ai)
const shown = computed(() => tx.pendingFlags)
const learned = computed(() => tx.learnedApplied.filter(l => l.risky && l.first))
const teeth = computed(() => selectTeeth(tx.patient?.dentition || 'permanent'))
const omitted = computed(() => tx.macroHits.flatMap(h => h.lines.map((l, i) => ({ h, l, i })).filter(x => tx.lineOmitted(x.h, x.i))))
const interp = computed(() => ({
  // v2.11 3. pont 5.: hangzás szerinti cserék (eredeti → csere, hangzáskulcs, távolság); 4. pont 4.: a jelöltek és pontszámuk; 5. pont: életszerűségi jelzések
  hangzas: (tx.pipe.sound || []).map(w => ({ eredeti: w.from, csere: w.to, hangzaskulcs: `${w.key} → ${w.toKey}`, tavolsag: w.dist, ok: w.reason })),
  jeloltek: tx.ambHits.map(h => ({ kifejezes: h.phrase, elojegyzes: h.ctx, egyertelmu: h.clear, gyoztes: h.winner, jeloltek: h.cands.map(c => ({ jelolt: c.label, pont: Math.round(c.score * 100) / 100, indok: c.reasons.join('; ') })) })),
  eletszeruseg: tx.lifeNotes.map(n => ({ szabaly: n.kind, jelzes: n.text, elfogadva: s.value.lifeOk?.[n.key] || null })),
  tanultSzabalyok: tx.learnedApplied.map(l => ({ fajta: l.interp ? 'értelmezési' : 'szó', mit: l.rule.from, mire: l.rule.to, kategoria: l.rule.cat, lefutott: l.rule.uses || 0, elsoAlkalmazas: l.first })), visszavonva: s.value.undoRules, szabaly: tx.doneItems.map(i => ({ fog: i.tooth, muvelet: i.typeId })), anyagok: tx.rows.filter(r => r.checked).map(r => ({ anyag: r.id, db: r.qty, allapot: r.st })), ai: ai.value.state === 'done' ? { tetelek: ai.value.items, anyagok: ai.value.materials, modell: ai.value.model } : ai.value.state, jelzesek: tx.flags.map(f => f.key), rovidites: tx.macroHits.map(h => ({ nev: h.name, fogak: h.teeth })) }))
/** v2.20 4. pont: az új anyag neve javítható a felvétel előtt */
const matName = reactive<Record<string, string>>({})
const matGroups = computed(() => [...new Set(data.db.items.map(i => i.group))])
function pickItem(f: (typeof tx.pendingFlags)[number], e: Event) { const v = (e.target as HTMLSelectElement).value; if (v) tx.resolveFlag(f, 'item:' + v) }
const typeName = (id: string) => data.db.types.find(t => t.id === id)?.name || id
function pickLoose(n: number, e: Event) { const el = e.target as HTMLSelectElement, t = Number(el.value); if (t) tx.answerLoose(n, t); el.value = '' }
function pickOther(key: string, e: Event) { const el = e.target as HTMLSelectElement, n = Number(el.value); if (n) tx.answerTooth(key, n); el.value = '' }
/** a fogszám ragja („25-ös”, „26-os”, „11-es”) */
const suffix = (n: number) => (['es', 'es', 'es', 'as', 'es', 'ös', 'os', 'es', 'as'][n % 10] || 'es')
</script>

<template>
  <div>
    <div v-if="s.dict.noSpeech" class="warn">Nem sikerült megérteni – kérjük, mondja újra.</div>
    <!-- v2.8 3. pont: a két felismerő más fogszámot hallott – tételenként egyetlen kérdés, gombos (vagy hangos) válasz; válaszig a tételnek nincs foga, mentés csak válasz után -->
    <div v-for="q in tx.toothQs" :key="q.key" class="toothq" :class="{ answered: q.answer !== undefined }" data-test="fogszam-kerdes">
      <template v-if="q.answer === undefined">
        <div class="fr-h"><span class="badge b-yellow">Fogszám-eltérés</span><b>Melyik fog: {{ q.whisper }} vagy {{ q.browser }}?</b></div>
        <div class="small muted">A Whisper szerint {{ q.whisper }}, a böngésző szerint {{ q.browser }}{{ q.what ? ' – tétel: ' + q.what : '' }}. Válaszig a tételnek nincs foga; hangon is válaszolhatsz (pl. „{{ q.browser }}”).</div>
        <div class="row tq-acts">
          <button class="btn" type="button" data-test="fogszam-valasz" @click="tx.answerTooth(q.key, q.whisper)">{{ q.whisper }}</button>
          <button class="btn" type="button" data-test="fogszam-valasz" @click="tx.answerTooth(q.key, q.browser)">{{ q.browser }}</button>
          <select class="inp auto" aria-label="Más fog" data-test="fogszam-mas" @change="pickOther(q.key, $event)">
            <option value="">Más fog…</option><option v-for="n in teeth" :key="n" :value="n">{{ n }}</option>
          </select>
        </div>
      </template>
      <div v-else class="small row" style="gap:6px">
        <span class="badge b-gray">fogszám-eltérés</span>A Whisper szerint {{ q.whisper }}, a böngésző szerint {{ q.browser }} → <b>{{ q.answer }}-{{ suffix(q.answer) }} fog</b>
        <select class="inp auto sm" aria-label="Fogszám módosítása" @change="pickOther(q.key, $event)">
          <option value="">Módosítás…</option><option v-for="n in teeth" :key="n" :value="n">{{ n }}</option>
        </select>
      </div>
    </div>
    <!-- v2.11 7. pont: egy koppintásos visszakérdezés valódi kétértelműségnél (legfeljebb 2 kérdés; hangon is: „az első”, „harminchatos”) -->
    <div v-for="q in tx.ambQuestions" :key="q.key" class="toothq" data-test="ketertelmu-kerdes">
      <div class="fr-h"><span class="badge b-yellow">Kétértelmű</span><b>„{{ q.phrase }}” – melyik?</b></div>
      <div class="small muted">Válasz nélkül mentéskor a legvalószínűbb ({{ q.cands[0]!.label }}) kerül be, átnézésre jelölve. Hangon is válaszolhatsz („az első”, „a második”).</div>
      <div class="row tq-acts">
        <button v-for="c in q.cands" :key="c.id" class="btn" :class="{ go: c.id === q.winner }" type="button" data-test="ketertelmu-valasz" @click="tx.answerAmb(q.key, c.id)">{{ c.label }}<span v-if="ui.devView" class="small" style="opacity:.7"> · {{ Math.round(c.score * 100) / 100 }} pont</span></button>
      </div>
    </div>
    <div v-for="h in tx.ambMarked" :key="h.key" class="small row" style="gap:6px;margin:4px 0" data-test="ketertelmu-jelolt">
      <span class="badge b-gray">jelölve</span>„{{ h.phrase }}” → <b>{{ h.cands.find(c => c.id === h.winner)?.label }}</b> (legvalószínűbb, átnézésre)
      <button v-for="c in h.cands.filter(c => c.id !== h.winner)" :key="c.id" class="btn sm" type="button" @click="tx.answerAmb(h.key, c.id)">{{ c.label }}</button>
    </div>
    <!-- v2.11 5. pont: életszerűségi jelzés a tétel mellett, egy sorban; a mentést nem blokkolja, a jelzett mennyiség levonása csak elfogadás után -->
    <div v-for="n in tx.lifeOpen" :key="n.key" class="small row liferow" data-test="eletszeruseg">
      <span class="badge b-yellow">{{ n.kind === 'megerosites' ? 'Megerősítés' : 'Életszerűség' }}</span><span>{{ n.text }}</span>
      <!-- B-050: az érvénytelen fogszámú tétel fogválasztó kérdése -->
      <select v-if="n.ask === 'tooth' && n.tooth" class="inp auto sm" aria-label="Melyik fog?" data-test="eletszeruseg-fog" @change="pickLoose(n.tooth!, $event)">
        <option value="">Melyik fog?</option><option v-for="t in teeth" :key="t" :value="t">{{ t }}</option>
      </select>
      <button v-if="n.fix" class="btn sm go" type="button" data-test="eletszeruseg-javitas" @click="tx.acceptLife(n.key, 'fix')">{{ n.fix.qty !== undefined ? n.fix.label : 'Elfogadom: ' + n.fix.label }}</button>
      <button class="btn sm" :class="{ go: n.kind === 'megerosites' }" type="button" data-test="eletszeruseg-rendben" @click="tx.acceptLife(n.key, 'ok')">{{ n.kind === 'mennyiseg' ? 'Marad, levonható' : n.kind === 'megerosites' ? 'Igen, elvégezve' : 'Rendben' }}</button>
      <!-- v2.19b: a következtetett tétel elvetése (a tétel törlése, visszavonható) -->
      <button v-if="n.kind === 'megerosites'" class="btn sm" type="button" data-test="megerosites-nem" @click="tx.removeItem(n.key.replace('life:megerosit:', ''))">Nem</button>
    </div>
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
    <!-- v2.7 5. pont: rövidítés ↔ katalógustétel – honnan jött a tétel, egy koppintással átváltható; közel azonos esetben egyetlen,
         nem blokkoló kérdés (nem ⚠ sor), alapértelmezés a rövidítés; a választás személyes szabályként megmarad -->
    <div v-for="c in tx.macroConflicts" :key="c.key" class="small row srcrow" data-test="rovidites-forras">
      <template v-if="c.ask">
        <span>„{{ c.phrase }}”: Rövidítés ({{ c.macroName }}: {{ c.count }} tétel) vagy egy tétel ({{ c.itemLabel }})?</span>
        <button class="btn sm go" type="button" data-test="forras-rovidites" @click="tx.setMacroSource(c, 'macro')">Rövidítés</button>
        <button class="btn sm" type="button" data-test="forras-tetel" @click="tx.setMacroSource(c, 'item')">Egy tétel</button>
      </template>
      <template v-else>
        <span class="badge b-gray">{{ c.chosen === 'macro' ? 'rövidítésből: ' + c.macroName : 'katalógusból: ' + c.itemLabel }}</span>
        <button class="btn sm" type="button" data-test="forras-atvaltas" @click="tx.setMacroSource(c, c.chosen === 'macro' ? 'item' : 'macro')">{{ c.chosen === 'macro' ? 'Inkább egy tétel: ' + c.itemLabel : 'Inkább a rövidítés: ' + c.macroName }}</button>
      </template>
    </div>
    <div v-for="f in shown" :key="f.key" class="flagrow" :data-kind="f.kind">
      <div class="fr-h"><span class="badge b-yellow">⚠ {{ KIND[f.kind] }}</span><b>{{ f.title }}</b></div>
      <div v-if="f.detail" class="small muted">{{ f.detail }}</div>
      <div v-if="f.kind === 'macro' && f.data?.ask === 'tooth'" class="row" style="margin-top:6px">
        <select class="inp auto" aria-label="Melyik fog?" @change="tx.setMacroTooth(String(f.data!.hit), Number(($event.target as HTMLSelectElement).value))">
          <option value="">Melyik fog?</option><option v-for="n in teeth" :key="n" :value="n">{{ n }}</option>
        </select>
      </div>
      <div v-else-if="f.kind === 'macro'" class="row" style="margin-top:6px">
        <button v-for="c in f.choices" :key="c.id" class="btn sm" type="button" @click="tx.setMacroOmit(String(f.data!.hit), Number(c.id))">{{ c.label }}</button>
      </div>
      <!-- v2.20 4. pont 4–7.: ismeretlen anyag – a név javítható, vagy meglévő anyag választható (a hallott alak a szinonimája lesz) -->
      <div v-else-if="f.kind === 'material'" class="row tq-acts" data-test="uj-anyag">
        <input class="inp" style="max-width:260px;min-height:44px" aria-label="Az anyag neve" :value="matName[f.key] ?? f.data?.name" data-test="uj-anyag-nev" @input="matName[f.key] = ($event.target as HTMLInputElement).value">
        <button class="btn go" type="button" data-test="uj-anyag-felvetel" @click="tx.resolveFlag(f, 'new:' + (matName[f.key] ?? f.data?.name ?? ''))">Felvétel</button>
        <button v-for="c in f.choices.filter(c => c.id.startsWith('item:'))" :key="c.id" class="btn" type="button" @click="tx.resolveFlag(f, c.id)">{{ c.label }}</button>
        <select class="inp auto" aria-label="Meglévő anyag" data-test="uj-anyag-meglevo" @change="pickItem(f, $event)">
          <option value="">Meglévő anyag…</option>
          <optgroup v-for="g in matGroups" :key="g" :label="g"><option v-for="i in data.db.items.filter(x => x.group === g)" :key="i.id" :value="i.id">{{ i.name }}</option></optgroup>
        </select>
        <button class="btn" type="button" data-test="uj-anyag-nem" @click="tx.resolveFlag(f, 'none')">Nem anyag</button>
        <InfoTip>Felvétel: az anyag a törzsadatok közé kerül (az adatait az asszisztens pótolja), és a felhasznált anyagok közé. Meglévő anyag: a hallott nevet a program megjegyzi.</InfoTip>
      </div>
      <div v-else class="row" style="margin-top:6px">
        <button v-for="c in f.choices" :key="c.id" class="btn sm" :class="{ go: f.suggested === c.id }" :title="c.hint" type="button" @click="tx.resolveFlag(f, c.id)">{{ c.label }}<span v-if="c.hint" class="small" style="opacity:.7"> · {{ c.hint }}</span></button>
      </div>
    </div>
    <div v-if="tx.macroHits.length" class="small muted" style="margin-top:4px">Rövidítés: {{ tx.macroHits.map(h => '„' + h.name + '”' + (h.teeth.length ? ' (' + h.teeth.join(', ') + ')' : '')).join(', ') }} – a tételek normál sorként szerkeszthetők.</div>
    <component :is="DevDiag" v-if="DevDiag && ui.devView" title="diktálás" :pipe="tx.pipe" :interp="interp" :extra="{ felismero: s.dict.recognizer, tartalek: s.dict.fallback, elterElonezettol: s.dict.differs, aiAllapot: ai.state, aiModell: ai.model, tervezett: s.planItems.map(p => (p.tooth ? p.tooth + ' ' : '') + typeName(p.typeId)) }" />
  </div>
</template>

<style scoped>
.flagrow { border: 1.5px solid #f0cf7a; background: #fffaf0; border-radius: 10px; padding: 10px 12px; margin: 8px 0 }
.srcrow { gap: 6px; margin: 4px 0; flex-wrap: wrap }
.srcrow .btn { min-height: 36px }
.fr-h { display: flex; gap: 8px; align-items: center; flex-wrap: wrap }
.toothq { border: 1.5px solid #f0cf7a; background: #fffaf0; border-radius: 10px; padding: 10px 12px; margin: 8px 0 }
.toothq.answered { border-color: var(--line, #e3e8ee); background: transparent; padding: 6px 10px }
.tq-acts { margin-top: 8px; gap: 8px; flex-wrap: wrap }
.tq-acts .btn, .tq-acts select { min-height: 44px; min-width: 64px; font-size: 16px; font-weight: 700 }
.liferow { gap: 6px; margin: 4px 0; flex-wrap: wrap; align-items: center }
.liferow .btn { min-height: 36px }
</style>
