// Demó v2.9 (2. rész): a Diktálás-labor helyi, tartós tárolója (IndexedDB, külön adatbázis: molio-labor) – csak a teszt ágon használt.
// B-038: a próbanapló (felvételek és szimulációk) az oldal frissítése és a böngésző újranyitása után is megmarad; törlés csak a „Napló törlése” gombbal.
// 2. pont: a tesztkészlet tételei, a hangjuk (WAV) és a futtatások. A demó adatainak visszaállítása ezt az adatbázist nem érinti. Nincs központi tárolás (R2 nem).
import { createStore, del, get, set, type UseStore } from 'idb-keyval'
import { LOCAL_LOG_MAX, plain, type SetItem, type SetRun } from './labSet'

const K = { log: 'proba-naplo', items: 'keszlet-tetelek', runs: 'keszlet-futtatasok', audio: (id: string) => `keszlet-hang:${id}` }
let store: UseStore | null | undefined
/** memóriás tartalék, ha az IndexedDB nem érhető el (pl. privát mód) – ilyenkor a frissítés után elvész */
const mem = new Map<string, unknown>()
function st(): UseStore | null {
  if (store === undefined) { try { store = typeof indexedDB !== 'undefined' ? createStore('molio-labor', 'kv') : null } catch { store = null } }
  return store
}
async function rd<T>(k: string, def: T): Promise<T> {
  const s = st(); if (!s) return (mem.get(k) as T) ?? def
  try { return ((await get<T>(k, s)) ?? def) } catch { return (mem.get(k) as T) ?? def }
}
async function wr(k: string, v: unknown): Promise<boolean> {
  mem.set(k, v)
  const s = st(); if (!s) return false
  try { await set(k, v, s); return true } catch { return false }
}
async function rm(k: string) { mem.delete(k); const s = st(); if (s) { try { await del(k, s) } catch { /* nem kritikus */ } } }
/** tartós-e a tároló (a felületen jelezzük, ha nem) */
export const labPersistent = () => !!st()

/* ---------- B-038: próbanapló ---------- */
export const loadLog = <T,>() => rd<T[]>(K.log, [])
export const saveLog = <T,>(list: T[]) => wr(K.log, plain(list.slice(0, LOCAL_LOG_MAX)))
export const clearLog = () => rm(K.log)

/* ---------- 2. pont: tesztkészlet ---------- */
export const loadItems = () => rd<SetItem[]>(K.items, [])
export const saveItems = (l: SetItem[]) => wr(K.items, plain(l))
export const loadRuns = () => rd<SetRun[]>(K.runs, [])
export const saveRuns = (l: SetRun[]) => wr(K.runs, plain(l))
export const loadAudio = (id: string) => rd<Uint8Array | null>(K.audio(id), null)
export const saveAudio = (id: string, wav: Uint8Array) => wr(K.audio(id), wav.slice())
export const deleteAudio = (id: string) => rm(K.audio(id))
