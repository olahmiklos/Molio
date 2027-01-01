<script setup lang="ts">
// v2.25 5. pont 1., 1a.: a diktálás utáni kérdések egy helyen – „N tétel rögzítve”, legfeljebb 3 egysoros kérdés kész válaszokkal (fog › kezelés › anyag),
// egyetlen „Rendben”, alul egy összecsukott sor a nem értett részekkel és a hiányzó adatokkal. A megválaszolatlan kérdés nem akadályozza a mentést.
// v2.26b 5. pont: a hangzásos keresés és az AI-javaslat (AI-jelöléssel) ugyanitt; kijelölt válaszuk nincs, a „Rendben” nem veszi át őket. Mobilon kártyák.
import { useTreatmentStore } from '~/stores/treatment'
import { useDataStore } from '~/stores/data'
import { selectTeeth } from '~/utils/teeth'
import type { AskQ } from '~/utils/clarify'
const tx = useTreatmentStore(), data = useDataStore()
const b = computed(() => tx.askBlock)
const teeth = computed(() => selectTeeth(tx.patient?.dentition || 'permanent'))
const groups = computed(() => [...new Set(data.db.items.map(i => i.group))])
const on = computed(() => !!tx.s && !tx.s.recordId && !!tx.s.text.trim())
const names = reactive<Record<string, string>>({})
/** az új anyag neve a „Felvétel” előtt javítható */
const nameOf = (q: AskQ) => names[q.key] ?? q.name ?? ''
const choose = (q: AskQ, c: string) => tx.answerAsk(q.key, c === 'new' ? `new:${nameOf(q)}` : c)
function other(q: AskQ, e: Event) { const el = e.target as HTMLSelectElement, v = el.value; el.value = ''; if (v) tx.answerAsk(q.key, q.pick === 'item' ? 'item:' + v : v) }
/* a hiányzó adatok (nem kérdés): kattintásra pótolható */
const editing = ref(''), draft = ref('')
function fill(m: (typeof tx.reqMissing)[number]) { tx.fillReq(m, draft.value); editing.value = ''; draft.value = '' }
const quiet = computed(() => b.value.notUnderstood.length + tx.reqMissing.length)
const label = computed(() => [b.value.notUnderstood.length && `Nem értettem (${b.value.notUnderstood.length})`, tx.reqMissing.length && `Hiányzó adat (${tx.reqMissing.length})`].filter(Boolean).join(' · '))
</script>

<template>
  <section v-if="on && (b.done || b.questions.length || b.rest.length || quiet || tx.inferredMarks.length)" class="ask" :class="{ open: b.questions.length }" data-test="kerdesek" aria-label="Kérdések a diktálásról">
    <div class="ask-h"><b data-test="rogzitve">{{ b.done }} tétel rögzítve</b><span v-if="b.questions.length" class="badge b-yellow">{{ b.questions.length }} kérdés</span></div>
    <!-- v2.30b (2. pont 7.): a kérdés nélkül bekerült értékek – egy sor összesítő, tételenként „következtetve” jelölés, egy koppintással visszavonható -->
    <div v-if="tx.inferredMarks.length" class="ask-inf small" data-test="kovetkeztetve">
      <span class="muted" data-test="kovetkeztetve-osszesito">{{ tx.inferLine }}</span>
      <span v-for="m in tx.inferredMarks" :key="m.key" class="badge b-blue ask-infm" :title="`Forrás: ${m.src}`" data-test="kovetkeztetve-elem">{{ m.label }} <i>következtetve</i>
        <button class="ask-x ask-undo" type="button" :aria-label="`Visszavonás: ${m.label}`" title="Visszavonás – helyette kérdés" data-test="kovetkeztetve-vissza" @click="tx.undoInfer(m.key)">↶</button></span>
    </div>
    <div v-for="q in b.questions" :key="q.key" class="ask-q" :data-group="q.group" data-test="kerdes">
      <div class="ask-t"><input v-if="q.name !== undefined" class="inp ask-name" aria-label="Az új anyag neve" :value="nameOf(q)" data-test="kerdes-nev" @input="names[q.key] = ($event.target as HTMLInputElement).value"><span v-else>{{ q.title }}</span><span v-if="q.ai" class="badge b-blue ask-ai" title="AI-javaslat a nem értett részre – csak a koppintásodra kerül be; nem diagnosztikai és nem kezelési javaslat" data-test="kerdes-ai">AI</span><small v-if="q.heard" class="muted">„{{ q.heard }}”</small><small v-if="q.warn" class="ask-warn" data-test="kerdes-eletszeru">⚠ {{ q.warn }}</small></div>
      <div class="ask-a">
        <button v-for="c in q.choices" :key="c.id" class="btn" :class="{ go: q.suggested === c.id }" type="button" :aria-pressed="q.suggested === c.id" data-test="kerdes-valasz" @click="choose(q, c.id)">{{ c.id === 'new' ? 'Új anyag' : c.label }}</button>
        <select v-if="q.pick === 'tooth'" class="inp" aria-label="Más fog" data-test="kerdes-fog" @change="other(q, $event)"><option value="">{{ q.choices.length ? 'Más fog…' : 'Fog…' }}</option><option v-for="n in (q.teeth || teeth)" :key="n" :value="n">{{ n }}</option></select>
        <select v-else-if="q.pick === 'item'" class="inp" aria-label="Meglévő anyag" data-test="kerdes-anyag" @change="other(q, $event)"><option value="">Meglévő…</option><optgroup v-for="g in groups" :key="g" :label="g"><option v-for="i in data.db.items.filter(v => v.group === g)" :key="i.id" :value="i.id">{{ i.name }}</option></optgroup></select>
      </div>
    </div>
    <div v-if="b.rest.length" class="ask-rest small" data-test="tisztazando">
      <span class="badge b-gray">Tisztázandó</span>
      <button v-for="q in b.rest" :key="q.key" class="btn sm" type="button" title="Díj és készletlevonás nélkül mentődik, később is pótolható" data-test="tisztazando-potlas" @click="tx.askAgain(q.key)">{{ q.title }}</button>
    </div>
    <div class="ask-f">
      <details v-if="quiet" class="ask-n" data-test="nem-ertettem">
        <summary class="small muted">{{ label }}</summary>
        <ul v-if="b.notUnderstood.length" class="small"><li v-for="t in b.notUnderstood" :key="t" data-test="nem-ertettem-sor">{{ t }}</li></ul>
        <div v-if="tx.reqMissing.length" class="ask-m small" data-test="hianyzik">
          <template v-for="m in tx.reqMissing" :key="m.key">
            <span v-if="editing === m.key" class="row" style="gap:4px"><input v-model="draft" class="inp auto" style="width:130px" :placeholder="`${m.tooth ? m.tooth + ' ' : ''}${m.label.replace(/ \(\d+\)$/, '')}`" :aria-label="m.label" data-test="hianyzik-potlas" @keydown.enter="fill(m)"><button class="btn sm" type="button" @click="fill(m)">Kész</button></span>
            <span v-else class="badge b-gray" style="cursor:pointer" title="Kattints a pótláshoz" data-test="hianyzik-elem" @click="editing = m.key; draft = ''">{{ m.label }} <button class="ask-x" type="button" title="Nem releváns" data-test="hianyzik-elvet" @click.stop="tx.dismissReq(m)">✕</button></span>
          </template>
        </div>
      </details>
      <button v-if="b.questions.length" class="btn go ask-ok" type="button" data-test="kerdes-rendben" @click="tx.acceptAsks()">Rendben</button>
    </div>
  </section>
</template>

<style scoped>
.ask { border: 1px solid var(--line, #e3e8ee); border-radius: 12px; padding: 10px 12px; margin: 10px 0 4px; background: #fff }
.ask.open { border-color: #f0cf7a; background: #fffaf0 }
.ask-h { display: flex; gap: 8px; align-items: center }
.ask-q { display: flex; gap: 8px 14px; align-items: center; justify-content: space-between; padding: 8px 0; border-top: 1px solid #f1e6c8; margin-top: 8px }
.ask-q + .ask-q { margin-top: 0 }
.ask-t { min-width: 0; flex: 1 1 240px; font-weight: 600; overflow-wrap: anywhere }
.ask-t small { display: block; font-weight: 400 }
.ask-warn { color: #9a5b00; font-weight: 500 }
.ask-ai { margin-left: 6px; font-size: 11px; vertical-align: middle }
.ask-name { max-width: 240px; min-height: 40px; font-weight: 600 }
.ask-a { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end }
.ask .btn { justify-content: center; text-align: center }
.ask-a .btn, .ask-a select { min-height: 44px; min-width: 52px }
.ask-a select { width: auto; max-width: 130px }
.ask-rest { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; padding: 8px 0 0 }
.ask-f { display: flex; gap: 12px; align-items: flex-start; justify-content: space-between; margin-top: 8px }
.ask-n { flex: 1; min-width: 0 }
.ask-n summary { cursor: pointer; padding: 6px 0 }
.ask-n ul { margin: 2px 0 6px; padding-left: 18px; overflow-wrap: anywhere }
.ask-m { display: flex; gap: 6px; flex-wrap: wrap }
.ask-x { border: 0; background: none; cursor: pointer; padding: 0 2px; color: inherit }
.ask-inf { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; margin: 6px 0 2px }
.ask-infm i { font-style: normal; opacity: .75; font-size: .85em }
.ask-undo { margin-left: 2px; font-weight: 700 }
.ask-ok { min-height: 44px; min-width: 120px; margin-left: auto }
@media (max-width: 640px) {
  .ask-q { display: block; background: #fff; border: 1px solid #f1e6c8; border-radius: 10px; padding: 10px }
  .ask-q + .ask-q { margin-top: 8px }
  .ask-t { margin-bottom: 8px }
  .ask-a { justify-content: flex-start }
  .ask-a .btn, .ask-a select { flex: 1 1 auto }
  .ask-f { flex-direction: column }
  .ask-ok { width: 100% }
  .ask-inf { flex-direction: column; align-items: stretch }
  .ask-infm { display: flex; justify-content: space-between; align-items: center; padding: 6px 8px }
  .ask-undo { min-width: 44px; min-height: 44px }
}
</style>
