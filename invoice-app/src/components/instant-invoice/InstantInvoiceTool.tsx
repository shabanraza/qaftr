import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleCheck, Download, X } from "lucide-react";
import {
  computeDraftTotals,
  createEmptyDraft,
  draftInvoiceType,
  getInstantInvoiceChecklist,
  normalizeSaudiVatNumber,
} from "@zatca/shared";
import type {
  InstantInvoiceCheckKey,
  InstantInvoiceDraft,
  InstantLineItem,
  SaudiInvoiceType,
} from "@zatca/shared";
import { authClient } from "#/lib/auth-client";
import { useTRPC } from "#/integrations/trpc/react";
import {
  FIRST_INVOICE_TYPE,
  clearDraft,
  clearPendingSave,
  consumePendingSave,
  forgetBusiness,
  loadBusiness,
  markPendingSave,
  rememberBusiness,
  restoreDraft,
  saveDraft,
  saveInvoiceTypePreference,
} from "#/lib/instant-invoice/draft-storage";
import {
  downloadInvoicePdf,
  draftToPdfInvoice,
  openWhatsAppShare,
} from "#/lib/instant-invoice/invoice-pdf";
import { formatMoney, getInstantInvoiceCopy } from "#/lib/instant-invoice/copy";
import { padInvoiceNumber, parseInvoiceNumber } from "#/lib/instant-invoice/invoice-number";
import {
  fieldAnchor,
  focusField,
  isDraftReady,
  mapValidationErrors,
  pricedDraft,
  printedDraft,
  scrollToFirstValidationError,
  validateSheet,
} from "#/lib/instant-invoice/validation";
import type { MarketingLang } from "#/lib/marketing/lang";
import { clearsFirst } from "#/lib/zatca/invoice-view";
import { langDir } from "#/lib/marketing/lang";
import { Alert, AlertDescription } from "#/components/ui/alert";
import { cn } from "#/lib/utils";
import { WhatsAppIcon } from "#/components/ui/whatsapp-icon";
import { Button } from "#/components/ui/button";
import { Spinner } from "#/components/ui/spinner";
import { AuthGateDialog } from "./AuthGateDialog";
import { useHideBranding } from "#/lib/billing/use-hide-branding";
import { track } from "#/lib/analytics/track";
import type { InvoiceToolName } from "#/lib/analytics/track";
import { InvoiceSheet } from "./InvoiceSheet";
import { MobileInvoiceActionBar } from "./MobileInvoiceActionBar";

/** Missing fields are listed in the order they appear on the sheet. */
const SHEET_ORDER: InstantInvoiceCheckKey[] = [
  "sellerName",
  "sellerVat",
  "sellerAddress",
  "clientName",
  "clientVat",
  "clientAddress",
  "lineItems",
];

type InstantInvoiceToolProps = {
  lang?: MarketingLang;
  /** On the dark green home page band. */
  onBand?: boolean;
  className?: string;
};

/** A Saudi tax invoice the visitor fills in directly, with no account. */
export function InstantInvoiceTool({ lang = "ar", onBand = false, className }: InstantInvoiceToolProps) {
  const copy = getInstantInvoiceCopy(lang);
  const navigate = useNavigate();
  const trpc = useTRPC();
  const queryClient = useQueryClient();
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const hideBranding = useHideBranding(Boolean(session?.user));

  const [draft, setDraft] = useState<InstantInvoiceDraft>(() => createEmptyDraft(FIRST_INVOICE_TYPE));
  const [hasHydrated, setHasHydrated] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [authOpen, setAuthOpen] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [issueDate, setIssueDate] = useState<Date | null>(null);
  const [nextNumber, setNextNumber] = useState(1);
  const [remembered, setRemembered] = useState(false);
  const [result, setResult] = useState<"downloaded" | "shared" | null>(null);
  const sectionRef = useRef<HTMLElement>(null);
  const actionsRef = useRef<HTMLDivElement>(null);
  const resultRef = useRef<HTMLElement>(null);

  const invoiceType = draftInvoiceType(draft);
  const isStandard = invoiceType === "standard";
  const printed = useMemo(() => printedDraft(draft), [draft]);
  const totals = useMemo(() => computeDraftTotals(printed), [printed]);
  const missing = useMemo(() => {
    const open = new Set(getInstantInvoiceChecklist(printed).filter((c) => !c.ok).map((c) => c.key));
    if (Object.keys(validateSheet(printed)).some((key) => key.startsWith("lineItems"))) open.add("lineItems");
    return SHEET_ORDER.filter((key) => open.has(key));
  }, [printed]);
  // The account may be further along than this browser.
  const accountNext = useQuery(
    trpc.instantInvoice.nextNumber.queryOptions(undefined, { enabled: Boolean(session?.user) }),
  ).data;
  // Connected to ZATCA proper: a business customer gets the invoice after ZATCA clears it.
  const zatca = useQuery(trpc.zatca.status.queryOptions(undefined, { enabled: Boolean(session?.user) }));
  const forCompany = isStandard && Boolean(session?.user);
  const clearFirst = forCompany && clearsFirst(zatca.data);
  // Also while that is being looked up; not when the lookup fails.
  const held = clearFirst || (forCompany && zatca.isLoading);
  const freeNumber = Math.max(nextNumber, accountNext ?? 1);
  const number = draft.invoiceNumber ?? padInvoiceNumber(freeNumber);
  const seqNumber = parseInvoiceNumber(number) ?? freeNumber;

  // Restore in a layout effect: its update commits synchronously, before the
  // browser can deliver input. From a passive effect after hydration the
  // restore is a low-priority update that typing keeps pre-empting (seconds on
  // a slow iPhone); React then replays the typed edits on top of it.
  // restoreDraft keeps the line ids when nothing is stored so those edits
  // still find their row.
  useLayoutEffect(() => {
    const business = loadBusiness();
    setDraft(restoreDraft);
    setRemembered(!!business);
    setNextNumber((business?.lastNumber ?? 0) + 1);
    setIssueDate(new Date());
    setHasHydrated(true);
  }, []);

  useEffect(() => {
    if (!hasHydrated) return;
    saveDraft(draft);
  }, [draft, hasHydrated]);

  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [result]);

  const saveMutation = useMutation(trpc.instantInvoice.save.mutationOptions());

  const applyValidation = useCallback(() => {
    const errors = validateSheet(printed);
    if (Object.keys(errors).length === 0) {
      setFieldErrors({});
      return true;
    }
    setFieldErrors(mapValidationErrors(lang, errors));
    scrollToFirstValidationError(errors);
    return false;
  }, [printed, lang]);

  const persistInvoice = useCallback(async () => {
    if (!applyValidation()) return false;
    setBusy(copy.auth.saving);

    try {
      const saved = await saveMutation.mutateAsync({
        sellerName: printed.sellerName.trim(),
        sellerVat: normalizeSaudiVatNumber(printed.sellerVat),
        sellerAddress: printed.sellerAddress.trim() || undefined,
        // The save contract needs a buyer name; a consumer invoice without one
        // is saved as a cash sale.
        clientName: printed.clientName.trim() || copy.cashCustomer,
        clientVat: normalizeSaudiVatNumber(printed.clientVat) || undefined,
        clientAddress: printed.clientAddress?.trim() || undefined,
        notes: printed.notes.trim() || undefined,
        lineItems: totals.lineItems.map((item, index) => ({
          description: item.description,
          qty: item.qty,
          unitPrice: item.unitPrice,
          lineTotal: item.lineTotal,
          sortOrder: index,
        })),
        subtotal: totals.subtotal,
        vatAmount: totals.vatAmount,
        total: totals.total,
        issueDate: printed.issuedAt ?? new Date().toISOString(),
        supplyDate: printed.supplyDate || undefined,
        dueDate: printed.dueDate || undefined,
        seqNumber,
      });

      clearDraft();
      void navigate({
        to: "/invoices/$id",
        params: { id: saved.id },
        search: {
          ...(lang === "en" ? { lang: "en" as const } : {}),
          saved: 1,
          // The PDF already handed over has another number: the page says so.
          ...(printed.issuedAt && saved.seqNumber !== seqNumber ? { pdf: seqNumber } : {}),
        },
      });
      return true;
    } catch (err) {
      const message =
        err instanceof Error && copy.errors[err.message as keyof typeof copy.errors]
          ? copy.errors[err.message as keyof typeof copy.errors]
          : copy.errors.INTERNAL_ERROR;
      setFieldErrors({ form: message });
      return false;
    } finally {
      setBusy(null);
    }
  }, [applyValidation, copy.auth.saving, copy.cashCustomer, copy.errors, printed, lang, navigate, saveMutation, seqNumber, totals]);

  useEffect(() => {
    // Not before the draft is restored: the empty one would use up the queued save.
    if (!hasHydrated || !session?.user) return;
    if (!consumePendingSave()) return;
    void persistInvoice();
  }, [hasHydrated, session?.user, persistInvoice]);

  function clearErrors(match: (key: string) => boolean) {
    setFieldErrors((prev) => {
      const kept = Object.entries(prev).filter(([key]) => !match(key));
      return kept.length === Object.keys(prev).length ? prev : Object.fromEntries(kept);
    });
  }

  function updateDraft(patch: Partial<InstantInvoiceDraft>) {
    setDraft((prev) => ({ ...prev, ...patch }));
    setResult(null);
    clearErrors((key) => key in patch);
  }

  function changeInvoiceType(next: SaudiInvoiceType) {
    if (next === invoiceType) return;
    updateDraft({ invoiceType: next });
    saveInvoiceTypePreference(next);
    // Requirements changed: drop errors raised under the other type's rules.
    clearErrors((key) => key !== "form");
  }

  /** On leaving a field: what was typed is wrong. Empty fields wait for Download. */
  function checkTyped(match: (key: string) => boolean) {
    const errors = Object.fromEntries(Object.entries(validateSheet(printed)).filter(([key]) => match(key)));
    if (Object.keys(errors).length) setFieldErrors((prev) => ({ ...prev, ...mapValidationErrors(lang, errors) }));
  }

  function updateLineItem(id: string, patch: Partial<InstantLineItem>) {
    const index = draft.lineItems.findIndex((item) => item.id === id);
    setDraft((prev) => ({
      ...prev,
      lineItems: prev.lineItems.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
    setResult(null);
    clearErrors((key) => key === "lineItems" || Object.keys(patch).some((k) => key === `lineItems.${index}.${k}`));
  }

  function addLineItem() {
    setDraft((prev) => ({
      ...prev,
      lineItems: [...prev.lineItems, { id: crypto.randomUUID(), description: "", qty: "1", unitPrice: "" }],
    }));
  }

  function removeLineItem(id: string) {
    setDraft((prev) => ({ ...prev, lineItems: prev.lineItems.filter((item) => item.id !== id) }));
    setResult(null);
    // Later lines move up, so their errors would point at the wrong row.
    clearErrors((key) => key.startsWith("lineItems"));
  }

  function analyticsTool(): InvoiceToolName {
    return window.location.pathname === "/" ? "home_instant" : "fatora";
  }

  /** The invoice has left the page: keep its number and the business for next time. */
  function finish(kind: "downloaded" | "shared", issuedAt: Date) {
    setResult(kind);
    setDraft((prev) => ({ ...prev, invoiceNumber: padInvoiceNumber(seqNumber), issuedAt: issuedAt.toISOString() }));
    const { sellerName, sellerVat, sellerAddress } = printed;
    setRemembered(
      rememberBusiness({
        sellerName: sellerName.trim(),
        sellerVat: normalizeSaudiVatNumber(sellerVat),
        sellerAddress: sellerAddress.trim(),
        lastNumber: seqNumber,
      }),
    );
  }

  /**
   * Pressed before the page knows who is signed in, so `held` cannot tell yet: find
   * out now. Like `held`, a lookup that fails holds nothing.
   */
  async function mustClearFirst() {
    try {
      const account = await authClient.getSession();
      if (!account.data?.user) return false;
      return clearsFirst(await queryClient.fetchQuery(trpc.zatca.status.queryOptions()));
    } catch {
      return false;
    }
  }
  const unknownAccount = isStandard && sessionPending;

  async function handleDownloadPdf() {
    if (!applyValidation()) return;
    setBusy(copy.downloadPdf);
    try {
      if (unknownAccount && (await mustClearFirst())) {
        setFieldErrors({ form: copy.clearFirst });
        return;
      }
      const exportDate = draft.issuedAt ? new Date(draft.issuedAt) : new Date();
      setIssueDate(exportDate);
      await downloadInvoicePdf({ ...draftToPdfInvoice(printed, totals, seqNumber, exportDate), hideBranding }, lang);
      finish("downloaded", exportDate);
      track("invoice_pdf_download", {
        tool: analyticsTool(),
        invoice_type: isStandard ? "full" : "simplified",
        line_count: draft.lineItems.length,
        currency: "SAR",
      });
    } catch (err) {
      const code = err instanceof Error ? err.message : "PDF_EXPORT_FAILED";
      const message = copy.errors[code as keyof typeof copy.errors] ?? copy.errors.PDF_EXPORT_FAILED;
      setFieldErrors({ form: message });
    } finally {
      setBusy(null);
    }
  }

  async function handleWhatsApp() {
    if (!applyValidation()) return;
    // No waiting otherwise: a browser only opens WhatsApp straight after the click.
    if (unknownAccount) {
      setBusy(copy.downloadPdf);
      const hold = await mustClearFirst();
      setBusy(null);
      if (hold) return setFieldErrors({ form: copy.clearFirst });
    }
    const exportDate = draft.issuedAt ? new Date(draft.issuedAt) : new Date();
    setIssueDate(exportDate);
    openWhatsAppShare({ ...draftToPdfInvoice(printed, totals, seqNumber, exportDate), hideBranding }, lang);
    finish("shared", exportDate);
    track("whatsapp_share", { tool: analyticsTool() });
  }

  async function handleSave() {
    if (!applyValidation()) return;
    track("invoice_save_click", { tool: analyticsTool(), signed_in: Boolean(session?.user) });

    if (!session?.user) {
      markPendingSave();
      setAuthOpen(true);
      return;
    }

    await persistInvoice();
  }

  function handleResultCta() {
    track("cta_click", {
      cta: `${session?.user ? "save" : "sign_up"}_after_${result === "shared" ? "share" : "download"}`,
      cta_location: "invoice_result",
    });
    void handleSave();
  }

  function startNextInvoice() {
    const { sellerName, sellerVat, sellerAddress } = draft;
    setNextNumber(seqNumber + 1);
    setDraft({ ...createEmptyDraft(invoiceType), sellerName, sellerVat, sellerAddress });
    setIssueDate(new Date());
    setFieldErrors({});
    setResult(null);
  }

  function clearBusiness() {
    forgetBusiness();
    setRemembered(false);
    setNextNumber(1);
    updateDraft({ sellerName: "", sellerVat: "", sellerAddress: "", invoiceNumber: undefined, issuedAt: undefined });
  }

  function goToMissing(key: InstantInvoiceCheckKey) {
    // For the items, the exact cell: a described line may only lack its price.
    const line = Object.keys(validateSheet(printed)).find((k) => k.startsWith("lineItems."));
    const anchor = fieldAnchor((key === "lineItems" && line) || key);
    if (anchor) focusField(anchor);
  }

  const isDownloading = busy === copy.downloadPdf;
  const isSaving = busy === copy.auth.saving;
  const quietText = onBand ? "text-white/85" : "text-muted-foreground";
  const quietLink = cn(
    "rounded-sm font-semibold underline underline-offset-3 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring",
    onBand ? "text-white" : "text-primary",
  );

  const actions = (
    <>
      {session?.user ? (
        <Button type="button" variant="outline" disabled={!!busy} onClick={() => void handleSave()}>
          {isSaving ? <Spinner data-icon="inline-start" /> : null}
          {isSaving ? copy.auth.saving : copy.save}
        </Button>
      ) : null}
      <Button type="button" variant="outline" disabled={!!busy || held} onClick={handleWhatsApp}>
        <WhatsAppIcon className="size-5" />
        {copy.whatsapp}
      </Button>
      <Button
        type="button"
        disabled={!!busy || held}
        onClick={() => void handleDownloadPdf()}
        className={cn(onBand && "bg-white! text-primary! hover:bg-secondary!")}
      >
        {isDownloading ? <Spinner data-icon="inline-start" /> : <Download data-icon="inline-start" aria-hidden />}
        {copy.downloadPdf}
      </Button>
    </>
  );

  return (
    <>
      <section
        id="invoice-tool"
        ref={sectionRef}
        dir={langDir(lang)}
        lang={lang}
        aria-label={copy.sheet.label}
        className={cn("min-w-0 scroll-mt-4", className)}
      >
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-2.5 lg:sticky lg:top-14 lg:z-10 lg:pt-2.5",
            onBand ? "bg-[var(--qaftr-green)]" : "bg-background",
          )}
        >
          <fieldset className="flex items-center">
            <legend className="sr-only">{copy.sheet.typeLabel}</legend>
            <span className={cn("inline-flex rounded-md p-0.5", onBand ? "bg-white/15" : "bg-muted")}>
              {(["standard", "simplified"] as const).map((option) => (
                <label
                  key={option}
                  className={cn(
                    "cursor-pointer rounded-[6px] px-3.5 py-1.5 text-sm font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ring",
                    onBand
                      ? "text-white hover:bg-white/10 has-checked:bg-white has-checked:text-primary"
                      : "text-foreground hover:bg-white/60 has-checked:bg-primary has-checked:text-white",
                  )}
                >
                  <input
                    type="radio"
                    name="instant-invoice-type"
                    value={option}
                    checked={invoiceType === option}
                    onChange={() => changeInvoiceType(option)}
                    className="sr-only"
                  />
                  {copy.sheet.types[option]}
                </label>
              ))}
            </span>
          </fieldset>
          <div className="hidden flex-wrap gap-2 lg:flex">{actions}</div>
        </div>

        {fieldErrors.form ? (
          <Alert variant="destructive" className="mb-2.5">
            <AlertDescription>{fieldErrors.form}</AlertDescription>
          </Alert>
        ) : null}

        <div aria-live="polite">
          {result ? (
            <section
              ref={resultRef}
              aria-labelledby="invoice-result-title"
              className="relative mb-2.5 flex scroll-mt-32 flex-wrap items-center gap-x-6 gap-y-3 rounded-md border border-primary/25 bg-accent px-4 py-3 text-foreground [--ring:var(--qaftr-green)]"
            >
              <div className="min-w-0 flex-1 basis-64 pe-8 lg:pe-0">
                <h3 id="invoice-result-title" className="flex items-center gap-2 text-[0.9375rem] font-bold">
                  <CircleCheck aria-hidden className="size-4.5 text-primary" />
                  {result === "shared" ? copy.result.sharedTitle : copy.result.title}
                </h3>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {result === "shared" ? `${copy.result.sharedBody} ` : null}
                  {session?.user ? copy.result.signedInBody : copy.result.body}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 lg:pe-8">
                <Button type="button" disabled={!!busy} onClick={handleResultCta}>
                  {session?.user ? copy.result.signedInCta : copy.result.cta}
                </Button>
                <Button type="button" variant="ghost" className="text-primary" onClick={startNextInvoice}>
                  {copy.result.newInvoice}
                </Button>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => setResult(null)}
                className="absolute end-1.5 top-1.5 text-muted-foreground"
                aria-label={copy.result.dismiss}
              >
                <X aria-hidden />
              </Button>
            </section>
          ) : null}
        </div>
        {draft.issuedAt && !result ? (
          <p className={cn("mb-2.5 text-[0.8125rem]", quietText)}>
            {copy.sheet.sent}{" "}
            <button type="button" onClick={startNextInvoice} className={quietLink}>
              {copy.result.newInvoice}
            </button>
          </p>
        ) : null}

        <div
          className={cn(
            "rounded-md",
            onBand ? "shadow-[0_1px_2px_rgba(6,38,28,0.2),0_24px_48px_-16px_rgba(3,24,17,0.55)]" : "border border-border",
          )}
        >
          <InvoiceSheet
            lang={lang}
            draft={draft}
            number={number}
            issueDate={draft.issuedAt ? new Date(draft.issuedAt) : issueDate}
            ready={isDraftReady(printed)}
            errors={fieldErrors}
            onChange={updateDraft}
            onNumberBlur={() => {
              if (draft.invoiceNumber === undefined) return;
              const typed = parseInvoiceNumber(draft.invoiceNumber);
              const invoiceNumber = typed ? padInvoiceNumber(typed) : undefined;
              if (invoiceNumber !== draft.invoiceNumber) updateDraft({ invoiceNumber });
            }}
            onVatBlur={(key) => {
              if (draft[key].trim()) checkTyped((k) => k === key);
            }}
            onLineBlur={() => {
              const errors = validateSheet(printed);
              checkTyped((k) => ["LINE_AMOUNT_INVALID", "LINE_PRICE_DECIMALS"].includes(errors[k as keyof typeof errors] ?? ""));
            }}
            onLineChange={updateLineItem}
            onAddLine={addLineItem}
            onRemoveLine={removeLineItem}
          />
        </div>

        <div className={cn("mt-2.5 flex flex-col gap-1 text-[0.8125rem]", quietText)}>
          {clearFirst ? <p>{copy.clearFirst}</p> : null}
          {missing.length ? (
            <p data-testid="fields-left" className="flex flex-wrap gap-x-2.5 gap-y-1">
              <span>{copy.sheet.left}</span>
              {missing.map((key) => (
                <button key={key} type="button" onClick={() => goToMissing(key)} className={quietLink}>
                  {copy.sheet.leftNames[key]}
                </button>
              ))}
            </p>
          ) : null}
          <p>
            {remembered ? (
              <>
                {copy.sheet.remembered}{" "}
                <button type="button" onClick={clearBusiness} className={quietLink}>
                  {copy.sheet.clear}
                </button>
              </>
            ) : session?.user ? null : (
              copy.privacyNote
            )}
          </p>
        </div>

        <div ref={actionsRef} className="mt-3 flex flex-wrap gap-2 *:flex-1 lg:hidden">
          {actions}
        </div>
      </section>

      <MobileInvoiceActionBar
        lang={lang}
        label={copy.actionsBarLabel}
        totalLabel={copy.totalShort}
        totalText={formatMoney(computeDraftTotals(pricedDraft(draft)).total, lang)}
        downloadLabel={copy.downloadPdf}
        busy={!!busy || held}
        downloading={isDownloading}
        sectionRef={sectionRef}
        actionsRef={actionsRef}
        onDownload={() => void handleDownloadPdf()}
      />

      <AuthGateDialog
        lang={lang}
        open={authOpen}
        onClose={() => {
          clearPendingSave();
          setAuthOpen(false);
        }}
        // handleSave queued the save; the signed-in effect above runs it.
        onSuccess={() => setAuthOpen(false)}
      />
    </>
  );
}
