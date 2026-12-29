/**
 * The one set of status colours: green = done, orange = waiting, red = problem,
 * grey = not sent yet, blue = information. Dark text on a light tint, at least
 * 7:1, and always next to a word, so colour is never the only signal.
 */
export const STATUS_TONE = {
  good: 'border-green-200 bg-green-50 text-green-800',
  waiting: 'border-orange-200 bg-orange-50 text-orange-800',
  bad: 'border-red-200 bg-red-50 text-red-800',
  neutral: 'border-border bg-muted/60 text-muted-foreground',
  info: 'border-blue-200 bg-blue-50 text-blue-800',
} as const
