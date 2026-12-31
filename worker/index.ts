// Molio demó – kis Cloudflare Worker a statikus oldal előtt (spec v2.3, 5., 7., 17. pont; v2.4 5., 6., 12., 15., 17., 20. pont).
// Csak az /api/* kérések futnak ezen (wrangler.jsonc: assets.run_worker_first); minden más kérés változatlanul a statikus fájlokhoz kerül (env.ASSETS).
//   POST /api/diktalas/atiras        – hang → szöveg (Workers AI: Whisper large-v3-turbo, magyar, szakszó-szöveggel); a válasz a fejlesztői nézethez diagnosztikát is ad
//                                      fejlécek: x-molio-vad, x-molio-prompt, x-molio-device (a v2.9 5. pont óta nincs beam / prefix / változat fejléc)
//   POST /api/diktalas/ertelmezes    – szöveg → strukturált tételek (Workers AI nyelvi modell), csak a Molio kódkészleteiből választva
//   POST /api/osszefoglalo/javaslat  – v2.6 8. / v2.10 3. pont: eltérés- és szabad mondatok megfogalmazása (szakmai + laikus)
//   POST /api/osszefoglalo/szakmai   – v2.13 9. pont: AI által írt szakmai kezelési összefoglaló (a kartonba, orvosi jóváhagyás után); v2.13 1. pont: AI_BOUNDARY
//   POST /api/diktalas/naplo         – anonimizált javítási napló központi gyűjtése (Cloudflare KV, ha be van kötve)
//   GET  /api/diktalas/keret         – a napi ingyenes AI-keret becsült állapota
//   POST /api/diktalas/tanult-javitas – v2.4 6., 15. pont, v2.5 4. pont: tanult (szó- és értelmezési) javítások és rövidítések központi mentése ágak szerint (egy kötegben egy írás)
//   GET  /api/diktalas/tanult-javitas – a main ágon a main ág bejegyzései; a teszt ágon a main és a teszt ágé (export is)
//   POST /api/diktalas/proba          – v2.4 12. pont E): próbanapló (csak a teszt ágon; hang nélkül; 90 napig)
//   GET  /api/diktalas/proba          – a próbanapló olvasása (csak a teszt ágon)
//   POST /api/latogatas               – v2.4 20. pont: látogatás naplózása (mindkét ágon; látogatásonként egy írás, napi felső határ)
//   GET  /api/latogatas               – a látogatás-napló olvasása (CSAK a teszt ágon – a main gazdagépen nincs olvasó végpont)
//   DELETE /api/latogatas             – a napló törlése (csak a teszt ágon)
//   POST /api/latogatas/nev           – IP-címhez rövid név / „saját” jelölés (csak a teszt ágon)
//   GET  /_nuxt/builds/latest.json   – v2.5 1. pont (B-008): mindig 404, gyorsítótárazás nélkül (a régi nyitott oldalak Nuxt-figyelője ne töltsön újra csendben)
// A hangot a Worker nem tárolja, csak továbbítja. Titkot / API-kulcsot nem használ (AI binding).
// KV-keret (ingyenes csomag: kb. 1000 írás / nap): minden KV-művelet hibatűrő (try/catch) – a keret kimerülése nem állíthatja le a diktálást.

import { dropUnsaid } from '../app/utils/v225'
import { plainAiItems } from '../app/utils/v220'
import { allowedTeeth, cleanHints, saidMaterials, screenAiTeeth } from '../app/utils/v221'
import { parseAiResult, screenAiOps } from '../app/utils/v223'
import { cleanGaps, GAP_RULE, gapPrompt, screenGapHints } from '../app/utils/v226b'

interface KVList { keys: { name: string }[]; list_complete: boolean; cursor?: string }
interface KV {
  get(k: string): Promise<string | null>
  put(k: string, v: string, o?: { expirationTtl?: number }): Promise<void>
  list?(o: { prefix?: string; cursor?: string; limit?: number }): Promise<KVList>
  delete?(k: string): Promise<void>
}
interface Env {
  AI: { run(model: string, input: Record<string, unknown>): Promise<any> }
  ASSETS: { fetch(r: Request): Promise<Response> }
  /** opcionális: KV névtér a központi naplóhoz és a keret-becsléshez. Ha nincs bekötve, a Worker kecsesen kezeli (a kliens várakoztatja a bejegyzéseket). */
  MOLIO_LOG?: KV
  /** opcionális felülbírálat a nyelvi modellhez */
  AI_MODEL?: string
}

export const WHISPER_MODEL = '@cf/openai/whisper-large-v3-turbo'
export const DEFAULT_LLM = '@cf/meta/llama-3.3-70b-instruct-fp8-fast'
const LIMIT_PER_HOUR = 60
const MAX_AUDIO_BYTES = 2_200_000
/** B-040: ennél rövidebb hang nem megy a Whisperre (a kliens v29b.ts MIN_AUDIO_S értékével azonos) */
export const MIN_AUDIO_S = 0.25
const DAILY_NEURONS = 10_000
/** becsült fogyasztás hívásonként (neuron): whisper ~ 30 s hang; nyelvi modell ~ 500 bemeneti + 200 kimeneti token */
const COST = { whisper: 55, llm: 55 }
const DAY_S = 86400
/** v2.4 20/7: napi felső határ a látogatás-írásra ágonként (a KV ingyenes írás-keretének kímélése) */
export const VISIT_DAILY_CAP = 200
const KEEP_90 = 90 * DAY_S
const memCount = new Map<string, number>()
let memQuota = { day: '', used: 0 }

/** v2.5 1. pont (B-008): a Nuxt elavult-build figyelőjének fájlja – a Worker mindig 404-et ad rá, gyorsítótárazás nélkül */
export const OUTDATED_BUILD_PATH = '/_nuxt/builds/latest.json'
export const outdatedBuild404 = () => new Response('', { status: 404, headers: { 'cache-control': 'no-store, max-age=0', 'cdn-cache-control': 'no-store' } })
const json = (o: unknown, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } })
const day = () => new Date().toISOString().slice(0, 10)

/* ---------- hibatűrő KV-műveletek ---------- */
async function kvGet(env: Env, k: string): Promise<string | null> { try { return env.MOLIO_LOG ? await env.MOLIO_LOG.get(k) : null } catch { return null } }
async function kvPut(env: Env, k: string, v: string, ttl?: number): Promise<boolean> {
  if (!env.MOLIO_LOG) return false
  try { await env.MOLIO_LOG.put(k, v, ttl ? { expirationTtl: ttl } : undefined); return true } catch { return false }
}
async function kvList(env: Env, prefix: string, max = 1000): Promise<string[]> {
  const kv = env.MOLIO_LOG; if (!kv?.list) return []
  const out: string[] = []; let cursor: string | undefined
  try {
    do { const r = await kv.list({ prefix, cursor, limit: 1000 }); r.keys.forEach(k => out.push(k.name)); cursor = r.list_complete ? undefined : r.cursor } while (cursor && out.length < max)
  } catch { /* a lista hibája üres eredményt ad */ }
  return out
}
async function kvDel(env: Env, k: string): Promise<boolean> { try { if (!env.MOLIO_LOG?.delete) return false; await env.MOLIO_LOG.delete(k); return true } catch { return false } }

/** csak a saját alkalmazásból érkező kérés (eredet-ellenőrzés): az Origin / Referer gazdája egyezik a Worker gazdájával */
export function sameOrigin(req: Request): boolean {
  const host = new URL(req.url).host
  const o = req.headers.get('origin') || req.headers.get('referer')
  if (!o) return false
  try { return new URL(o).host === host } catch { return false }
}
/** v2.4 20. pont 8., 10/a: a teszt oldal gazdagépe (teszt-molio…, előnézeti cím, helyi fejlesztés). A main és a teszt egy Worker két változata lehet,
 * ezért az olvasó végpontok a hívás gazdagépe alapján tiltódnak a main oldalon. */
export function isTestHost(host: string): boolean {
  const h = host.toLowerCase().split(':')[0]!
  return /(^|[.-])teszt([.-]|$)/.test(h) || h === 'localhost' || h === '127.0.0.1' || h.endsWith('.localhost')
}
/** a kérés ága a gazdagép szerint */
export const branchOf = (host: string): 'main' | 'teszt' => (isTestHost(host) ? 'teszt' : 'main')
/** nyilvánvaló robotok és üzenetküldők / közösségi oldalak előnézet-generálói (v2.4 20. pont 6.): ezek nem írnak a naplóba (20/7) */
export function isBot(ua: string): boolean {
  return /bot\b|crawler|spider|slurp|preview|facebookexternalhit|whatsapp|telegram|discord|slack|skype|viber|linkedin|twitter|embedly|curl|wget|python-requests|headless|lighthouse|pingdom|uptime/i.test(ua || '')
}

async function rateLimit(env: Env, device: string): Promise<boolean> {
  const key = `rl:${device}:${new Date().toISOString().slice(0, 13)}`
  // a memóriabeli számláló az elsődleges; a KV csak akkor ír, ha be van kötve – hibája nem tiltja a diktálást
  const n = memCount.get(key) || 0
  if (n >= LIMIT_PER_HOUR) return false
  memCount.set(key, n + 1); if (memCount.size > 5000) memCount.clear()
  if (env.MOLIO_LOG) {
    const kvN = Number(await kvGet(env, key) || 0)
    if (kvN >= LIMIT_PER_HOUR) return false
    await kvPut(env, key, String(kvN + 1), 4000)
  }
  return true
}
async function quotaGet(env: Env): Promise<number | null> {
  if (!env.MOLIO_LOG) return memQuota.day === day() ? memQuota.used : null
  const v = await kvGet(env, 'quota:' + day()); return v === null ? 0 : Number(v)
}
async function quotaAdd(env: Env, n: number) {
  if (memQuota.day !== day()) memQuota = { day: day(), used: 0 }
  memQuota.used += n
  if (env.MOLIO_LOG) { const cur = Number(await kvGet(env, 'quota:' + day()) || 0); await kvPut(env, 'quota:' + day(), String(cur + n), 172800) }
}
const leftPct = (used: number | null) => (used === null ? null : Math.max(0, Math.round(100 - (used / DAILY_NEURONS) * 100)))

const bytesToB64 = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s) }
const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])

/** v2.4 5. pont (B-009): a beérkezett WAV fejlécének ellenőrzése – a fejléc adatai és a tényleges adatmennyiség (mintavétel, csatornaszám, hossz, méret) */
export function wavInfo(b: Uint8Array): { ok: boolean; rate: number; channels: number; bits: number; dataBytes: number; seconds: number; headerMatches: boolean; note: string } {
  const bad = (note: string) => ({ ok: false, rate: 0, channels: 0, bits: 0, dataBytes: 0, seconds: 0, headerMatches: false, note })
  if (b.length < 44) return bad('túl rövid a fájl')
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength)
  const tag = (o: number) => String.fromCharCode(b[o]!, b[o + 1]!, b[o + 2]!, b[o + 3]!)
  if (tag(0) !== 'RIFF' || tag(8) !== 'WAVE') return bad('nem RIFF/WAVE fájl')
  let o = 12, rate = 0, channels = 0, bits = 0, fmt = 0, dataBytes = -1
  while (o + 8 <= b.length) {
    const id = tag(o), size = v.getUint32(o + 4, true)
    if (id === 'fmt ') { fmt = v.getUint16(o + 8, true); channels = v.getUint16(o + 10, true); rate = v.getUint32(o + 12, true); bits = v.getUint16(o + 22, true) }
    if (id === 'data') { dataBytes = size; break }
    o += 8 + size + (size % 2)
  }
  if (dataBytes < 0) return bad('nincs data blokk')
  const actual = b.length - (o + 8)
  const frame = Math.max(1, channels * bits / 8)
  return { ok: fmt === 1 && rate > 0, rate, channels, bits, dataBytes, seconds: dataBytes / frame / Math.max(1, rate), headerMatches: actual === dataBytes, note: fmt === 1 ? '' : 'nem PCM kódolás' }
}

/** a Whisper bemenete (Workers AI, whisper-large-v3-turbo: audio, task, language, vad_filter, initial_prompt) */
export function whisperInput(audio: string, prompt: string, vad: boolean): Record<string, unknown> {
  return { audio, task: 'transcribe', language: 'hu', vad_filter: vad, initial_prompt: prompt || undefined }
}
/** B-040: a szakszó-szöveg fejléc dekódolása hibatűrően (a hibás %-kódolás ne okozzon kezeletlen kivételt → nem JSON 500-as válasz) */
export function decodePrompt(h: string | null): string {
  try { return decodeURIComponent(h || '').slice(0, 900) } catch { return '' }
}
/** B-040: a Whisper-hívás hibájának oka a kliensnek (timeout / a modell hibája) – a kliens a Fejlesztői részletekben mutatja */
export function whisperError(e: unknown): string {
  const m = String((e as Error)?.message || e || '')
  return m === 'timeout' ? 'timeout: a Whisper 15 s alatt nem válaszolt' : `a Whisper hibát adott: ${m.slice(0, 300) || 'ismeretlen'}`
}
/** hang → szöveg (exportálva a helyi egységteszthez, mock AI-kötéssel) */
export async function transcribe(req: Request, env: Env): Promise<Response> {
  const buf = new Uint8Array(await req.arrayBuffer())
  if (!buf.length) return json({ ok: false, error: 'üres felvétel' }, 400)
  if (buf.length > MAX_AUDIO_BYTES) return json({ ok: false, error: 'a felvétel túl hosszú (legfeljebb ~30 másodperc)' }, 413)
  const prompt = decodePrompt(req.headers.get('x-molio-prompt'))
  // v2.4 12. pont C3: a beszédészlelés (vad_filter) a teszt ági laborban kapcsolható; alapból bekapcsolva
  const vad = req.headers.get('x-molio-vad') !== '0'
  const wav = wavInfo(buf)
  // B-040: a hibás vagy szinte üres hang ne menjen a Whisperre (a modell erre kivételt dobhat) – érthető hibaüzenet, keretfogyás nélkül
  if (!wav.ok) return json({ ok: false, error: `hibás WAV: ${wav.note || 'nem PCM'}`, diag: { ms: 0, bytes: buf.length, wav, vad, promptChars: prompt.length } }, 400)
  if (wav.seconds < MIN_AUDIO_S) return json({ ok: false, tooShort: true, error: `túl rövid felvétel (${wav.seconds.toFixed(2)} s)`, diag: { ms: 0, bytes: buf.length, wav, vad, promptChars: prompt.length } }, 422)
  const t0 = Date.now()
  try {
    const out = await withTimeout(env.AI.run(WHISPER_MODEL, whisperInput(bytesToB64(buf), prompt, vad)), 15_000)
    await quotaAdd(env, COST.whisper)
    // v2.4 17. pont: ha a modell megbízhatósági adatot ad (szakaszonként / szavanként), a teszt ági labor megmutatja
    const segs = Array.isArray(out?.segments) ? out.segments.slice(0, 60).map((s: any) => ({ start: s?.start, end: s?.end, text: s?.text, avg_logprob: s?.avg_logprob, no_speech_prob: s?.no_speech_prob, compression_ratio: s?.compression_ratio, words: Array.isArray(s?.words) ? s.words.slice(0, 80).map((w: any) => ({ word: w?.word, probability: w?.probability, start: w?.start, end: w?.end })) : undefined })) : undefined
    const info = out?.transcription_info ? { language: out.transcription_info.language, language_probability: out.transcription_info.language_probability, duration: out.transcription_info.duration, duration_after_vad: out.transcription_info.duration_after_vad } : undefined
    // v2.7 1. és 3. pont (B-025, B-026): minden hívás saját azonosítót kap (így látszik, hogy külön futott, nem gyorsítótárból); a keret-felhasználás a Worker által könyvelt érték – a Workers AI pontos neuron-értéket hívásonként nem ad vissza
    return json({ ok: true, text: String(out?.text || '').trim(), model: 'Whisper large-v3-turbo', leftPct: leftPct(await quotaGet(env)), call: crypto.randomUUID().slice(0, 8), neurons: COST.whisper, neuronsExact: false,
      diag: { ms: Date.now() - t0, bytes: buf.length, wav, vad, promptChars: prompt.length, segments: segs, info, keys: out && typeof out === 'object' ? Object.keys(out) : [] } })
  } catch (e) { return json({ ok: false, error: whisperError(e), diag: { ms: Date.now() - t0, bytes: buf.length, wav, vad, promptChars: prompt.length } }, 502) }
}

const SYSTEM = `Te egy fogorvosi diktálás értelmező vagy. A bemenet egy magyar nyelvű, kimondott kezelési jegyzet átirata. A feladatod: strukturált tételeket adni, KIZÁRÓLAG a megadott kódkészletekből választva.
Szabályok: fogszám csak FDI (11–48, tejfog 51–85); a kvadráns + pozíció átszámítása: jobb felső n = 1n, bal felső n = 2n, bal alsó n = 3n, jobb alsó n = 4n (pl. „jobb alsó 5” = 45; fent / fenn = felső, lent / lenn = alsó); ha a kérés megadja az elhangzott fogak FDI-számát, kizárólag azokat használd; felszín csak M, O, D, V, L; a művelet (typeId) és az anyag (item) kizárólag a kapott listák azonosítói lehetnek; nem létezőt ne találj ki. Speciális díjlista-változatot (nehéz, sebészi, fogszétvágással, mikroszkópos, prémium, fokozat) CSAK akkor adj, ha a szövegben szó szerint elhangzott; különben az egyszerű alaptételt add (pl. „foghúzás, extrakció” → Foghúzás, nem Nehéz foghúzás). Ugyanarra a fogra ugyanazt a műveletet csak egyszer add vissza; a több fogra mondott híd egyetlen tétel, az első fogán. Anyagot (materials) CSAK akkor adj, ha a neve elhangzott, és csak a kimondott mennyiséggel; a tágító, reszelő, csúcs mérete, kónicitása és gyártója, a fogszín és a csatornák száma nem anyag és nem mennyiség. A „következő ülésben / alkalommal” kezdetű mondat tételeinek status értéke "suggested". Ha valami nem dönthető el, hagyd ki. A „szükséges / javasolt / kell” jelzésű tétel status értéke "suggested", a már elvégzetté "done". Betegazonosító adatot ne adj vissza.
${GAP_RULE}
Válaszod KIZÁRÓLAG egy JSON objektum: {"items":[{"tooth":<FDI-szám>|null,"typeId":"...","surfaces":["M","O"],"status":"done|suggested","urgency":"urgent|recommended|later|null"}],"materials":[{"item":"...","qty":2}],"gaps":[]}`

/** v2.23 (B-126): az értelmezés teljes ideje (az újrapróbával együtt) a kliens 10 másodperces várakozása alatt marad; ennél kevesebb maradék időnél nincs újrapróba */
const INTERPRET_MS = 9_500, RETRY_MIN_MS = 2_000
async function interpret(req: Request, env: Env): Promise<Response> {
  let body: { text?: string; types?: { id: string; name: string; code?: string; variantOf?: string; kw?: string[] }[]; items?: { id: string; name: string; unit: string; kw?: string[] }[]; planned?: { tooth: number | null; typeId: string }[]; chart?: Record<string, string[]>; hints?: unknown; teeth?: unknown; ops?: unknown; gaps?: unknown }
  try { body = await req.json() } catch { return json({ ok: false, error: 'hibás kérés' }, 400) }
  const text = String(body.text || '').slice(0, 1500)
  if (!text.trim()) return json({ ok: false, error: 'nincs szöveg' }, 400)
  const t0 = Date.now()
  const used = await quotaGet(env)
  if (used !== null && used >= DAILY_NEURONS) return json({ ok: false, error: 'a mai AI-keret elfogyott', exhausted: true, leftPct: 0 }, 429)
  const model = env.AI_MODEL || DEFAULT_LLM
  // v2.21 (B-107): a szabályalapú értelmező fogszámai; a régi (gyorsítótárazott) kliensnél a Worker maga vezeti le a szövegből
  const hints = cleanHints(body.hints)
  const teeth = Array.isArray(body.teeth) ? body.teeth.map(Number) : allowedTeeth(text, (body.planned || []).map(p => p.tooth))
  // v2.26b 5. pont 4.: a nem értett szakaszok (legfeljebb 5) – a javaslat csak az orvos koppintására kerül be (a kliens kérdésblokkjában)
  const gaps = cleanGaps(body.gaps)
  const user = `Kezelési típusok (typeId – név): ${(body.types || []).map(t => `${t.id} – ${t.name}`).join('; ')}\nAnyagok (item – név, egység): ${(body.items || []).map(i => `${i.id} – ${i.name} (${i.unit})`).join('; ')}\nElőjegyzett tételek: ${JSON.stringify(body.planned || [])}\nA páciens fogtérképének releváns állapota: ${JSON.stringify(body.chart || {})}${hints.length ? `\nAz elhangzott fogak FDI-száma: ${hints.map(h => `„${h.said}” = ${h.n}`).join('; ')}` : ''}${gapPrompt(gaps)}\n\nDiktált szöveg:\n"""${text}"""`
  let calls = 0
  /** egy modellhívás a hátralévő időn belül; a keretben minden megválaszolt hívás szerepel */
  const call = async (o: Record<string, unknown>, extra: { role: string; content: string }[] = []) => {
    calls++
    try {
      const out = await withTimeout(env.AI.run(model, { messages: [{ role: 'system', content: SYSTEM }, { role: 'user', content: user }, ...extra], ...o }), Math.max(1, INTERPRET_MS - (Date.now() - t0)))
      await quotaAdd(env, COST.llm)
      return parseAiResult(out)
    } catch (e) {
      // a JSON mód saját hibája („JSON Mode couldn't be met”) is hibás szerkezet
      if (!/json mode/i.test(String((e as Error)?.message || e))) throw e
      await quotaAdd(env, COST.llm); return null
    }
  }
  try {
    let parsed = await call({ max_tokens: 700, temperature: 0, response_format: { type: 'json_object' } })
    // v2.23 (B-126): hibás szerkezetnél egy újrapróba más beállítással (kötött JSON mód nélkül, kis véletlennel), ha az idő és a keret engedi
    if (!parsed && INTERPRET_MS - (Date.now() - t0) >= RETRY_MIN_MS && (used === null || used + 2 * COST.llm <= DAILY_NEURONS)) {
      parsed = await call({ max_tokens: 1000, temperature: 0.2 }, [{ role: 'user', content: 'Csak a JSON objektumot add vissza, magyarázat nélkül. Az "items" tömb, minden eleme objektum; ha nincs tétel: {"items":[],"materials":[]}.' }])
    }
    if (!parsed) return json({ ok: false, error: 'a modell válasza nem értelmezhető', badShape: true, calls, leftPct: leftPct(await quotaGet(env)) }, 502)
    // v2.20 (B-101): a speciális díjlista-változat csak akkor marad, ha kimondták (a kliens ugyanezt a szűrőt futtatja)
    // v2.23 (B-125): csak olyan művelet, amelynek a szövegben nyoma van
    const ops = screenAiOps(plainAiItems(parsed.items.filter(i => typeof i.typeId === 'string') as { tooth: number | null; typeId: string }[], text, body.types || []), [text], body.types || [], Array.isArray(body.ops) ? body.ops.map(String).slice(0, 60) : [], (body.planned || []).map(p => p.typeId))
    const scr = screenAiTeeth(ops.items, teeth)
    parsed.items = scr.items; parsed.dropped = [...new Set([...ops.dropped, ...scr.dropped])]
    // v2.21 (B-109): csak kimondott anyag, kimondott mennyiséggel
    parsed.materials = saidMaterials(parsed.materials.filter((m: any) => m && typeof m.item === 'string').map((m: any) => ({ ...m, qty: Number(m.qty) })), text, body.items || [])
    // v2.26b 5. pont 4.: a hézag-javaslatok ugyanazzal a szűrővel (B-107: levezethető fog; B-125: a szakaszban nyoma van)
    const gh = gaps.length ? screenGapHints((parsed as any).gaps, gaps, body.types || [], body.items || [], teeth) : { hints: [], dropped: 0 }
    ;(parsed as any).gaps = gh.hints
    return json({ ok: true, model, result: parsed, leftPct: leftPct(await quotaGet(env)), ms: Date.now() - t0, calls })
  } catch (e) { return json({ ok: false, error: String((e as Error).message || e), calls }, 502) }
}

/* ---------- v2.6 8. pont: az eltérés-mondatok megfogalmazása az összefoglalóba (csak a rögzített adatokból, óvatosan, diagnózis nélkül) ----------
 * v2.10 3. pont: a szabad szövegű közlések (tanács / gyógyszer, lefolyás / megjegyzés, egyéb) rövid szakmai mondata és laikus változata;
 * a számellenőrzést a kliens végzi (az AI-mondat minden száma a forrásmondatban is szerepeljen), a tokenszám a Workers AI usage-éből, különben becslés. */
/** v2.13 1. pont: az AI-összefoglaló határa – csak a diktált / rögzített tartalom; új diagnózis, kezelési javaslat, prognózis nélkül (a Molio nem orvostechnikai eszköz) */
export const AI_BOUNDARY = 'Szigorú határ: csak az orvos által diktált / rögzített tartalmat foglald össze. Nem tehetsz hozzá új diagnózist, kezelési javaslatot, prognózist, leletértékelést vagy saját tanácsot; nem írhatsz olyan fogszámot, számot, anyagot vagy kezelést, amely a bemenetben nem szerepel. Betegazonosító adatot (név, TAJ, születési dátum, cím, telefon, e-mail) ne írj.'
export const SUM_SYSTEM = 'Fogorvosi kezelési összefoglaló magyar nyelvű, szakmailag óvatos mondatait írod. Minden megadott tényből EGY rövid mondatot írj. Csak a megadott tényt használd, ne találj ki adatot, ne állíts diagnózist; ha következtetés, azt lehetőségként fogalmazd („lehetett”, „utalhat”). ' + AI_BOUNDARY + ' ' +
  'A „free” fajtájú tétel az orvos szó szerint diktált közlése (tanács / gyógyszer, a beavatkozás lefolyása, szövődmény / rendkívüli esemény, megjegyzés, fogszín): csak az elhangzott tartalmat fogalmazd meg rövid, szakmai mondatban; ne tégy hozzá adatot, ne változtass számot (fogszám, adag, gyakoriság, mennyiség) – minden szám pontosan úgy szerepeljen, ahogy elhangzott. ' +
  'Válasz: JSON objektum, kulcs = a tény azonosítója, érték = { "text": a szakmai mondat, "lay": ugyanez közérthető, szakszó és rövidítés nélküli nyelven a páciensnek (csak ha kérik) – a pácienst közvetlenül, udvariasan szólítsd meg (magázva, pl. „Kérjük, két órán át ne egyen.”), a „beteg” vagy „páciens” szót harmadik személyben ne használd; a „Kérjük,” csak kérés, tanács, teendő elé kerüljön – a kijelentő mondat (megjegyzés, tájékoztatás) kijelentő marad, pl. „A tömés színe: A2.” }.'
export interface SumFact { id: string; text: string; kind: 'dev' | 'free'; cat?: string }
export function sumFacts(raw: unknown): SumFact[] {
  const l = Array.isArray(raw) ? raw : []
  return l.filter(f => f && typeof f.id === 'string' && typeof f.text === 'string').slice(0, 8)
    .map(f => ({ id: String(f.id).slice(0, 40), text: String(f.text).slice(0, 300), kind: f.kind === 'free' ? 'free' as const : 'dev' as const, ...(typeof f.cat === 'string' ? { cat: f.cat.slice(0, 20) } : {}) }))
}
/** a modell válaszából a mondatok: régi alak (kulcs → szöveg) és új alak (kulcs → { text, lay }) is */
export function sumLines(parsed: Record<string, unknown>, facts: SumFact[]): { lines: Record<string, string>; lay: Record<string, string> } {
  const lines: Record<string, string> = {}, lay: Record<string, string> = {}
  facts.forEach(f => {
    const v = parsed[f.id]
    if (typeof v === 'string' && v.trim()) lines[f.id] = v.trim().slice(0, 240)
    else if (v && typeof v === 'object') {
      const o = v as { text?: unknown; lay?: unknown }
      if (typeof o.text === 'string' && o.text.trim()) lines[f.id] = o.text.trim().slice(0, 240)
      if (typeof o.lay === 'string' && o.lay.trim()) lay[f.id] = o.lay.trim().slice(0, 240)
    }
  })
  return { lines, lay }
}
async function summarize(req: Request, env: Env): Promise<Response> {
  let body: { facts?: unknown; lay?: boolean }
  try { body = await req.json() } catch { return json({ ok: false, error: 'hibás kérés' }, 400) }
  const facts = sumFacts(body.facts)
  if (!facts.length) return json({ ok: false, error: 'nincs tény' }, 400)
  const used = await quotaGet(env)
  if (used !== null && used >= DAILY_NEURONS) return json({ ok: false, error: 'a mai AI-keret elfogyott', exhausted: true }, 429)
  const model = env.AI_MODEL || DEFAULT_LLM
  const user = JSON.stringify({ laikusIs: !!body.lay, tenyek: facts })
  try {
    const out = await withTimeout(env.AI.run(model, { messages: [{ role: 'system', content: SUM_SYSTEM }, { role: 'user', content: user }], max_tokens: 700, temperature: 0, response_format: { type: 'json_object' } }), 10_000)
    await quotaAdd(env, COST.llm)
    const raw = typeof out?.response === 'string' ? out.response : JSON.stringify(out?.response ?? out)
    const m = raw.match(/\{[\s\S]*\}/)
    const parsed = m ? JSON.parse(m[0]) as Record<string, unknown> : null
    if (!parsed) return json({ ok: false, error: 'a modell válasza nem értelmezhető' }, 502)
    const { lines, lay } = sumLines(parsed, facts)
    // 8. alpont: a be- és kimenő tokenszám, ha a Workers AI visszaadja (usage); különben a kliens becsül
    const u = (out as { usage?: { prompt_tokens?: number; completion_tokens?: number } } | null)?.usage
    const tokens = u && typeof u.prompt_tokens === 'number' && typeof u.completion_tokens === 'number' ? { in: u.prompt_tokens, out: u.completion_tokens, exact: true } : { in: Math.ceil((SUM_SYSTEM.length + user.length) / 4), out: Math.ceil(raw.length / 4), exact: false }
    return json({ ok: true, model, lines, lay, tokens })
  } catch (e) { return json({ ok: false, error: String((e as Error).message || e) }, 502) }
}

/* ---------- v2.13 9. pont: AI által írt szakmai kezelési összefoglaló (a kartonba, orvosi jóváhagyás után) ----------
 * Bemenet: a diktált szöveg (a kliens már kiszűrte a betegazonosítókat) és a rögzített tények (tételek, anyagok, tényrész-mondatok).
 * Kimenet: néhány mondatos, folyó szöveg szakmai nyelven. A kliens ellenőrző szabálya veti össze a tételekkel (szám, fog, új klinikai tartalom). */
/** v2.14 3. pont (B-071): a fog, a felszín, a kezelés, az anyag és a mennyiség a tételből, a felszín hivatalos alakban */
/** v2.15 5. pont (B-080): a felszín mellé saját (laikus) magyarázat nem kerül; ha kell, csak a kódtábla szerinti helyes név */
export const PRO_SURF_NAMES = 'A felszín mellé saját magyarázatot vagy köznyelvi felszínnevet ne írj (pl. NE „közép és harapó felszínén”); ha magyarázat mégis kell, csak a kódtábla szerinti helyes magyar nevet használd: meziális = a fogív közepe felé néző, disztális = a fogív vége felé néző, okkluzális = rágófelszín, incizális = metszőél, vesztibuláris = ajak / arc felőli, lingvális = nyelv felőli, palatinális = szájpad felőli.'
export const PRO_TERMS = 'A fogat, a felszínt, a kezelést, az anyagot és a mennyiséget a tényekből vedd át, változtatás nélkül. A felszínt pontosan a tényekben megadott hivatalos alakban írd („Felszín (hivatalos alak)” sor, pl. „meziális-okkluzális (MO)”); a diktált, esetleg hibásan felismert alakot ne használd, szakkifejezést ne alkoss és ne írj át.' + ' ' + PRO_SURF_NAMES
/** v2.14 4. pont (B-072): a nem diktált elemek tilalma */
export const PRO_NO_NEW = 'Panaszt, a jelentkezés okát, leletet, diagnózist vagy prognózist CSAK akkor írj, ha a diktálásban vagy a tényekben kifejezetten szerepel; ha nem szerepel, ne említsd, és ne is utalj rá (pl. ne írd, hogy „a beteg … miatt jelentkezett”, „lelete alapján”) – ilyenkor a szöveg közvetlenül az elvégzett kezeléssel kezdődjön.'
/** v2.18 (B-090): elvégzettként csak a bejelölt tétel / anyag és a diktálás; a „Hiányzik:” tény nem rögzített adat; kitalált panasz / jelentkezési ok nincs */
export const PRO_DONE_ONLY = 'Elvégzettként (beavatkozás, érzéstelenítés, felhasznált anyag) CSAK azt írd, ami a tényekben elvégzett kezelésként vagy felhasznált anyagként szerepel, vagy a diktálásban elhangzott; ami ott nincs, arról ne írj, és ne következtess rá (pl. érzéstelenítő anyag nélkül ne írj érzéstelenítést). A „Hiányzik:” kezdetű tény azt jelenti, hogy az adat NINCS rögzítve – azt ne írd le elvégzettként. ' +
  'A szöveg első mondata az elvégzett kezelés legyen; ne kezdd a beteg érkezésével, a jelentkezés okával vagy panasszal (pl. NE: „A beteg a 36-os fog … panasz miatt érkezett.”), hacsak a diktálásban kifejezetten el nem hangzott.'
/** v2.25 (B-134): általános szabály – csak elhangzott vagy rögzített tény */
export const PRO_ONLY_SAID = 'A beteg tájékoztatásáról, beleegyezéséről, állapotáról, együttműködéséről, a kezelés lefolyásáról, tanácsról, kontrollról vagy a kezelés sikeréről CSAK akkor írj, ha a diktálásban elhangzott vagy a tényekben szerepel; bármely más állításra ugyanez érvényes. Ne zárd a szöveget általános mondattal (pl. NE: „A beteget tájékoztattam a kezelésről.”).'
export const PRO_SYSTEM = 'Fogorvosi kezelési összefoglalót írsz a beteg kartonjába, magyarul, szakmai nyelven, folyó szövegben, 2–5 mondatban, múlt időben. ' +
  'Forrás: a diktált szöveg és a rögzített tények (fog, felszín, kezelés, anyag, mennyiség, lelet, panasz, érzéstelenítés, tájékoztatás). Sorrend: panasz, lelet, elvégzett kezelés (fog, felszín, anyag), érzéstelenítés, tájékoztatás, következő teendő – ami a bemenetben nincs, azt hagyd ki. ' +
  'Minden számot (fogszám, mennyiség, adag) pontosan úgy írj, ahogy a bemenetben szerepel. ' + PRO_TERMS + ' ' + PRO_NO_NEW + ' ' + PRO_DONE_ONLY + ' ' + PRO_ONLY_SAID + ' ' + AI_BOUNDARY + ' ' +
  'Válasz: JSON objektum: {"text": "az összefoglaló"}.'
export interface ProBody { dictated: string; facts: string[]; teeth: number[] }
export function proBody(raw: unknown): ProBody | null {
  const b = (raw || {}) as { dictated?: unknown; facts?: unknown; teeth?: unknown }
  const dictated = typeof b.dictated === 'string' ? b.dictated.slice(0, 2500) : ''
  const facts = Array.isArray(b.facts) ? b.facts.filter(f => typeof f === 'string').map(f => String(f).slice(0, 300)).slice(0, 40) : []
  const teeth = Array.isArray(b.teeth) ? b.teeth.filter(n => Number.isInteger(n)).slice(0, 32) as number[] : []
  if (!dictated.trim() && !facts.length) return null
  return { dictated, facts, teeth }
}
/** a modell válaszából a szöveg (JSON {"text"} vagy nyers szöveg) */
export function proText(raw: string): string {
  const m = raw.match(/\{[\s\S]*\}/)
  if (m) { try { const j = JSON.parse(m[0]) as { text?: unknown }; if (typeof j.text === 'string') return j.text.trim().slice(0, 1500) } catch { /* nem JSON */ } }
  return ''
}
async function proSummary(req: Request, env: Env): Promise<Response> {
  let raw: unknown
  try { raw = await req.json() } catch { return json({ ok: false, error: 'hibás kérés' }, 400) }
  const body = proBody(raw)
  if (!body) return json({ ok: false, error: 'nincs tartalom' }, 400)
  const used = await quotaGet(env)
  if (used !== null && used >= DAILY_NEURONS) return json({ ok: false, error: 'a mai AI-keret elfogyott', exhausted: true }, 429)
  const model = env.AI_MODEL || DEFAULT_LLM
  const user = JSON.stringify({ diktalas: body.dictated, tenyek: body.facts, fogak: body.teeth })
  const t0 = Date.now()
  try {
    const out = await withTimeout(env.AI.run(model, { messages: [{ role: 'system', content: PRO_SYSTEM }, { role: 'user', content: user }], max_tokens: 600, temperature: 0, response_format: { type: 'json_object' } }), 12_000)
    await quotaAdd(env, COST.llm)
    const r = typeof out?.response === 'string' ? out.response : JSON.stringify(out?.response ?? out)
    const text = proText(r)
    if (!text) return json({ ok: false, error: 'a modell válasza nem értelmezhető' }, 502)
    // v2.25 (B-134): a ki nem mondott állítás már itt kikerül (a kliens ugyanezt az ellenőrzést újra lefuttatja)
    const cut = dropUnsaid(text, body)
    if (!cut.text) return json({ ok: false, error: 'a modell válasza nem a diktálást foglalja össze' }, 502)
    return json({ ok: true, model, text: cut.text, ...(cut.removed.length ? { removed: cut.removed } : {}), ms: Date.now() - t0 })
  } catch (e) { return json({ ok: false, error: String((e as Error).message || e).slice(0, 120) }, 502) }
}

async function logEntries(req: Request, env: Env): Promise<Response> {
  let body: { device?: string; entries?: unknown[] }
  try { body = await req.json() } catch { return json({ ok: false }, 400) }
  const entries = Array.isArray(body.entries) ? body.entries.slice(0, 50) : []
  if (!env.MOLIO_LOG) return json({ ok: true, stored: false, note: 'a központi tároló (MOLIO_LOG) nincs bekötve – a bejegyzések az eszközön várakoznak' }, 202)
  const dev = String(body.device || '').slice(0, 24)
  // írás-takarékosság: a köteg egyetlen KV-bejegyzésbe kerül
  const ok = await kvPut(env, `log:${new Date().toISOString()}:${crypto.randomUUID().slice(0, 8)}`, JSON.stringify(entries.map(e => ({ ...(e as object), device_id: dev }))))
  return json({ ok: true, stored: ok, n: entries.length }, ok ? 200 : 202)
}

/* ---------- v2.4 6., 15. pont: tanult javítások és rövidítések (ágak szerint) ---------- */
async function learnSave(req: Request, env: Env, host: string): Promise<Response> {
  let body: { device?: string; speaker?: string; rules?: unknown[]; macros?: unknown[]; interp?: unknown[]; answers?: unknown[] }
  try { body = await req.json() } catch { return json({ ok: false }, 400) }
  if (!env.MOLIO_LOG) return json({ ok: true, stored: false }, 202)
  const br = branchOf(host)
  // v2.5 4. pont 6.: az értelmezési szabályok is (kifejezés → tétel / anyag / fogszám / mennyiség); egy köteg = egy KV-írás
  const rules = Array.isArray(body.rules) ? body.rules.slice(0, 100) : [], macros = Array.isArray(body.macros) ? body.macros.slice(0, 50) : [], interp = Array.isArray(body.interp) ? body.interp.slice(0, 100) : []
  // v2.30 2. pont 4.: a kérdésre adott tanult válaszok is (ugyanabban a kötegben, ágak szerint)
  const answers = Array.isArray(body.answers) ? body.answers.slice(0, 100) : []
  if (!rules.length && !macros.length && !interp.length && !answers.length) return json({ ok: true, stored: false, n: 0 })
  const ok = await kvPut(env, `learn:${br}:${new Date().toISOString()}:${crypto.randomUUID().slice(0, 8)}`, JSON.stringify({ branch: br, device: String(body.device || '').slice(0, 24), speaker: String(body.speaker || 'demo').slice(0, 40), at: new Date().toISOString(), rules, macros, interp, answers }))
  return json({ ok: true, stored: ok, branch: br }, ok ? 200 : 202)
}
async function learnGet(env: Env, host: string): Promise<Response> {
  const br = branchOf(host)
  // a main ágon tanultak a teszt ágon is érvényesek, fordítva nem
  const prefixes = br === 'teszt' ? ['learn:main:', 'learn:teszt:'] : ['learn:main:']
  const out: unknown[] = []
  for (const p of prefixes) for (const k of (await kvList(env, p, 400)).slice(-300)) { const v = await kvGet(env, k); if (v) { try { out.push(JSON.parse(v)) } catch { /* hibás bejegyzés */ } } }
  return json({ ok: true, branch: br, batches: out })
}

/* ---------- v2.4 12. pont E): próbanapló (csak teszt) ---------- */
async function trialSave(req: Request, env: Env): Promise<Response> {
  let body: unknown
  try { body = await req.json() } catch { return json({ ok: false }, 400) }
  const s = JSON.stringify(body)
  if (s.length > 60000) return json({ ok: false, error: 'túl nagy próba' }, 413)
  const ok = await kvPut(env, `trial:${new Date().toISOString()}:${crypto.randomUUID().slice(0, 8)}`, s, KEEP_90)
  return json({ ok: true, stored: ok }, ok ? 200 : 202)
}
async function trialGet(env: Env): Promise<Response> {
  const keys = (await kvList(env, 'trial:', 600)).slice(-400)
  const out: unknown[] = []
  for (const k of keys) { const v = await kvGet(env, k); if (v) { try { out.push({ key: k, ...JSON.parse(v) }) } catch { /* hibás */ } } }
  return json({ ok: true, trials: out })
}

/* ---------- v2.4 20. pont: látogatás-napló ---------- */
interface VisitEntry { t: string; ip: string; country?: string; city?: string; ver: string; commit: string; ua: string; branch: string; bot?: boolean }
async function visitLog(req: Request, env: Env, host: string): Promise<Response> {
  try {
    const uaRaw = req.headers.get('user-agent') || ''
    if (isBot(uaRaw)) return json({ ok: true, stored: false, bot: true })
    if (!env.MOLIO_LOG) return json({ ok: true, stored: false })
    let body: { branch?: string; version?: string; commit?: string; ua?: string } = {}
    try { body = await req.json() } catch { /* üres törzs */ }
    const br = branchOf(host)
    const cf = (req as Request & { cf?: { country?: string; city?: string } }).cf || {}
    const e: VisitEntry = { t: new Date().toISOString(), ip: (req.headers.get('cf-connecting-ip') || req.headers.get('x-forwarded-for') || '').split(',')[0]!.trim().slice(0, 64), country: cf.country, city: cf.city, ver: String(body.version || '').slice(0, 12), commit: String(body.commit || '').slice(0, 12), ua: String(body.ua || '').slice(0, 40), branch: br }
    // egy látogatás = egy írás: az ág napi „vödrébe” kerül (olvasás + írás ugyanarra a kulcsra); napi felső határ
    const key = `visit:${day()}:${br}`
    const cur = JSON.parse(await kvGet(env, key) || '{"list":[]}') as { list: VisitEntry[]; full?: boolean }
    if (cur.full || cur.list.length >= VISIT_DAILY_CAP) return json({ ok: true, stored: false, full: true })
    cur.list.push(e)
    if (cur.list.length >= VISIT_DAILY_CAP) cur.full = true
    const ok = await kvPut(env, key, JSON.stringify(cur), KEEP_90)
    return json({ ok: true, stored: ok })
  } catch { return json({ ok: true, stored: false }) }
}
async function visitRead(env: Env): Promise<Response> {
  const keys = await kvList(env, 'visit:', 400)
  const days: { day: string; branch: string; list: VisitEntry[]; full: boolean }[] = []
  for (const k of keys) { const v = await kvGet(env, k); if (!v) continue; try { const j = JSON.parse(v); const [, d, b] = k.split(':'); days.push({ day: d!, branch: b!, list: j.list || [], full: !!j.full }) } catch { /* hibás */ } }
  const names = JSON.parse(await kvGet(env, 'visitnames') || '{}')
  return json({ ok: true, days, names, cap: VISIT_DAILY_CAP, kv: !!env.MOLIO_LOG })
}
async function visitClear(env: Env): Promise<Response> {
  const keys = await kvList(env, 'visit:', 400)
  let n = 0; for (const k of keys) if (await kvDel(env, k)) n++
  return json({ ok: true, deleted: n })
}
async function visitName(req: Request, env: Env): Promise<Response> {
  let body: { ip?: string; name?: string; own?: boolean }
  try { body = await req.json() } catch { return json({ ok: false }, 400) }
  const names = JSON.parse(await kvGet(env, 'visitnames') || '{}') as Record<string, { name: string; own: boolean }>
  const ip = String(body.ip || '').slice(0, 64); if (!ip) return json({ ok: false }, 400)
  if (!body.name && !body.own) delete names[ip]; else names[ip] = { name: String(body.name || '').slice(0, 40), own: !!body.own }
  const ok = await kvPut(env, 'visitnames', JSON.stringify(names))
  return json({ ok, names })
}

export default {
  /** B-040: a kezeletlen kivétel se adjon nem JSON (Cloudflare 1101-es) választ – a kliens így a pontos okot tudja mutatni */
  async fetch(req: Request, env: Env): Promise<Response> {
    try { return await route(req, env) } catch (e) { return json({ ok: false, error: `a Worker kezeletlen hibája: ${String((e as Error)?.message || e).slice(0, 200)}` }, 500) }
  },
}
async function route(req: Request, env: Env): Promise<Response> {
  {
    const url = new URL(req.url)
    if (url.pathname === OUTDATED_BUILD_PATH) return outdatedBuild404()
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req)
    if (!sameOrigin(req)) return json({ ok: false, error: 'tiltott eredet' }, 403)
    const host = url.host, test = isTestHost(host)
    const device = (req.headers.get('x-molio-device') || 'ismeretlen').slice(0, 40)
    const p = url.pathname
    if (p === '/api/diktalas/keret' && req.method === 'GET') return json({ ok: true, leftPct: leftPct(await quotaGet(env)), model: env.AI_MODEL || DEFAULT_LLM })
    if (p === '/api/diktalas/tanult-javitas' && req.method === 'GET') return learnGet(env, host)
    // a teszt ági olvasó végpontok a main gazdagépen nem léteznek
    if (p === '/api/latogatas' && req.method === 'GET') return test ? visitRead(env) : json({ ok: false, error: 'ismeretlen végpont' }, 404)
    if (p === '/api/latogatas' && req.method === 'DELETE') return test ? visitClear(env) : json({ ok: false, error: 'ismeretlen végpont' }, 404)
    if (p === '/api/diktalas/proba' && req.method === 'GET') return test ? trialGet(env) : json({ ok: false, error: 'ismeretlen végpont' }, 404)
    if (req.method !== 'POST') return json({ ok: false, error: 'csak POST' }, 405)
    if (p === '/api/latogatas') return visitLog(req, env, host)
    if (p === '/api/latogatas/nev') return test ? visitName(req, env) : json({ ok: false, error: 'ismeretlen végpont' }, 404)
    if (p === '/api/diktalas/naplo') return logEntries(req, env)
    if (p === '/api/diktalas/tanult-javitas') return learnSave(req, env, host)
    if (p === '/api/diktalas/proba') return test ? trialSave(req, env) : json({ ok: false, error: 'ismeretlen végpont' }, 404)
    if (p === '/api/osszefoglalo/javaslat' || p === '/api/osszefoglalo/szakmai') {
      if (!(await rateLimit(env, device))) return json({ ok: false, error: 'eszközönként legfeljebb 60 kérés / óra', limited: true }, 429)
      return p.endsWith('szakmai') ? proSummary(req, env) : summarize(req, env)
    }
    if (p === '/api/diktalas/atiras' || p === '/api/diktalas/ertelmezes') {
      if (!(await rateLimit(env, device))) return json({ ok: false, error: 'eszközönként legfeljebb 60 kérés / óra', limited: true }, 429)
      return p.endsWith('atiras') ? transcribe(req, env) : interpret(req, env)
    }
    return json({ ok: false, error: 'ismeretlen végpont' }, 404)
  }
}
