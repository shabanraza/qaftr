/** Calendar date and clock time in Riyadh, as ZATCA documents carry them. */
const RIYADH_OFFSET_MS = 3 * 60 * 60 * 1000 // Asia/Riyadh is UTC+3 all year

export function riyadhDateTime(now: Date): { date: string; time: string } {
  const iso = new Date(now.getTime() + RIYADH_OFFSET_MS).toISOString()
  return { date: iso.slice(0, 10), time: iso.slice(11, 19) }
}

/** The instant (UTC, ISO) of a Riyadh date and time. */
export function riyadhInstant(date: string, time: string): string {
  return new Date(Date.parse(`${date}T${time}Z`) - RIYADH_OFFSET_MS).toISOString()
}

export function endOfRiyadhDay(now: Date): Date {
  return new Date(riyadhInstant(riyadhDateTime(now).date, '23:59:59'))
}
