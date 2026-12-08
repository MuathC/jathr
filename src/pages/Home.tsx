import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react'
import { ArrowRight, Check, Mic, Phone as PhoneIcon, RotateCcw, Send } from 'lucide-react'
import Phone, { type Notice } from '../components/Phone'
import { REPORT_FIELDS, storyClock, type Report } from '../case'
import { LiveCall, type CallState, type Phase } from '../live/call'
import { saveCase } from '../live/case'
import { Logo } from '../App'

const OWNER_AR: Record<string, string> = {
  'Sahab · Field service': 'فريق الصيانة الميدانية – سحاب',
  'Sahab · Network operations': 'فريق عمليات الشبكة – سحاب',
  'Waseet · Customer care': 'خدمة عملاء وسيط',
  'Sahab · Billing': 'قسم الفواتير – سحاب',
}

const IN_CALL: Phase[] = ['listening', 'hearing', 'transcribing', 'thinking', 'speaking']

const mmss = (ms: number) => {
  const s = Math.max(0, Math.round(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

const scrollTo = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

function useNow(on: boolean) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    if (!on) return
    const id = setInterval(() => setNow(Date.now()), 500)
    return () => clearInterval(id)
  }, [on])
  return now
}

function status(c: CallState) {
  switch (c.phase) {
    case 'listening': return 'Listening'
    case 'hearing': return c.holding ? 'Recording · let go to send' : 'Hearing you'
    case 'transcribing': case 'thinking': return 'Thinking'
    case 'speaking': return 'Assistant speaking'
    default: return ''
  }
}

export default function Home() {
  const call = useMemo(() => new LiveCall(), [])
  const c = useSyncExternalStore(call.subscribe, call.snapshot)
  const inCall = c.startedAt > 0 && IN_CALL.includes(c.phase)
  const now = useNow(c.phase !== 'idle')

  useEffect(() => () => call.reset(), [call])

  // Space is the hold-to-talk key during a call.
  useEffect(() => {
    if (!inCall) return
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement
    const down = (e: KeyboardEvent) => { if (e.code === 'Space' && !typing(e)) { e.preventDefault(); if (!e.repeat) call.holdStart() } }
    const up = (e: KeyboardEvent) => { if (e.code === 'Space' && !typing(e)) { e.preventDefault(); call.holdEnd() } }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up) }
  }, [inCall, call])

  const top = c.routing?.owner[0]
  const notice: Notice | null = useMemo(() => {
    if (c.phase !== 'done' || !top) return null
    return {
      ownerAr: OWNER_AR[top.label] ?? top.label,
      ownerEn: top.label.replace(' · ', ' '),
      whenAr: c.availabilityAr || 'بنتواصل معك نحدد الموعد',
      whenEn: c.report.availability ? `technician ${c.report.availability.toLowerCase()}` : 'visit time to be confirmed',
      ticket: c.ticketId,
      time: storyClock(c.endedAt),
    }
  }, [c.phase, top, c.availabilityAr, c.report.availability, c.ticketId, c.endedAt])

  useEffect(() => {
    if (!notice || !c.routing) return
    saveCase({
      ticket: notice.ticket, ownerAr: notice.ownerAr, ownerEn: notice.ownerEn, priority: c.routing.severity.score,
      whenAr: notice.whenAr, whenEn: notice.whenEn, callAt: storyClock(c.startedAt), routedAt: notice.time,
    })
  }, [notice, c.routing, c.startedAt])

  return (
    <div className="site">
      <header className="nav">
        <a href="#/" className="nav-brand" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }) }}>
          <Logo />
        </a>
        <nav>
          <button className="nav-link" onClick={() => scrollTo('how')}>How it works</button>
          <button className="btn btn-primary btn-sm" onClick={() => scrollTo('try')}>Try it</button>
        </nav>
      </header>

      <section className="hero">
        <div className="eyebrow">AI customer care for telecom operators</div>
        <h1>Customers explain their problem once.</h1>
        <p className="lead">
          Jathr notices when a home's internet goes down, calls the customer in Saudi Arabic, and hands the case to the team
          that can fix it, with the whole story already written down.
        </p>
        <div className="hero-cta">
          <button className="btn btn-primary btn-lg" onClick={() => scrollTo('try')}>Take the call <ArrowRight /></button>
          <button className="btn btn-lg" onClick={() => scrollTo('how')}>How it works</button>
        </div>
      </section>

      <section className="demo" id="try">
        <div className="section-head">
          <h2>Try it. You are Abu Fahad.</h2>
          <p>
            His fibre went down at 9:02 PM. Jathr already tried a remote fix and saw his WhatsApp message, so now it calls him.
            Answer the phone and talk to it in Arabic.
          </p>
        </div>

        <div className="demo-grid">
          <div className="demo-phone">
            <Phone
              clock={storyClock(now)}
              screen={c.phase === 'ringing' ? 'ringing' : inCall ? 'call' : 'chat'}
              callTime={mmss(now - c.startedAt)}
              status={status(c)}
              hearing={c.phase === 'hearing'}
              turns={c.turns}
              callLength={c.endedAt ? mmss(c.endedAt - c.startedAt) : null}
              notice={notice}
              muted={c.muted}
              onMute={(m) => call.setMuted(m)}
              onAccept={() => call.accept()}
              onDecline={() => call.reset()}
              onEnd={() => call.hangUp()}
            />
          </div>

          <div className="demo-side">
            <CallPanel c={c} call={call} inCall={inCall} />
            <CaseRecord report={c.report} done={c.phase === 'done'} />
          </div>
        </div>
      </section>

      <section className="how" id="how">
        <div className="section-head">
          <h2>How it works</h2>
          <p>Three steps share one case record. Each one adds to it, so nobody has to ask the customer twice.</p>
        </div>
        <div className="steps">
          {STEPS.map((s, i) => (
            <div key={s.title} className="step">
              <div className="step-num">{i + 1}</div>
              <h3>{s.title}</h3>
              <p>{s.body}</p>
              <div className="step-tech">{s.tech}</div>
            </div>
          ))}
        </div>
        <div className="zoom">
          <NoticeZoom />
          <DecideZoom />
        </div>
      </section>

      <footer className="foot">
        <Logo />
        <span>Explain once.</span>
      </footer>
    </div>
  )
}

const STEPS = [
  {
    title: 'Notice it first',
    body: "Every line's traffic is compared with its own usual evening. When a busy line suddenly goes silent, an agent tries the remote fixes operators already have, like a session reset or a reboot. Many faults are fixed before the customer notices.",
    tech: 'Rules on every line · agent on flagged lines only',
  },
  {
    title: 'Talk like it already knows',
    body: 'One assistant on WhatsApp and phone calls, in Saudi Arabic. It starts from what the network and the chat already said, so it confirms instead of asking again, and fills in what is missing.',
    tech: 'Speech to text · agent · natural voice',
  },
  {
    title: 'Send it to the right team',
    body: 'Jev reads the finished case and decides who owns it, how urgent it is and whether a technician must visit, across the company that sold the line and the one that runs the network. The customer gets a link to follow it.',
    tech: 'Jev decision model · ticket with the full case',
  },
]

// Step 1 up close: tonight's traffic on Abu Fahad's line against its usual evening.
const USUAL = [52, 58, 63, 70, 74, 78, 80, 82, 80, 77, 72, 66]
const TONIGHT = [50, 60, 61, 72, 71, 80, 0, 0, 0, 0, 0, 0]
const spark = (v: number[]) => v.map((y, i) => `${(i * 300) / (v.length - 1)},${90 - y}`).join(' ')

const CHECKS: { t: string; label: string; result: string; ok: boolean }[] = [
  { t: '21:02', label: 'Traffic 100% below its usual evening', result: 'flag', ok: false },
  { t: '21:02', label: 'Other homes on the same cabinet', result: 'normal', ok: true },
  { t: '21:02', label: 'Session reset', result: 'no change', ok: false },
  { t: '21:03', label: 'Fibre box reboot', result: 'no change', ok: false },
  { t: '21:03', label: 'Fibre box reports no light (LOS)', result: 'cause found', ok: false },
  { t: '21:06', label: 'WhatsApp from the customer matched to the case', result: 'call him', ok: true },
]

function NoticeZoom() {
  return (
    <div className="zoom-card">
      <div className="zoom-head"><span className="step-num sm">1</span> Up close: noticing it first</div>
      <div className="spark">
        <svg viewBox="0 0 300 96" preserveAspectRatio="none" aria-label="Traffic on the line tonight compared with a usual evening">
          <polyline className="spark-usual" points={spark(USUAL)} />
          <polyline className="spark-now" points={spark(TONIGHT)} />
          <line className="spark-mark" x1="150" x2="150" y1="0" y2="96" />
        </svg>
        <div className="spark-axis"><span>20:00</span><span>21:02 line goes silent</span><span>22:00</span></div>
        <div className="spark-key"><i className="k-usual" /> Usual evening <i className="k-now" /> Tonight</div>
      </div>
      <ol className="checks">
        {CHECKS.map((c) => (
          <li key={c.label}>
            <span className="checks-t">{c.t}</span>
            <span className="checks-l">{c.label}</span>
            <span className={`checks-r ${c.ok ? 'ok' : ''}`}>{c.result}</span>
          </li>
        ))}
      </ol>
      <p className="zoom-note">Plain rules watch every line, which is cheap. Only a flagged line wakes the agent, which tries the remote fixes and writes down what it learned. By the time the customer writes, the case already says what is wrong.</p>
    </div>
  )
}

// Step 3 up close: what Jev decides from the finished case (the demo case's numbers).
const OWNERS_EXAMPLE = [
  { label: 'Sahab Field service', p: 0.86 },
  { label: 'Sahab Network operations', p: 0.09 },
  { label: 'Waseet Customer care', p: 0.04 },
  { label: 'Sahab Billing', p: 0.01 },
]

function DecideZoom() {
  return (
    <div className="zoom-card">
      <div className="zoom-head"><span className="step-num sm">3</span> Up close: choosing the team</div>
      <div className="decide-in">
        <span>Reads</span>
        {['No light at the fibre box', 'Neighbours fine', 'Remote fixes failed', 'Visit tomorrow morning'].map((x) => <em key={x}>{x}</em>)}
      </div>
      <div className="decide-q">Who owns it?</div>
      <div className="bars">
        {OWNERS_EXAMPLE.map((o, i) => (
          <div key={o.label} className={`bar ${i === 0 ? 'top' : ''}`}>
            <span className="bar-l">{o.label}</span>
            <span className="bar-track"><span style={{ width: `${o.p * 100}%` }} /></span>
            <span className="bar-p">{Math.round(o.p * 100)}%</span>
          </div>
        ))}
      </div>
      <div className="decide-out">
        <div><span>Urgency</span><b>4 of 5</b><small>one home fully offline</small></div>
        <div><span>Technician visit</span><b>Yes</b><small>the fault is on the line, not in the house</small></div>
      </div>
      <p className="zoom-note">The aggregator sold the line, but the network company owns the fibre. Jev sends the ticket straight to the team that can fix it, with the whole case attached, instead of bouncing it between two call centres.</p>
    </div>
  )
}

function CallPanel({ c, call, inCall }: { c: CallState; call: LiveCall; inCall: boolean }) {
  const [text, setText] = useState('')
  const send = (e: FormEvent) => {
    e.preventDefault()
    call.say(text)
    setText('')
  }
  const busy = c.phase === 'thinking' || c.phase === 'transcribing'

  if (c.phase === 'done' && c.routing) return <Handoff c={c} onAgain={() => call.start()} />

  return (
    <div className="panel">
      {(c.phase === 'idle' || c.phase === 'error') && (
        <>
          <div className="panel-title">Ready when you are</div>
          <p className="panel-text">Jathr will call Abu Fahad's phone. Talk with your microphone, or type if you prefer.</p>
          <button className="btn btn-primary btn-lg btn-block" onClick={() => call.start()}>
            <PhoneIcon fill="currentColor" strokeWidth={0} /> Start the call
          </button>
          {c.phase === 'error' && <div className="panel-error">{c.error}</div>}
        </>
      )}

      {c.phase === 'preparing' && <div className="panel-title muted-title">Connecting…</div>}

      {c.phase === 'ringing' && (
        <>
          <div className="panel-title">The phone is ringing</div>
          <p className="panel-text">Tap Accept on the phone. The assistant speaks first.</p>
          <button className="btn btn-primary btn-lg btn-block" onClick={() => call.accept()}>
            <PhoneIcon fill="currentColor" strokeWidth={0} /> Answer
          </button>
        </>
      )}

      {inCall && (
        <>
          <div className="panel-row">
            <div className="panel-title">On the call</div>
            <span className={`live-state ${c.phase}`}>{status(c) || 'Connecting'}</span>
          </div>
          <p className="panel-text">Just talk, it hears when you stop. In a noisy room, hold the button (or Space) while you speak. Holding it also cuts the assistant off.</p>
          <button
            className={`hold ${c.holding ? 'on' : ''}`}
            disabled={busy}
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); call.holdStart() }}
            onPointerUp={() => call.holdEnd()}
            onPointerCancel={() => call.holdEnd()}
            onContextMenu={(e) => e.preventDefault()}
          >
            <Mic /> {c.holding ? 'Recording… let go to send' : busy ? 'Thinking…' : 'Hold to talk'}
          </button>
          <form className="type" onSubmit={send}>
            <input dir="auto" value={text} onChange={(e) => setText(e.target.value)} placeholder="Or type in Arabic…" disabled={busy} />
            <button type="submit" aria-label="Send" disabled={busy || !text.trim()}><Send /></button>
          </form>
        </>
      )}

      {c.phase === 'routing' && (
        <>
          <div className="panel-title">Call finished</div>
          <p className="panel-text"><span className="spinner" /> Jev is choosing the team that owns this case…</p>
        </>
      )}
    </div>
  )
}

function Handoff({ c, onAgain }: { c: CallState; onAgain: () => void }) {
  const r = c.routing!
  const top = r.owner[0]
  const visit = r.fieldVisit >= 0.5
  return (
    <div className="panel handoff">
      <div className="panel-row">
        <div className="handoff-label">Handed to</div>
        <span className="ticket-id">{c.ticketId}</span>
      </div>
      <div className="handoff-owner">{top.label.replace(' · ', ' ')}</div>
      <div className="handoff-facts">
        <div><span>Priority</span><b>{r.severity.score} of 5</b></div>
        <div><span>Technician visit</span><b>{visit ? 'Yes' : 'No'}</b></div>
        <div><span>Confidence</span><b>{Math.round(top.p * 100)}%</b></div>
        <div><span>Decided in</span><b>{r.latencyMs} ms</b></div>
      </div>
      <p className="handoff-note"><Check /> Abu Fahad got the update and a tracking link on WhatsApp. The team gets the case below, so nobody calls him to ask again.</p>
      <button className="btn btn-block" onClick={onAgain}><RotateCcw /> Call again</button>
    </div>
  )
}

function CaseRecord({ report, done }: { report: Report; done: boolean }) {
  const filled = REPORT_FIELDS.filter((f) => report[f.key]).length
  return (
    <div className="panel">
      <div className="panel-row">
        <div>
          <div className="panel-title">{done ? 'What the team receives' : 'Case record'}</div>
          <div className="panel-sub">{done ? 'The whole story, written once' : 'Filled from the network and WhatsApp. The call adds the rest.'}</div>
        </div>
        <span className="count">{filled}/{REPORT_FIELDS.length}</span>
      </div>
      <dl className="record">
        {REPORT_FIELDS.map((f) => (
          <div key={f.key} className={report[f.key] ? 'filled' : ''}>
            <dt>{f.label}</dt>
            <dd key={report[f.key]}>{report[f.key] ?? <span className="pending">From the call</span>}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
