"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { PARTNERSHIP_TYPES, formatAgreementDate, renderAgreement } from "@/lib/agreement";
import { APP_HOST } from "@/lib/env";
import { detailsErrors, type DetailsInput, type FieldErrors } from "@/lib/validation";
import { AgreementView } from "./AgreementView";
import { SignatureCanvas } from "./SignatureCanvas";
import { Turnstile } from "./Turnstile";

type SigMethod = "typed" | "drawn";
type Result = { code: string; previewUrl: string; downloadUrl: string; documentSha256: string };
type Errors = FieldErrors & { signature?: string; consent?: string };

const DRAFT_KEY = "momar-partner-draft-v2";
const RESULT_KEY = "momar-partner-result-v2";

const EMPTY: DetailsInput = {
  partner_name: "",
  partner_role: "",
  partner_company: "",
  partner_country: "",
  partner_email: "",
  partnership_type: "" as DetailsInput["partnership_type"],
};

const noopSubscribe = () => () => {};
function useToday(): string {
  return useSyncExternalStore(
    noopSubscribe,
    () => formatAgreementDate(new Date()),
    () => "",
  );
}

export function SignForm({ siteKey }: { siteKey: string }) {
  const [details, setDetails] = useState<DetailsInput>(EMPTY);
  const [method, setMethod] = useState<SigMethod>("typed");
  const [typed, setTyped] = useState("");
  const [typedTouched, setTypedTouched] = useState(false);
  const [drawn, setDrawn] = useState<string | null>(null);
  const [consentRead, setConsentRead] = useState(false);
  const [consentElectronic, setConsentElectronic] = useState(false);
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [honeypot, setHoneypot] = useState("");
  const [submissionId, setSubmissionId] = useState<string | null>(null);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [hydrated, setHydrated] = useState(false);
  const today = useToday();

  // Restore the draft after hydration (storage isn't available while prerendering).
  /* eslint-disable react-hooks/set-state-in-effect */
  useEffect(() => {
    try {
      const done = sessionStorage.getItem(RESULT_KEY);
      if (done) setResult(JSON.parse(done));
      const raw = localStorage.getItem(DRAFT_KEY);
      if (raw && !done) {
        const d = JSON.parse(raw) as { details?: DetailsInput; submissionId?: string; typed?: string };
        if (d.details) setDetails({ ...EMPTY, ...d.details });
        if (d.submissionId) setSubmissionId(d.submissionId);
        if (d.typed) {
          setTyped(d.typed);
          setTypedTouched(true);
        }
      }
    } catch {
      /* ignore corrupted storage */
    }
    setHydrated(true);
  }, []);
  /* eslint-enable react-hooks/set-state-in-effect */

  useEffect(() => {
    if (!hydrated || result) return;
    try {
      localStorage.setItem(DRAFT_KEY, JSON.stringify({ details, submissionId, typed: typedTouched ? typed : "" }));
    } catch {}
  }, [details, submissionId, typed, typedTouched, hydrated, result]);

  const signatureName = typedTouched ? typed : details.partner_name;

  const rendered = useMemo(
    () =>
      renderAgreement({
        partner_name: details.partner_name || "[Your name]",
        partner_role: details.partner_role || "[Your role]",
        partner_company: details.partner_company || "[Your organisation]",
        partner_country: details.partner_country || "[Country]",
        partnership_type: details.partnership_type || "[Partnership type]",
        date: today || "[Date]",
        agreement_code: "assigned when you sign",
      }),
    [details, today],
  );

  const validate = (): Errors => {
    const e: Errors = detailsErrors(details);
    if (method === "typed" ? signatureName.trim().length < 2 : !drawn) {
      e.signature = method === "typed" ? "Type your name to sign" : "Please draw your signature";
    }
    if (!consentRead || !consentElectronic) e.consent = "Please tick both boxes to sign";
    return e;
  };

  const update = (d: DetailsInput) => {
    setDetails(d);
    if (Object.keys(errors).length) setErrors((prev) => ({ ...detailsErrors(d), signature: prev.signature, consent: prev.consent }));
  };

  const submit = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) {
      const first = Object.keys(e)[0];
      const el = document.getElementById(first === "consent" ? "consent-read" : first === "signature" ? "signature-section" : first);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
      if (el instanceof HTMLInputElement || el instanceof HTMLSelectElement) el.focus({ preventScroll: true });
      return;
    }
    if (siteKey && !token) {
      setFailure("Please wait for the security check to finish, then press Sign again.");
      return;
    }
    const id = submissionId ?? crypto.randomUUID();
    if (!submissionId) setSubmissionId(id);

    setSubmitting(true);
    setFailure(null);
    try {
      const res = await fetch("/api/sign", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          submissionId: id,
          details,
          signature: method === "typed" ? { method, text: signatureName.trim() } : { method, dataUrl: drawn },
          consentRead,
          consentElectronic,
          turnstileToken: token,
          website: honeypot,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        const r = data as Result;
        setResult(r);
        try {
          sessionStorage.setItem(RESULT_KEY, JSON.stringify(r));
          localStorage.removeItem(DRAFT_KEY);
        } catch {}
        window.scrollTo({ top: 0, behavior: "smooth" });
        return;
      }
      const messages: Record<number, string> = {
        400: data.message || "Some details look wrong. Please check the form.",
        403: "The security check failed. Please try again.",
        429: "Too many attempts from your network. Please wait an hour and try again.",
      };
      setFailure(messages[res.status] || "We couldn't save your signature. Your details are kept, so please try again.");
    } catch {
      setFailure("You seem to be offline, or the connection dropped. Nothing is lost, so try again when you're back online.");
    } finally {
      setSubmitting(false);
      setResetKey((k) => k + 1); // Turnstile tokens are single-use
    }
  };

  const startOver = () => {
    try {
      sessionStorage.removeItem(RESULT_KEY);
      localStorage.removeItem(DRAFT_KEY);
    } catch {}
    setResult(null);
    setDetails(EMPTY);
    setTyped("");
    setTypedTouched(false);
    setDrawn(null);
    setConsentRead(false);
    setConsentElectronic(false);
    setSubmissionId(null);
    setErrors({});
    window.scrollTo({ top: 0 });
  };

  if (result) return <Success result={result} onStartOver={startOver} />;

  const set = (k: keyof DetailsInput) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    update({ ...details, [k]: e.target.value });

  return (
    <form
      noValidate
      className="mx-auto w-full max-w-2xl px-5"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <p className="text-[12px] font-semibold tracking-[0.14em] text-accent uppercase">Partner Collaboration · Letter of Intent</p>
      <h1 className="mt-2 text-[28px] leading-tight font-bold tracking-tight">Partner with MOMAR</h1>
      <p className="mt-2 text-[15px] leading-relaxed text-muted">
        Fill in your details, check the letter, sign and submit. It takes about a minute, and there&apos;s no account. The letter is
        non-binding, except that we both keep shared information confidential.
      </p>

      {/* 1. Details */}
      <Section n={1} title="Your details">
        <div className="grid gap-4 sm:grid-cols-2">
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
          <Field id="partner_email" label="Work email" optional hint="To download your copy again later." error={errors.partner_email}>
            <input id="partner_email" type="email" inputMode="email" className="field" autoComplete="email" placeholder="you@company.com" value={details.partner_email ?? ""} onChange={set("partner_email")} {...aria("partner_email", errors)} />
          </Field>
        </div>
        {/* Honeypot: hidden from people, tempting to bots. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label>
            Website
            <input tabIndex={-1} autoComplete="off" value={honeypot} onChange={(e) => setHoneypot(e.target.value)} />
          </label>
        </div>
      </Section>

      {/* 2. Letter */}
      <Section n={2} title="Check the letter" aside="Updates as you type">
        <div className="max-h-[460px] overflow-y-auto overscroll-contain rounded-2xl" tabIndex={0} aria-label="Letter of Intent, scrollable">
          <AgreementView
            renderedText={rendered}
            date={today}
            partner={{ name: details.partner_name, role: details.partner_role, company: details.partner_company }}
            partnerSignature={method === "typed" ? { method, text: signatureName } : drawn ? { method, dataUrl: drawn } : null}
          />
        </div>
      </Section>

      {/* 3. Sign */}
      <Section n={3} title="Sign" id="signature-section">
        <div className="flex items-center justify-between gap-3">
          <p className="text-[14px] text-muted">Your signature</p>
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

        <div className="mt-3">
          {method === "typed" ? (
            <div>
              <label htmlFor="signature" className="sr-only">
                Name to sign with
              </label>
              <input
                id="signature"
                className="field"
                placeholder="Your full name"
                value={signatureName}
                onChange={(e) => {
                  setTyped(e.target.value);
                  setTypedTouched(true);
                }}
              />
              <div className="mt-3 flex h-24 items-end overflow-hidden rounded-xl bg-[#FBFBFD] px-5 pb-3" aria-hidden="true">
                <span className="w-full truncate border-b border-dashed border-[#9AA3B5] pb-1 font-signature text-[40px] leading-none text-[#1B2F6B]">
                  {signatureName || " "}
                </span>
              </div>
            </div>
          ) : (
            <SignatureCanvas onChange={setDrawn} />
          )}
          {errors.signature && (
            <p role="alert" className="mt-1.5 text-[13px] text-danger">
              {errors.signature}
            </p>
          )}
        </div>

        <div className="mt-4 space-y-1 border-t border-line pt-3">
          <Check id="consent-read" checked={consentRead} onChange={setConsentRead}>
            I have read this Letter of Intent and agree to its terms.
          </Check>
          <Check id="consent-electronic" checked={consentElectronic} onChange={setConsentElectronic}>
            I agree to sign electronically and that my electronic signature is my intended signature.
          </Check>
          {errors.consent && (
            <p role="alert" className="text-[13px] text-danger">
              {errors.consent}
            </p>
          )}
        </div>

        {siteKey && (
          <div className="mt-4">
            <Turnstile siteKey={siteKey} onToken={setToken} resetKey={resetKey} />
          </div>
        )}
      </Section>

      {failure && (
        <div role="alert" className="mt-4 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-[14px] leading-relaxed">
          <p>{failure}</p>
          <button type="submit" className="btn-ghost mt-3 w-full" disabled={submitting}>
            Retry
          </button>
        </div>
      )}

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line/80 bg-navy/85 backdrop-blur-md">
        <div className="mx-auto w-full max-w-2xl px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button type="submit" className="btn-primary w-full" disabled={submitting} aria-busy={submitting}>
            {submitting ? (
              <>
                <Spinner /> Signing and saving…
              </>
            ) : (
              <>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                  <path d="M4 20h4L19 9l-4-4L4 16v4Z" stroke="currentColor" strokeWidth="2.2" strokeLinejoin="round" />
                </svg>
                Sign &amp; submit
              </>
            )}
          </button>
        </div>
      </div>
    </form>
  );
}

/* ------------------------------------------------------------------------------------------------ */

function Success({ result, onStartOver }: { result: Result; onStartOver: () => void }) {
  const [copied, setCopied] = useState(false);
  const verifyPath = `/verify/${result.code}`;

  return (
    <div className="mx-auto w-full max-w-3xl px-5">
      <div className="flex items-center gap-4">
        <div className="animate-pop flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-ok/15 ring-1 ring-ok/40">
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#4CC38A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>
        <div>
          <h1 className="text-[24px] leading-tight font-bold tracking-tight">Signed and submitted</h1>
          <p className="mt-0.5 text-[14px] text-muted">Thank you for partnering with MOMAR. Your signed letter is saved.</p>
        </div>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-line bg-panel p-4">
        <div>
          <p className="text-[12px] text-muted">Agreement code</p>
          <p className="font-mono text-[16px] font-semibold break-all">{result.code}</p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="min-h-11 rounded-lg border border-line px-3 text-[13px] font-semibold hover:bg-panel-2"
            onClick={() =>
              void navigator.clipboard?.writeText(result.code).then(() => {
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              })
            }
          >
            {copied ? "Copied" : "Copy code"}
          </button>
          <a href={verifyPath} className="flex min-h-11 items-center rounded-lg border border-line px-3 text-[13px] font-semibold text-link hover:bg-panel-2">
            Verify
          </a>
        </div>
      </div>

      <div className="mt-4 overflow-hidden rounded-2xl border border-line bg-white">
        <iframe src={result.previewUrl} title={`Signed PDF ${result.code}`} className="block h-[72vh] min-h-[480px] w-full" />
      </div>
      <p className="mt-2 text-center text-[12.5px] text-muted">
        Preview not showing on your phone?{" "}
        <a href={result.previewUrl} target="_blank" rel="noreferrer" className="text-link hover:underline">
          Open the PDF
        </a>
        . Anyone can check it at {APP_HOST}
        {verifyPath}
      </p>

      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-line/80 bg-navy/85 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-3xl gap-3 px-5 pt-3 pb-[max(12px,env(safe-area-inset-bottom))]">
          <button type="button" className="btn-ghost" onClick={onStartOver}>
            New
          </button>
          <a href={result.downloadUrl} className="btn-primary flex-1">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 4v11m0 0 4.5-4.5M12 15l-4.5-4.5M5 19h14" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
            Download signed PDF
          </a>
        </div>
      </div>
    </div>
  );
}

function Section({ n, title, aside, id, children }: { n: number; title: string; aside?: string; id?: string; children: React.ReactNode }) {
  return (
    <section id={id} className="relative mt-6 rounded-2xl border border-line bg-panel p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2.5 text-[16px] font-semibold">
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-accent text-[12px] font-bold text-navy">{n}</span>
          {title}
        </h2>
        {aside && <span className="text-[12px] text-muted">{aside}</span>}
      </div>
      {children}
    </section>
  );
}

function aria(id: keyof DetailsInput, errors: FieldErrors) {
  return {
    "aria-invalid": errors[id] ? (true as const) : undefined,
    "aria-describedby": errors[id] ? `${id}-error` : undefined,
    required: id !== "partner_email",
  };
}

function Field({ id, label, optional, hint, error, children }: { id: string; label: string; optional?: boolean; hint?: string; error?: string; children: React.ReactNode }) {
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

function Check({ id, checked, onChange, children }: { id: string; checked: boolean; onChange: (v: boolean) => void; children: React.ReactNode }) {
  return (
    <label htmlFor={id} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-xl py-2.5 text-[15px] leading-snug">
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-6 w-6 shrink-0 cursor-pointer rounded-md accent-[#E8834F]" />
      <span>{children}</span>
    </label>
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
