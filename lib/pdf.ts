import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb, type RGB } from "pdf-lib";
import { MOMAR_SIGNATORY, TEMPLATE_VERSION, parseAgreement } from "./agreement";
import { APP_HOST, verifyLabel } from "./env";

const ASSETS = path.join(process.cwd(), "assets");

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN_X = 56;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const TOP_FIRST = 130; // below the navy header band on page 1
const TOP_OTHER = 64;
const BOTTOM = 64; // space reserved for the footer

const hex = (h: string): RGB =>
  rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

const C = {
  navy: hex("#0A0F1C"),
  panel: hex("#121A2C"),
  orange: hex("#E8834F"),
  ink: hex("#141B2B"),
  body: hex("#2B3445"),
  muted: hex("#6B7385"),
  rule: hex("#D9DEE7"),
  soft: hex("#F4F6FA"),
  link: hex("#2F6FC0"),
  sigInk: hex("#1B2F6B"),
  white: rgb(1, 1, 1),
};

export interface PdfSignature {
  method: "typed" | "drawn";
  /** Typed signature text (method "typed"). */
  text?: string;
  /** PNG bytes (method "drawn"). */
  png?: Uint8Array;
}

export interface PdfInput {
  code: string;
  renderedText: string;
  partner: { name: string; role: string; company: string; country: string };
  signature: PdfSignature;
  signedAt: Date;
  signedDate: string;
  userAgent: string;
  contentSha256: string;
}

/** Helvetica only covers WinAnsi; replace anything else so pdf-lib never throws. */
const WIN_ANSI_EXTRA = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
export function toWinAnsi(input: string): string {
  let out = "";
  for (const ch of input.normalize("NFC")) {
    const cp = ch.codePointAt(0)!;
    if (ch === "\t") out += " ";
    else if ((cp >= 0x20 && cp <= 0x7e) || (cp >= 0xa0 && cp <= 0xff) || WIN_ANSI_EXTRA.has(ch)) out += ch;
    else if (cp === 0x2212) out += "-";
    else if (cp >= 0x20) out += "?";
  }
  return out;
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of text.split("\n")) {
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const candidate = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      // Hard-break words wider than the line (long hashes, emails, user agents).
      let rest = word;
      while (font.widthOfTextAtSize(rest, size) > maxWidth) {
        let i = rest.length - 1;
        while (i > 1 && font.widthOfTextAtSize(rest.slice(0, i), size) > maxWidth) i--;
        lines.push(rest.slice(0, i));
        rest = rest.slice(i);
      }
      line = rest;
    }
    lines.push(line);
  }
  return lines;
}

async function optionalFile(file: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(path.join(ASSETS, file)));
  } catch {
    return null;
  }
}

export function formatUtc(d: Date): string {
  return `${d.toISOString().replace("T", " ").slice(0, 19)} UTC`;
}

export function formatIst(d: Date): string {
  // sv-SE gives an ISO-like "YYYY-MM-DD HH:MM:SS".
  const s = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  }).format(d);
  return `${s} IST`;
}

export async function buildAgreementPdf(input: PdfInput): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const script = await doc.embedFont(await readFile(path.join(ASSETS, "fonts", "GreatVibes-Regular.ttf")), {
    subset: true,
  });

  const logoBytes = await optionalFile("momar-logo.png");
  const logo: PDFImage | null = logoBytes ? await doc.embedPng(logoBytes) : null;
  const founderPng = await optionalFile("founder-signature.png");
  const founderImage = founderPng ? await doc.embedPng(founderPng) : null;

  doc.setTitle(`${input.code} – MOMAR Partner Collaboration Letter of Intent`);
  doc.setAuthor(MOMAR_SIGNATORY.company);
  doc.setSubject("Partner Collaboration Letter of Intent");
  doc.setKeywords([input.code, `template ${TEMPLATE_VERSION}`]);
  doc.setCreator(APP_HOST);
  doc.setProducer(APP_HOST);
  doc.setCreationDate(input.signedAt);
  doc.setModificationDate(input.signedAt);

  let page!: PDFPage;
  let y = 0;

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    const first = doc.getPageCount() === 1;
    if (first) {
      page.drawRectangle({ x: 0, y: PAGE_H - 96, width: PAGE_W, height: 96, color: C.navy });
      page.drawRectangle({ x: 0, y: PAGE_H - 99, width: PAGE_W, height: 3, color: C.orange });
      if (logo) {
        const w = 150;
        const h = (logo.height / logo.width) * w;
        page.drawImage(logo, { x: MARGIN_X, y: PAGE_H - 48 - h / 2, width: w, height: h });
      } else {
        page.drawText("MOMAR", { x: MARGIN_X, y: PAGE_H - 56, size: 26, font: bold, color: C.white });
      }
      const right = "PARTNER COLLABORATION";
      const right2 = "LETTER OF INTENT";
      const rx = (t: string, s: number, f: PDFFont) => PAGE_W - MARGIN_X - f.widthOfTextAtSize(t, s);
      page.drawText(right, { x: rx(right, 8.5, bold), y: PAGE_H - 44, size: 8.5, font: bold, color: C.orange });
      page.drawText(right2, { x: rx(right2, 8.5, bold), y: PAGE_H - 57, size: 8.5, font: bold, color: C.white });
      y = PAGE_H - TOP_FIRST;
    } else {
      page.drawRectangle({ x: 0, y: PAGE_H - 6, width: PAGE_W, height: 6, color: C.navy });
      page.drawRectangle({ x: 0, y: PAGE_H - 8, width: PAGE_W, height: 2, color: C.orange });
      y = PAGE_H - TOP_OTHER;
    }
  };

  const ensure = (height: number) => {
    if (y - height < BOTTOM) newPage();
  };

  const lines = (
    text: string,
    opts: { font: PDFFont; size: number; color: RGB; x?: number; width?: number; leading?: number; gapAfter?: number },
  ) => {
    const x = opts.x ?? MARGIN_X;
    const leading = opts.leading ?? opts.size * 1.45;
    for (const line of wrap(toWinAnsi(text), opts.font, opts.size, opts.width ?? CONTENT_W)) {
      ensure(leading);
      page.drawText(line, { x, y: y - opts.size, size: opts.size, font: opts.font, color: opts.color });
      y -= leading;
    }
    y -= opts.gapAfter ?? 0;
  };

  newPage();

  // ---- Agreement body --------------------------------------------------------
  for (const block of parseAgreement(input.renderedText)) {
    // The signature block is drawn graphically below.
    if (block.kind === "heading" && block.text.startsWith("12.")) break;
    switch (block.kind) {
      case "title":
        lines(block.text, { font: bold, size: 17, color: C.ink, leading: 22, gapAfter: 4 });
        break;
      case "meta":
        lines(block.text, { font: regular, size: 9, color: C.muted, gapAfter: 10 });
        page.drawLine({
          start: { x: MARGIN_X, y: y + 4 },
          end: { x: PAGE_W - MARGIN_X, y: y + 4 },
          thickness: 0.75,
          color: C.rule,
        });
        y -= 8;
        break;
      case "heading":
        ensure(48); // keep a heading with at least two lines of its section
        y -= 6;
        lines(block.text, { font: bold, size: 11, color: C.ink, gapAfter: 2 });
        break;
      case "bullet": {
        ensure(16);
        page.drawCircle({ x: MARGIN_X + 4, y: y - 6.5, size: 1.8, color: C.orange });
        lines(block.text, { font: regular, size: 10, color: C.body, x: MARGIN_X + 14, width: CONTENT_W - 14, gapAfter: 3 });
        break;
      }
      case "paragraph":
        lines(block.text, { font: regular, size: 10, color: C.body, gapAfter: 6 });
        break;
    }
  }

  // ---- Signature block ---------------------------------------------------------
  const SIG_BLOCK_H = 158;
  ensure(SIG_BLOCK_H + 24);
  y -= 6;
  lines("12. Signatures", { font: bold, size: 11, color: C.ink, gapAfter: 8 });

  const colGap = 18;
  const colW = (CONTENT_W - colGap) / 2;
  const top = y;
  const sigH = 62;

  const drawScript = (text: string, x: number, baseline: number, maxW: number) => {
    const clean = toWinAnsi(text);
    // Great Vibes covers Latin text; fall back to Helvetica Oblique otherwise.
    const usable = clean === text.normalize("NFC");
    const f = usable ? script : oblique;
    let size = usable ? 30 : 18;
    while (size > 12 && f.widthOfTextAtSize(clean, size) > maxW) size -= 1;
    page.drawText(clean, { x, y: baseline, size, font: f, color: C.sigInk });
  };

  const column = (
    x: number,
    label: string,
    drawSig: (x: number, baseline: number, w: number) => void,
    details: string[],
  ) => {
    page.drawRectangle({ x, y: top - SIG_BLOCK_H, width: colW, height: SIG_BLOCK_H, color: C.soft });
    page.drawRectangle({ x, y: top - 3, width: colW, height: 3, color: C.orange });
    const pad = 12;
    let cy = top - 20;
    page.drawText(toWinAnsi(label).toUpperCase(), { x: x + pad, y: cy, size: 7.5, font: bold, color: C.muted });
    const baseline = cy - sigH + 8;
    drawSig(x + pad, baseline, colW - pad * 2);
    page.drawLine({
      start: { x: x + pad, y: baseline - 6 },
      end: { x: x + colW - pad, y: baseline - 6 },
      thickness: 0.8,
      color: C.ink,
    });
    cy = baseline - 22;
    details.forEach((d, i) => {
      for (const line of wrap(toWinAnsi(d), i === 0 ? bold : regular, 9.5, colW - pad * 2).slice(0, 2)) {
        page.drawText(line, { x: x + pad, y: cy, size: 9.5, font: i === 0 ? bold : regular, color: i === 0 ? C.ink : C.body });
        cy -= 13;
      }
    });
  };

  column(
    MARGIN_X,
    `For ${MOMAR_SIGNATORY.company}`,
    (x, baseline, w) => {
      if (founderImage) {
        const scale = Math.min(w / founderImage.width, (sigH - 8) / founderImage.height);
        page.drawImage(founderImage, { x, y: baseline - 4, width: founderImage.width * scale, height: founderImage.height * scale });
      } else drawScript(MOMAR_SIGNATORY.signature, x, baseline, w);
    },
    [MOMAR_SIGNATORY.name, MOMAR_SIGNATORY.title, MOMAR_SIGNATORY.company, `Date: ${input.signedDate}`],
  );

  let partnerImage: PDFImage | null = null;
  if (input.signature.method === "drawn" && input.signature.png) {
    partnerImage = await doc.embedPng(input.signature.png);
  }
  column(
    MARGIN_X + colW + colGap,
    `For ${input.partner.company}`,
    (x, baseline, w) => {
      if (partnerImage) {
        const scale = Math.min(w / partnerImage.width, (sigH - 6) / partnerImage.height);
        page.drawImage(partnerImage, { x, y: baseline - 5, width: partnerImage.width * scale, height: partnerImage.height * scale });
      } else drawScript(input.signature.text || input.partner.name, x, baseline, w);
    },
    [input.partner.name, input.partner.role, input.partner.company, `Date: ${input.signedDate}`],
  );
  y = top - SIG_BLOCK_H - 22;

  // ---- Audit box (always on the last page) -----------------------------------------
  const rows: [string, string][] = [
    ["Agreement code", input.code],
    ["Template version", TEMPLATE_VERSION],
    ["Signer", input.partner.name],
    ["Role", input.partner.role],
    ["Company", `${input.partner.company}, ${input.partner.country}`],
    ["Signed at (UTC)", formatUtc(input.signedAt)],
    ["Signed at (IST)", formatIst(input.signedAt)],
    ["Signature method", input.signature.method === "drawn" ? "Drawn by hand on screen" : "Typed name, adopted as signature"],
    ["Content SHA-256", input.contentSha256],
    ["User agent", input.userAgent || "not provided"],
    ["Verify", verifyLabel(input.code)],
  ];
  const labelW = 110;
  const valueW = CONTENT_W - 24 - labelW;
  const rowLines = rows.map(([k, v]) => {
    const f = k === "Content SHA-256" ? mono : regular;
    const size = k === "Content SHA-256" ? 7.6 : 8.5;
    return { k, f, size, lines: wrap(toWinAnsi(v), f, size, valueW).slice(0, 4) };
  });
  const boxH = 46 + rowLines.reduce((h, r) => h + r.lines.length * 11.5 + 3, 0) + 22;
  ensure(boxH);

  const boxTop = y;
  page.drawRectangle({
    x: MARGIN_X,
    y: boxTop - boxH,
    width: CONTENT_W,
    height: boxH,
    borderColor: C.rule,
    borderWidth: 1,
    color: C.white,
  });
  page.drawRectangle({ x: MARGIN_X, y: boxTop - 26, width: CONTENT_W, height: 26, color: C.navy });
  page.drawText("AUDIT TRAIL", { x: MARGIN_X + 12, y: boxTop - 17, size: 8.5, font: bold, color: C.orange });
  const tag = "Signed electronically via " + APP_HOST;
  page.drawText(tag, {
    x: PAGE_W - MARGIN_X - 12 - regular.widthOfTextAtSize(tag, 8),
    y: boxTop - 17,
    size: 8,
    font: regular,
    color: C.white,
  });

  let ay = boxTop - 44;
  for (const r of rowLines) {
    page.drawText(r.k, { x: MARGIN_X + 12, y: ay, size: 8.5, font: bold, color: C.muted });
    for (const line of r.lines) {
      page.drawText(line, { x: MARGIN_X + 12 + labelW, y: ay, size: r.size, font: r.f, color: r.k === "Verify" ? C.link : C.ink });
      ay -= 11.5;
    }
    ay -= 3;
  }
  const note =
    "The SHA-256 of this PDF file is recorded by MOMAR and shown on the verification page.";
  page.drawText(note, { x: MARGIN_X + 12, y: boxTop - boxH + 10, size: 7.5, font: oblique, color: C.muted });
  y = boxTop - boxH - 10;

  // ---- Footer on every page ----------------------------------------------------------
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({
      start: { x: MARGIN_X, y: 42 },
      end: { x: PAGE_W - MARGIN_X, y: 42 },
      thickness: 0.5,
      color: C.rule,
    });
    const left = `${input.code}  ·  Template v${TEMPLATE_VERSION}  ·  Verify at ${verifyLabel(input.code)}`;
    p.drawText(toWinAnsi(left), { x: MARGIN_X, y: 28, size: 7.5, font: regular, color: C.muted });
    const num = `Page ${i + 1} of ${pages.length}`;
    p.drawText(num, { x: PAGE_W - MARGIN_X - regular.widthOfTextAtSize(num, 7.5), y: 28, size: 7.5, font: regular, color: C.muted });
  });

  return doc.save({ useObjectStreams: false });
}
