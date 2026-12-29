import { STATUS_TONE } from './status-tone'

export const quoteStatusTone: Record<string, string> = {
  draft: STATUS_TONE.neutral,
  pending: STATUS_TONE.waiting,
  accepted: STATUS_TONE.good,
  rejected: STATUS_TONE.bad,
  converted: STATUS_TONE.info,
}

export function renderQuoteStatus(status: string, lang: 'ar' | 'en') {
  if (lang === 'ar') {
    switch (status) {
      case 'draft': return 'مسودة'
      case 'pending': return 'معلق'
      case 'accepted': return 'مقبول'
      case 'rejected': return 'مرفوض'
      case 'converted': return 'متحول لفاتورة'
      default: return status
    }
  } else {
    switch (status) {
      case 'draft': return 'Draft'
      case 'pending': return 'Pending'
      case 'accepted': return 'Accepted'
      case 'rejected': return 'Rejected'
      case 'converted': return 'Converted'
      default: return status
    }
  }
}
