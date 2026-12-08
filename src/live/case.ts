// A finished live call is kept in this browser so the tracker link in the WhatsApp update opens it.
export interface LiveCase {
  ticket: string
  ownerAr: string
  ownerEn: string
  priority: number
  whenAr: string
  whenEn: string
  callAt: string
  routedAt: string
}

const key = (ticket: string) => `jathr:case:${ticket}`

export const saveCase = (c: LiveCase) => localStorage.setItem(key(c.ticket), JSON.stringify(c))

export function loadCase(ticket: string): LiveCase | null {
  try {
    return JSON.parse(localStorage.getItem(key(ticket)) ?? 'null')
  } catch {
    return null
  }
}
