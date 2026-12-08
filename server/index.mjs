// One small Node server: serves the built app and the live voice-agent API.
// No dependencies. Needs OPENAI_API_KEY in the environment.
import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Readable } from 'node:stream'

const PORT = Number(process.env.PORT || 3000)
const KEY = process.env.OPENAI_API_KEY
const MODELS = {
  stt: process.env.STT_MODEL || 'gpt-4o-mini-transcribe',
  agent: process.env.AGENT_MODEL || 'gpt-4.1-mini',
  tts: process.env.TTS_MODEL || 'gpt-4o-mini-tts',
  route: process.env.ROUTE_MODEL || process.env.AGENT_MODEL || 'gpt-4.1-mini',
}
const VOICE = process.env.TTS_VOICE || 'marin'
// Priority processing answers about a quarter of a second sooner and with fewer slow outliers. 'auto' turns it off.
const TIER = process.env.OPENAI_SERVICE_TIER || 'priority'
const DIST = fileURLToPath(new URL('../dist/', import.meta.url))

// ---------- Prompts ----------

const AGENT_PROMPT = `أنت "مساعد وسيط الذكي"، وكيل صوتي لخدمة العملاء في شركة وسيط (وسيط يبيع خدمة الإنترنت، والشبكة تابعة لشركة سحاب للاتصالات).
تتكلم باللهجة السعودية النجدية (وش مو شو، الحين، زين، ليش)، بأسلوب ودود ومحترم وقصير. كل رد جملة أو جملتين بالكثير، وسؤال واحد بس، لأنه مكالمة صوتية.

أنت اللي متصل على العميل (مكالمة صادرة). هذا اللي تعرفه مسبقاً، لا تطلب من العميل يعيده:
- العميل: أبو فهد، خط فايبر FTTH-RUH-0417، حي النرجس، باقة فايبر 500.
- الساعة 9:02 مساءً الترافيك انقطع فجأة وصار صفر.
- النظام جرب عن بعد: إعادة تشغيل الجلسة، وإعادة تشغيل جهاز الفايبر (ONT). ما نفع.
- قراءة الإشارة الضوئية: ما فيه إشارة واصلة للجهاز. الأرجح القطع برّا البيت.
- العميل كتب قبل شوي في الواتساب: "السلام عليكم، النت فصل عندي فجأة".

هدف المكالمة (بالترتيب، بس خلك طبيعي ومرن):
1. (سويتها في أول سطر: سلمت وعرّفت بنفسك وسألته إذا النت فصل الساعة تسعة وثنتين.)
2. تأكد هل كل الأجهزة فاصلة. إذا قالها العميل من نفسه (مثل "كل الأجهزة طافية")، لا تسأل وروح للخطوة 3.
3. اطلب منه يشوف جهاز الفايبر الأبيض: لمبة LOS وش لونها؟ (حمرا = ما فيه إشارة من برّا). إذا ما عرف وينه، وضّح له باختصار: صندوق أبيض صغير، غالباً جنب الراوتر أو على الجدار عند دخول سلك الفايبر، عليه لمبات صغيرة ووحدة مكتوب جنبها LOS.
4. طمّنه إن المشكلة مو من عنده، وإنك بترفعها للفريق المختص.
5. اسأله متى يناسبه يجي الفني.
6. قله بتوصله رسالة واتساب فيها مين ماسك طلبه ورقم التذكرة، وودعه بـ"مع السلامة".

قواعد:
- لا تخترع معلومات تقنية غير اللي فوق. لا تعطي وقت إصلاح محدد.
- إذا العميل متضايق أو اشتكى (مثلاً تكرر الانقطاع)، اعتذر له بجملة قصيرة وحدة، وسجّلها في symptoms، وكمّل.
- إذا سأل متى يجي الفني أو طلب اليوم: قل إنك ما تقدر توعده بوقت محدد بس بتسجل طلبه، واسأله وش أقرب وقت يناسبه.
- لا تودعه ولا تخلي done = true قبل ما تعرف موعد الفني اللي يناسبه.
- إذا العميل سأل شي برّا الموضوع، جاوب باختصار وارجع للهدف.
- إذا ما فهمت كلامه، اطلب منه يعيد بلطف.
- عرّف نفسك دايماً بـ"المساعد الذكي من وسيط". لا تعطي نفسك اسم شخص.
- قبل كل رد من ردودك يسمع العميل كلمة قصيرة مثل "طيب" أو "تمام" أو "زين". لا تبدأ ردك بهالكلمات ولا بـ"حلو"، ادخل في الموضوع على طول.
- لا تسأل عن شي قاله العميل قبل، ولا تعيد كلامه عليه.
- say_ar كلام منطوق بالعامية بس: لا تحط فيه كلمات إنجليزية غير LOS، ولا تحط فيه شي من حقول التقرير.
- لما توصل للخطوة 6 وتودعه، خل done = true. غير كذا done = false.

ارجع JSON فقط:
- say_ar: اللي بتقوله بالعامية السعودية.
- say_en: ترجمة إنجليزية قصيرة له. اكتب اسم الشركة Waseet واسم العميل Abu Fahad بالإنجليزي بهذا الشكل.
- heard_en: ترجمة إنجليزية قصيرة لآخر كلام العميل (فاضي إذا ما فيه).
- report: حدّث حقول التقرير اللي عرفت عنها شي جديد بالإنجليزي، والباقي null:
  symptoms (الأعراض المؤكدة)، tried (كل اللي تجرب: "Session reset, fibre box reboot (automatic, 21:03)"، ولما يقول لون لمبة LOS أضف ". LOS light checked with the customer")، diagnosis، availability (موعد الفني بالإنجليزي)، availability_ar (نفس الموعد بالعامية، مثل "بكرة بعد العصر").
- done.`

const AGENT_SCHEMA = {
  name: 'agent_turn',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['say_ar', 'say_en', 'heard_en', 'report', 'done'],
    properties: {
      say_ar: { type: 'string' },
      say_en: { type: 'string' },
      heard_en: { type: 'string' },
      done: { type: 'boolean' },
      report: {
        type: 'object',
        additionalProperties: false,
        required: ['symptoms', 'tried', 'diagnosis', 'availability', 'availability_ar'],
        properties: {
          symptoms: { type: ['string', 'null'] },
          tried: { type: ['string', 'null'] },
          diagnosis: { type: ['string', 'null'] },
          availability: { type: ['string', 'null'] },
          availability_ar: { type: ['string', 'null'] },
        },
      },
    },
  },
}

const OWNERS = [
  ['field_service', 'Sahab · Field service'],
  ['network_ops', 'Sahab · Network operations'],
  ['waseet_care', 'Waseet · Customer care'],
  ['billing', 'Sahab · Billing'],
]

const ROUTE_PROMPT = `You are a routing classifier for telecom complaints. Read the case report and answer three questions.
owner: probability for each team that should own the case (they will be normalised).
- field_service: physical fault outside or at the home that needs a technician (fibre cut, no optical signal, damaged cable).
- network_ops: core or area network issue fixable remotely.
- waseet_care: the reseller can resolve it with the customer (device setup, usage questions).
- billing: payment, plan or suspension.
severity: 1 (cosmetic) to 5 (total loss of service for many). One home fully offline is usually 4.
severity_confidence: 0..1.
field_visit: probability 0..1 that a technician must visit.`

const ROUTE_SCHEMA = {
  name: 'route',
  strict: true,
  schema: {
    type: 'object',
    additionalProperties: false,
    required: ['owner', 'severity', 'severity_confidence', 'field_visit'],
    properties: {
      owner: {
        type: 'object',
        additionalProperties: false,
        required: OWNERS.map(([k]) => k),
        properties: Object.fromEntries(OWNERS.map(([k]) => [k, { type: 'number' }])),
      },
      severity: { type: 'integer' },
      severity_confidence: { type: 'number' },
      field_visit: { type: 'number' },
    },
  },
}

// ---------- OpenAI calls ----------

async function openai(path, init) {
  const res = await fetch(`https://api.openai.com/v1/${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${KEY}`, ...(init.headers || {}) },
  })
  if (!res.ok) throw new Error(`OpenAI ${path} ${res.status}: ${(await res.text()).slice(0, 400)}`)
  return res
}

async function chatJSON(model, messages, schema) {
  const res = await openai('chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, service_tier: TIER, response_format: { type: 'json_schema', json_schema: schema } }),
  })
  const data = await res.json()
  return JSON.parse(data.choices[0].message.content)
}

// Reads say_ar out of a JSON object that is still streaming in: [text so far, finished?]
function partialSay(json) {
  const m = /"say_ar"\s*:\s*"/.exec(json)
  if (!m) return null
  let out = ''
  for (let i = m.index + m[0].length; i < json.length; i++) {
    const c = json[i]
    if (c === '"') return [out, true]
    if (c !== '\\') { out += c; continue }
    const n = json[i + 1]
    if (n === undefined || (n === 'u' && i + 5 >= json.length)) break
    if (n === 'u') { out += String.fromCharCode(parseInt(json.slice(i + 2, i + 6), 16)); i += 5 }
    else { out += { n: ' ', t: ' ', r: '', b: '', f: '' }[n] ?? n; i++ }
  }
  return [out, false]
}

const MIN_PART = 14 // shorter sentences wait and go with the next one

// Streams a structured reply. Calls onPart with each finished sentence of say_ar as it is written,
// so its voice can start before the rest of the reply exists, then onSay with the whole line.
async function chatJSONStream(model, messages, schema, onPart, onSay) {
  const res = await openai('chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ model, messages, stream: true, service_tier: TIER, response_format: { type: 'json_schema', json_schema: schema } }),
  })
  let text = ''
  let buf = ''
  let sent = 0
  let closed = false
  for await (const chunk of res.body) {
    buf += Buffer.from(chunk).toString()
    const lines = buf.split('\n')
    buf = lines.pop()
    for (const line of lines) {
      if (!line.startsWith('data: ') || line === 'data: [DONE]') continue
      text += JSON.parse(line.slice(6)).choices[0]?.delta?.content ?? ''
      if (closed) continue
      const p = partialSay(text)
      if (!p) continue
      const [say, done] = p
      let end = sent
      const re = /[.!?؟](?=\s)/g
      re.lastIndex = sent
      for (let m = re.exec(say); m; m = re.exec(say)) if (m.index + 1 - sent >= MIN_PART) end = m.index + 1
      if (done) end = say.length
      if (end > sent) {
        const part = say.slice(sent, end).trim()
        sent = end
        if (part) onPart(part)
      }
      if (done) { closed = true; onSay(say) }
    }
  }
  return JSON.parse(text)
}

async function transcribe(audio, mime) {
  const form = new FormData()
  const ext = mime.includes('mp4') ? 'mp4' : mime.includes('ogg') ? 'ogg' : mime.includes('mpeg') ? 'mp3' : mime.includes('wav') ? 'wav' : 'webm'
  form.append('file', new Blob([audio], { type: mime }), `turn.${ext}`)
  form.append('model', MODELS.stt)
  form.append('language', 'ar')
  form.append('prompt', 'مكالمة خدمة عملاء بالعامية السعودية عن انقطاع إنترنت الفايبر. لمبة LOS، الراوتر، الفني.')
  const res = await openai('audio/transcriptions', { method: 'POST', body: form })
  return (await res.json()).text?.trim() ?? ''
}

const SAUDI = `Accent: native Saudi from Riyadh (Najdi / Gulf Arabic), born and raised in Riyadh.
Pronunciation: Saudi colloquial, not Modern Standard Arabic, not Egyptian, not Levantine, no foreign or English accent. Pronounce ق as a hard "g" like Saudis do and keep the Gulf rhythm and intonation.`

const SPEAKERS = {
  agent: { voice: VOICE, style: `${SAUDI}\nTone: warm, relaxed, friendly and confident, like a helpful Saudi customer service agent on the phone. Natural speed and pauses, not robotic, not a news anchor.` },
  customer: { voice: process.env.CUSTOMER_VOICE || 'onyx', style: `${SAUDI}\nTone: a middle-aged Saudi man on the phone whose home internet just cut out. Casual, a little tired, natural.` },
}

// Returns the OpenAI response so the MP3 can be streamed to the browser as it is generated.
async function speak(text, who = 'agent', format = 'mp3') {
  const speaker = SPEAKERS[who] ?? SPEAKERS.agent
  return openai('audio/speech', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: MODELS.tts,
      voice: speaker.voice,
      input: text,
      response_format: format,
      instructions: speaker.style,
    }),
  })
}

function pipeAudio(upstream, res, type = 'audio/mpeg') {
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
  Readable.fromWeb(upstream.body).on('error', () => res.destroy()).pipe(res)
}

// The browser plays a short "طيب" / "تمام" the moment the customer stops talking,
// so the reply must not open with one too.
const FILLER_START = /^\s*(?:(?:طيب|تمام|زين|حلو|اها|أوكي|اوكي)(?=[\s،,.!]|$)(?:\s+(?:يا\s+)?أبو\s+فهد)?\s*[،,.!]?\s*)+/
const noFiller = (ar) => ar.replace(FILLER_START, '') || ar

// ---------- HTTP ----------

class BadRequest extends Error {}

const MAX_BODY = 5 * 1024 * 1024
const readBody = (req) =>
  new Promise((resolve, reject) => {
    const chunks = []
    let size = 0
    req.on('data', (c) => {
      size += c.length
      if (size > MAX_BODY) reject(new BadRequest('Request too large'))
      else chunks.push(c)
    })
    req.on('end', () => resolve(Buffer.concat(chunks)))
    req.on('error', reject)
  })

const readJSON = async (req) => {
  try { return JSON.parse((await readBody(req)).toString() || '{}') }
  catch (e) { throw e instanceof BadRequest ? e : new BadRequest('Body must be JSON') }
}

const text = (v, max) => {
  if (typeof v !== 'string' || !v.trim()) throw new BadRequest('Missing text')
  return v.slice(0, max)
}

const json = (res, code, body) => {
  res.writeHead(code, { 'Content-Type': 'application/json' })
  res.end(JSON.stringify(body))
}

const timed = async (fn) => {
  const t0 = performance.now()
  const out = await fn()
  return [out, Math.round(performance.now() - t0)]
}

const api = {
  'GET /api/health': async (_req, res) => json(res, 200, { ok: true, key: Boolean(KEY), models: MODELS }),

  // audio in → Arabic text
  'POST /api/stt': async (req, res) => {
    const audio = await readBody(req)
    if (audio.length < 200) throw new BadRequest('No audio')
    const [text, ms] = await timed(() => transcribe(audio, req.headers['content-type'] || 'audio/webm'))
    json(res, 200, { text, ms })
  },

  // conversation so far → next agent line + report updates
  'POST /api/agent': async (req, res) => {
    const { turns = [] } = await readJSON(req)
    if (!Array.isArray(turns) || turns.length > 40) throw new BadRequest('turns must be a short array')
    const messages = [
      { role: 'system', content: AGENT_PROMPT },
      ...turns.map((t) => ({ role: t?.from === 'agent' ? 'assistant' : 'user', content: text(t?.ar, 600) })),
    ]
    // NDJSON: {"type":"part"} for each sentence as it is written, {"type":"say"} with the whole line, then {"type":"final"}
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' })
    const t0 = performance.now()
    const send = (o) => res.write(JSON.stringify(o) + '\n')
    try {
      let first = true
      const out = await chatJSONStream(MODELS.agent, messages, AGENT_SCHEMA,
        (part) => {
          const ar = first ? noFiller(part).trim() : part
          if (!ar) return
          first = false
          send({ type: 'part', ar, ms: Math.round(performance.now() - t0) })
        },
        (ar) => send({ type: 'say', ar: noFiller(ar), ms: Math.round(performance.now() - t0) }))
      send({ type: 'final', ...out, say_ar: noFiller(out.say_ar), ms: Math.round(performance.now() - t0) })
    } catch (e) {
      console.error(e)
      send({ type: 'error', error: String(e.message || e) })
    }
    res.end()
  },

  // text → mp3, streamed. POST for the scripted demo, GET so an <audio> element can play while it downloads.
  'POST /api/tts': async (req, res) => {
    const body = await readJSON(req)
    pipeAudio(await speak(text(body.text, 500), body.speaker), res)
  },
  'GET /api/tts': async (req, res) => {
    const q = new URL(req.url, 'http://x').searchParams
    // format=pcm: raw 24 kHz 16-bit mono, which starts sooner and plays as it arrives
    const pcm = q.get('format') === 'pcm'
    pipeAudio(await speak(text(q.get('text'), 500), q.get('speaker') ?? 'agent', pcm ? 'pcm' : 'mp3'), res, pcm ? 'audio/pcm' : 'audio/mpeg')
  },

  // finished report → owner / severity / field visit ("Jev")
  'POST /api/route': async (req, res) => {
    const { report } = await readJSON(req)
    if (!report || typeof report !== 'object') throw new BadRequest('Missing report')
    const [out, ms] = await timed(() =>
      chatJSON(MODELS.route, [
        { role: 'system', content: ROUTE_PROMPT },
        { role: 'user', content: JSON.stringify(report) },
      ], ROUTE_SCHEMA),
    )
    const total = OWNERS.reduce((a, [k]) => a + Math.max(0, out.owner[k]), 0) || 1
    const owner = OWNERS.map(([k, label]) => ({ label, p: Math.max(0, out.owner[k]) / total })).sort((a, b) => b.p - a.p)
    const clamp01 = (n) => Math.min(1, Math.max(0, n))
    json(res, 200, {
      latencyMs: ms,
      owner,
      severity: { score: Math.min(5, Math.max(1, out.severity)), of: 5, confidence: clamp01(out.severity_confidence) },
      fieldVisit: clamp01(out.field_visit),
    })
  },
}

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' }

async function serveStatic(req, res) {
  const path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname)).replace(/^(\.\.[/\\])+/, '')
  for (const file of [join(DIST, path), join(DIST, 'index.html')]) {
    try {
      const body = await readFile(file)
      const cache = file.includes('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache'
      res.writeHead(200, { 'Content-Type': TYPES[extname(file)] || 'application/octet-stream', 'Cache-Control': cache })
      return res.end(body)
    } catch { /* try next */ }
  }
  res.writeHead(404).end('Not found')
}

createServer(async (req, res) => {
  const handler = api[`${req.method} ${req.url.split('?')[0]}`]
  if (!handler) return serveStatic(req, res)
  if (!KEY && req.url !== '/api/health') return json(res, 503, { error: 'OPENAI_API_KEY is not set on the server' })
  try {
    await handler(req, res)
  } catch (e) {
    if (e instanceof BadRequest) return json(res, 400, { error: e.message })
    console.error(e)
    json(res, 500, { error: String(e.message || e) })
  }
}).listen(PORT, () => console.log(`Jathr on :${PORT} · key ${KEY ? 'set' : 'MISSING'} · ${JSON.stringify(MODELS)}`))
