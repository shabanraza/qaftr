import { useState } from 'react'
import { Trash2 } from 'lucide-react'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { Button } from '#/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '#/components/ui/dialog'
import { Spinner } from '#/components/ui/spinner'

type Props = {
  lang: MarketingLang
  /** Document number, e.g. INV-002. */
  name: string
  onDelete: () => Promise<unknown>
}

/** Delete with a confirmation: a deleted invoice or quote cannot be brought back. */
export function DeleteDocumentButton({ lang, name, onDelete }: Props) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const copy =
    lang === 'ar'
      ? {
          delete: 'حذف',
          title: `حذف ${name}؟`,
          body: 'سيُحذف نهائياً ولا يمكن استرجاعه.',
          cancel: 'إلغاء',
          failed: 'تعذر الحذف. حاول مرة أخرى.',
        }
      : {
          delete: 'Delete',
          title: `Delete ${name}?`,
          body: "This deletes it for good. You can't get it back.",
          cancel: 'Cancel',
          failed: "Couldn't delete it. Try again.",
        }

  async function confirm() {
    setBusy(true)
    setFailed(false)
    try {
      await onDelete()
      setOpen(false)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        className="size-9 lg:size-7 text-muted-foreground hover:text-destructive"
        aria-label={`${copy.delete} ${name}`}
        title={copy.delete}
        onClick={() => {
          setFailed(false)
          setOpen(true)
        }}
      >
        <Trash2 className="size-4" />
      </Button>
      <Dialog open={open} onOpenChange={(next) => (busy ? undefined : setOpen(next))}>
        <DialogContent
          dir={langDir(lang)}
          lang={lang}
          showCloseButton={false}
          className="qaftr-marketing border-border bg-card font-[family-name:var(--font-qaftr-body)] text-foreground sm:max-w-sm"
        >
          <DialogHeader className="text-start sm:text-start">
            <DialogTitle>{copy.title}</DialogTitle>
            <DialogDescription>{copy.body}</DialogDescription>
          </DialogHeader>
          {failed ? (
            <p role="alert" className="text-sm text-destructive">
              {copy.failed}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" disabled={busy} onClick={() => setOpen(false)}>
              {copy.cancel}
            </Button>
            <Button type="button" variant="destructive" disabled={busy} onClick={() => void confirm()}>
              {busy ? <Spinner className="size-4" /> : null}
              {copy.delete}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
