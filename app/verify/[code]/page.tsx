import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Footer, Header } from "@/components/Header";
import { EmailDownload, HashCheck, VerifyForm } from "@/components/VerifyTools";
import { getPublicAgreement } from "@/lib/agreements";
import { normalizeCode } from "@/lib/code";

export const metadata: Metadata = {
  title: "Agreement verification · MOMAR",
  description: "Verification of a MOMAR partner agreement.",
};

export default function VerifyPage({ params }: PageProps<"/verify/[code]">) {
  return (
    <>
      <Header subtitle="Verification" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-6">
        <Suspense fallback={<Loading />}>
          <Result params={params} />
        </Suspense>
      </main>
      <Footer />
    </>
  );
}

function Loading() {
  return (
    <div aria-busy="true" aria-label="Checking agreement" className="space-y-4">
      <div className="h-24 animate-pulse rounded-2xl bg-panel" />
      <div className="h-64 animate-pulse rounded-2xl bg-panel" />
    </div>
  );
}

async function Result({ params }: { params: PageProps<"/verify/[code]">["params"] }) {
  const code = normalizeCode((await params).code);
  let agreement: Awaited<ReturnType<typeof getPublicAgreement>> = null;
  let failed = false;
  try {
    agreement = await getPublicAgreement(code);
  } catch (err) {
    console.error("[verify page]", err);
    failed = true;
  }

  if (failed) {
    return (
      <section className="rounded-2xl border border-line bg-panel p-6 text-center">
        <h1 className="text-[22px] font-bold">Verification unavailable</h1>
        <p className="mt-2 text-[15px] text-muted">We couldn&apos;t reach our records just now. Please try again in a moment.</p>
      </section>
    );
  }

  if (!agreement) {
    return (
      <>
        <section className="rounded-2xl border border-danger/40 bg-danger/10 p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-danger/15">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M7 7l10 10M17 7 7 17" stroke="#FF7A7A" strokeWidth="2.4" strokeLinecap="round" />
            </svg>
          </div>
          <h1 className="mt-4 text-[22px] font-bold">Not found</h1>
          <p className="mt-2 text-[15px] leading-relaxed text-muted">
            No MOMAR agreement has the code <span className="font-mono break-all text-white">{code}</span>. Check the code
            and try again.
          </p>
        </section>
        <section className="mt-4 rounded-2xl border border-line bg-panel p-5">
          <VerifyForm initial={code} />
        </section>
      </>
    );
  }

  const valid = agreement.status === "signed";
  const signedAt = new Date(agreement.signed_at);
  const fmt = (tz: string, label: string) =>
    `${new Intl.DateTimeFormat("en-GB", { dateStyle: "long", timeStyle: "short", timeZone: tz }).format(signedAt)} ${label}`;

  return (
    <>
      <section
        className={`rounded-2xl border p-6 text-center ${valid ? "border-ok/40 bg-ok/10" : "border-danger/40 bg-danger/10"}`}
      >
        <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${valid ? "bg-ok/15" : "bg-danger/15"}`}>
          {valid ? (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M5 12.5l4.5 4.5L19 7.5" stroke="#4CC38A" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M12 7v6m0 4h.01" stroke="#FF7A7A" strokeWidth="2.6" strokeLinecap="round" />
            </svg>
          )}
        </div>
        <h1 className="mt-4 text-[22px] font-bold">{valid ? "Valid agreement" : "Agreement revoked"}</h1>
        <p className="mt-1 font-mono text-[14px] break-all text-muted">{agreement.code}</p>
      </section>

      <section className="mt-4 rounded-2xl border border-line bg-panel p-5">
        <dl className="divide-y divide-line text-[14.5px]">
          <Row label="Document">MOMAR Partner Collaboration Letter of Intent</Row>
          <Row label="Partner organisation">{agreement.partner_company}</Row>
          <Row label="Signer role">{agreement.partner_role}</Row>
          <Row label="Partnership type">{agreement.partnership_type}</Row>
          <Row label="Signed">
            {fmt("UTC", "UTC")}
            <br />
            <span className="text-muted">{fmt("Asia/Kolkata", "IST")}</span>
          </Row>
          <Row label="Template version">v{agreement.template_version}</Row>
          <Row label="Countersigned by">Pakala Durga Prashad Reddy, Founder, MOMAR Exploration Technologies</Row>
        </dl>
        <div className="mt-4 rounded-xl bg-navy p-4">
          <p className="text-[12.5px] font-semibold text-muted">Signed PDF · SHA-256</p>
          <p className="mt-1 font-mono text-[12.5px] leading-relaxed break-all text-white">{agreement.document_sha256}</p>
        </div>
      </section>

      <section className="mt-4 space-y-6 rounded-2xl border border-line bg-panel p-5">
        <HashCheck expected={agreement.document_sha256} />
        <div className="border-t border-line pt-5">
          <EmailDownload code={agreement.code} />
        </div>
      </section>

      <p className="mt-5 text-center text-[13px] text-muted">
        <Link href="/verify" className="text-link hover:underline">
          Verify another code
        </Link>
      </p>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-3 first:pt-0 last:pb-0">
      <dt className="text-muted">{label}</dt>
      <dd className="break-words">{children}</dd>
    </div>
  );
}
