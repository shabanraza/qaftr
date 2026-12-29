import { useState } from 'react'
import { buyerStandardReadiness } from '@zatca/shared'
import type { PartyIssue } from '@zatca/shared'
import { Button } from '#/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogTitle } from '#/components/ui/dialog'
import { Spinner } from '#/components/ui/spinner'
import { langDir } from '#/lib/marketing/lang'
import type { MarketingLang } from '#/lib/marketing/lang'
import { checkClientForm, clientToForm, emptyClientForm } from '#/lib/workspace/client-form'
import type { ClientForm, ClientFormError } from '#/lib/workspace/client-form'
import type { EditorClient } from '#/lib/workspace/invoice-editor'
import { parseProfileError } from '#/lib/zatca/party-input'
import { ClientFormFields, CLIENT_FORM_COPY } from './ClientFormFields'

type Props = {
  lang: MarketingLang
  /** Complete this customer's details; without it, add a new customer. */
  client: EditorClient | null
  /** Mark what a B2B invoice still needs as soon as it opens. */
  markMissing?: boolean
  onSave: (form: ClientForm, id?: string) => Promise<void>
  onClose: () => void
}

/** Add or complete a customer without leaving the invoice. Mount it to open it. */
export function CustomerDialog({ lang, client, markMissing = true, onSave, onClose }: Props) {
  const copy = CLIENT_FORM_COPY[lang]
  const [form, setForm] = useState<ClientForm>(() => (client ? clientToForm(client) : emptyClientForm()))
  const [issues, setIssues] = useState<PartyIssue[]>(() => (client && markMissing ? buyerStandardReadiness(client).issues : []))
  const [error, setError] = useState<ClientFormError | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const checked = checkClientForm(form)
    setIssues(checked.issues)
    setError(checked.error)
    if (checked.error) return
    setBusy(true)
    try {
      await onSave(form, client?.id)
      onClose()
    } catch (err) {
      const serverIssues = parseProfileError(err instanceof Error ? err.message : undefined)
      setIssues(serverIssues)
      setError(serverIssues.length ? 'checkFields' : 'saveFailed')
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(next) => (next || busy ? undefined : onClose())}>
      <DialogContent
        dir={langDir(lang)}
        lang={lang}
        showCloseButton={false}
        aria-describedby={undefined}
        // A stray click outside must not throw away what was typed.
        onInteractOutside={(e) => e.preventDefault()}
        className="qaftr-marketing flex max-h-[calc(100dvh-2rem)] flex-col gap-0 border-border bg-card p-0 font-[family-name:var(--font-qaftr-body)] text-foreground sm:max-w-2xl"
      >
        {/* Named for screen readers; the fields and the button say the rest. */}
        <DialogTitle className="sr-only">{client ? copy.editTitle : copy.createTitle}</DialogTitle>
        <form noValidate onSubmit={(e) => void submit(e)} className="flex min-h-0 flex-col">
          <div className="flex min-h-0 flex-col gap-5 overflow-y-auto px-5 py-4">
            <ClientFormFields
              lang={lang}
              form={form}
              setForm={setForm}
              issues={issues}
              setIssues={setIssues}
              detailsOpen={Boolean(client)}
            />
          </div>
          <div className="flex flex-col gap-2 border-t border-border px-5 py-3">
            {error ? (
              <p role="alert" className="text-sm text-destructive">
                {copy.errors[error]}
              </p>
            ) : null}
            <DialogFooter>
              <Button type="button" variant="outline" disabled={busy} onClick={onClose}>
                {copy.cancel}
              </Button>
              <Button type="submit" className="qaftr-btn-primary" disabled={busy}>
                {busy ? <Spinner className="size-4" /> : null}
                {client ? copy.saveChanges : copy.create}
              </Button>
            </DialogFooter>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}
