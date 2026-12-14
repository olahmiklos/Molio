// Demó v2.13 – gyűjtő v2.13 8. pont (B-068): a kézi „művelet” mező ugyanazt az illesztést használja, mint a diktálás
// (kezeléstípus-név + kulcsszavak + szinonimatábla + hasonlóság). Szabályalapú, nem AI.
import { norm } from './dates'
import { applySynonyms } from './codesets'
import { kwPartMatch } from './parser'
import type { Synonym, TreatmentType } from './types'

export interface TypeMatch {
  /** exact: a hivatalos névvel egyező; one: egyértelmű találat; many: több lehetséges; none: nincs találat; empty: üres mező */
  state: 'empty' | 'exact' | 'one' | 'many' | 'none'
  /** egyértelmű találatnál a kezeléstípus azonosítója */
  id: string
  /** a legjobb egyezések (legjobb elöl) */
  candidates: TreatmentType[]
}

const words = (s: string) => norm(s).replace(/[^a-z0-9]+/g, ' ').trim().split(/\s+/).filter(Boolean)
/** a gépelt szó és egy szó hasonlósága: egyik a másik eleje, vagy a közös előtag legalább 4 betű és a gépelt szó 75%-a */
function near(tok: string, w: string): boolean {
  if (!tok || !w) return false
  if (w.startsWith(tok) && tok.length >= 3) return true
  if (tok.startsWith(w) && w.length >= 4) return true
  let k = 0; while (k < tok.length && k < w.length && tok[k] === w[k]) k++
  return k >= 4 && k >= tok.length * 0.75
}

/** a gépelt szöveg → kezeléstípus (kódtábla neve, kulcsszavai, szinonimák, hasonlóság) */
export function matchType(q: string, types: TreatmentType[], synonyms?: Synonym[]): TypeMatch {
  const raw = (q || '').trim()
  if (!raw) return { state: 'empty', id: '', candidates: [] }
  const n = norm(raw).trim()
  types = types.filter(t => !t.off)
  const exact = types.find(t => norm(t.name).trim() === n)
  if (exact) return { state: 'exact', id: exact.id, candidates: [exact] }
  const toks = words(synonyms ? applySynonyms(raw, synonyms) : applySynonyms(raw))
  if (!toks.length) return { state: 'none', id: '', candidates: [] }
  const scored: { t: TreatmentType; sc: number }[] = []
  for (const t of types) {
    const nameWords = words(t.name)
    // csak az egyszavas kulcsszavak számítanak (a többszavas, pl. „ideiglenes tom*”, külön szóként nem jelöl ki kezelést)
    const kwParts = (t.kw || []).map(k => norm(k).trim()).filter(k => k && !/\s/.test(k))
    let sc = 0, ok = true
    for (const tok of toks) {
      const kwHit = kwParts.some(p => kwPartMatch(tok, p))
      const nameHit = nameWords.some(w => w === tok || (tok.length >= 3 && w.startsWith(tok)))
      const nearHit = !kwHit && !nameHit && nameWords.some(w => near(tok, w))
      if (kwHit || nameHit || nearHit) sc += (kwHit ? 2 : 0) + (nameHit ? 2 : 0) + (nearHit ? 1 : 0)
      else { ok = false; break }
    }
    if (ok) scored.push({ t, sc })
  }
  if (!scored.length) return { state: 'none', id: '', candidates: [] }
  scored.sort((a, b) => b.sc - a.sc)
  let top = scored.filter(x => x.sc === scored[0]!.sc)
  // v2.19a: döntetlennél a meglévő (nem díjlista-bővítésből származó) típus nyer – a korábbi illesztés („gyökér” → Gyökérkezelés) változatlan
  if (top.length > 1) { const legacy = top.filter(x => !x.t.v219); if (legacy.length === 1) top = legacy }
  const candidates = scored.map(x => x.t)
  return top.length === 1 ? { state: 'one', id: top[0]!.t.id, candidates } : { state: 'many', id: '', candidates }
}

/** a felület jelzése találat nélkül */
export const NO_TYPE_MSG = 'nincs ilyen kezelés a kódtáblában'

/* ---------- 3. pont: egyszeri AI-tájékoztató (AI Act 4. cikk – AI-jártasság) ---------- */
export const AI_NOTICE_KEY = 'molio-ai-tajekoztato'
/** a felugró üzenet szövege: 1–2 mondat; nem ígér diagnosztikát (a program nem diagnosztizál és nem javasol kezelést) */
export const AI_NOTICE_TEXT = 'A diktálás felismerése és az AI-összefoglaló tévedhet, ezért mindig olvasd át, mielőtt jóváhagyod. A program nem diagnosztizál és nem javasol kezelést.'
interface KvStore { getItem(k: string): string | null; setItem(k: string, v: string): void }
/** látta-e már a felhasználó (ezen az eszközön) a tájékoztatót */
export function aiNoticeSeen(st: KvStore | undefined | null): boolean {
  try { return !!st?.getItem(AI_NOTICE_KEY) } catch { return true }
}
/** rögzíti, hogy a tájékoztató megjelent (dátummal); a végleges változatban ez felhasználónkénti napló lesz */
export function markAiNoticeSeen(st: KvStore | undefined | null, nowIso: string): void {
  try { st?.setItem(AI_NOTICE_KEY, nowIso) } catch { /* privát mód */ }
}
/** igaz, ha most meg kell jeleníteni (és rögzíti, hogy megjelent) */
export function takeAiNotice(st: KvStore | undefined | null, nowIso: string): boolean {
  if (aiNoticeSeen(st)) return false
  markAiNoticeSeen(st, nowIso)
  return true
}
