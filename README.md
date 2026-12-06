# Partners: MOMAR partner agreements

**partners.momar.si** is where partners sign the *MOMAR Exploration Technologies – Partner Collaboration Letter of Intent* online, with no login. It is one short page: fill in your details, check the letter, sign, and submit. The partner then sees a preview of the signed PDF and can download it. Every agreement, including the PDF, is saved in Supabase. The MOMAR team sees everything in an admin dashboard at **/admin**.

See [PROMPT.md](PROMPT.md) for the product brief.

```
/                      one-page form → sign & submit → PDF preview + download
/verify, /verify/{code} public check: "Valid agreement" + PDF hash, or "Not found"
/admin                 dashboard (login): search, view, download one PDF,
                       download selected/all as ONE merged PDF, export CSV

POST /api/sign                 validate → rate limit → (Turnstile) → PDF → save in Postgres
GET  /api/pdf/{code}?token=…   view/download a PDF (signer token or admin session)
POST /api/pdf/{code} {email}   re-download later with the signer's email
GET  /api/verify/{code}        public, non-sensitive fields only
GET  /api/admin/merged?all=1 | ?codes=A,B    merged PDF (admin)
GET  /api/admin/export         CSV (admin)
```

Stack: Next.js 16 (App Router) · TypeScript · Tailwind 4 · Supabase Postgres (via the `postgres` driver) · pdf-lib · signature_pad · zod · optional Cloudflare Turnstile.

---

## 1. Supabase

1. Create a Supabase project (the current one is `rxkkxpootuxpzblmhuqi`, in the Sydney / ap-southeast-2 region).
2. Run both migrations, in **SQL Editor → Run** or with `psql -f`:
   - [`supabase/migrations/001_init.sql`](supabase/migrations/001_init.sql): the `agreements` and `rate_limit_events` tables. RLS is on with **no policies**, so the public Data API can't read anything.
   - [`supabase/migrations/002_db_storage_admin.sql`](supabase/migrations/002_db_storage_admin.sql): stores the signed PDF and signature inside the `agreements` row (`pdf_data`, `signature_png`), and adds idempotent submissions and admin login rate limiting.
3. Copy the **Transaction pooler** connection string from **Connect → Transaction pooler** (port 6543). URL-encode the password (`@` becomes `%40`). This is `DATABASE_URL`.

No Supabase API keys are needed. The server connects to Postgres directly, and the browser never talks to Supabase.

## 2. Environment variables

| Variable | Notes |
|---|---|
| `DATABASE_URL` | Supabase transaction-pooler URL. **Server only.** |
| `NEXT_PUBLIC_SUPABASE_URL` | Informational. |
| `ADMIN_EMAIL` | The email for the `/admin` login. |
| `ADMIN_PASSWORD` | The password for the `/admin` login. Change it here (in Vercel) whenever you like. |
| `APP_SECRET` | `openssl rand -base64 48`. Signs PDF links and admin sessions, and salts IP hashes. Changing it logs the admin out and expires PDF links. |
| `NEXT_PUBLIC_APP_URL` | `https://partners.momar.si`, printed in PDFs and verify links. |
| `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Optional. Set **both** to turn on the Cloudflare bot check. Without them, signing is protected by the rate limit (5 per IP per hour) and a hidden honeypot field. |

Copy `.env.example` to `.env.local` for local development.

## 3. Run locally

```bash
npm install
npm run dev            # http://localhost:3000   (admin: /admin)
npm run seed           # adds "Demo Partner, Head of Mission Planning, Example Lunar Co"
npm run preview:pdf    # writes ./preview.pdf without touching the database
npm run build          # type-check + production build
```

## 4. Deploy on Vercel

The Vercel project **partners** (team *hostline's projects*) is connected to `github.com/DurgaPrashad/Partners`. Every push to `main` deploys to production.

- The environment variables from step 2 are set under **Settings → Environment Variables**.
- `vercel.json` pins the functions to **syd1** (Sydney), next to the database, so saving is fast.
- Manual deploy: `vercel --prod`.

## 5. Point partners.momar.si to Vercel

The domain is added to the Vercel project. At the DNS provider for `momar.si`, add:

| Type | Name | Value |
|---|---|---|
| CNAME | `partner` | `cname.vercel-dns.com` |

Vercel issues HTTPS automatically once DNS resolves. If you turn on Turnstile, add `partners.momar.si` to the widget's hostnames.

---

## How it works

- **Template:** [`lib/agreement.ts`](lib/agreement.ts), `TEMPLATE_VERSION = "1.0"`. Bump the version when the wording changes. Each row stores the exact text that was signed.
- **Signatures:** MOMAR's countersignature is always **"Durga Prashad"** in the Great Vibes script font. To use a scan instead, drop a transparent PNG at `assets/founder-signature.png`. Partners type their name (the default) or draw.
- **Agreement code:** `MOMAR-PA-YYYY-XXXXXX` (no 0/O/1/I), generated on the server and unique in the database.
- **Hashes:** `document_sha256` (of the PDF file) is shown on `/verify/{code}`, which can also check a local PDF in the browser. `content_sha256` is printed in the PDF's audit trail.
- **Retries are safe:** the browser sends a random `submissionId`, so if the connection drops and the partner presses Retry, they get the same agreement, not a duplicate. Form data autosaves on the device.
- **Privacy:** raw IPs are never stored (`ip_hash = SHA-256(APP_SECRET + IP)`). The verify page never shows names, emails or IP hashes. PDFs are served only with a signed link (the signer, for 2 hours, or later via their email) or an admin session.
- **Admin:** `/admin` is guarded by `proxy.ts`, and each admin API checks the session cookie again (HMAC-signed, HttpOnly, 12 hours). Logins are limited to 10 per IP per hour.

To revoke an agreement, set `status = 'revoked'` in the Supabase Table Editor; the verify page then shows "Agreement revoked".

## Known limits

- PDF body text uses Helvetica (Latin-1). Characters outside it (Devanagari, CJK) print as `?`, so those partners should use **Draw**.
- The email is collected (for re-download) but not sent automatically yet. Add Resend in `app/api/sign/route.ts`.
