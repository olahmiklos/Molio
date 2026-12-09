// B-059 – gyorsút, regressziós teszt: a Beállítások lapjain a magyarázó mondatok az ⓘ (InfoTip) mögött vannak; a mezőcímkék maradnak.
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')
/** a látható sablonszöveg: megjegyzések, InfoTip-tartalom, stílus és {{ }} kifejezések nélkül */
const visible = (s: string) => s.slice(s.indexOf('<template>')).replace(/<!--[\s\S]*?-->/g, '').replace(/<InfoTip[^>]*>[\s\S]*?<\/InfoTip>/g, '').replace(/<style[\s\S]*/, '')
const inTip = (s: string, text: string) => [...s.matchAll(/<InfoTip[^>]*>([\s\S]*?)<\/InfoTip>/g)].some(m => m[1]!.includes(text))
const FILES = ['../app/pages/beallitasok.vue', '../app/components/clinic/ClinicSchedule.vue', '../app/components/sum/SumSettings.vue', '../app/components/dict/DictSettings.vue', '../app/components/dict/CodesPanel.vue', '../app/components/sum/ConflictList.vue', '../app/components/dict/DictTrain.vue']

describe('B-059: Beállítások – magyarázat az ⓘ mögött', () => {
  it('nincs látható magyarázó bekezdés (muted / hint) a Beállítások lapjain', () => {
    FILES.forEach(f => {
      const v = visible(src(f))
      expect(v, f).not.toMatch(/<p class="(small muted|muted small)"(?: style="[^"]*")?>[^<]{60,}/)
      expect(v, f).not.toMatch(/<div class="hint small">/)
    })
  })
  it('Klinika lap: a beosztás, a minta alaprajz, a váróterem, a recepció és az összefoglaló magyarázata ⓘ mögött', () => {
    const c = src('../app/components/clinic/ClinicSchedule.vue'), s = src('../app/components/sum/SumSettings.vue'), b = src('../app/pages/beallitasok.vue')
    ;[[c, 'Időpont csak akkor foglalható'], [c, 'valósághű alaprajz'], [c, 'tévéképernyős megjelenítés'], [c, 'Ki mikor ül a recepciós pultnál'], [c, 'A múltbeli adatokban megmaradnak'], [s, 'csak kiküldéskor, az előnézetben látszik'], [b, 'A rendelési időt a beosztás adja']]
      .forEach(([f, t]) => { expect(inTip(f!, t!), t).toBe(true); expect(visible(f!), t).not.toContain(t) })
    // a mezőcímkék maradnak
    expect(visible(b)).toContain('Naptár első sávja'); expect(visible(c)).toContain('Beosztás')
  })
  it('Diktálás / Kódtáblák lap: a hosszú magyarázatok ⓘ mögött, a data-test jelölők megmaradnak', () => {
    const d = src('../app/components/dict/DictSettings.vue'), k = src('../app/components/dict/CodesPanel.vue')
    ;[[d, 'Egy szóval előhívott tételcsoport'], [d, 'A javítás maga a jóváhagyás'], [d, 'Cloudflare Workers AI Whisper-modelljével'], [d, 'A <b>fogszámot előre</b> mondd'], [k, 'kódtáblákban'], [k, 'A Whisper csendes vagy zajos részekre'], [k, 'Minden kézi javítás']]
      .forEach(([f, t]) => { expect(inTip(f!, t!), t).toBe(true); expect(visible(f!), t).not.toContain(t) })
    ;['tanult-eszkoz', 'tanult-szamlalo', 'demo-felirat'].forEach(id => expect(d).toContain(`data-test="${id}"`))
  })
})
