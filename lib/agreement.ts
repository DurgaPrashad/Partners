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

export const TEMPLATE_VERSION = "1.3";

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

/** MOMAR's three collaboration focus areas. */
export const FOCUS_AREAS = [
  "Mission Planning & Geospatial Data",
  "Robotics Simulation",
  "Robotics & Autonomous Navigation R&D",
] as const;

/** Industries MOMAR partners with (the "Partnership type" dropdown). */
export const PARTNERSHIP_TYPES = [
  "Space Technology",
  "Aerospace & Aviation",
  "Defence & National Security",
  "Robotics & Autonomous Systems",
  "Geospatial & GIS Technology",
  "Simulation & Digital Twin",
  "Drones & UAV Technology",
  "Research, Academia & Institutions",
] as const;

export type PartnershipType = (typeof PARTNERSHIP_TYPES)[number];

/** Completes the letter's sentence "In particular, the Parties intend to explore …" */
export const PARTNERSHIP_SCOPE: Record<PartnershipType, string> = {
  "Space Technology":
    "lunar and Martian terrain datasets, landing-site assessment, rover mission planning, space robotics simulation and mission scenario modelling.",
  "Aerospace & Aviation":
    "physics-based simulation, digital twins, autonomous navigation research, terrain-aware robotics and engineering validation.",
  "Defence & National Security":
    "geospatial data analysis, terrain mapping, disaster-response simulation, autonomous inspection robotics, search-and-rescue mission planning and simulation-based training. This collaboration is limited to lawful, non-weapon applications and research.",
  "Robotics & Autonomous Systems":
    "GeoJSON route integration, autonomous path planning, robot movement simulation, obstacle-avoidance research and digital twin environments.",
  "Geospatial & GIS Technology":
    "geospatial data integration, DEM and terrain analysis, GeoJSON import and export, 3D terrain visualisation and spatial analytics.",
  "Simulation & Digital Twin":
    "physics-based simulation, environment modelling, scenario testing, simulation data exchange and model validation.",
  "Drones & UAV Technology":
    "3D terrain mapping, route planning, autonomous navigation, simulation environments, and survey and inspection workflows.",
  "Research, Academia & Institutions":
    "joint research, student projects, technical evaluation, simulation experiments and research publications.",
};

export const AGREEMENT_TEMPLATE = `# ${DOCUMENT_TITLE}

> Agreement code: {{agreement_code}}  ·  Date: {{date}}  ·  Template v${TEMPLATE_VERSION}

## 1. Parties

This Letter of Intent (the "Letter") is made on {{date}} between:

- MOMAR Exploration Technologies ("MOMAR"), represented by ${MOMAR_SIGNATORY.name}, ${MOMAR_SIGNATORY.title} (${MOMAR_SIGNATORY.email}; ${MOMAR_SIGNATORY.website}); and

- {{partner_company}}, {{partner_country}} (the "Partner"), represented by {{partner_name}}, {{partner_role}}.

MOMAR and the Partner are each referred to as a "Party" and together as the "Parties".

## 2. Background

MOMAR develops a mission-planning and physics-simulation platform for lunar and Martian surface operations, supporting landing-site analysis, rover traverse planning, physics-based simulation and SOZO, MOMAR's AI mission assistant. MOMAR's partnership programme covers three focus areas: (a) ${FOCUS_AREAS[0]}; (b) ${FOCUS_AREAS[1]}; and (c) ${FOCUS_AREAS[2]}.

## 3. Purpose

The purpose of this Letter is to record the Parties' mutual intention to collaborate in the following sector: {{partnership_type}}. In particular, the Parties intend to explore {{partnership_scope}}

## 4. Scope of collaboration

Subject to mutual agreement, collaboration activities may include:

- Technical workshops and structured feedback sessions with the MOMAR team.

- Defined pilot studies, such as a landing-site assessment, rover traverse study or simulation campaign.

- The exchange of non-confidential requirements, datasets, models or tools.

- Joint research, publications or public announcements, subject to the prior written approval of both Parties.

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
  const all: Record<string, string> = {
    ...fields,
    partnership_scope:
      PARTNERSHIP_SCOPE[fields.partnership_type as PartnershipType] ?? "[the scope of the selected partnership].",
  };
  return AGREEMENT_TEMPLATE.replace(/\{\{(\w+)\}\}/g, (match, key: string) => {
    const value = all[key];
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
