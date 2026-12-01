// Spec v2.7 3. pont (kiegészítés): a Workers AI keret becslése a felvétel hosszából (hangperc alapon), a Cloudflare hivatalos díjszabása szerint.
// Fejlesztői mérőeszköz (Diktálás-labor): csak a teszt / fejlesztői buildben van használatban.

/** Whisper large-v3-turbo (@cf/openai/whisper-large-v3-turbo): neuron / hangperc.
 * FORRÁS: https://developers.cloudflare.com/workers-ai/platform/pricing/ – „46.63 Neurons for each audio minute” ($0.0005 / hangperc; $0.011 / 1000 neuron; 10 000 neuron / nap ingyenes).
 * Ellenőrizve: 2026-12-01 (a kódoláskor a hivatalos oldalról). A díjszabás változhat – ellenőrizendő a Cloudflare oldalán; csak ezt az egy értéket kell átírni. */
export const WHISPER_NEURONS_PER_MIN = 46.63
export const PRICING_SOURCE = 'developers.cloudflare.com/workers-ai/platform/pricing'
export const PRICING_CHECKED = '2026-12-01'
/** a kijelzett és exportált jelölés */
export const ESTIMATE_LABEL = 'becslés: hangperc alapján'

/** a becsült keret egy felvételre: másodperc × hívások száma × díj / 60 (a Worker által könyvelt 55 / hívás csak összevetésként marad) */
export function estimateNeurons(seconds: number, calls = 1): number {
  if (!Number.isFinite(seconds) || seconds <= 0) return 0
  return Math.round(seconds * Math.max(1, calls) * WHISPER_NEURONS_PER_MIN / 60 * 100) / 100
}

/** napi összevetés: a Cloudflare felületén látott napi összeg és a becsült napi összeg eltérése (kézi bevitel – a demóban a Cloudflare adatai API-kulcs nélkül nem kérdezhetők le) */
export function dailyDiff(estimated: number, cloudflare: number): { diff: number; pct: number | null } {
  const diff = Math.round((estimated - cloudflare) * 10) / 10
  return { diff, pct: cloudflare > 0 ? Math.round(diff / cloudflare * 100) : null }
}
