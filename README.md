# Partners: MOMAR partner agreements

**partner.momar.si** is where partners sign the *MOMAR Exploration Technologies – Partner Collaboration Letter of Intent* online. There is no login. They fill in their details, read the letter, tick two boxes and sign. They get a signed PDF and a public verification link.

See [PROMPT.md](PROMPT.md) for the product brief.

```
/                    4-step signing flow (Details → Review → Sign → Done)
/verify              type a code
/verify/{code}       "Valid agreement" + PDF hash, or "Not found"
POST /api/agreement-code   issue a unique code for the Review step
POST /api/sign             Turnstile → zod → rate limit → PDF → hash → upload → insert
GET  /api/verify/{code}    public, non-sensitive fields only
GET  /api/download/{code}?token=…   right after signing (30 min)
POST /api/download/{code} {email}   later downloads (email must match)
```

Stack: Next.js 16 (App Router) · TypeScript · Tailwind 4 · Supabase (Postgres + private Storage) · pdf-lib · signature_pad · Cloudflare Turnstile · zod.

---

## 1. Create the Supabase project

1. Create a project at [supabase.com](https://supabase.com) (choose an EU region if most partners are in Europe).
2. **Project Settings → API Keys** has two keys you need:
   - the **Publishable** key (`sb_publishable_…`), which goes in `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - a **Secret** key (`sb_secret_…`, or the legacy `service_role` JWT), which goes in `SUPABASE_SERVICE_ROLE_KEY`. **Server only. Never commit it.**

## 2. Run the migration (creates tables and the private bucket)

Either paste [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql) into **SQL Editor → Run**, or:

```bash
psql "postgresql://postgres:<PASSWORD>@db.<PROJECT>.supabase.co:5432/postgres?sslmode=require" \
  -f supabase/migrations/001_init.sql
```

(URL-encode special characters in the password, for example `@` becomes `%40`.)

The migration creates:

- `agreements`: one row per signed letter (unique `code`, rendered text, hashes, salted IP hash, …)
- `rate_limit_events`: used for "max 5 signatures per IP per hour"
- **RLS enabled on both, with no policies.** The anon and authenticated roles can't read or write anything.
- Storage bucket **`agreements`** (private, PDF/PNG only, 10 MB). Storage RLS is on, with no policies.

## 3. Create the bucket (only if you skipped the SQL above)

The migration already creates it. To create it by hand: **Storage → New bucket → `agreements` → Public: OFF**. Add no policies.

## 4. Environment variables

```bash
cp .env.example .env.local
```

| Variable | Where it's used | Notes |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | server | `https://<project>.supabase.co` |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | not used yet | the browser never calls Supabase |
| `SUPABASE_SERVICE_ROLE_KEY` | server only | secret key, bypasses RLS |
| `TURNSTILE_SITE_KEY` | rendered into the page | Cloudflare → Turnstile → add site `partner.momar.si` |
| `TURNSTILE_SECRET_KEY` | server only | |
| `APP_SECRET` | server only | `openssl rand -base64 48`. Salts IP hashes and signs short-lived tokens. **Don't change it after launch**, or old IP hashes stop matching. |
| `NEXT_PUBLIC_APP_URL` | links and PDF | `https://partner.momar.si` |

For local development, `.env.example` already contains Cloudflare's official **test** Turnstile keys, which always pass. If you remove the Turnstile keys, the check is skipped in development and **fails closed in production**.

## 5. Run locally

```bash
npm install
npm run dev            # http://localhost:3000
npm run seed           # creates "Demo Partner, Head of Mission Planning, Example Lunar Co" and prints its /verify link
npm run preview:pdf    # writes ./preview.pdf without touching the database
npm run build          # type-check + production build
```

The demo agreement's email is `demo@example.com`. Use it on the verify page to test "Download your copy".

## 6. Deploy to Vercel

1. Push this repo to GitHub (already at `DurgaPrashad/Partners`).
2. [vercel.com/new](https://vercel.com/new) → import the repo. The framework is detected as Next.js.
3. Add every variable from step 4 under **Settings → Environment Variables**, for Production and Preview. Use the **real** Turnstile keys in Production.
4. Deploy.

## 7. Point partner.momar.si to Vercel

1. Vercel → Project → **Settings → Domains** → add `partner.momar.si`.
2. At your DNS provider for `momar.si`, add:

   | Type | Name | Value |
   |---|---|---|
   | CNAME | `partner` | `cname.vercel-dns.com` |

   (If Vercel shows a different target for your project, use that one.)
3. Wait for the green check. HTTPS is issued automatically.
4. In Cloudflare Turnstile, make sure `partner.momar.si` is in the widget's hostname list.

---

## How it works

**Agreement template.** [`lib/agreement.ts`](lib/agreement.ts) holds the letter with `TEMPLATE_VERSION = "1.0"`. When you change the wording, bump the version. Every row stores the exact `rendered_text` and `template_version` that was signed.

**Signatures.**
- MOMAR's countersignature is always **"Durga Prashad"** in the Great Vibes script font (vector in the PDF, identical on every agreement). To use a scanned signature instead, drop a transparent PNG at `assets/founder-signature.png`; the PDF builder uses it automatically.
- Partners sign with their **typed name** (default, rendered in the same script font) or **draw** with a finger or mouse. Drawn signatures are stored as PNGs in the private bucket.

**Hashes.**
- `document_sha256`: SHA-256 of the signed PDF file. Shown on `/verify/{code}`. The page can also hash a local PDF in the browser to prove it's unchanged.
- `content_sha256`: SHA-256 of code + template version + rendered text + signature + time. Printed inside the PDF's audit trail, because a PDF can't contain its own file hash.

**Privacy.** No raw IPs (`ip_hash = SHA-256(APP_SECRET + IP)`). The public verify API never returns names, emails or IP hashes. The PDF is downloadable only via a 10-minute signed URL, either right after signing (HMAC token) or later with the matching email.

**Offline-safe.** Form data autosaves to `localStorage`. If signing fails (offline or a server error), everything stays on screen with a **Retry** button. Retrying the same code is idempotent.

**Rate limits.** 5 signing attempts and 10 email-download attempts per hashed IP per hour, stored in Postgres so it works across serverless instances.

## Managing agreements

Use the Supabase **Table Editor → agreements**. To revoke one, set `status = 'revoked'`; the verify page then shows "Agreement revoked". PDFs are in **Storage → agreements → {year}/{code}/**.

## Known limits

- PDF body text uses Helvetica (Latin-1). Characters outside it (for example Devanagari or CJK) print as `?`. Partners with non-Latin names should use **Draw**.
- The email is collected but not sent yet. Add Resend or Postmark in `app/api/sign/route.ts` to email the copy.
