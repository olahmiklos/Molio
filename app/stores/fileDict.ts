// v2.24 1. pont: rendelői hangfelvétel betöltése (csak a teszt ágon) – mintha az orvos élőben diktálna.
// A fájl hangja a mikrofon helyére lép: a darabok a voice.ts láncán mennek át (hangelőkészítés, mindkét felismerő, választás), a végén ugyanaz a
// feldolgozás fut, mint a mikrofonos diktálásnál. A hang csak a memóriában van, a végeredménnyel törlődik.
import { defineStore } from 'pinia'
import { useTreatmentStore } from './treatment'
import { useVoiceStore, type DictResult, type HeardText, type StartCtx } from './voice'
import { BAD_FILE_MSG, FILE_MAX_S, fileEstimate, isAudioFile, joinTexts, mixMono, splitAudio, TOO_LONG_MSG, type AudioChunk } from '~/utils/dict/fileAudio'

type PartState = 'wait' | 'play' | 'close' | 'queued' | 'sent' | 'done' | 'error'
interface Part extends AudioChunk { state: PartState; text: string; snap: HeardText; res?: DictResult; /** volt beszéd, de nem lett belőle szöveg */ lost?: boolean }
type Phase = 'empty' | 'loading' | 'ready' | 'run' | 'pause' | 'error' | 'done'
const NONE: HeardText = { live: '', final: '' }

export const useFileDictStore = defineStore('fileDict', () => {
  const voice = useVoiceStore(), tx = useTreatmentStore()
  const name = ref(''), phase = ref<Phase>('empty'), error = ref(''), mode = ref<'live' | 'fast'>('live')
  const seconds = ref(0), pos = ref(0), parts = ref<Part[]>([])
  /** a böngésző felismerője is kapja a fájl hangját */
  const both = ref(false)
  /** a lejátszás véget ért (vagy leállították), már csak a felismerés van hátra */
  const ended = ref(false)
  const result = ref(''), sessKey = ref('')
  let samples: Float32Array | null = null, rate = 0
  let ctx: AudioContext | null = null, out: MediaStreamAudioDestinationNode | null = null, src: AudioBufferSourceNode | null = null
  let call: StartCtx | null = null, base = '', gen = 0, pumping = false, timer: ReturnType<typeof setInterval> | null = null

  const est = computed(() => (rate || seconds.value ? fileEstimate(parts.value, rate || 1) : { requests: 0, neurons: 0 }))
  const doneText = computed(() => { const k = parts.value.findIndex(p => p.state !== 'done'); return joinTexts(k < 0 ? parts.value : parts.value.slice(0, k)) })
  const failed = computed(() => parts.value.findIndex(p => p.state === 'error'))
  const lost = computed(() => parts.value.flatMap((p, i) => (p.lost ? [i + 1] : [])))

  function dropAudio() {
    if (timer) { clearInterval(timer); timer = null }
    const s = src; src = null; if (s) { s.onended = null; try { s.stop() } catch { /* már leállt */ } }
    void ctx?.close().catch(() => {}); ctx = null; out = null; samples = null
  }
  function clear() { gen++; pumping = false; voice.holdFile(null); void voice.endTrack(); dropAudio(); name.value = ''; phase.value = 'empty'; error.value = ''; parts.value = []; seconds.value = 0; pos.value = 0; result.value = ''; sessKey.value = ''; call = null; rate = 0 }

  /** MP3, M4A, WAV megnyitása; hiba: rövid üzenet */
  async function load(f: File) {
    clear(); const my = gen
    if (!isAudioFile(f)) { error.value = BAD_FILE_MSG; return }
    phase.value = 'loading'; name.value = f.name
    const AC = (window as any).AudioContext || (window as any).webkitAudioContext
    let c: AudioContext | null = null
    try {
      // 15 perc 48 kHz-es sztereó WAV kb. 175 MB – a jóval nagyobb fájlt nem olvassuk be
      if (f.size > 300e6) throw new RangeError(TOO_LONG_MSG)
      c = new AC() as AudioContext
      const b = await c.decodeAudioData(await f.arrayBuffer())
      if (my !== gen) return
      if (b.duration > FILE_MAX_S + 0.5) throw new RangeError(TOO_LONG_MSG)
      rate = b.sampleRate; samples = mixMono(Array.from({ length: b.numberOfChannels }, (_x, i) => b.getChannelData(i)))
      seconds.value = b.duration
      parts.value = splitAudio(samples, rate).map(x => ({ ...x, state: 'wait', text: '', snap: NONE }))
      if (!parts.value.length) throw new Error('üres')
      phase.value = 'ready'
    } catch (e) {
      if (my !== gen) return
      clear(); error.value = e instanceof RangeError ? e.message : BAD_FILE_MSG
    } finally { void c?.close().catch(() => {}) }
  }

  /** indítás a próbabeteg új kezelésén (kattintásból: a hang lejátszásához kell); a felismerés a Kezelés képernyőn indul */
  function arm(patientId: string) {
    if (phase.value !== 'ready') return false
    tx.startNew(patientId, { fresh: true }); if (!tx.s) return false // v2.25 (B-137): minden felvétel üres kezeléssel indul
    tx.s.fromFile = true; sessKey.value = tx.s.key
    if (mode.value === 'live') { const AC = (window as any).AudioContext || (window as any).webkitAudioContext; ctx = new AC() as AudioContext; void ctx.resume().catch(() => {}); out = ctx.createMediaStreamDestination() }
    return true
  }
  function begin(c: StartCtx) {
    if (phase.value !== 'ready' || !samples || tx.s?.key !== sessKey.value) return
    call = c; base = tx.s.text; if (base && !/\s$/.test(base)) base += ' '
    both.value = mode.value === 'live' && voice.trackOk()
    ended.value = false; phase.value = 'run'; voice.holdFile(finish)
    if (mode.value === 'fast') { parts.value.forEach(p => { p.state = 'queued' }); ended.value = true; void pump() } else void play(0)
  }

  /** egy darab lejátszása; közben a böngésző felismerője a hangsávot hallgatja */
  async function play(k: number) {
    const p = parts.value[k], my = gen
    if (p && p.state !== 'wait') return
    if (!p) { ended.value = true; void pump(); return }
    if (!ctx || !out || !samples) return
    p.state = 'play'
    if (both.value && !(await voice.listenTrack(out.stream.getAudioTracks()[0]!))) both.value = false
    if (my !== gen || p.state !== 'play' || !ctx) return
    // a felismerő indulása közben szünet: a lejátszás a folytatáskor indul
    const buf = ctx.createBuffer(1, p.to - p.from, rate); buf.getChannelData(0).set(samples.subarray(p.from, p.to))
    const s = ctx.createBufferSource(); s.buffer = buf; s.connect(ctx.destination); s.connect(out); src = s
    const t0 = ctx.currentTime, at = p.from / rate
    if (timer) clearInterval(timer)
    timer = setInterval(() => { if (ctx) pos.value = Math.min(p.to / rate, at + ctx.currentTime - t0) }, 200)
    s.onended = () => { if (my === gen && src === s) { src = null; void closePart(k).then(() => { if (my === gen && !ended.value && phase.value !== 'error') void play(k + 1) }) } }
    s.start()
  }
  async function closePart(k: number) {
    const p = parts.value[k]!, my = gen
    p.state = 'close'
    if (both.value) p.snap = await voice.endTrack()
    if (my !== gen) return
    p.state = 'queued'; void pump()
  }

  /** a felismerés sorban, a háttérben; az első hibás darabnál megáll, a kész részek megmaradnak */
  async function pump() {
    if (pumping || !call) return
    pumping = true; const my = gen
    while (phase.value !== 'error') {
      const p = parts.value.find(x => x.state === 'queued'); if (!p || !samples) break
      p.state = 'sent'
      let err = ''
      try {
        const { res, loud } = await voice.recognizePart({ samples: samples.slice(p.from, p.to), rate }, p.snap, call)
        if (my !== gen) return
        if (res.netFail || res.serverFail) err = failText(res.failReason || '')
        else { p.res = res; p.text = res.text.trim(); p.lost = !p.text && loud; p.state = 'done'
          // a böngésző felismerője nem adott szöveget a hallható beszédre: innentől csak a Whisper fut
          if (both.value && !p.snap.final && !p.snap.live && loud && p.text) both.value = false }
      } catch { if (my !== gen) return; err = 'A felismerés nem sikerült.' }
      if (err) { p.state = 'error'; error.value = err; phase.value = 'error'; haltPlay(); voice.holdFile(null) }
    }
    pumping = false
    if (phase.value === 'run' && ended.value && parts.value.every(x => x.state === 'done')) complete()
  }
  const failText = (why: string) => (/60 k[eé]r[eé]s|429/.test(why) ? 'Elérted az óránkénti korlátot (60 kérés) – később folytatható.' : /keret/.test(why) ? 'A mai AI-keret elfogyott – később folytatható.' : /offline|kapcsolat|hálózat/i.test(why) ? 'Nincs kapcsolat – folytatható, ha helyreállt.' : 'A felismerés megszakadt.')

  /** hibánál a lejátszás a futó darab elejére áll vissza (a folytatás onnan megy tovább) */
  function haltPlay() {
    const s = src; src = null
    if (timer) { clearInterval(timer); timer = null }
    if (s) { s.onended = null; try { s.stop() } catch { /* már leállt */ } }
    if (both.value) void voice.endTrack()
    parts.value.forEach(p => { if (p.state === 'play') p.state = 'wait' })
  }
  async function pause() {
    if (phase.value !== 'run' || !ctx || !src) return
    phase.value = 'pause'; await ctx.suspend().catch(() => {})
    if (both.value) await voice.endTrack()
  }
  async function resume() {
    if (phase.value !== 'pause' || !ctx || !out) return
    if (both.value && !(await voice.listenTrack(out.stream.getAudioTracks()[0]!, true))) both.value = false
    phase.value = 'run'; await ctx?.resume().catch(() => {})
    void pump()
  }
  /** folytatás a hiányzó darabtól */
  function retry() {
    if (phase.value !== 'error') return
    error.value = ''; phase.value = 'run'; voice.holdFile(finish)
    parts.value.forEach(p => { if (p.state === 'error') p.state = 'queued' })
    void pump()
    const k = parts.value.findIndex(p => p.state === 'wait')
    if (!ended.value && ctx) { void ctx.resume().catch(() => {}); void play(k < 0 ? parts.value.length : k) }
  }
  /** leállítás: az addig lejátszott rész kerül feldolgozásra; hiba után a kész részek */
  function finish() {
    // hiba után a kézi befejezés: csak a hiányzó darabig kész szöveg
    if (phase.value === 'error') { parts.value = parts.value.slice(0, Math.max(0, parts.value.findIndex(p => p.state !== 'done'))); complete(); return }
    if (phase.value !== 'run' && phase.value !== 'pause') return
    phase.value = 'run'
    if (!ended.value) {
      ended.value = true
      const k = parts.value.findIndex(p => p.state === 'play'), s = src
      const cur = Math.round(pos.value * rate)
      src = null; if (timer) { clearInterval(timer); timer = null }
      if (s) { s.onended = null; try { s.stop() } catch { /* már leállt */ } }
      parts.value = parts.value.filter(p => p.state !== 'wait')
      if (k >= 0 && s && cur > parts.value[k]!.from + rate * 0.3) { parts.value[k]!.to = Math.min(parts.value[k]!.to, cur); void closePart(k); return }
      if (k >= 0) { if (both.value) void voice.endTrack(); parts.value[k]!.state = 'wait'; parts.value.splice(k, 1) }
    }
    void pump()
  }
  /** a teljes szöveg ugyanoda és ugyanabba a feldolgozásba kerül, mint a mikrofonos diktálásé */
  function complete() {
    const text = doneText.value, ps = parts.value.filter(p => p.res), c = call
    voice.holdFile(null); dropAudio()
    result.value = text; phase.value = 'done'
    if (tx.s?.key !== sessKey.value || !c) { clear(); return }
    hand(base + text, joined(text, ps), c)
  }
  function joined(text: string, ps: Part[]): DictResult {
    const j = (f: (r: DictResult) => string | undefined) => joinTexts(ps.map(p => ({ text: f(p.res!) || '', overlap: p.overlap })))
    const w = ps.some(p => p.res!.recognizer === 'whisper')
    return { text, recognizer: !text ? 'none' : w ? 'whisper' : 'browser', live: j(r => r.live), seconds: ps.reduce((s, p) => s + (p.to - p.from) / (rate || 1), 0), noSpeech: !text, fallback: ps.some(p => p.res!.fallback), differs: ps.some(p => p.res!.differs), whisper: j(r => r.whisper), browserFinal: j(r => r.browserFinal) }
  }
  function hand(full: string, r: DictResult, c: StartCtx) { if (r.text) tx.setText(full, 0); c.onDone?.(r) }
  /** a javított szöveg újrafuttatása: ugyanannak a próbabetegnek új, üres kezelése */
  function rerun(text: string, onDone: (r: DictResult) => void) {
    const x = tx.s; if (phase.value !== 'done' || !x || x.key !== sessKey.value || !text.trim()) return
    tx.startNew(x.patientId, { fresh: true }); tx.s!.fromFile = true; sessKey.value = tx.s!.key; result.value = text.trim()
    hand(text.trim(), { text: text.trim(), recognizer: 'whisper', live: '', seconds: seconds.value, noSpeech: false, fallback: false, differs: false }, { prompt: () => '', onDone })
  }

  return { name, phase, error, mode, seconds, pos, parts, both, ended, result, sessKey, est, doneText, failed, lost, load, clear, arm, begin, pause, resume, retry, finish, rerun }
})
