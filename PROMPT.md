# MOMAR Partner Agreements — product brief

> The working spec for **partners.momar.si**. Hand this file to any developer (or AI agent) who works on this repo.

## What we are building

A tiny, mobile-first website where a prospective MOMAR partner can **read and sign a one-page Partner Collaboration Letter of Intent (LOI)** in about two minutes, with **no login**.

It is **one short page**. The partner:

1. **Fills in** their name, role, company, country and partnership type (email is optional).
2. **Checks** the letter right below, which updates live with their details.
3. **Ticks two boxes and presses "Sign & submit".** Their typed name is the default signature. They can draw one instead.
4. **Sees a preview of the signed PDF**, downloads it, and gets a public verify link.

MOMAR sees every agreement in an **admin dashboard** at `/admin` (email and password login). From there the team can search, view, download one PDF, or download selected or all PDFs **merged into one file**, and export a CSV.

Everything is stored securely by MOMAR with their name, details, signature and a tamper-evident hash. The letter is already countersigned by MOMAR with the founder's fixed signature, **"Durga Prashad"** (Pakala Durga Prashad Reddy, Founder), which is the same on every agreement.

## Who it is for

| Person | Needs |
|---|---|
| **Partner** (space agency staff, lunar/Mars startup, university lab, advisor) | Sign quickly on a phone, get a proper PDF, and trust that it's official. |
| **MOMAR (founder)** | A clean list of signed partners for pitch decks and grant applications, each with proof. |
| **Third parties** (investors, accelerators, grant reviewers) | Check that a partner letter MOMAR shows them is real: `partners.momar.si/verify/{code}`. |

## About MOMAR (used in the letter)

MOMAR Exploration Technologies builds a mission-planning and physics-simulation platform for Moon and Mars surface missions: landing-site analysis, rover route planning, physics simulation, and **SOZO**, the AI mission assistant. Website: momar.si.

## Principles

- **Simple over clever.** One page, four steps, big buttons, plain English. No accounts and no dashboards.
- **Non-binding and friendly.** The letter is an intent to collaborate. Only confidentiality binds.
- **Trustworthy.** A unique agreement code, a SHA-256 hash of the PDF, an audit trail, and a public verification page.
- **Private by default.** The database and files are private. The browser never talks to Supabase directly. We never store raw IP addresses. The public verify page never shows names or emails.

## The page

| Part | What it does |
|---|---|
| 1 Your details | All fields required except email. Errors under each field. Autosaves on the device. |
| 2 Check the letter | The full letter in a scrollable "paper" view, filled in live. |
| 3 Sign | Type name (default) or draw, two consent boxes, optional Turnstile, then **Sign & submit**. |
| After submit | Success message, agreement code, **PDF preview**, Download, verify link. If saving fails, data is kept and a Retry button appears. |

## The agreement

- Template lives in `lib/agreement.ts` as `TEMPLATE_VERSION = "1.0"`. **Change the wording → bump the version.**
- Placeholders: `{{partner_name}} {{partner_role}} {{partner_company}} {{partner_country}} {{partnership_type}} {{date}} {{agreement_code}}`.
- Sections: Parties · About MOMAR · Purpose · Intended activities · Priority access · Confidentiality · IP · Fees · Non-binding · Term (12 months) · Electronic signature · Signatures.
- Code format: `MOMAR-PA-YYYY-XXXXXX` (no 0/O/1/I), generated on the server and unique in the database.

## The signed PDF

A4, MOMAR navy header with logo, the full letter, both signatures side by side (MOMAR: "Durga Prashad" in script; partner: typed or drawn), and a final **audit trail**: code, template version, signer, role, company, time in UTC and IST, signature method, content SHA-256, user agent, verify link. Every page has a footer with the code, version and "Verify at partners.momar.si/verify/{code}".

The SHA-256 of the **PDF file** is stored in the database and shown on the verify page. The verify page can also check a local PDF in the browser.

## Tech

Next.js (App Router, TypeScript, Tailwind) on Vercel (Sydney region) · Supabase Postgres, where the PDFs themselves are stored in the `agreements` table · `signature_pad` · `pdf-lib` · optional Cloudflare Turnstile · zod.

- All reads and writes go through server routes over a direct Postgres connection (`DATABASE_URL`). RLS is on, with no policies, so the public Data API exposes nothing.
- Rate limit: 5 signatures per hashed IP per hour (stored in the database, so it works on serverless).
- `ip_hash = SHA-256(APP_SECRET + IP)`.

## Brand

Background `#0A0F1C`, panels `#121A2C`, accent orange `#E8834F`, links `#6FA8F0`, white text, Inter. Signatures in Great Vibes. Designed at 390 px wide; works on desktop.

## Out of scope (for now)

Emailing the PDF automatically (add Resend later), multiple templates, multiple languages, revoking from the UI (set `status = 'revoked'` in SQL).
