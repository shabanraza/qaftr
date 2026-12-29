import { useEffect, useState } from "react";
import { authClient } from "#/lib/auth-client";
import { refreshSession } from "#/lib/session-state";
import { track } from "#/lib/analytics/track";
import { getInstantInvoiceCopy } from "#/lib/instant-invoice/copy";
import type { MarketingLang } from "#/lib/marketing/lang";
import { langDir } from "#/lib/marketing/lang";
import { Button } from "#/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "#/components/ui/field";
import { Input } from "#/components/ui/input";
import { Spinner } from "#/components/ui/spinner";

type AuthGateDialogProps = {
  lang?: MarketingLang;
  open: boolean;
  onClose: () => void;
  onSuccess: () => void;
  initialMode?: "signup" | "signin";
  context?: "invoice" | "general";
};

export function AuthGateDialog({
  lang = "ar",
  open,
  onClose,
  onSuccess,
  initialMode = "signup",
  context = "invoice",
}: AuthGateDialogProps) {
  const copy = getInstantInvoiceCopy(lang);
  const [mode, setMode] = useState<"signup" | "signin" | "forgot">(initialMode);
  const [resetSent, setResetSent] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    setMode(initialMode);
    setName("");
    setEmail("");
    setPassword("");
    setError(null);
    setLoading(false);
    setResetSent(false);
  }, [initialMode, open]);

  const langSuffix = lang === "en" ? "?lang=en" : "";

  const generalCopy =
    lang === "ar"
      ? {
          title: mode === "signup" ? "أنشئ حسابك في قافتر" : "سجّل الدخول إلى قافتر",
          body:
            mode === "signup"
              ? "احفظ فواتيرك، افتح مكتب المال، وارجع لعملائك لاحقاً من أي جهاز."
              : "ادخل إلى حسابك لمتابعة الفواتير والعملاء والتحصيل.",
          continueWithout: "إغلاق",
        }
      : {
          title: mode === "signup" ? "Create your Qaftr account" : "Sign in to Qaftr",
          body:
            mode === "signup"
              ? "Save invoices, open your money desk, and come back to clients from any device."
              : "Sign in to continue with invoices, clients, and collections.",
          continueWithout: "Close",
        };

  const dialogCopy =
    context === "general"
      ? {
          ...copy.auth,
          title: generalCopy.title,
          body: generalCopy.body,
          continueWithout: generalCopy.continueWithout,
      }
      : copy.auth;
  const headerCopy =
    mode === "forgot"
      ? { title: copy.auth.forgotTitle, body: copy.auth.forgotBody }
      : { title: dialogCopy.title, body: dialogCopy.body };
  const loadingCopy =
    mode === "forgot"
      ? copy.auth.sending
      : mode === "signup"
      ? copy.auth.saving
      : lang === "ar"
        ? "جاري الدخول…"
        : "Signing in…";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "forgot") {
        // Same message whatever the result, so the form never reveals
        // whether an address has an account.
        await authClient
          .requestPasswordReset({ email, redirectTo: `/reset-password${langSuffix}` })
          .catch(() => null);
        setResetSent(true);
        return;
      }
      if (mode === "signup") {
        const result = await authClient.signUp.email({
          email,
          password,
          name: name || email.split("@")[0] || "User",
          // Where the welcome email's verify link lands.
          callbackURL: `/workspace${langSuffix}`,
        });
        if (result.error) {
          setError(result.error.message ?? copy.errors.INTERNAL_ERROR);
          return;
        }
        track("sign_up", { method: "email", source: context });
      } else {
        const result = await authClient.signIn.email({ email, password });
        if (result.error) {
          setError(result.error.message ?? copy.errors.INTERNAL_ERROR);
          return;
        }
      }
      // Close only once the page knows the user, or the header behind the
      // dialog would still offer "Sign in".
      await refreshSession();
      onSuccess();
    } catch {
      setError(copy.errors.INTERNAL_ERROR);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <DialogContent
        dir={langDir(lang)}
        lang={lang}
        className="qaftr-marketing border-border bg-card font-[family-name:var(--font-qaftr-body)] text-foreground sm:max-w-md"
        showCloseButton
      >
        <DialogHeader className="text-start sm:text-start">
          <DialogTitle className="font-[family-name:var(--font-qaftr-display)] text-xl leading-snug text-foreground">
            {headerCopy.title}
          </DialogTitle>
          <DialogDescription className="leading-6 text-muted-foreground">
            {headerCopy.body}
          </DialogDescription>
        </DialogHeader>

        {mode === "forgot" && resetSent ? (
          <p role="status" className="leading-6 text-foreground">
            {copy.auth.forgotSent}
          </p>
        ) : (
        <form onSubmit={handleSubmit}>
          <FieldGroup className="gap-4">
            {mode === "signup" ? (
              <Field>
                <FieldLabel htmlFor="auth-name" className="text-sm font-medium text-foreground">
                  {dialogCopy.name}
                </FieldLabel>
                <Input
                  id="auth-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </Field>
            ) : null}

            <Field>
              <FieldLabel htmlFor="auth-email" className="text-sm font-medium text-foreground">
                {dialogCopy.email}
              </FieldLabel>
              <Input
                id="auth-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                dir="ltr"
              />
            </Field>

            {mode !== "forgot" ? (
            <Field>
              <FieldLabel htmlFor="auth-password" className="text-sm font-medium text-foreground">
                {dialogCopy.password}
              </FieldLabel>
              <Input
                id="auth-password"
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={mode === "signup" ? "new-password" : "current-password"}
                dir="ltr"
              />
              {mode === "signin" ? (
                <Button
                  type="button"
                  variant="link"
                  className="h-auto self-start p-0 text-sm"
                  onClick={() => {
                    setError(null);
                    setResetSent(false);
                    setMode("forgot");
                  }}
                >
                  {copy.auth.forgot}
                </Button>
              ) : null}
            </Field>
            ) : null}

            {error ? <FieldError>{error}</FieldError> : null}

            <Button type="submit" disabled={loading} className="w-full" size="lg">
              {loading ? <Spinner data-icon="inline-start" /> : null}
              {loading
                ? loadingCopy
                : mode === "forgot"
                  ? copy.auth.sendLink
                  : mode === "signup"
                    ? dialogCopy.signUp
                    : dialogCopy.signIn}
            </Button>
          </FieldGroup>
        </form>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-col">
          {mode === "forgot" ? (
            <Button
              type="button"
              variant="link"
              onClick={() => {
                setError(null);
                setMode("signin");
              }}
            >
              {copy.auth.backToSignIn}
            </Button>
          ) : (
            <Button
              type="button"
              variant="link"
              onClick={() => setMode(mode === "signup" ? "signin" : "signup")}
            >
              {mode === "signup" ? dialogCopy.haveAccount : dialogCopy.noAccount}{" "}
              {mode === "signup" ? dialogCopy.signIn : dialogCopy.signUp}
            </Button>
          )}
          <Button type="button" variant="ghost" onClick={onClose}>
            {dialogCopy.continueWithout}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
