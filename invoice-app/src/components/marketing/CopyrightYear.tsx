import { toArabicIndic, todayInSaudi } from '#/lib/sa/format'

/**
 * Riyadh's year, so the server (UTC) and a browser in any time zone agree
 * around New Year. A browser with a wrong clock keeps the server's year.
 */
export function CopyrightYear({ arabic }: { arabic: boolean }) {
  const year = todayInSaudi().slice(0, 4)
  return <span suppressHydrationWarning>{arabic ? toArabicIndic(year) : year}</span>
}
