// v2.5 1. pont (B-008): az új verziót egyedül a service worker / PWA észleli (betöltéskor, előtérbe kerüléskor, időközönként és a
// „Frissítés keresése” gombbal). A Nuxt beépített elavult-build figyelője minden ágon ki van kapcsolva (nuxt.config.ts → experimental).
// Az utolsó frissítés-ellenőrzés ideje a teszt ági fejlesztői részletekben (Névjegy / Verzió) látszik.
import { ref } from 'vue'

const KEY = 'molio-last-update-check'
export const lastUpdateCheck = ref<string>(typeof localStorage !== 'undefined' ? localStorage.getItem(KEY) || '' : '')
/** a Nuxt elavult-build figyelője ki van-e kapcsolva (a build beállításából; a Névjegy fejlesztői részleteiben jelenik meg) */
export const NUXT_WATCHER_OFF = true

/** a service worker frissítés-ellenőrzése; az időpontot rögzíti (a hibát elnyeli, a frissítés-ellenőrzés nem zavarhat más funkciót) */
export async function checkForUpdate(): Promise<ServiceWorkerRegistration | null> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration()
    lastUpdateCheck.value = new Date().toISOString()
    try { localStorage.setItem(KEY, lastUpdateCheck.value) } catch { /* tele a tároló */ }
    if (!reg) return null
    await reg.update()
    return reg
  } catch { return null }
}

/* =====================================================================
 * v2.19a (gyűjtő v2.19 1. pont, B-091): új kiadás után a korábban megnyitott böngésző is az új verziót futtassa.
 * Eset: a régi service worker (precache) a régi index.html-t szolgálta ki, és a frissítéskérés után sem jelent meg várakozó új worker –
 * a v2.18 csak a worker leregisztrálása és a gyorsítótár törlése után töltődött be.
 * Megoldás (a service workertől független második út):
 *  – a build a futó kód azonosítóját a /version.json fájlba írja (nuxt.config.ts → nitro:build:public-assets); ez nincs a precache-ben,
 *    a Cloudflare a public/_headers szerint gyorsítótár nélkül adja (a /sw.js és a /manifest.webmanifest is no-cache);
 *  – betöltéskor, előtérbe kerüléskor és időközönként a program összeveti a futó builddel; eltérésnél „Új verzió érhető el – Frissítés”;
 *  – a frissítés: ha van várakozó worker, átveszi; ha nincs (B-091), a worker leregisztrálása és a program-gyorsítótár (Cache Storage)
 *    törlése után újratölt. Az IndexedDB (a demó adatai) érintetlen.
 *  – betöltéskor (még nincs folyamatban lévő munka) magától frissít – a felhasználónak nem kell gyorsítótárat törölnie; munkamenetenként
 *    célverziónként egyszer (nincs újratöltési hurok, ha a tárhely még a régi fájlt adná).
 * ===================================================================== */
export const VERSION_URL = '/version.json'
export interface ServedVersion { commit: string; builtAt: string; release?: string }
/** a kiszolgált (legfrissebb) build azonosítója; hálózati / formai hibánál null (a hiba nem zavarhat más funkciót) */
export async function fetchServedVersion(fetcher: typeof fetch = fetch): Promise<ServedVersion | null> {
  try {
    const r = await fetcher(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' })
    if (!r.ok) return null
    const j = await r.json() as Partial<ServedVersion>
    return j && typeof j.commit === 'string' && typeof j.builtAt === 'string' ? { commit: j.commit, builtAt: j.builtAt, release: j.release } : null
  } catch { return null }
}
/** újabb-e a kiszolgált build a futónál (más commit, vagy ugyanaz a commit újabb builddel); ismeretlen futó buildnél (fejlesztői mód) nem */
export function isNewer(served: ServedVersion | null, running: { commit: string; builtAt: string }): boolean {
  if (!served || !running.commit || !running.builtAt) return false
  if (served.commit && served.commit !== running.commit) return true
  return served.commit === running.commit && served.builtAt > running.builtAt
}
const AUTO_KEY = 'molio-auto-update'
/** betöltéskori automatikus frissítés: célverziónként és munkamenetenként egyszer (hurok ellen) */
export function autoUpdateAllowed(served: ServedVersion, st: Pick<Storage, 'getItem' | 'setItem'> | null = typeof sessionStorage !== 'undefined' ? sessionStorage : null): boolean {
  const key = served.commit + '@' + served.builtAt
  try { if (st?.getItem(AUTO_KEY) === key) return false; st?.setItem(AUTO_KEY, key) } catch { /* privát mód */ }
  return true
}
/** a program kódjának cseréje az adatok megtartásával: várakozó worker átvétele, ennek hiányában a worker leregisztrálása és a program-gyorsítótár törlése, majd újratöltés */
export async function hardRefresh(): Promise<void> {
  try {
    const regs = (await navigator.serviceWorker?.getRegistrations?.()) || []
    const waiting = regs.find(r => r.waiting)?.waiting
    if (waiting) {
      // a várakozó worker átveszi a vezérlést (workbox: SKIP_WAITING üzenet), utána újratöltés
      navigator.serviceWorker.addEventListener('controllerchange', () => window.location.reload(), { once: true })
      waiting.postMessage({ type: 'SKIP_WAITING' })
      setTimeout(() => window.location.reload(), 2500)
      return
    }
    await Promise.all(regs.map(r => r.unregister().catch(() => false)))
    if (typeof caches !== 'undefined') {
      const keys = await caches.keys()
      // csak a program gyorsítótára (workbox precache / runtime) – az IndexedDB-ben tárolt adatok nem érintettek
      await Promise.all(keys.filter(k => /workbox|precache|molio/i.test(k)).map(k => caches.delete(k)))
    }
  } catch { /* a frissítés ettől még lefusson */ }
  window.location.reload()
}
