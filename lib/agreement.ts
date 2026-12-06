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

export const TEMPLATE_VERSION = "1.1";

export const DOCUMENT_TITLE =
  "MOMAR Exploration Technologies – Partner Collaboration Letter of Intent";

export const MOMAR_SIGNATORY = {
  name: "Pakala Durga Prashad Reddy",
  title: "Founder",
  company: "MOMAR Exploration Technologies",
  email: "durgaprashad@momar.si",
  website: "www.momar.si",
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

This Letter of Intent (the "Letter") is made on {{date}} between:

- MOMAR Exploration Technologies ("MOMAR"), represented by ${MOMAR_SIGNATORY.name}, ${MOMAR_SIGNATORY.title} (${MOMAR_SIGNATORY.email}; ${MOMAR_SIGNATORY.website}); and

- {{partner_company}}, {{partner_country}} (the "Partner"), represented by {{partner_name}}, {{partner_role}}.

MOMAR and the Partner are each referred to as a "Party" and together as the "Parties".

## 2. Background

MOMAR develops a mission-planning and physics-simulation platform for lunar and Martian surface operations. The platform supports landing-site analysis, rover traverse planning, physics-based simulation and SOZO, MOMAR's AI mission assistant.

## 3. Purpose

The purpose of this Letter is to record the Parties' mutual intention to explore a collaboration of the following type: {{partnership_type}}. The collaboration may include pilot studies, structured feedback on the platform, the exchange of data or technology, and joint research.

## 4. Scope of collaboration

Subject to mutual agreement, the Parties anticipate the following activities:

- Structured product feedback sessions with the MOMAR team.

- A pilot landing-site assessment or rover traverse study.

- The sharing of non-confidential mission requirements and use cases.

- The exchange of data, tools or technical expertise, where both Parties agree.

- Joint publications or public announcements, subject to the prior written approval of both Parties.

## 5. Partner benefits

During the term of this Letter, the Partner will receive early access to new MOMAR features and priority scheduling for pilot studies.

## 6. Confidentiality

Each Party shall keep confidential any non-public information received from the other Party under this Letter, and shall use it solely for the purposes of this collaboration. The Parties may enter into a separate non-disclosure agreement where required.

## 7. Intellectual property

Each Party retains all rights, title and interest in its own intellectual property. Nothing in this Letter transfers, assigns or licenses any intellectual property from one Party to the other.

## 8. Costs and fees

No fees are payable under this Letter, and each Party bears its own costs. Any paid engagement will be set out in a separate written agreement.

## 9. Non-binding effect

This Letter is a statement of intent and does not create legally binding obligations, except for Section 6 (Confidentiality), which is binding on both Parties. Either Party may terminate this Letter at any time by written notice to the other Party, including by email.

## 10. Term

This Letter takes effect on the date of signing and remains in effect for twelve (12) months, unless terminated earlier or superseded by a definitive agreement between the Parties.

## 11. Electronic signature

The Parties agree that this Letter may be executed electronically, and that an electronic signature has the same validity and effect as a handwritten signature.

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
