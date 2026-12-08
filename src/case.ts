// The one case the site demonstrates: Abu Fahad's fibre line went silent at 21:02.

export const CASE = {
  ticket: 'FS-30418',
  customer: 'Abu Fahad',
  line: 'FTTH-RUH-0417',
  aggregator: 'Waseet',
  provider: 'Sahab Telecom',
}

export type ReportField =
  | 'customer' | 'soldBy' | 'channels' | 'complaint' | 'symptoms' | 'tried' | 'diagnosis' | 'availability'

export type Report = Partial<Record<ReportField, string>>

export const REPORT_FIELDS: { key: ReportField; label: string }[] = [
  { key: 'customer', label: 'Customer' },
  { key: 'soldBy', label: 'Sold by' },
  { key: 'channels', label: 'Channels' },
  { key: 'complaint', label: 'Complaint' },
  { key: 'symptoms', label: 'Symptoms' },
  { key: 'tried', label: 'Already tried' },
  { key: 'diagnosis', label: 'Diagnosis' },
  { key: 'availability', label: 'Technician visit' },
]

// What Jathr knows before it calls: from the line monitor, the remote fix and the WhatsApp message.
export const KNOWN: Report = {
  customer: 'Abu Fahad · FTTH-RUH-0417 · Al Narjis · Fibre 500',
  soldBy: 'Waseet · network by Sahab Telecom',
  channels: 'WhatsApp 21:06',
  complaint: 'Internet suddenly cut out. In his words: النت فصل عندي فجأة',
  tried: 'Session reset, fibre box reboot (automatic, 21:03)',
  diagnosis: 'No light reaching the fibre box',
}

export interface ChatMessage { from: 'customer' | 'agent'; ar: string; en: string; time: string }

export const CHAT: ChatMessage[] = [
  { from: 'customer', time: '21:06', ar: 'السلام عليكم، النت فصل عندي فجأة', en: 'Hi, my internet suddenly cut out' },
  { from: 'agent', time: '21:06', ar: 'وعليكم السلام أبو فهد. لاحظنا إن الاتصال انقطع عندك الساعة ٩:٠٢ وجربنا نعيد تشغيل الجهاز عن بعد، بس ما رجع.', en: 'We saw your connection drop at 9:02 and tried a remote restart, but it did not come back.' },
  { from: 'agent', time: '21:06', ar: 'بنتصل عليك الحين دقيقتين نتأكد من كم شي، وما تحتاج تعيد القصة.', en: "We'll call you now for two minutes to check a couple of things. No need to repeat the story." },
]

// The phone's clock: the story starts at 21:07 and runs in real time from page load.
const STORY_START = (21 * 60 + 7) * 60_000
const loadedAt = Date.now()
export const storyClock = (now = Date.now()) => {
  const m = Math.floor((STORY_START + now - loadedAt) / 60_000) % (24 * 60)
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
}
