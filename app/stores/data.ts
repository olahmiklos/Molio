// Központi adat-store: betölti és menti az adatokat az adatelérési rétegen keresztül.
// A modul-store-ok (páciens, időpont, kezelés, raktár…) erre épülnek.
import { defineStore } from 'pinia'
import { useRepository } from '~/repositories'
import type { DB } from '~/utils/types'
import { DB_VERSION, seed } from '~/utils/seed'
import { migrate } from '~/utils/migrate'
import { setSynonyms } from '~/utils/codesets'
import { ensureV24 } from '~/utils/v24'
import { ensureV25 } from '~/utils/v25'
import { ensureV27d } from '~/utils/v27d'
import { ensureV211 } from '~/utils/v211'
import { ensureV219 } from '~/utils/v219'
import { ensureV219b } from '~/utils/v219b'
import { ensureV220 } from '~/utils/v220'
import { ensureV226 } from '~/utils/v226'
import { ensureV229Scope } from '~/utils/toothScope'
import { emptyDemo, fillRandom, type RandomResult } from '~/utils/demoData'
import { ensureV211b } from '~/utils/v211b'
import { ensureV211c } from '~/utils/v211c'
import { ensureV212b } from '~/utils/v212b'
import { ensureV213, markDueReminders } from '~/utils/v213b'

export const useDataStore = defineStore('data', () => {
  const db = ref<DB>(null as unknown as DB)
  const ready = ref(false)
  let timer: ReturnType<typeof setTimeout> | null = null
  let stopWatch: (() => void) | null = null

  async function load() {
    const repo = useRepository()
    let loaded = await repo.load().catch(() => null)
    if (loaded && (loaded.version === 4 || loaded.version === 5)) { loaded = migrate(loaded, DB_VERSION); await repo.save(loaded) }
    if (!loaded || loaded.version !== DB_VERSION) {
      // v2.20 1. pont 4.: a kiürített / feltöltött demó mintaidőpontjai új adatszerkezetnél sem jönnek vissza; a páciensek megmaradnak
      const keep = loaded?.demoState ? loaded.patients : null
      if (loaded) await repo.reset()
      loaded = seed()
      if (keep?.length) { loaded.patients = keep; emptyDemo(loaded, seed()) }
      await repo.save(loaded)
    }
    // v2.4: a beosztás, a személyzet és a tájékoztató-jóváhagyás mezőinek pótlása (adatvesztés nélkül)
    ensureV27d(ensureV25(ensureV24(loaded)))
    // v2.11a: az új kezeléstípusok, anyagok (szokásos max. / kezelés), állapotok pótlása a meglévő adatokhoz
    ensureV211(loaded)
    // v2.19a (gyűjtő v2.19 11. pont): a díjlista új tételei (az ensureV211 pótolja), a meglévő típusok kódja, csoportja és – ha nem módosították – az ára
    ensureV219(loaded)
    // v2.19b (gyűjtő v2.19 7. pont 4a.): a kalcium-hidroxid anyag (ensureV211) és a gyógyszeres betét csomagja
    ensureV219b(loaded)
    // v2.20 (gyűjtő v2.20 4. pont, B-094, B-098, B-104, B-105): a téves gyári kulcsszavak egyszeri javítása, a híd változata (az új anyagokat, tételt az ensureV211 pótolja)
    ensureV220(loaded)
    // v2.11b 9. pont: a kezeléstípusok elvárt adatai (ha még nincs; a szerkesztett lista megmarad)
    ensureV211b(loaded)
    // v2.11c 1. és 12. pont: a kezelési összefoglaló beállításai és a szemléltető ütközési lista (ha még nincs; a szerkesztett megmarad)
    ensureV211c(loaded)
    // v2.12b 2. pont: parodontális státuszok (demó: kitalált adatok) és a mód beállítása
    ensureV212b(loaded)
    // v2.13 10. pont: értesítési kapcsolók (egyszeri migráció), emlékeztető-sablon; az esedékes emlékeztetők „kiküldve” jelölése (demó – valódi küldés nincs)
    ensureV213(loaded)
    // v2.26a 8. pont: a telephely finanszírozási alapértéke (Cooldent: magán) – a meglévő böngészőadat migrációja
    ensureV226(loaded)
    // v2.29 6. pont: a díjlista érvényességi adata (milyen fogra érvényes a kezelés) – a meglévő böngészőadat migrációja
    ensureV229Scope(loaded)
    markDueReminders(loaded)
    setSynonyms(loaded.settings.synonyms)
    db.value = loaded
    ready.value = true
    stopWatch?.()
    stopWatch = watch(db, () => scheduleSave(), { deep: true })
  }

  function scheduleSave() {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => { useRepository().save(db.value) }, 250)
  }

  async function reset() {
    const repo = useRepository()
    stopWatch?.()
    await repo.reset()
    const fresh = ensureV229Scope(ensureV226(ensureV213(ensureV212b(ensureV25(ensureV24(seed()))))))
    markDueReminders(fresh)
    await repo.save(fresh)
    db.value = fresh
    setSynonyms(fresh.settings.synonyms)
    stopWatch = watch(db, () => scheduleSave(), { deep: true })
  }

  /** v2.20 1. pont: „Üres indulás” / „Feltöltés véletlenszerű kezelésekkel” – csak ennek a böngészőnek az adatai, azonnali mentéssel */
  async function demo(kind: 'empty' | 'random'): Promise<RandomResult> {
    const repo = useRepository()
    if (timer) { clearTimeout(timer); timer = null }
    const files = db.value.attachments.map(a => a.id)
    const next = JSON.parse(JSON.stringify(db.value)) as DB
    const r = kind === 'random' ? fillRandom(next, seed()) : (emptyDemo(next, seed()), { count: 0, later: 0, skipped: 0 })
    stopWatch?.()
    await repo.save(next)
    await Promise.all(files.map(id => repo.deleteFile(id).catch(() => undefined)))
    db.value = next
    stopWatch = watch(db, () => scheduleSave(), { deep: true })
    return r
  }

  return { db, ready, load, reset, demo }
})
