import { ArrowLeft } from 'lucide-react'
import { Logo } from '../App'
import { CASE } from '../case'
import { loadCase, type LiveCase } from '../live/case'

const SCRIPTED: LiveCase = {
  ticket: CASE.ticket,
  ownerAr: 'فريق الصيانة الميدانية – سحاب',
  ownerEn: 'Sahab Field service',
  priority: 4,
  whenAr: 'بكرة بعد العصر',
  whenEn: 'technician tomorrow afternoon',
  callAt: '21:07',
  routedAt: '21:09',
}

const steps = (c: LiveCase, scripted: boolean) => [
  { time: scripted ? '21:02' : '', ar: 'رصدنا انقطاع الاتصال', en: 'We detected your connection drop', done: true },
  { time: scripted ? '21:03' : '', ar: 'حاولنا الإصلاح عن بعد', en: 'We tried a remote fix', done: true },
  { time: scripted ? '21:06' : '', ar: 'وصلتنا رسالتك على واتساب', en: 'Your WhatsApp message reached us', done: true },
  { time: c.callAt, ar: 'مكالمة مع المساعد الذكي', en: 'Call with the AI assistant', done: true },
  { time: c.routedAt, ar: `تحويل الطلب لـ${c.ownerAr}`, en: `Routed to ${c.ownerEn}`, done: true, current: true },
  { time: '', ar: `زيارة الفني: ${c.whenAr}`, en: c.whenEn.charAt(0).toUpperCase() + c.whenEn.slice(1), done: false },
  { time: '—', ar: 'تم الحل', en: 'Resolved', done: false },
]

export default function Tracker({ ticket }: { ticket: string }) {
  const c = ticket === CASE.ticket ? SCRIPTED : loadCase(ticket)
  return (
    <div className="tracker">
      <header className="tracker-top">
        <Logo />
        <a href="#/" className="tracker-back"><ArrowLeft /> Home</a>
      </header>
      <div className="tracker-card">
        {!c ? (
          <div className="tracker-empty">No case found for <b>{ticket}</b>.</div>
        ) : (
          <>
            <div className="tracker-id">
              <span>رقم التذكرة · Ticket</span>
              <b>{c.ticket}</b>
            </div>
            <div className="owner-box">
              <div className="owner-label" dir="rtl">مين ماسك طلبك؟ · Who has your case</div>
              <div className="owner-name">{c.ownerAr}</div>
              <div className="owner-en">{c.ownerEn}</div>
              <div className="owner-meta">
                <span>Sold by <b>{CASE.aggregator}</b></span>
                <span>Priority <b>{c.priority}/5</b></span>
              </div>
            </div>
            <ol className="track-steps">
              {steps(c, c === SCRIPTED).map((st) => (
                <li key={st.en} className={`${st.done ? 'done' : ''} ${st.current ? 'current' : ''}`}>
                  <span className="track-dot" />
                  <div className="track-text">
                    <div className="track-ar" dir="rtl">{st.ar}</div>
                    <div className="track-en">{st.en}</div>
                  </div>
                  <span className="track-time">{st.time}</span>
                </li>
              ))}
            </ol>
            <div className="tracker-foot" dir="rtl">ما تحتاج تعيد القصة. كل اللي قلته محفوظ في طلبك.</div>
            <div className="tracker-foot-en">You never need to repeat yourself. Everything you told us is on your case.</div>
          </>
        )}
      </div>
    </div>
  )
}
