"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { PARTNERSHIP_TYPES, renderAgreement } from "@/lib/agreement";
import { APP_HOST } from "@/lib/env";
import { detailsErrors, type DetailsInput, type FieldErrors } from "@/lib/validation";
import { AgreementView } from "./AgreementView";
import { SignatureCanvas } from "./SignatureCanvas";
import { Stepper } from "./Stepper";
import { Turnstile } from "./Turnstile";

type Step = 1 | 2 | 3 | 4;
type Issued = { code: string; token: string; date: string; issuedAt: number };
type Result = { code: string; downloadUrl: string; downloadToken: string };
type SigMethod = "typed" | "drawn";

const DRAFT_KEY = "momar-partner-draft-v1";
const RESULT_KEY = "momar-partner-result-v1";
const CODE_MAX_AGE_MS = 90 * 60 * 1000; // server tokens last 2h; refresh a bit earlier

const EMPTY: DetailsInput = {
  partner_name: "",
  partner_role: "",
  partner_company: "",
  partner_country: "",
  partner_email: "",
  partnership_type: "" as DetailsInput["partnership_type"],
};

export function SignFlow({ siteKey }: { siteKey: string }) {
  const [step, setStep] = useState<Step>(1);
  const [details, setDetails] = useState<DetailsInput>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [issued, setIssued] = useState<Issued | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [hydrated, setHydrated] = useState(false);

  // ---- Restore a saved draft (offline-safe: nothing typed is lost on reload) ----
  // Runs after hydration on purpose: storage isn't available during prerendering.
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const done = sessionStorage.getItem(RESULT_KEY);
      if (done) {
        setResult(JSON.parse(done));
        setStep(4);
      } else {
        const raw = localStorage.getItem(DRAFT_KEY);
        if (raw) {
          const draft = JSON.parse(raw) as { details?: DetailsInput; issued?: Issued; step?: Step };
          if (draft.details) setDetails({ ...EMPTY, ...draft.details });
          if (draft.issued && Date.now() - draft.issued.issuedAt < CODE_MAX_AGE_MS) setIssued(draft.issued);
          if (draft.step && draft.step > 1 && draft.step < 4 && draft.details && !Object.keys(detailsErrors(draft.details)).length) {
            setStep(2); // always re-review after a reload
          }
        }
      }
    } catch {
      /* corrupted storage: start fresh */
    }
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!hydrated || step === 4) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ details, issued, step }));
    } catch {
      /* storage full or disabled */
    }
  }, [details, issued, step, hydrated]);

  const go = (s: Step) => {
    setStep(s);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const onFinished = (r: Result) => {
    setResult(r);
    try {
      sessionStorage.setItem(RESULT_KEY, JSON.stringify(r));
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    go(4);
  };

  const startOver = () => {
    try {
      sessionStorage.removeItem(RESULT_KEY);
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setDetails(EMPTY);
    setIssued(null);
    setResult(null);
    setErrors({});
    go(1);
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="pt-2 pb-5">
        <Stepper step={step} />
      </div>
      <div className="mx-auto w-full max-w-2xl flex-1 px-5">
        {step === 1 && (
          <DetailsStep
            details={details}
            errors={errors}
            onChange={(d) => {
              setDetails(d);
              if (Object.keys(errors).length) setErrors(detailsErrors(d));
            }}
            onNext={() => {
              const e = detailsErrors(details);
              setErrors(e);
              if (Object.keys(e).length) {
                const first = Object.keys(e)[0];
                document.getElementById(first)?.focus();
                return;
              }
              go(2);
            }}
          />
        )}
        {step === 2 && (
          <ReviewStep details={details} issued={issued} setIssued={setIssued} onBack={() => go(1)} onNext={() => go(3)} />
        )}
        {step === 3 && issued && (
          <SignStep
            details={details}
            issued={issued}
            siteKey={siteKey}
            onBack={() => go(2)}
            onExpired={() => {
              setIssued(null);
              go(2);
            }}
            onDone={onFinished}
          />
        )}
        {step === 4 && result && <DoneStep result={result} onStartOver={startOver} />}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------------------------------------ */

function ActionBar({ children }: { children: React.ReactNode }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line/80 bg-navy/85 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-2xl gap-3 px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">{children}</div>
    </div>
  );
}

function Panel({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <section className={`rounded-2xl border border-line bg-panel p-5 ${className}`}>{children}</section>;
}

/* ---- Step 1: Details ----------------------------------------------------------------------------- */

function DetailsStep({
  details,
  errors,
  onChange,
  onNext,
}: {
  details: DetailsInput;
  errors: FieldErrors;
  onChange: (d: DetailsInput) => void;
  onNext: () => void;
}) {
  const set = (k: keyof DetailsInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    onChange({ ...details, [k]: e.target.value });

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        onNext();
      }}
    >
      <h1 className="text-[26px] leading-tight font-bold tracking-tight">Become a MOMAR partner</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        Sign our one-page Collaboration Letter of Intent in about two minutes. No account needed. It&apos;s
        non-binding, apart from keeping each other&apos;s information confidential.
      </p>

      <Panel className="mt-6 space-y-5">
        <Field id="partner_name" label="Full name" error={errors.partner_name}>
          <input id="partner_name" className="field" autoComplete="name" value={details.partner_name} onChange={set("partner_name")} {...aria("partner_name", errors)} />
        </Field>
        <Field id="partner_role" label="Role / title" error={errors.partner_role}>
          <input id="partner_role" className="field" autoComplete="organization-title" placeholder="e.g. Head of Mission Planning" value={details.partner_role} onChange={set("partner_role")} {...aria("partner_role", errors)} />
        </Field>
        <Field id="partner_company" label="Company or organisation" error={errors.partner_company}>
          <input id="partner_company" className="field" autoComplete="organization" value={details.partner_company} onChange={set("partner_company")} {...aria("partner_company", errors)} />
        </Field>
        <Field id="partner_country" label="Country" error={errors.partner_country}>
          <input id="partner_country" className="field" autoComplete="country-name" value={details.partner_country} onChange={set("partner_country")} {...aria("partner_country", errors)} />
        </Field>
        <Field id="partnership_type" label="Partnership type" error={errors.partnership_type}>
          <select id="partnership_type" className="field" value={details.partnership_type} onChange={set("partnership_type")} {...aria("partnership_type", errors)}>
            <option value="" disabled>
              Choose one…
            </option>
            {PARTNERSHIP_TYPES.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </Field>
        <Field
          id="partner_email"
          label="Work email"
          optional
          hint="Only used to send you your copy and let you download it again later."
          error={errors.partner_email}
        >
          <input id="partner_email" type="email" inputMode="email" className="field" autoComplete="email" placeholder="you@company.com" value={details.partner_email ?? ""} onChange={set("partner_email")} {...aria("partner_email", errors)} />
        </Field>
      </Panel>

      <ActionBar>
        <button type="submit" className="btn-primary flex-1">
          Continue to review
          <Arrow />
        </button>
      </ActionBar>
    </form>
  );
}

function aria(id: keyof DetailsInput, errors: FieldErrors) {
  return {
    "aria-invalid": errors[id] ? (true as const) : undefined,
    "aria-describedby": errors[id] ? `${id}-error` : undefined,
    required: id !== "partner_email",
  };
}

function Field({
  id,
  label,
  optional,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 flex items-baseline gap-2 text-[14px] font-semibold">
        {label}
        {optional && <span className="text-[12px] font-normal text-muted">Optional</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-[12.5px] text-muted">{hint}</p>}
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1.5 text-[13px] text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

/* ---- Step 2: Review ------------------------------------------------------------------------------ */

async function requestCode(): Promise<Omit<Issued, "issuedAt">> {
  const res = await fetch("/api/agreement-code", { method: "POST" });
  if (!res.ok) throw new Error(`agreement-code ${res.status}`);
  return res.json();
}

function ReviewStep({
  details,
  issued,
  setIssued,
  onBack,
  onNext,
}: {
  details: DetailsInput;
  issued: Issued | null;
  setIssued: (i: Issued) => void;
  onBack: () => void;
  onNext: () => void;
}) {
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reachedEnd, setReachedEnd] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (issued && Date.now() - issued.issuedAt <= CODE_MAX_AGE_MS) return;
    let cancelled = false;
    requestCode().then(
      (data) => !cancelled && setIssued({ ...data, issuedAt: Date.now() }),
      () => !cancelled && setLoadError("We couldn't prepare your agreement. Check your connection and try again."),
    );
    return () => {
      cancelled = true;
    };
  }, [issued, setIssued, attempt]);

  useEffect(() => {
    const el = sentinel.current;
    if (!el || !issued) return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setReachedEnd(true);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [issued]);

  const rendered = useMemo(
    () =>
      issued
        ? renderAgreement({
            partner_name: details.partner_name,
            partner_role: details.partner_role,
            partner_company: details.partner_company,
            partner_country: details.partner_country,
            partnership_type: details.partnership_type,
            date: issued.date,
            agreement_code: issued.code,
          })
        : "",
    [details, issued],
  );

  return (
    <div>
      <h1 className="text-[26px] leading-tight font-bold tracking-tight">Review the letter</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">Your details are filled in below. Read it through to the end to continue.</p>

      {issued && (
        <dl className="mt-5 grid grid-cols-2 gap-3 text-[13px]">
          <div className="rounded-xl border border-line bg-panel px-4 py-3">
            <dt className="text-muted">Agreement code</dt>
            <dd className="mt-0.5 font-mono text-[13px] font-semibold break-all text-white">{issued.code}</dd>
          </div>
          <div className="rounded-xl border border-line bg-panel px-4 py-3">
            <dt className="text-muted">Date</dt>
            <dd className="mt-0.5 font-semibold text-white">{issued.date}</dd>
          </div>
        </dl>
      )}

      <div className="mt-5">
        {issued ? (
          <AgreementView
            renderedText={rendered}
            date={issued.date}
            partner={{ name: details.partner_name, role: details.partner_role, company: details.partner_company }}
          />
        ) : loadError ? (
          <Panel>
            <p role="alert" className="text-[15px] text-danger">
              {loadError}
            </p>
            <button
              type="button"
              className="btn-ghost mt-4 w-full"
              onClick={() => {
                setLoadError(null);
                setAttempt((a) => a + 1);
              }}
            >
              Try again
            </button>
          </Panel>
        ) : (
          <div className="paper h-[60vh] animate-pulse opacity-10" aria-busy="true" aria-label="Preparing your agreement" />
        )}
        <div ref={sentinel} className="h-1" aria-hidden="true" />
      </div>

      <ActionBar>
        <button type="button" className="btn-ghost" onClick={onBack} aria-label="Back to details">
          <Arrow back />
        </button>
        <button type="button" className="btn-primary flex-1" disabled={!issued || !reachedEnd} onClick={onNext}>
          {!issued ? "Preparing…" : reachedEnd ? (
            <>
              Continue to sign
              <Arrow />
            </>
          ) : (
            "Scroll to the end to continue"
          )}
        </button>
      </ActionBar>
    </div>
  );
}

/* ---- Step 3: Sign -------------------------------------------------------------------------------- */

function SignStep({
  details,
  issued,
  siteKey,
  onBack,
  onExpired,
  onDone,
}: {
  details: DetailsInput;
  issued: Issued;
  siteKey: string;
  onBack: () => void;
  onExpired: () => void;
  onDone: (r: Result) => void;
}) {
  const [method, setMethod] = useState<SigMethod>("typed");
  const [typed, setTyped] = useState(details.partner_name);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [consentRead, setConsentRead] = useState(false);
  const [consentElectronic, setConsentElectronic] = useState(false);
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<{ message: string; retryable: boolean } | null>(null);

  const hasSignature = method === "typed" ? typed.trim().length >= 2 : !!drawn;
  const needsToken = !!siteKey;
  const ready = hasSignature && consentRead && consentElectronic && (!needsToken || !!token) && !submitting;

  const submit = async () => {
    if (!ready) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          details,
          code: issued.code,
          codeToken: issued.token,
          signature: method === "typed" ? { method, text: typed.trim() } : { method, dataUrl: drawn },
          consentRead,
          consentElectronic,
          turnstileToken: token,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        onDone(data as Result);
        return;
      }
      if (data.error === "code_expired") {
        onExpired();
        return;
      }
      const messages: Record<number, string> = {
        400: data.message || "Some details look wrong. Please go back and check them.",
        403: "The security check failed. Please complete it again and retry.",
        409: "This agreement code was already used. Please go back to the review step.",
        429: "Too many attempts from your network. Please wait an hour and try again.",
      };
      setError({
        message: messages[res.status] || "We couldn't save your signature. Your details are kept — please try again.",
        retryable: res.status >= 500 || res.status === 403,
      });
    } catch {
      setError({
        message: "You seem to be offline, or the connection dropped. Nothing is lost — try again when you're back online.",
        retryable: true,
      });
    } finally {
      setSubmitting(false);
      setResetKey((k) => k + 1); // Turnstile tokens are single-use
    }
  };

  return (
    <div>
      <h1 className="text-[26px] leading-tight font-bold tracking-tight">Sign the letter</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        Confirm your signature, tick both boxes and you&apos;re done.
      </p>

      <Panel className="mt-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[15px] font-semibold">Your signature</h2>
          <div role="tablist" aria-label="Signature method" className="flex rounded-xl border border-line bg-navy p-1 text-[13px] font-semibold">
            {(["typed", "drawn"] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="tab"
                aria-selected={method === m}
                onClick={() => setMethod(m)}
                className={`min-h-10 rounded-lg px-3.5 transition-colors ${method === m ? "bg-panel-2 text-white" : "text-muted hover:text-white"}`}
              >
                {m === "typed" ? "Type name" : "Draw"}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-4">
          {method === "typed" ? (
            <div>
              <label htmlFor="typed-signature" className="mb-1.5 block text-[13px] text-muted">
                Name to sign with
              </label>
              <input id="typed-signature" className="field" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="name" />
              <div className="mt-3 flex h-28 items-end overflow-hidden rounded-xl bg-[#FBFBFD] px-5 pb-4" aria-hidden="true">
                <span className="w-full truncate border-b border-dashed border-[#9AA3B5] pb-1 font-signature text-[44px] leading-none text-[#1B2F6B]">
                  {typed || " "}
                </span>
              </div>
            </div>
          ) : (
            <SignatureCanvas onChange={setDrawn} />
          )}
        </div>
      </Panel>

      <Panel className="mt-4 space-y-1">
        <Check id="consent-read" checked={consentRead} onChange={setConsentRead}>
          I have read this Letter of Intent and agree to its terms.
        </Check>
        <Check id="consent-electronic" checked={consentElectronic} onChange={setConsentElectronic}>
          I agree to sign electronically and that my electronic signature is my intended signature.
        </Check>
      </Panel>

      <div className="mt-4">
        {siteKey ? (
          <Turnstile siteKey={siteKey} onToken={setToken} resetKey={resetKey} />
        ) : (
          <p className="rounded-xl border border-dashed border-line px-4 py-3 text-[12.5px] text-muted">
            Bot check is off (TURNSTILE_SITE_KEY not set). Fine for local development only.
          </p>
        )}
      </div>

      <p className="mt-3 text-[12.5px] leading-relaxed text-muted">
        Signing as <span className="text-white">{details.partner_name}</span>, {details.partner_role},{" "}
        {details.partner_company}. Agreement <span className="font-mono text-white">{issued.code}</span>.
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-[14px] leading-relaxed">
          <p>{error.message}</p>
          {error.retryable && (
            <button type="button" className="btn-ghost mt-3 w-full" onClick={() => void submit()} disabled={!ready}>
              Retry
            </button>
          )}
        </div>
      )}

      <ActionBar>
        <button type="button" className="btn-ghost" onClick={onBack} aria-label="Back to review" disabled={submitting}>
          <Arrow back />
        </button>
        <button type="button" className="btn-primary flex-1" disabled={!ready} onClick={() => void submit()} aria-busy={submitting}>
          {submitting ? (
            <>
              <Spinner /> Signing…
            </>
          ) : (
            <>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path d="M4 20h4L19 9l-4-4L4 16v4Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
              </svg>
              Sign agreement
            </>
          )}
        </button>
      </ActionBar>
    </div>
  );
}

function Check({
  id,
  checked,
  onChange,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl py-2.5 text-[15px] leading-snug">
      <input
        id={id}
        type="checkbox"
        required
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer rounded-md accent-[#E8834F]"
      />
      <span>{children}</span>
    </label>
  );
}

/* ---- Step 4: Done -------------------------------------------------------------------------------- */

function DoneStep({ result, onStartOver }: { result: Result; onStartOver: () => void }) {
  const [copied, setCopied] = useState(false);
  const verifyPath = `/verify/${result.code}`;
  const download = `/api/download/${encodeURIComponent(result.code)}?token=${encodeURIComponent(result.downloadToken)}`;

  return (
    <div className="text-center">
      <div className="animate-pop mx-auto mt-4 flex h-20 w-20 items-center justify-center rounded-full bg-ok/15 ring-1 ring-ok/40">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#4CC38A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <h1 className="mt-5 text-[26px] font-bold tracking-tight">Agreement signed</h1>
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">
        Thank you for partnering with MOMAR. Your signed letter is stored securely, and we&apos;ll be in touch.
      </p>

      <Panel className="mt-6 text-left">
        <p className="text-[13px] text-muted">Agreement code</p>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="font-mono text-[17px] font-semibold break-all">{result.code}</p>
          <button
            type="button"
            className="min-h-11 shrink-0 rounded-lg border border-line px-3 text-[13px] font-semibold hover:bg-panel-2"
            onClick={() => {
              void navigator.clipboard?.writeText(result.code).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              });
            }}
          >
            {copied ? "Copied" : "Copy"}
          </button>
        </div>
        <p className="mt-4 text-[13px] text-muted">Anyone can check it&apos;s genuine at</p>
        <a href={verifyPath} className="mt-0.5 block text-[15px] break-all text-link hover:underline">
          {APP_HOST}
          {verifyPath}
        </a>
      </Panel>

      <p className="mt-4 text-[12.5px] text-muted">
        The download link works for 30 minutes. Later, download it from the verify page using the email you entered.
      </p>

      <ActionBar>
        <button type="button" className="btn-ghost" onClick={onStartOver}>
          New
        </button>
        <a href={download} className="btn-primary flex-1">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
          Download signed PDF
        </a>
      </ActionBar>
    </div>
  );
}

/* ---- Icons ---------------------------------------------------------------------------------------- */

function Arrow({ back }: { back?: boolean }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" className={back ? "rotate-180" : ""}>
      <path d="M5 12h14m0 0-6-6m6 6-6 6" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function Spinner() {
  return (
    <svg className="animate-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.3" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}
