// Demó v2.9 (2. rész): B-039 (tartalékra váltás a Whisper-hívás hibájakor) és B-040 (a hiba okának pontos jelzése) – tiszta, tesztelhető függvények.
// A felismerő modul határa változatlan (bemenet: hang, kimenet: szöveg); ezek a függvények csak a hibák leképezését és a döntést írják le.

/** B-039: a rövid jelzés, ha a Whisper-hívás hibával / időtúllépéssel / megszakadt kapcsolattal végződött, de a böngésző felismerője adott szöveget (mindkét ágon) */
export const SERVER_FALLBACK_NOTE = 'A szerver nem válaszolt, a böngésző felismerését használtam.'
/** B-040: a Whisper szövegének feldolgozása a kliensben hibára futott – a böngésző (vagy a nyers Whisper) szövege megy tovább */
export const PROCESS_FALLBACK_NOTE = 'A pontos felismerés szövegének feldolgozása nem sikerült, a böngésző felismerését használtam.'

/** B-039: a Whisper-hívás elbukott, és a böngésző felismerője sem adott szöveget – csak ekkor kér újradiktálást */
export const SERVER_NO_TEXT_MSG = 'A szerver nem válaszolt, és a böngésző felismerője sem adott szöveget – mondja újra.'

export type FailKind = 'network' | 'timeout' | 'worker' | 'process'
/** B-039: a hiba utáni döntés – a böngésző szövege, ha van; újradiktálás csak akkor, ha egyik felismerő sem adott szöveget */
export function failOutcome(browserText: string): 'browser' | 'redictate' {
  return (browserText || '').trim() ? 'browser' : 'redictate'
}

/** B-040: a Worker hibaválaszának emberi olvasású oka (HTTP-állapot + a Worker szövege) – a Fejlesztői részletekbe és a próbanaplóba */
export function workerFailReason(status: number, j: { error?: string; limited?: boolean; exhausted?: boolean; tooShort?: boolean } | null, raw = ''): string {
  const err = (j?.error || '').trim()
  let why: string
  if (j?.limited || status === 429) why = j?.exhausted ? 'elfogyott a napi AI-keret' : 'kéréskorlát (eszközönként 60 kérés / óra)'
  else if (status === 413) why = 'túl hosszú felvétel'
  else if (j?.tooShort || status === 422) why = 'túl rövid felvétel'
  else if (/timeout/i.test(err)) why = 'időtúllépés a Workers AI-ban (15 s)'
  else if (status === 400 && /üres/.test(err)) why = 'üres felvétel'
  else if (status === 403) why = 'tiltott eredet'
  else if (status >= 500 && !j) why = 'a Worker nem JSON választ adott (valószínűleg nem kezelt kivétel a Workerben)'
  else if (status === 200 && !j) why = 'a Worker válasza nem értelmezhető'
  else why = 'a Whisper hibát adott'
  const detail = err && !why.includes(err) ? ` – „${err.slice(0, 160)}”` : !j && raw ? ` – „${raw.replace(/\s+/g, ' ').slice(0, 120)}”` : ''
  return `HTTP ${status}: ${why}${detail}`
}

/** B-040: a kliensoldali hiba (fetch-kivétel, időtúllépés, feldolgozási hiba) oka */
export function clientFailReason(kind: Exclude<FailKind, 'worker'>, e?: unknown, attempts = 1): string {
  const msg = e ? String((e as Error)?.message || e).slice(0, 200) : ''
  if (kind === 'timeout') return 'időtúllépés: a Worker 15 s alatt nem válaszolt (a kliens megszakította)'
  if (kind === 'network') return `megszakadt kapcsolat (${attempts} próbálkozás után)${msg ? ' – ' + msg : ''}`
  return `a felismert szöveg feldolgozása a kliensben hibára futott${msg ? ' – ' + msg : ''}`
}

/** a fetch-kivétel osztályozása: az AbortError időtúllépés, minden más (TypeError: Failed to fetch, NetworkError…) kapcsolati hiba */
export const fetchFailKind = (e: unknown): 'timeout' | 'network' => ((e as Error)?.name === 'AbortError' ? 'timeout' : 'network')

/** B-040: a Worker ennél rövidebb hangot nem küld a Whispernek (érthető hibaüzenettel válaszol) */
export const MIN_AUDIO_S = 0.25
