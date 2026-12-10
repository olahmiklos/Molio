// Demó v2.9 (2. rész): gyűjtő v2.9 2. pont (tesztkészlet), B-038 (tartós próbanapló), B-039 (tartalék a Whisper-hiba után), B-040 (rövid diktálás hibája).
// @ts-expect-error – a Node típusdefiníciói nincsenek telepítve (a tesztek Node-ban futnak)
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { defaultItems, defaultTypes } from '../app/utils/defaults'
import { DEFAULT_STATUS_DICT } from '../app/utils/parser'
import { buildVocab } from '../app/utils/dict/vocab'
import { facts } from '../app/utils/dict/train'
import { toWav } from '../app/utils/dict/audio'
import { decideText } from '../app/utils/v26'
import { spokenToothAnswer } from '../app/utils/v28'
import { simulate } from '../app/utils/v28b'
import { clientFailReason, failOutcome, fetchFailKind, SERVER_FALLBACK_NOTE, workerFailReason } from '../app/utils/v29b'
import { autoTags, buildZip, compareRuns, dataPct, emptyFacts, filterByTags, mergeById, mergeTrials, parseTags, parseZip, realDataHits, runEstimate, runSummary, scoreRow, whisperOnce, type SetItem, type SetRun } from '../app/utils/labSet'
import worker, { decodePrompt, MIN_AUDIO_S, transcribe, whisperError } from '../worker/index'

const items = defaultItems(), types = defaultTypes()
const vocab = buildVocab({ items, types, statusDict: DEFAULT_STATUS_DICT })
const F = (t: string) => facts(t, { items, types, vocab, personal: [] })
const src = (p: string) => readFileSync(new URL(p, import.meta.url), 'utf8')

describe('B-040: a rövid, egyszavas diktálás feldolgozása nem fut kivételre', () => {
  // a böngésző végső szövege „25. ” (a felismerő mondatvégi pontja) – az értelmező a pont utáni üres szakaszon túlolvasott (toks[i + 2] undefined → startsWith)
  const W = ['', 'Huszonöt.', 'huszonöt', '25', '25.', 'Huszonöt', 'Köszönöm.', '.']
  const B = ['', '25', '25.', 'huszonöt', '25-ös', '26.']
  it('decideText (A és B) egyik rövid párosra sem dob kivételt', () => {
    for (const method of ['A', 'B'] as const) for (const w of W) for (const b of B) for (const seconds of [0.5, 4, 7])
      expect(() => decideText({ runs: [w], browser: b, method, seconds, fallback: true, facts: F })).not.toThrow()
  })
  it('az értelmező: „25.” egyedül és mondatvégen', () => {
    expect(() => F('25.')).not.toThrow(); expect(() => F('Fog 25.')).not.toThrow(); expect(() => F('25. 26.')).not.toThrow()
  })
  it('a hangos fogszám-válasz a böngésző „25.” szövegéből is 25', () => {
    expect(spokenToothAnswer('25.', { items, types })).toBe(25)
    expect(spokenToothAnswer('huszonöt', { items, types })).toBe(25)
  })
  it('a szimulátor a kezelési lap esetét végigviszi (Whisper „Huszonöt.”, böngésző „25.”)', () => {
    const r = simulate({ whisper: 'Huszonöt.', browser: '25.', method: 'A', fallback: true, facts: F })
    expect(r.text).toMatch(/25|huszonöt/i)
  })
  it('a voice store: a feldolgozás hibája külön ágon (nem kapcsolati hiba, nincs újabb Whisper-hívás)', () => {
    const v = src('../app/stores/voice.ts')
    expect(v).toMatch(/clientFailReason\('process', e\)/)
    // a fetch-ciklusban csak a hálózati rész van: a ciklus „break”-kel lép ki a válasz beolvasása után
    const loop = v.slice(v.indexOf('for (let attempt = 1; attempt <= NET_RETRIES'), v.indexOf('// 2) a felismert szöveg feldolgozása'))
    expect(loop).toMatch(/break/)
    expect(loop).not.toMatch(/decideText/)
  })
})

describe('B-040: a Worker átírás-kezelője rövid / üres / hibás hangra érthető hibát ad', () => {
  const env = (run: (m: string, i: Record<string, unknown>) => Promise<unknown>) => ({ AI: { run }, ASSETS: { fetch: async () => new Response('') } })
  const req = (body: Uint8Array, h: Record<string, string> = {}) => new Request('https://teszt-molio.example.dev/api/diktalas/atiras', { method: 'POST', body: body as unknown as BodyInit, headers: { 'content-type': 'audio/wav', ...h } })
  const wav = (s: number) => toWav(new Float32Array(Math.round(16000 * s)).map((_, i) => Math.sin(i / 8) * 0.3))
  it('üres → 400, hibás WAV → 400, túl rövid → 422 (tooShort), a Whisper nem hívódik', async () => {
    let calls = 0; const e = env(async () => { calls++; return { text: 'x' } })
    expect((await transcribe(req(new Uint8Array(0)), e as never)).status).toBe(400)
    expect((await transcribe(req(new Uint8Array(30)), e as never)).status).toBe(400)
    const r = await transcribe(req(wav(MIN_AUDIO_S / 2)), e as never)
    expect(r.status).toBe(422)
    const j = await r.json() as { tooShort?: boolean; error?: string }
    expect(j.tooShort).toBe(true); expect(j.error).toMatch(/túl rövid/)
    expect(calls).toBe(0)
  })
  it('egyszavas (1 s) felvétel: a Whisper hívódik, a válasz rendben', async () => {
    const r = await transcribe(req(wav(1), { 'x-molio-prompt': encodeURIComponent('Fog huszonöt.') }), env(async () => ({ text: ' Huszonöt. ' })) as never)
    expect(r.status).toBe(200)
    expect(((await r.json()) as { text: string }).text).toBe('Huszonöt.')
  })
  it('a Whisper kivétele / időtúllépése: 502, a hiba oka a válaszban', async () => {
    const r1 = await transcribe(req(wav(1)), env(async () => { throw new Error('AiError: 3010: Invalid or incomplete input') }) as never)
    expect(r1.status).toBe(502); expect(((await r1.json()) as { error: string }).error).toMatch(/Whisper hibát adott: AiError/)
    expect(whisperError(new Error('timeout'))).toMatch(/^timeout/)
  })
  it('a hibás %-kódolású szakszó-fejléc nem okoz kezeletlen kivételt', async () => {
    expect(decodePrompt('%E0%A4%A')).toBe('')
    const r = await transcribe(req(wav(1), { 'x-molio-prompt': '%E0%A4%A' }), env(async () => ({ text: 'ok' })) as never)
    expect(r.status).toBe(200)
  })
  it('a Worker kezeletlen kivétele is JSON választ ad (nem 1101-es hibaoldal)', async () => {
    const bad = { AI: { run: async () => ({}) }, ASSETS: { fetch: async () => { throw new Error('assets') } } }
    const r = await worker.fetch(new Request('https://teszt-molio.example.dev/index.html'), bad as never)
    expect(r.status).toBe(500)
    expect(((await r.json()) as { error: string }).error).toMatch(/kezeletlen/)
  })
})

describe('B-039 / B-040: hiba-leképezés és tartalék-döntés', () => {
  it('újradiktálás csak, ha a böngésző sem adott szöveget', () => {
    expect(failOutcome('25.')).toBe('browser'); expect(failOutcome('  ')).toBe('redictate'); expect(failOutcome('')).toBe('redictate')
  })
  it('a Worker hibájának pontos oka (HTTP-állapot + Worker-szöveg)', () => {
    expect(workerFailReason(422, { error: 'túl rövid felvétel (0.10 s)', tooShort: true })).toMatch(/^HTTP 422: túl rövid felvétel/)
    expect(workerFailReason(502, { error: 'timeout: a Whisper 15 s alatt nem válaszolt' })).toMatch(/HTTP 502: időtúllépés a Workers AI-ban/)
    expect(workerFailReason(429, { error: 'x', limited: true })).toMatch(/kéréskorlát/)
    expect(workerFailReason(500, null, '<html>Error 1101</html>')).toMatch(/nem JSON.*1101/)
    expect(workerFailReason(502, { error: 'a Whisper hibát adott: AiError' })).toMatch(/AiError/)
  })
  it('a kliens oldali okok: időtúllépés / megszakadt kapcsolat / feldolgozási hiba', () => {
    const ab = Object.assign(new Error('aborted'), { name: 'AbortError' })
    expect(fetchFailKind(ab)).toBe('timeout'); expect(fetchFailKind(new TypeError('Failed to fetch'))).toBe('network')
    expect(clientFailReason('network', new TypeError('Failed to fetch'), 3)).toMatch(/megszakadt kapcsolat \(3 próbálkozás után\) – Failed to fetch/)
    expect(clientFailReason('timeout')).toMatch(/időtúllépés/)
    expect(clientFailReason('process', new TypeError('x'))).toMatch(/feldolgozása/)
  })
  it('a voice store a megszakadt kapcsolatnál és a Worker-hibánál a böngésző szövegét használja; a kezelési lap jelzi (hangos fogszám-válasznál is)', () => {
    const v = src('../app/stores/voice.ts')
    expect(v).toMatch(/failOutcome\(browserNow\(\)\) === 'browser'\) return \{ \.\.\.fallbackResult\(seconds, d, why, SERVER_FALLBACK_NOTE\), serverFail: true/)
    expect(v).toMatch(/netFail: true, failReason: why/)
    const k = src('../app/pages/kezeles.vue')
    expect(k).toMatch(/Fogszám-kérdés megválaszolva hangon: \$\{n\}\$\{note\}/)
    expect(k).toMatch(/r\.serverFail/)
    expect(SERVER_FALLBACK_NOTE).toBe('A szerver nem válaszolt, a böngésző felismerését használtam.')
  })
})

const item = (id: string, ref: string, tags: string[], o: Partial<SetItem> = {}): SetItem => ({ id, createdAt: '2026-12-04T08:00:00Z', ref, kind: 'betanito', secNo: 1, expected: { ...emptyFacts(), ...F(ref) }, tags, quality: { level: 'ok', speechRatio: 0.5, peak: 0.5, seconds: 3, speechDb: -20, noiseDb: -50 }, whisper: '', browser: '', hasAudio: true, device: 'Edge · Windows', version: 'demó v2.9', ...o })
const setF = (t: string) => ({ ...emptyFacts(), ...F(t) })

describe('2. pont: tesztkészlet', () => {
  it('címkék: kézi és automatikus (szakasz, böngésző, eszköz)', () => {
    expect(parseTags(' Csendes, zajos ;Hadart, csendes')).toEqual(['csendes', 'zajos', 'hadart'])
    expect(autoTags({ secNo: 3, device: 'Edge · Windows' })).toEqual(['szakasz-3', 'edge', 'windows'])
  })
  it('valós betegadat nem kerülhet a készletbe', () => {
    expect(realDataHits('Kiss Anna 26-os fogán tömés', ['Kiss Anna', 'Nagy Béla'])).toEqual(['Kiss Anna'])
    expect(realDataHits('TAJ 123 456 789', [])).toContain('TAJ-szerű szám')
    expect(realDataHits('Fog harminchat, extrakció.', ['Kiss Anna'])).toEqual([])
  })
  it('címke szerinti részfuttatás és előzetes keretbecslés (55 neuron / hívás); a szimulátor nem fogyaszt', () => {
    const l = [item('a', 'Fog harminchat, extrakció.', ['csendes']), item('b', 'Fog huszonhat, tömés.', ['zajos']), item('c', 'Fog tizenhat.', ['zajos'], { hasAudio: false })]
    expect(filterByTags(l, ['zajos']).map(i => i.id)).toEqual(['b', 'c'])
    expect(filterByTags(l, []).length).toBe(3)
    expect(runEstimate(l, 'whisper')).toEqual({ calls: 2, neurons: 110, pctOfDay: 1.1, skipped: 1 })
    expect(runEstimate(l, 'szimulator').neurons).toBe(0)
  })
  it('értékelés: betű % és fogászati adat %, összesítés', () => {
    const it0 = item('a', 'Fog harminchat, extrakció.', [])
    const good = scoreRow(it0, 'Fog 36, extrakció.', setF), bad = scoreRow(it0, 'Fog 26.', setF)
    expect(good.data).toBe(100); expect(bad.data).toBeLessThan(100)
    expect(good.ch).not.toBeNull()
    expect(dataPct(emptyFacts(), emptyFacts())).toBeNull()
    expect(runSummary([{ itemId: 'a', whisper: '', text: '', ch: 80, data: 100 }, { itemId: 'b', whisper: '', text: '', ch: 60, data: 50 }, { itemId: 'c', whisper: '', text: '', ch: null, data: null, error: 'HTTP 502' }])).toEqual({ ch: 70, data: 75, n: 3, errors: 1 })
  })
  it('felismerő nélküli futtatás: a mentett szövegekkel a szimulátor ugyanazt a láncot futtatja', () => {
    const it0 = item('a', 'Fog harminchat, extrakció.', [], { whisper: 'Fog harminchat, extrakció.', browser: 'Fog 36 extrakció' })
    const sim = simulate({ whisper: it0.whisper, browser: it0.browser, method: 'A', fallback: true, facts: F })
    expect(scoreRow(it0, sim.text, setF).data).toBe(100)
  })
  it('két futtatás összevetése tételenként és összesítve', () => {
    const l = [item('a', 'Fog harminchat.', []), item('b', 'Fog huszonhat.', [])]
    const r = (id: string, ch: number, data: number, rows: [string, number, number][]): SetRun => ({ id, at: '2026-12-04T09:00:00Z', recognizer: 'szimulator', method: 'A', version: 'demó v2.9', commit: '', tags: [], rows: rows.map(([itemId, c, d]) => ({ itemId, whisper: '', text: '', ch: c, data: d })), ch, data, n: rows.length, errors: 0 })
    const c = compareRuns(r('x', 70, 50, [['a', 80, 100], ['b', 60, 0]]), r('y', 85, 100, [['a', 80, 100], ['b', 90, 100]]), l)
    expect(c.dCh).toBe(15); expect(c.dData).toBe(50)
    expect(c.rows.find(x => x.itemId === 'b')).toMatchObject({ dCh: 30, dData: 100 })
  })
  it('ZIP-export / -import: WAV-ok + JSON, visszatöltés kettőzés nélkül', () => {
    const l = [item('a', 'Fog harminchat.', ['csendes']), item('b', 'Fog huszonhat.', [], { hasAudio: false })]
    const wa = toWav(new Float32Array(1600))
    const z = buildZip(l, [], { a: wa }, 'demó v2.9')
    const p = parseZip(z)
    expect(p.items.map(i => i.id)).toEqual(['a', 'b'])
    expect(p.items[0]!.hasAudio).toBe(true); expect(p.items[1]!.hasAudio).toBe(false)
    expect(p.audio.a!.length).toBe(wa.length); expect([...p.audio.a!.slice(0, 4)]).toEqual([...wa.slice(0, 4)])
    expect(mergeById(l.slice(0, 1), p.items)).toMatchObject({ added: 1 })
    expect(() => parseZip(buildZip([], [], {}, 'x').slice(0, 10))).toThrow()
  })
  it('a Whisper-futtatás egy tétele: a felismerő modul határa (hang → szöveg), hibánál a pontos ok', async () => {
    const ok = await whisperOnce(new Uint8Array(100), { prompt: 'x', vad: true, device: 'd', fetchImpl: (async () => new Response(JSON.stringify({ ok: true, text: ' Fog 36. ' }), { status: 200 })) as typeof fetch })
    expect(ok).toEqual({ text: 'Fog 36.' })
    const bad = await whisperOnce(new Uint8Array(100), { prompt: 'x', vad: true, device: 'd', fetchImpl: (async () => new Response(JSON.stringify({ ok: false, error: 'túl rövid felvétel (0.1 s)', tooShort: true }), { status: 422 })) as typeof fetch })
    expect(bad.error).toMatch(/HTTP 422: túl rövid/)
    const net = await whisperOnce(new Uint8Array(100), { prompt: 'x', vad: true, device: 'd', fetchImpl: (async () => { throw new TypeError('Failed to fetch') }) as typeof fetch })
    expect(net.error).toMatch(/megszakadt kapcsolat/)
  })
  it('a labor felülete: hozzáadás gomb, futtatás, összevetés, ZIP; a labor csak a teszt ágon (DEV_TOOLS)', () => {
    const lab = src('../app/components/dev/DictLab.vue'), set = src('../app/components/dev/LabSet.vue')
    expect(lab).toMatch(/Hozzáadás a tesztkészlethez/); expect(lab).toMatch(/<LabSet /)
    expect(set).toMatch(/Készlet futtatása/); expect(set).toMatch(/Export \(ZIP\)/); expect(set).toMatch(/Import \(ZIP\)/)
    expect(set).not.toMatch(/api[_-]?key|Authorization/i)
    expect(src('../app/pages/beallitasok.vue')).toMatch(/__MOLIO_DEV__[\s\S]*ui\.devView/)
  })
})

describe('B-038: a próbanapló tartósan megmarad, az export a teljes naplót adja', () => {
  it('összefésülés: helyi (szimulációval) + központi, azonosító szerint kettőzés nélkül, újabb elöl', () => {
    const local = [{ id: 's1', at: '2026-12-04T10:00:00Z', source: 'szimuláció' }, { id: 'r1', at: '2026-12-04T08:00:00Z' }]
    const central = [{ id: 'r1', at: '2026-12-04T08:00:00Z' }, { id: 'r0', at: '2026-12-03T08:00:00Z' }, { id: 'r2', at: '2026-12-04T09:00:00Z' }]
    expect(mergeTrials(local, central).map(t => t.id)).toEqual(['s1', 'r2', 'r1', 'r0'])
    expect(mergeTrials([], central).length).toBe(3)
  })
  it('a labor a naplót az IndexedDB-be menti és onnan tölti; törlés csak a „Napló törlése” gombbal', () => {
    const lab = src('../app/components/dev/DictLab.vue')
    expect(lab).toMatch(/await loadLog<Trial>\(\)/); expect(lab).toMatch(/saveLog\(trials\.value\)/)
    expect(lab).toMatch(/const all = computed\(\(\) => mergeTrials\(trials\.value, central\.value\)\)/)
    expect(lab).toMatch(/Napló törlése/)
    expect((lab.match(/clearLog\(\)/g) || []).length).toBe(1)
    expect(src('../app/utils/labStore.ts')).toMatch(/createStore\('molio-labor', 'kv'\)/)
  })
})
