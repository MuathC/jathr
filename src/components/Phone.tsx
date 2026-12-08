import { useEffect, useRef, useState } from 'react'
import { BadgeCheck, Camera, ChevronLeft, ChevronRight, MessageCircle, Grip, Mic, MicOff, Phone as PhoneIcon, Pin, Plus, Video, Volume2 } from 'lucide-react'
import { CHAT } from '../case'
import type { Turn } from '../live/call'

function Ticks() {
  return (
    <svg className="ticks" viewBox="0 0 18 11" aria-hidden>
      <path d="M1 6l3 3 6-7M7 9l1 1 7-8" fill="none" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

function StatusBar({ clock, dark }: { clock: string; dark?: boolean }) {
  return (
    <div className={`status-bar ${dark ? 'dark' : ''}`}>
      <span>{clock}</span>
      <span className="status-icons">
        <svg className="sig" viewBox="0 0 18 12" aria-hidden>
          <rect x="0" y="8" width="3" height="4" rx="1" /><rect x="5" y="5.5" width="3" height="6.5" rx="1" />
          <rect x="10" y="3" width="3" height="9" rx="1" /><rect x="15" y="0" width="3" height="12" rx="1" />
        </svg>
        <span className="net">5G</span>
        <svg className="batt" viewBox="0 0 27 13" aria-hidden>
          <rect x="0.5" y="0.5" width="23" height="12" rx="3.5" fill="none" stroke="currentColor" opacity="0.4" />
          <rect x="2" y="2" width="17" height="9" rx="2" /><path d="M25 4.5v4a2 2 0 0 0 0-4z" opacity="0.4" />
        </svg>
      </span>
    </div>
  )
}

export interface Notice { ownerAr: string; ownerEn: string; whenAr: string; whenEn: string; ticket: string; time: string }

export interface PhoneProps {
  clock: string
  screen: 'chat' | 'ringing' | 'call'
  callTime: string
  status: string
  hearing: boolean
  turns: Turn[]
  callLength: string | null
  notice: Notice | null
  muted: boolean
  onMute: (muted: boolean) => void
  onAccept: () => void
  onDecline: () => void
  onEnd: () => void
}

export default function Phone(p: PhoneProps) {
  const body = useRef<HTMLDivElement>(null)
  const [speaker, setSpeaker] = useState(true)
  const [banner, setBanner] = useState(false)
  const captions = p.turns.slice(-2)

  useEffect(() => {
    body.current?.scrollTo({ top: body.current.scrollHeight, behavior: 'smooth' })
  }, [p.screen, p.notice, p.callLength])

  useEffect(() => {
    if (!p.notice) return
    setBanner(true)
    const id = setTimeout(() => setBanner(false), 3200)
    return () => clearTimeout(id)
  }, [p.notice])

  return (
    <div className="phone">
      <div className="phone-notch" />
      <div className="phone-screen">
        {banner && p.notice && (
          <div className="push-banner">
            <div className="push-app"><span className="wa-dot"><MessageCircle fill="currentColor" strokeWidth={0} /></span> Waseet · now</div>
            <div className="push-title">تحديث طلبك · Case update</div>
            <div className="push-body">طلبك الآن عند {p.notice.ownerAr}</div>
          </div>
        )}

        {p.screen !== 'chat' ? (
          <div className="call-screen">
            <StatusBar clock={p.clock} dark />
            <div className="call-top">
              <div className="call-avatar"><span>و</span></div>
              <div className="call-name">Waseet Assistant</div>
              <div className="call-sub">مساعد وسيط الذكي</div>
              <div className="call-status">{p.screen === 'ringing' ? 'Incoming call…' : p.callTime}</div>
              {p.screen === 'call' && <div className="call-live">{p.status}</div>}
            </div>
            {p.screen === 'call' && (
              <div className="call-captions">
                {captions.map((l, i) => (
                  <div key={l.at} className={`caption ${l.from} ${i === captions.length - 1 ? 'latest' : ''}`}>
                    <div className="caption-who">{l.from === 'agent' ? 'Assistant' : 'You'}</div>
                    <div className="caption-ar" dir="rtl">{l.ar}</div>
                    {l.en && <div className="caption-en">{l.en}</div>}
                  </div>
                ))}
                {p.hearing && <div className="wave"><i /><i /><i /><i /><i /></div>}
              </div>
            )}
            <div className="call-actions">
              {p.screen === 'ringing' ? (
                <div className="call-ring">
                  <div className="call-act">
                    <button className="call-btn decline" aria-label="Decline" onClick={p.onDecline}>
                      <PhoneIcon className="hangup" fill="currentColor" strokeWidth={0} />
                    </button>
                    <span>Decline</span>
                  </div>
                  <div className="call-act">
                    <button className="call-btn accept pulse" aria-label="Accept" onClick={p.onAccept}>
                      <PhoneIcon fill="currentColor" strokeWidth={0} />
                    </button>
                    <span>Accept</span>
                  </div>
                </div>
              ) : (
                <>
                  <div className="call-grid">
                    <div className="call-act">
                      <button className={`call-btn soft ${speaker ? 'on' : ''}`} aria-label="Speaker" aria-pressed={speaker} onClick={() => setSpeaker(!speaker)}>
                        <Volume2 />
                      </button>
                      <span>Speaker</span>
                    </div>
                    <div className="call-act">
                      <button className="call-btn soft" aria-label="Video" tabIndex={-1}><Video /></button>
                      <span>FaceTime</span>
                    </div>
                    <div className="call-act">
                      <button className={`call-btn soft ${p.muted ? 'on' : ''}`} aria-label="Mute" aria-pressed={p.muted} onClick={() => p.onMute(!p.muted)}>
                        {p.muted ? <MicOff /> : <Mic />}
                      </button>
                      <span>{p.muted ? 'Muted' : 'Mute'}</span>
                    </div>
                  </div>
                  <div className="call-grid">
                    <div className="call-act">
                      <button className="call-btn soft" aria-label="Add call" tabIndex={-1}><Plus /></button>
                      <span>Add</span>
                    </div>
                    <div className="call-act">
                      <button className="call-btn decline" aria-label="End call" onClick={p.onEnd}>
                        <PhoneIcon className="hangup" fill="currentColor" strokeWidth={0} />
                      </button>
                      <span>End</span>
                    </div>
                    <div className="call-act">
                      <button className="call-btn soft" aria-label="Keypad" tabIndex={-1}><Grip /></button>
                      <span>Keypad</span>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ) : (
          <div className="wa">
            <StatusBar clock={p.clock} />
            <div className="wa-header">
              <ChevronLeft className="wa-back" />
              <div className="wa-avatar">و</div>
              <div className="wa-title">
                <div className="wa-name">Waseet Support <BadgeCheck className="verified" /></div>
                <div className="wa-sub">online</div>
              </div>
              <span className="wa-icons"><Video /><PhoneIcon /></span>
            </div>
            <div className="wa-body" ref={body}>
              <div className="wa-day">TODAY</div>
              {CHAT.map((m, i) => (
                <div key={i} className={`bubble ${m.from === 'customer' ? 'out' : 'in'}`}>
                  <div className="bubble-ar" dir="rtl">{m.ar}</div>
                  <div className="bubble-en">{m.en}</div>
                  <div className="bubble-meta">{m.time}{m.from === 'customer' && <Ticks />}</div>
                </div>
              ))}
              {p.callLength && <div className="wa-call-pill"><PhoneIcon /> Voice call · {p.callLength}</div>}
              {p.notice && (
                <div className="bubble in status-card">
                  <div className="status-head"><Pin /> تحديث طلبك · Case update</div>
                  <div className="status-row" dir="rtl"><b>عند:</b> {p.notice.ownerAr}</div>
                  <div className="status-row" dir="rtl"><b>رقم التذكرة:</b> {p.notice.ticket}</div>
                  <div className="status-row" dir="rtl"><b>موعد الفني:</b> {p.notice.whenAr}</div>
                  <div className="status-en">With {p.notice.ownerEn} · ticket {p.notice.ticket} · {p.notice.whenEn}</div>
                  <a className="status-link" href={`#/track/${p.notice.ticket}`} target="_blank" rel="noreferrer">
                    تابع طلبك · Track your case <ChevronRight />
                  </a>
                  <div className="bubble-meta">{p.notice.time}</div>
                </div>
              )}
            </div>
            <div className="wa-input">
              <Plus className="wa-plus" />
              <div className="wa-field">Message</div>
              <Camera className="wa-cam" />
              <div className="wa-mic"><Mic /></div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
