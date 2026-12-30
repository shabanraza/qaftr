import { Skeleton } from '#/components/ui/skeleton'
import { WorkspacePage } from '#/components/workspace/WorkspaceList'
import { WorkspaceError } from '#/components/workspace/WorkspaceState'
import type { MarketingLang } from '#/lib/marketing/lang'

function isNotFound(error: unknown): boolean {
  return (error as { data?: { code?: string } | null } | null)?.data?.code === 'NOT_FOUND'
}

/** A missing record stays missing: answer at once. Other failures retry as usual. */
export const retryUnlessNotFound = (failures: number, error: unknown) => !isNotFound(error) && failures < 3

const MISSING = {
  invoice: { ar: 'هذه الفاتورة غير موجودة.', en: "This invoice doesn't exist." },
  quote: { ar: 'عرض السعر هذا غير موجود.', en: "This quote doesn't exist." },
}

/** What a detail page shows without its document: loading, not found or failed. */
export function DocumentState({
  lang,
  kind,
  isPending,
  error,
  onRetry,
  back,
}: {
  lang: MarketingLang
  kind: keyof typeof MISSING
  isPending: boolean
  error: unknown
  onRetry: () => void
  /** The link to the list, shown when the document does not exist. */
  back: React.ReactNode
}) {
  if (isPending) {
    return (
      <WorkspacePage>
        <Skeleton className="h-12 w-full max-w-xl rounded-md" />
        <Skeleton className="h-64 w-full rounded-md" />
      </WorkspacePage>
    )
  }
  if (!error || isNotFound(error)) {
    return (
      <WorkspaceError lang={lang} text={MISSING[kind][lang]}>
        {back}
      </WorkspaceError>
    )
  }
  return <WorkspaceError lang={lang} onRetry={onRetry} />
}
