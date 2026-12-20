import { useState, type FormEvent, type ReactNode } from "react";
import { cx } from "../core";
import { Button } from "../react/Button";
import { LoadingState } from "../react/States";
import { TextField } from "../react/TextField";
import { useMergedProps, useStrings } from "../react/provider";

/** Every word has a shared default (`signIn.*`, `common.*`); pass only the ones a product words differently. */
export interface SignInLabels {
  passport: string;
  passportHint?: string;
  or: string;
  passwordHeading: string;
  email: string;
  password: string;
  organisation?: string;
  submit: string;
  submitting: string;
  forgot?: string;
  unavailable: string;
  show: string;
  hide: string;
  loading: string;
}

export interface SignInShellProps {
  labels?: Partial<SignInLabels>;
  /** From the server's auth config: the passport (single sign-on) button is offered. The shell never decides by itself and never shows a control the server refuses. */
  passport: { available: boolean; onStart: () => void };
  /** From the server's auth config. `onSubmit` must throw on failure; the shell then shows `error`. */
  local: { enabled: boolean; onSubmit: (v: { email: string; password: string; orgSlug?: string }) => Promise<void>; showOrg?: boolean; defaultOrg?: string; forgotHref?: string };
  /** Server error code and message. By default a known code shows the shared wording (`signIn.error.<CODE>`), otherwise the server message, otherwise the default; `errorText` replaces this. */
  error?: { code?: string | null; message?: string | null } | null;
  errorText?: (code: string | null | undefined, serverMessage: string | null | undefined) => string;
  /** Replaces the built-in e-mail form (e.g. a second step inside the same frame). */
  localSlot?: ReactNode;
  notice?: ReactNode;
  footer?: ReactNode;
  /** The config has not arrived: a calm placeholder, never a half form. */
  loading?: boolean;
  className?: string;
}

/** Unified sign-in frame: primary single-sign-on button, a separator, then e-mail and password, in the order and visibility the server decides. */
export function SignInShell(raw: SignInShellProps) {
  const t = useStrings();
  const { labels: given, passport, local, error, errorText, localSlot, notice, footer, loading, className } = useMergedProps("SignInShell", raw);
  const s: SignInLabels = {
    passport: t("signIn.passport"), passportHint: t("signIn.passportHint"), or: t("signIn.or"), passwordHeading: t("signIn.passwordHeading"), email: t("signIn.email"), password: t("signIn.password"),
    organisation: t("signIn.organisation"), submit: t("signIn.submit"), submitting: t("signIn.submitting"), forgot: t("signIn.forgot"), unavailable: t("signIn.unavailable"),
    show: t("common.showPassword"), hide: t("common.hidePassword"), loading: t("common.loading"), ...given,
  };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [org, setOrg] = useState(local.defaultOrg ?? "");
  const [reveal, setReveal] = useState(false);
  const [busy, setBusy] = useState(false);
  const showPassport = passport.available;
  const showLocal = local.enabled;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try { await local.onSubmit({ email: email.trim(), password, ...(local.showOrg && org.trim() ? { orgSlug: org.trim() } : {}) }); }
    catch { /* the page shows `error` */ }
    finally { setBusy(false); }
  };
  const mapped = (code: string | null | undefined, msg: string | null | undefined) => {
    const key = `signIn.error.${code ?? ""}`;
    return (code && t(key as never) !== key ? t(key as never) : undefined) ?? msg ?? t("signIn.error.DEFAULT");
  };
  const message = error ? (errorText ? errorText(error.code, error.message) : mapped(error.code, error.message)) : "";

  if (loading) return <LoadingState label={s.loading} className={className} />;
  return (
    <div className={cx("kui-signin", className)}>
      {notice}
      {showPassport ? (
        <div className="kui-signin__passport">
          <Button fullWidth size="lg" onClick={passport.onStart}>{s.passport}</Button>
          {s.passportHint ? <p className="kui-signin__hint">{s.passportHint}</p> : null}
        </div>
      ) : null}
      {showPassport && showLocal ? <div className="kui-signin__or" role="separator" aria-label={s.or}><span>{s.or}</span></div> : null}
      {showLocal ? (
        <section aria-label={s.passwordHeading} className="kui-signin__local">
          {showPassport ? <h2 className="kui-signin__heading">{s.passwordHeading}</h2> : null}
          {localSlot ?? (
            <form onSubmit={submit} className="kui-signin__form">
              {local.showOrg && s.organisation ? <TextField label={s.organisation} value={org} onChange={(e) => setOrg(e.target.value)} autoComplete="organization" spellCheck={false} autoCapitalize="none" direction="ltr" /> : null}
              <TextField label={s.email} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
              <TextField
                label={s.password}
                type={reveal ? "text" : "password"}
                autoComplete="current-password"
                required
                direction="ltr"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                endAdornment={<Button type="button" variant="ghost" size="sm" aria-pressed={reveal} onClick={() => setReveal((r) => !r)}>{reveal ? s.hide : s.show}</Button>}
              />
              {message ? <p role="alert" className="kui-field__error">{message}</p> : null}
              <Button type="submit" fullWidth size="lg" variant={showPassport ? "outline" : "primary"} loading={busy} loadingLabel={s.submitting}>{s.submit}</Button>
              {local.forgotHref && s.forgot ? <p className="kui-signin__forgot"><a href={local.forgotHref}>{s.forgot}</a></p> : null}
            </form>
          )}
        </section>
      ) : null}
      {!showPassport && !showLocal ? <p role="status" className="kui-signin__hint">{s.unavailable}</p> : null}
      {localSlot && message ? <p role="alert" className="kui-field__error">{message}</p> : null}
      {footer ? <div className="kui-signin__footer">{footer}</div> : null}
    </div>
  );
}
