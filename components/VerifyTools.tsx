"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CODE_PATTERN } from "@/lib/code";

export function VerifyForm({ initial = "" }: { initial?: string }) {
  const router = useRouter();
  const [code, setCode] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        const c = code.trim().toUpperCase().replace(/\s+/g, "");
        if (!CODE_PATTERN.test(c)) {
          setError("Codes look like MOMAR-PA-2026-ABC234.");
          return;
        }
        router.push(`/verify/${c}`);
      }}
    >
      <label htmlFor="code" className="mb-1.5 block text-[14px] font-semibold">
        Agreement code
      </label>
      <input
        id="code"
        className="field font-mono uppercase"
        placeholder="MOMAR-PA-2026-XXXXXX"
        autoCapitalize="characters"
        autoComplete="off"
        spellCheck={false}
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          setError(null);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? "code-error" : undefined}
      />
      {error && (
        <p id="code-error" role="alert" className="mt-1.5 text-[13px] text-danger">
          {error}
        </p>
      )}
      <button type="submit" className="btn-primary mt-4 w-full">
        Verify
      </button>
    </form>
  );
}

/** Compare a local PDF with the recorded hash, entirely in the browser. */
export function HashCheck({ expected }: { expected: string }) {
  const [state, setState] = useState<"idle" | "match" | "mismatch" | "error">("idle");
  const [name, setName] = useState("");

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setName(file.name);
    try {
      const digest = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
      const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
      setState(hex === expected ? "match" : "mismatch");
    } catch {
      setState("error");
    }
  };

  return (
    <div>
      <label className="btn-ghost w-full cursor-pointer text-[15px]">
        <input type="file" accept="application/pdf" className="sr-only" onChange={(e) => void onFile(e.target.files?.[0])} />
        Check a PDF copy against this record
      </label>
      <p className="mt-2 text-[12.5px] text-muted">The file never leaves your device; its SHA-256 is computed in your browser.</p>
      <div aria-live="polite">
        {state === "match" && (
          <p className="mt-3 rounded-xl bg-ok/10 px-4 py-3 text-[14px] text-ok">✓ {name} is the original signed PDF.</p>
        )}
        {state === "mismatch" && (
          <p className="mt-3 rounded-xl bg-danger/10 px-4 py-3 text-[14px] text-danger">
            ✗ {name} does not match. It may have been changed, or it is a different agreement.
          </p>
        )}
        {state === "error" && <p className="mt-3 text-[14px] text-danger">Couldn&apos;t read that file.</p>}
      </div>
    </div>
  );
}

export function EmailDownload({ code }: { code: string }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  return (
    <form
      noValidate
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setMessage(null);
        try {
          const res = await fetch(`/api/download/${encodeURIComponent(code)}`, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ email }),
          });
          const data = await res.json().catch(() => ({}));
          if (res.ok && data.downloadUrl) {
            window.location.href = data.downloadUrl;
            setMessage("Your download is starting…");
          } else {
            setMessage(data.message || "Couldn't download. Please try again.");
          }
        } catch {
          setMessage("You seem to be offline. Please try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <label htmlFor="dl-email" className="mb-1.5 block text-[14px] font-semibold">
        Signed this? Download your copy
      </label>
      <p className="mb-2 text-[12.5px] text-muted">Enter the work email you gave when signing.</p>
      <div className="flex gap-2">
        <input
          id="dl-email"
          type="email"
          inputMode="email"
          autoComplete="email"
          className="field"
          placeholder="you@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <button type="submit" className="btn-primary shrink-0 px-4" disabled={busy || !email.includes("@")}>
          {busy ? "…" : "Get PDF"}
        </button>
      </div>
      {message && (
        <p role="status" className="mt-2 text-[13px] text-muted">
          {message}
        </p>
      )}
    </form>
  );
}
