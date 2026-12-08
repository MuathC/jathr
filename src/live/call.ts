// The live call: mic → speech-to-text → agent → text-to-speech, one turn at a time.
// A tiny store that React reads with useSyncExternalStore.
import { KNOWN, storyClock, type Report } from '../case'

export type Phase =
  | 'idle' | 'preparing' | 'ringing' | 'listening' | 'hearing' | 'transcribing'
  | 'thinking' | 'speaking' | 'routing' | 'done' | 'error'

export interface Turn { from: 'agent' | 'customer'; ar: string; en: string; at: number }

export interface Routing {
  latencyMs: number
  owner: { label: string; p: number }[]
  severity: { score: number; of: number; confidence: number }
  fieldVisit: number
}

export interface CallState {
  phase: Phase
  turns: Turn[]
  report: Report
  availabilityAr: string
  startedAt: number
  endedAt: number
  routing: Routing | null
  ticketId: string
  error: string
  muted: boolean
  holding: boolean
}

// The opening line is always the same, so its voice is ready before the customer answers.
const GREETING = {
  ar: 'هلا أبو فهد، معك المساعد الذكي من وسيط. النت فصل عندك الساعة تسعة وثنتين، صح؟',
  en: 'Hi Abu Fahad, this is the Waseet assistant. Your internet cut out at 9:02, right?',
}
// Played the moment the customer stops talking, while the real reply is being worked out.
const FILLERS = ['طيب', 'تمام', 'زين', 'اها، طيب']

// The turn is over after this much quiet. Work on the reply starts after EAGER_MS of quiet,
// so a longer wait here (fewer customers cut off mid-sentence) costs no extra time.
const SILENCE_MS = 800
const EAGER_MS = 200
const MIN_SPEECH_MS = 200
const TICK_MS = 30

const ttsUrl = (text: string) => `/api/tts?speaker=agent&text=${encodeURIComponent(text)}`
// Raw 24 kHz 16-bit mono: it starts sooner than MP3 and plays as soon as the first bytes land.
const pcmUrl = (text: string) => `${ttsUrl(text)}&format=pcm`
const PCM_RATE = 24000
const PREBUFFER_S = 0.15

async function voice(text: string): Promise<string> {
  const res = await fetch('/api/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, speaker: 'agent' }),
  })
  if (!res.ok) throw new Error('Voice failed')
  return URL.createObjectURL(await res.blob())
}

// The speech services now and then stall for a second or two. If the first answer is slow, ask again
// and take whichever comes back first.
function hedged(url: string, init: RequestInit, after: number): Promise<Response> {
  return new Promise((resolve, reject) => {
    let settled = false
    let inFlight = 0
    const win = (r: Response) => {
      if (settled) return void r.body?.cancel().catch(() => {})
      settled = true
      clearTimeout(timer)
      resolve(r)
    }
    const lose = (e: unknown) => { if (--inFlight === 0 && !settled) { settled = true; clearTimeout(timer); reject(e) } }
    const ask = () => { inFlight++; fetch(url, init).then(win, lose) }
    const timer = setTimeout(() => { if (!settled) ask() }, after)
    ask()
  })
}

async function transcribe(blob: Blob, signal?: AbortSignal): Promise<string> {
  const res = await hedged('/api/stt', { method: 'POST', headers: { 'Content-Type': blob.type || 'audio/webm' }, body: blob, signal }, 1200)
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? 'Transcription failed')
  return ((await res.json()) as { text: string }).text
}

const askAgent = (turns: Turn[], signal?: AbortSignal) =>
  fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ turns }), signal })

// What the customer probably said, worked out during the pause before it is certain the turn is over.
interface Guess { voiceAt: number; abort: AbortController; text: Promise<string>; reply: Promise<Response | null> }

async function post<T>(path: string, body: unknown): Promise<T> {
  const res = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `${path} failed (${res.status})`)
  return res.json()
}

interface AgentFinal {
  type: 'final'
  say_ar: string; say_en: string; heard_en: string; done: boolean
  report: { symptoms: string | null; tried: string | null; diagnosis: string | null; availability: string | null; availability_ar: string | null }
}
type AgentEvent = { type: 'part'; ar: string } | { type: 'say'; ar: string } | AgentFinal | { type: 'error'; error: string }

const fresh = (): CallState => ({
  phase: 'idle', turns: [], report: { ...KNOWN }, availabilityAr: '', startedAt: 0, endedAt: 0,
  routing: null, ticketId: `FS-${30419 + Math.floor(Math.random() * 600)}`, error: '', muted: false, holding: false,
})

export class LiveCall {
  state = fresh()
  private listeners = new Set<() => void>()
  private stream: MediaStream | null = null
  private ctx: AudioContext | null = null
  private analyser: AnalyserNode | null = null
  private recorder: MediaRecorder | null = null
  private audio = new Audio()
  private fx = new Audio()
  private timer = 0
  private alive = false
  private greeting: Promise<string> | null = null
  private fillers: string[] = []
  private fillerIndex = 0
  private fillerDone: Promise<void> = Promise.resolve()
  private cutSpeech: (() => void) | null = null
  private manual = false
  private typed = ''
  private guess: Guess | null = null

  subscribe = (fn: () => void) => { this.listeners.add(fn); return () => this.listeners.delete(fn) }
  snapshot = () => this.state
  private set(patch: Partial<CallState>) {
    this.state = { ...this.state, ...patch }
    this.listeners.forEach((fn) => fn())
  }

  // ---------- controls ----------

  // Gets the mic and the voices ready, then rings the phone.
  async start() {
    this.reset()
    this.set({ phase: 'preparing' })
    try {
      if (!this.greeting) {
        this.greeting = voice(GREETING.ar)
        this.greeting.catch(() => { this.greeting = null })
      }
      if (this.fillers.length === 0) FILLERS.forEach((f) => voice(f).then((src) => this.fillers.push(src), () => {}))
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      })
      this.ctx = new AudioContext()
      this.analyser = this.ctx.createAnalyser()
      this.analyser.fftSize = 1024
      this.ctx.createMediaStreamSource(this.stream).connect(this.analyser)
      this.set({ phase: 'ringing' })
    } catch (e) {
      this.fail(e)
    }
  }

  async accept() {
    if (this.state.phase !== 'ringing') return
    this.alive = true
    this.set({ phase: 'thinking', startedAt: Date.now(), report: { ...this.state.report, channels: `WhatsApp 21:06 → call from the assistant ${storyClock()}` } })
    try {
      const src = this.greeting ? await this.greeting.catch(() => ttsUrl(GREETING.ar)) : ttsUrl(GREETING.ar)
      if (!this.alive) return
      this.set({ turns: [{ from: 'agent', ar: GREETING.ar, en: GREETING.en, at: Date.now() }] })
      await this.ctx?.resume()
      await this.playClip(src)
      await this.afterSpeech()
    } catch (e) {
      this.fail(e)
    }
  }

  hangUp() {
    if (!this.alive) return this.reset()
    this.finish()
  }

  setMuted(muted: boolean) {
    this.stream?.getAudioTracks().forEach((t) => { t.enabled = !muted })
    this.set({ muted })
  }

  // Hold to talk: the turn ends when released, not on silence. Holding while the assistant talks cuts it off.
  holdStart() {
    if (!this.alive || this.state.holding) return
    const p = this.state.phase
    if (p !== 'speaking' && p !== 'listening' && p !== 'hearing') return
    this.manual = true
    this.dropGuess()
    if (this.state.muted) this.setMuted(false)
    this.set({ holding: true, phase: 'hearing' })
    if (p === 'speaking') this.cutSpeech?.()
  }

  holdEnd() {
    if (!this.state.holding) return
    this.set({ holding: false })
    if (this.manual && this.recorder?.state === 'recording') this.endTurn()
  }

  // Typed instead of spoken.
  say(text: string) {
    text = text.trim()
    if (!text || !this.alive) return
    const p = this.state.phase
    if (p === 'speaking') { this.typed = text; this.cutSpeech?.(); return }
    if (p !== 'listening' && p !== 'hearing') return
    this.dropRecording()
    this.playFiller()
    this.customerSaid(text).catch((e) => this.fail(e))
  }

  reset() {
    this.stop()
    this.state = fresh()
    this.listeners.forEach((fn) => fn())
  }

  // ---------- turns ----------

  private async afterSpeech() {
    if (!this.alive) return
    if (!this.typed) return this.listen()
    const text = this.typed
    this.typed = ''
    this.playFiller()
    await this.customerSaid(text)
  }

  private async agentTurn(early?: Promise<Response | null>) {
    if (!this.alive) return
    this.set({ phase: 'thinking' })

    // The server streams NDJSON: each sentence ("part") as it is written, the whole line ("say"), then "final" with the rest.
    const res = (early && (await early)) || (await askAgent(this.state.turns))
    if (!res.ok || !res.body) throw new Error((await res.json().catch(() => ({}))).error ?? 'Agent failed')

    const voice = this.utterance()
    voice.done.catch(() => {})
    let said = false
    const showLine = (ar: string) => {
      if (!said) this.set({ turns: [...this.state.turns, { from: 'agent', ar, en: '', at: Date.now() }] })
      else this.set({ turns: this.state.turns.map((t, i, all) => (i === all.length - 1 ? { ...t, ar } : t)) })
      said = true
    }
    let line = ''
    let final: AgentFinal | null = null
    const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
    let buf = ''
    for (;;) {
      const { value, done } = await reader.read()
      if (done) break
      buf += value
      for (let i = buf.indexOf('\n'); i >= 0; i = buf.indexOf('\n')) {
        const ev = JSON.parse(buf.slice(0, i)) as AgentEvent
        buf = buf.slice(i + 1)
        if (!this.alive) return
        if (ev.type === 'error') throw new Error(ev.error)
        if (ev.type === 'part') {
          line = line ? `${line} ${ev.ar}` : ev.ar
          showLine(line)
          voice.add(ev.ar)
        }
        if (ev.type === 'say') {
          if (!line) voice.add(ev.ar)
          line = ev.ar
          showLine(line)
        }
        if (ev.type === 'final') final = ev
      }
    }
    if (!final) throw new Error('The agent reply was cut off')
    if (!line) { showLine(final.say_ar); voice.add(final.say_ar) }
    voice.close()

    const turns = [...this.state.turns]
    turns[turns.length - 1] = { ...turns[turns.length - 1], en: final.say_en }
    const heard = turns[turns.length - 2]
    if (heard?.from === 'customer' && final.heard_en) turns[turns.length - 2] = { ...heard, en: final.heard_en }
    const report = { ...this.state.report }
    for (const k of ['symptoms', 'tried', 'diagnosis', 'availability'] as const) if (final.report[k]) report[k] = final.report[k]!
    this.set({ turns, report, availabilityAr: final.report.availability_ar || this.state.availabilityAr })

    await voice.done
    if (!this.alive) return
    if (final.done && !this.state.holding && !this.typed) return this.finish()
    await this.afterSpeech()
  }

  private cutIn = () => this.state.holding || Boolean(this.typed)

  // The assistant's reply, voiced sentence by sentence. Each sentence's voice starts generating the moment
  // it is written; playback waits for any filler, then plays the sentences in order as they stream in.
  // done resolves when everything has played or the customer cut in.
  private utterance() {
    const abort = new AbortController()
    const voices: Promise<Response>[] = []
    let closed = false
    let wake = () => {}
    const cut = () => { abort.abort(); wake() }
    this.cutSpeech = cut
    const done = (async () => {
      await this.fillerDone
      for (let i = 0; ; i++) {
        while (i >= voices.length && !closed && !abort.signal.aborted) await new Promise<void>((r) => { wake = r })
        if (abort.signal.aborted || !this.alive || this.cutIn() || i >= voices.length) break
        const r = await voices[i].catch((e) => { if (abort.signal.aborted) return null; throw e })
        if (!r) break
        if (!r.ok || !r.body) throw new Error('Voice failed')
        await this.playPcm(r.body, abort.signal)
      }
      abort.abort() // stops any voice still generating after a cut-in
      if (this.cutSpeech === cut) this.cutSpeech = null
    })()
    return {
      add: (text: string) => {
        const v = hedged(pcmUrl(text), { signal: abort.signal }, 900)
        v.catch(() => {})
        voices.push(v)
        wake()
      },
      close: () => { closed = true; wake() },
      done,
    }
  }

  // Plays raw PCM as it streams in. Resolves when it has played out or the signal aborts.
  private async playPcm(body: ReadableStream<Uint8Array>, signal: AbortSignal) {
    const ctx = this.ctx!
    const reader = body.getReader()
    const sources: AudioBufferSourceNode[] = []
    const pending: Float32Array<ArrayBuffer>[] = []
    let pendingLen = 0
    let at = 0
    let carry: number | null = null
    let cut = false
    let finish!: () => void
    const played = new Promise<void>((r) => { finish = r })
    const onAbort = () => {
      cut = true
      reader.cancel().catch(() => {})
      sources.forEach((s) => { try { s.stop() } catch { /* not started */ } })
      finish()
    }
    if (signal.aborted) return
    signal.addEventListener('abort', onAbort, { once: true })
    const schedule = () => {
      if (!pendingLen) return
      const buf = ctx.createBuffer(1, pendingLen, PCM_RATE)
      let o = 0
      for (const p of pending) { buf.copyToChannel(p, 0, o); o += p.length }
      pending.length = 0
      pendingLen = 0
      const src = ctx.createBufferSource()
      src.buffer = buf
      src.connect(ctx.destination)
      if (!at && this.alive && !this.cutIn()) this.set({ phase: 'speaking' })
      at = Math.max(at, ctx.currentTime + 0.03)
      src.start(at)
      at += buf.duration
      sources.push(src)
    }
    for (;;) {
      const { value, done } = await reader.read().catch(() => ({ value: undefined, done: true as const }))
      if (cut) return played
      if (done || !value) break
      let bytes = value
      if (carry !== null) { const b = new Uint8Array(bytes.length + 1); b[0] = carry; b.set(bytes, 1); bytes = b; carry = null }
      if (bytes.length % 2) { carry = bytes[bytes.length - 1]; bytes = bytes.subarray(0, bytes.length - 1) }
      const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length)
      const samples = new Float32Array(bytes.length / 2)
      for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768
      pending.push(samples)
      pendingLen += samples.length
      // Wait for a little audio before the first sound so a slow network does not make it stutter.
      if (at || pendingLen >= PCM_RATE * PREBUFFER_S) schedule()
    }
    schedule()
    const last = sources.at(-1)
    if (last) last.onended = () => finish()
    else finish()
    await played
    signal.removeEventListener('abort', onAbort)
  }

  // Plays a ready clip (the greeting). Resolves when it has finished playing or the customer cut in.
  private async playClip(src: string) {
    const a = this.audio
    const cutIn = this.cutIn
    const ended = new Promise<void>((resolve, reject) => {
      a.onended = () => resolve()
      a.onerror = () => (cutIn() ? resolve() : reject(new Error('Voice failed')))
      this.cutSpeech = () => { a.pause(); resolve() }
    })
    a.onplaying = () => { if (this.alive && !cutIn()) this.set({ phase: 'speaking' }) }
    a.src = src
    a.load()
    await this.fillerDone
    if (!this.alive || cutIn()) { a.pause(); this.cutSpeech = null; return }
    await a.play().catch((e) => { if (!cutIn()) throw e })
    await ended
    this.cutSpeech = null
  }

  private playFiller() {
    if (this.fillers.length === 0) return
    const src = this.fillers[this.fillerIndex++ % this.fillers.length]
    this.fillerDone = new Promise<void>((done) => {
      this.fx.onended = () => done()
      this.fx.onerror = () => done()
      this.fx.src = src
      this.fx.play().catch(() => done())
    })
  }

  private listen() {
    if (!this.alive || !this.stream || !this.analyser) return
    if (this.manual && !this.state.holding) this.manual = false // let go before recording began
    this.set({ phase: this.manual ? 'hearing' : 'listening' })
    const chunks: Blob[] = []
    const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
    const rec = new MediaRecorder(this.stream, mime ? { mimeType: mime } : undefined)
    this.recorder = rec
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data)
    let lastVoice = 0
    let voiced = 0 // ms of speech heard so far this turn
    rec.onstop = () => {
      this.manual = false
      this.playFiller()
      const g = this.guess?.voiceAt === lastVoice ? this.guess : null
      if (!g) this.dropGuess()
      this.guess = null
      const turn = g ? this.customerTurn(g.text, g.reply) : this.customerTurn(transcribe(new Blob(chunks, { type: rec.mimeType })))
      turn.catch((e) => this.fail(e))
    }
    rec.start(100)

    const buf = new Float32Array(this.analyser.fftSize)
    let floor = 0.01
    // setInterval, not requestAnimationFrame: it keeps running if the tab is in the background
    const tick = () => {
      if (!this.alive || this.recorder !== rec) return clearInterval(this.timer)
      if (this.manual) return
      this.analyser!.getFloatTimeDomainData(buf)
      let sum = 0
      for (const v of buf) sum += v * v
      const rms = Math.sqrt(sum / buf.length)
      const thresh = Math.max(0.018, floor * 2.5)
      const now = performance.now()
      if (rms > thresh) {
        if (!voiced) this.set({ phase: 'hearing' })
        voiced += TICK_MS
        lastVoice = now
        this.dropGuess() // still talking
      } else if (!voiced) {
        floor = floor * 0.95 + rms * 0.05
      }
      const quiet = now - lastVoice
      if (voiced && quiet > SILENCE_MS) {
        // A click or cough: keep recording and wait for real speech. Short words like "ايه" still count.
        if (voiced < MIN_SPEECH_MS) { voiced = 0; this.set({ phase: 'listening' }) }
        else this.endTurn()
      } else if (voiced >= MIN_SPEECH_MS && quiet > EAGER_MS && !this.guess) {
        this.guess = this.makeGuess(new Blob(chunks, { type: rec.mimeType }), lastVoice)
      }
    }
    clearInterval(this.timer)
    this.timer = window.setInterval(tick, TICK_MS)
  }

  private endTurn() {
    clearInterval(this.timer)
    if (this.recorder?.state === 'recording') this.recorder.stop()
  }

  // Starts transcribing and asking the agent before the turn is certainly over. Thrown away if the customer goes on.
  private makeGuess(blob: Blob, voiceAt: number): Guess {
    const abort = new AbortController()
    const text = transcribe(blob, abort.signal)
    const turns = this.state.turns
    const reply = text.then((t) => (t ? askAgent([...turns, { from: 'customer', ar: t, en: '', at: Date.now() }], abort.signal) : null))
    text.catch(() => {})
    reply.catch(() => {})
    return { voiceAt, abort, text, reply }
  }

  private dropGuess() {
    this.guess?.abort.abort()
    this.guess = null
  }

  private dropRecording() {
    this.dropGuess()
    clearInterval(this.timer)
    if (this.recorder?.state === 'recording') { this.recorder.onstop = null; this.recorder.stop() }
    this.recorder = null
    this.manual = false
  }

  private async customerTurn(heard: Promise<string>, early?: Promise<Response | null>) {
    if (!this.alive) return
    this.set({ phase: 'transcribing' })
    const text = await heard
    if (!this.alive) return
    if (!text) return this.listen()
    await this.customerSaid(text, early)
  }

  private async customerSaid(text: string, early?: Promise<Response | null>) {
    this.set({ turns: [...this.state.turns, { from: 'customer', ar: text, en: '', at: Date.now() }] })
    await this.agentTurn(early)
  }

  // ---------- end + route ----------

  private async finish() {
    this.stop()
    if (!this.state.turns.some((t) => t.from === 'customer')) return this.reset()
    try {
      this.set({ phase: 'routing', endedAt: Date.now() })
      const routing = await post<Routing>('/api/route', { report: this.state.report })
      await new Promise((r) => setTimeout(r, 700))
      this.set({ routing, phase: 'done' })
    } catch (e) {
      this.fail(e)
    }
  }

  private fail(e: unknown) {
    this.stop()
    const msg = e instanceof Error ? e.message : String(e)
    this.set({ phase: 'error', error: /Permission|NotAllowed/.test(msg) ? 'Microphone blocked. Allow the mic for this site and try again.' : msg })
  }

  private stop() {
    this.alive = false
    this.dropRecording()
    this.cutSpeech?.()
    this.cutSpeech = null
    this.audio.pause()
    this.fx.pause()
    this.typed = ''
    this.stream?.getTracks().forEach((t) => t.stop())
    this.stream = null
    this.ctx?.close().catch(() => {})
    this.ctx = null
    if (this.state.holding) this.set({ holding: false })
  }
}
