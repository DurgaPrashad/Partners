/**
 * Partner Collaboration Letter of Intent — versioned template.
 *
 * Changing the wording? Bump TEMPLATE_VERSION. Every signed agreement stores
 * the version and the fully rendered text, so old agreements stay exactly as
 * they were signed.
 *
 * Template syntax (kept deliberately tiny so the web view and the PDF render
 * the same thing):
 *   "# "  title          "## " section heading
 *   "- "  bullet          "> " small meta line
 *   anything else is a paragraph. Blank lines separate blocks.
 */

export const TEMPLATE_VERSION = "1.0";

export const DOCUMENT_TITLE =
  "MOMAR Exploration Technologies – Partner Collaboration Letter of Intent";

export const MOMAR_SIGNATORY = {
  name: "Pakala Durga Prashad Reddy",
  title: "Founder",
  company: "MOMAR Exploration Technologies",
  email: "durgaprashadreddy9966@gmail.com",
  website: "momar.si",
  /** The founder's fixed signature, rendered the same way on every agreement. */
  signature: "Durga Prashad",
} as const;

export const PARTNERSHIP_TYPES = [
  "Pilot / design partner",
  "Research collaboration",
  "Data or technology partner",
  "Advisor",
  "Other",
] as const;

export type PartnershipType = (typeof PARTNERSHIP_TYPES)[number];

export const AGREEMENT_TEMPLATE = `# ${DOCUMENT_TITLE}

> Agreement code: {{agreement_code}}  ·  Date: {{date}}  ·  Template v${TEMPLATE_VERSION}

## 1. Parties

This Letter of Intent ("Letter") is between:

- MOMAR Exploration Technologies, represented by ${MOMAR_SIGNATORY.name}, ${MOMAR_SIGNATORY.title} (${MOMAR_SIGNATORY.email}, ${MOMAR_SIGNATORY.website}) ("MOMAR"); and

- {{partner_name}}, {{partner_role}}, on behalf of {{partner_company}}, {{partner_country}} (the "Partner").

## 2. About MOMAR

MOMAR is a mission-planning and physics-simulation platform for Moon and Mars surface missions. It brings together landing-site analysis, rover route planning, physics simulation and SOZO, MOMAR's AI mission assistant.

## 3. Purpose

MOMAR and the Partner intend to explore a collaboration of this type: {{partnership_type}}. This may include pilot studies, feedback on the platform, data or technology exchange, and joint research.

## 4. Intended activities

- Product feedback sessions with the MOMAR team.

- A pilot landing-site or rover traverse study.

- Sharing non-confidential mission requirements and use cases.

- Exchanging data, tools or technical know-how where both parties agree.

- Joint publications or announcements, only with both parties' written approval.

## 5. Priority access

The Partner receives early access to new MOMAR features and priority scheduling for pilot studies.

## 6. Confidentiality

Both parties will keep any non-public information shared under this Letter confidential and use it only for this collaboration. A separate NDA may be signed if needed.

## 7. Intellectual property

Each party keeps full ownership of its own intellectual property. Nothing in this Letter transfers or licenses any intellectual property.

## 8. Fees

No fees are payable under this Letter. Any paid work will be agreed in a separate written contract.

## 9. Non-binding nature

This is a non-binding letter of intent, except Section 6 (Confidentiality), which is binding. Either party may end this Letter at any time by written notice, including by email.

## 10. Term

This Letter lasts 12 months from the date of signing, unless it is replaced earlier by a definitive agreement.

## 11. Electronic signature

Both parties agree that this Letter may be signed electronically, and that an electronic signature has the same effect as a handwritten one.

## 12. Signatures

For MOMAR: ${MOMAR_SIGNATORY.name}, ${MOMAR_SIGNATORY.title}, ${MOMAR_SIGNATORY.company}. Signed: ${MOMAR_SIGNATORY.signature}.

For the Partner: {{partner_name}}, {{partner_role}}, {{partner_company}}. Signed electronically on {{date}}.`;

export interface AgreementFields {
  partner_name: string;
  partner_role: string;
  partner_company: string;
  partner_country: string;
  partnership_type: string;
  date: string;
  agreement_code: string;
}

/** Fill the template. Values are inserted as plain text (never interpreted). */
export function renderAgreement(fields: AgreementFields): string {
  return AGREEMENT_TEMPLATE.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    const value = fields[key as keyof AgreementFields];
    return typeof value === "string" ? value.trim() : match;
  });
}

export type AgreementBlock =
  | { kind: "title"; text: string }
  | { kind: "meta"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "bullet"; text: string }
  | { kind: "paragraph"; text: string };

/** Split rendered text into blocks for the web view and the PDF. */
export function parseAgreement(rendered: string): AgreementBlock[] {
  return rendered
    .split(/\n\s*\n/)
    .map((raw) => raw.trim())
    .filter(Boolean)
    .map((block): AgreementBlock => {
      if (block.startsWith("## ")) return { kind: "heading", text: block.slice(3) };
      if (block.startsWith("# ")) return { kind: "title", text: block.slice(2) };
      if (block.startsWith("> ")) return { kind: "meta", text: block.slice(2) };
      if (block.startsWith("- ")) return { kind: "bullet", text: block.slice(2) };
      return { kind: "paragraph", text: block.replace(/\s*\n\s*/g, " ") };
    });
}

/** Agreement dates are written in UTC so the web preview and the PDF agree. */
export function formatAgreementDate(date: Date): string {
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}
