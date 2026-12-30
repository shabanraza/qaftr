import { Link } from '@tanstack/react-router'
import { Building2 } from 'lucide-react'
import { Badge } from '#/components/ui/badge'
import { Button } from '#/components/ui/button'
import { Skeleton } from '#/components/ui/skeleton'
import { getSeatCopy } from '#/lib/accountant/copy'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { formatSaDate } from '#/lib/sa/format'
import { formatQty } from '#/lib/workspace/document-display'
import { STATUS_TONE } from '#/lib/workspace/status-tone'
import { WorkspacePage } from './WorkspaceList'
import { WorkspaceEmpty } from './WorkspaceState'

export type FirmClient = {
  membershipId: string
  businessId: string
  nameAr: string
  nameEn: string | null
  vatNumber: string | null
  since: Date | null
  invoiceCount: number
  lastIssued: string | Date | null
  phase2: 'none' | 'started' | 'active'
}

type Props = {
  lang: MarketingLang
  isLoading: boolean
  clients: FirmClient[]
  onLeave: (membershipId: string) => void
}

/** Accountant: every business that gave read-only access. */
export function FirmClientsList({ lang, isLoading, clients, onLeave }: Props) {
  const c = getSeatCopy(lang).firm
  const search = lang === 'en' ? { lang: 'en' as const } : {}

  if (isLoading) {
    return (
      <WorkspacePage>
        <div aria-busy="true" className="w-full max-w-4xl divide-y divide-border">
          <Skeleton className="mb-4 h-20" />
          <Skeleton className="my-4 h-20" />
        </div>
      </WorkspacePage>
    )
  }

  if (clients.length === 0) {
    return (
      <div dir={langDir(lang)} lang={lang}>
        <WorkspaceEmpty text={c.emptyTitle}>
          <p className="max-w-md text-sm text-muted-foreground">{c.emptyBody}</p>
        </WorkspaceEmpty>
      </div>
    )
  }

  return (
    <WorkspacePage>
    <ul dir={langDir(lang)} lang={lang} className="w-full max-w-4xl divide-y divide-border">
      {clients.map((client) => {
        const name = (lang === 'ar' ? client.nameAr : client.nameEn || client.nameAr) || client.nameAr
        return (
          <li key={client.membershipId} className="flex flex-col gap-3 py-4 text-sm first:pt-0 last:pb-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="min-w-0 text-base font-semibold">
                <Link
                  to="/workspace/firm/$businessId"
                  params={{ businessId: client.businessId }}
                  search={search}
                  className="flex items-center gap-2 text-primary no-underline hover:underline"
                >
                  <Building2 className="size-4 shrink-0" aria-hidden />
                  <bdi className="truncate">{name}</bdi>
                </Link>
              </h2>
              <Badge variant="outline" className={STATUS_TONE[client.phase2 === 'active' ? 'good' : client.phase2 === 'started' ? 'waiting' : 'neutral']}>
                {c.phase2[client.phase2]}
              </Badge>
            </div>
            {client.vatNumber ? (
              <p className="text-muted-foreground">
                {c.vat}: <span dir="ltr" className="tabular-nums">{client.vatNumber}</span>
              </p>
            ) : null}
            <div className="flex flex-wrap items-end justify-between gap-3">
              <dl className="flex gap-8">
                <div>
                  <dt className="text-xs text-muted-foreground">{c.invoices}</dt>
                  <dd className="font-semibold tabular-nums">{formatQty(client.invoiceCount, lang)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-muted-foreground">{c.lastIssued}</dt>
                  <dd className="font-semibold">
                    {client.lastIssued
                      ? formatSaDate(
                          typeof client.lastIssued === 'string' ? client.lastIssued.slice(0, 10) : client.lastIssued.toISOString().slice(0, 10),
                          lang,
                        )
                      : c.never}
                  </dd>
                </div>
              </dl>
              <Button type="button" size="xs" variant="ghost" onClick={() => onLeave(client.membershipId)}>
                {c.stop}
              </Button>
            </div>
          </li>
        )
      })}
    </ul>
    </WorkspacePage>
  )
}
