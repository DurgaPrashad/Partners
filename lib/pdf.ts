import { readFile } from "node:fs/promises";
import path from "node:path";
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFImage, PDFPage, StandardFonts, rgb, type RGB } from "pdf-lib";
import { MOMAR_SIGNATORY, TEMPLATE_VERSION, parseAgreement, type AgreementBlock } from "./agreement";
import { APP_HOST, verifyLabel } from "./env";

const ASSETS = path.join(process.cwd(), "assets");

const PAGE_W = 595.28; // A4
const PAGE_H = 841.89;
const MARGIN_X = 46;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const HEADER_H = 58;
const TOP_FIRST = HEADER_H + 22;
const TOP_OTHER = 40;
const BOTTOM = 40; // space reserved for the footer

const hex = (h: string): RGB =>
  rgb(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);

const C = {
  navy: hex("#0A0F1C"),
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

type Word = { text: string; font: PDFFont };

/** Greedy line-wrapping for runs of mixed fonts (bold inline headings + body text). */
function wrapRich(ws: Word[], size: number, maxWidth: number, space: number): Word[][] {
  const lines: Word[][] = [];
  let line: Word[] = [];
  let width = 0;
  for (const w of ws) {
    const ww = w.font.widthOfTextAtSize(w.text, size);
    if (ww > maxWidth) {
      // Hard-break words wider than the line.
      let rest = w.text;
      while (rest) {
        let i = rest.length;
        while (i > 1 && w.font.widthOfTextAtSize(rest.slice(0, i), size) > maxWidth) i--;
        if (line.length) lines.push(line);
        line = [{ text: rest.slice(0, i), font: w.font }];
        width = w.font.widthOfTextAtSize(rest.slice(0, i), size);
        rest = rest.slice(i);
      }
      continue;
    }
    const add = (line.length ? space : 0) + ww;
    if (line.length && width + add > maxWidth) {
      lines.push(line);
      line = [w];
      width = ww;
    } else {
      line.push(w);
      width += add;
    }
  }
  if (line.length) lines.push(line);
  return lines;
}

function words(text: string, font: PDFFont): Word[] {
  return toWinAnsi(text)
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => ({ text: t, font }));
}

async function optionalFile(file: string): Promise<Uint8Array | null> {
  try {
    return new Uint8Array(await readFile(path.join(ASSETS, file)));
  } catch {
    return null;
  }
}

type Assets = { script: Uint8Array; logo: Uint8Array | null; founder: Uint8Array | null };

/**
 * Build the signed agreement on ONE A4 page: the letter, both signatures and
 * the audit trail. The body size steps down until everything fits (long names
 * or roles could otherwise push it onto a second page).
 */
export async function buildAgreementPdf(input: PdfInput): Promise<Uint8Array> {
  const assets: Assets = {
    script: new Uint8Array(await readFile(path.join(ASSETS, "fonts", "GreatVibes-Regular.ttf"))),
    logo: await optionalFile("momar-logo.png"),
    founder: await optionalFile("founder-signature.png"),
  };
  let last: Uint8Array | null = null;
  for (const size of [8.6, 8.3, 8.0, 7.7, 7.4, 7.1]) {
    const { bytes, pages } = await render(input, assets, size);
    last = bytes;
    if (pages === 1) return bytes;
  }
  return last!; // extremely long input: falls back to a second page
}

async function render(input: PdfInput, assets: Assets, bodySize: number): Promise<{ bytes: Uint8Array; pages: number }> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);

  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const oblique = await doc.embedFont(StandardFonts.HelveticaOblique);
  const mono = await doc.embedFont(StandardFonts.Courier);
  const script = await doc.embedFont(assets.script, { subset: true });
  const logo: PDFImage | null = assets.logo ? await doc.embedPng(assets.logo) : null;
  const founderImage = assets.founder ? await doc.embedPng(assets.founder) : null;

  doc.setTitle(`${input.code} – MOMAR Partner Collaboration Letter of Intent`);
  doc.setAuthor(MOMAR_SIGNATORY.company);
  doc.setSubject("Partner Collaboration Letter of Intent");
  doc.setKeywords([input.code, `template ${TEMPLATE_VERSION}`]);
  doc.setCreator(APP_HOST);
  doc.setProducer(APP_HOST);
  doc.setCreationDate(input.signedAt);
  doc.setModificationDate(input.signedAt);

  const leading = bodySize * 1.36;
  let page!: PDFPage;
  let y = 0;

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    if (doc.getPageCount() === 1) {
      page.drawRectangle({ x: 0, y: PAGE_H - HEADER_H, width: PAGE_W, height: HEADER_H, color: C.navy });
      page.drawRectangle({ x: 0, y: PAGE_H - HEADER_H - 2.5, width: PAGE_W, height: 2.5, color: C.orange });
      if (logo) {
        const w = 116;
        const h = (logo.height / logo.width) * w;
        page.drawImage(logo, { x: MARGIN_X, y: PAGE_H - HEADER_H / 2 - h / 2, width: w, height: h });
      } else {
        page.drawText("MOMAR", { x: MARGIN_X, y: PAGE_H - 38, size: 20, font: bold, color: C.white });
      }
      const rx = (t: string) => PAGE_W - MARGIN_X - bold.widthOfTextAtSize(t, 7.5);
      page.drawText("PARTNER COLLABORATION", { x: rx("PARTNER COLLABORATION"), y: PAGE_H - 26, size: 7.5, font: bold, color: C.orange });
      page.drawText("LETTER OF INTENT", { x: rx("LETTER OF INTENT"), y: PAGE_H - 37, size: 7.5, font: bold, color: C.white });
      y = PAGE_H - TOP_FIRST;
    } else {
      page.drawRectangle({ x: 0, y: PAGE_H - 5, width: PAGE_W, height: 5, color: C.navy });
      y = PAGE_H - TOP_OTHER;
    }
  };
  const ensure = (h: number) => {
    if (y - h < BOTTOM) newPage();
  };

  const rich = (ws: Word[], opts: { size?: number; color?: RGB; x?: number; width?: number; lead?: number } = {}) => {
    const size = opts.size ?? bodySize;
    const x0 = opts.x ?? MARGIN_X;
    const lead = opts.lead ?? leading;
    const space = regular.widthOfTextAtSize(" ", size);
    for (const line of wrapRich(ws, size, opts.width ?? CONTENT_W, space)) {
      ensure(lead);
      let x = x0;
      for (const w of line) {
        page.drawText(w.text, { x, y: y - size, size, font: w.font, color: w.font === bold ? C.ink : (opts.color ?? C.body) });
        x += w.font.widthOfTextAtSize(w.text, size) + space;
      }
      y -= lead;
    }
  };

  newPage();

  // ---- Agreement body (bold section headings run inline to keep it to one page) ---------
  const blocks: AgreementBlock[] = parseAgreement(input.renderedText);
  let pendingHeading: string | null = null;
  const gap = bodySize * 0.45;

  for (const block of blocks) {
    if (block.kind === "heading" && block.text.startsWith("12.")) break; // drawn graphically below
    switch (block.kind) {
      case "title":
        rich(words(block.text, bold), { size: 12.5, lead: 15.5 });
        break;
      case "meta":
        rich(words(block.text, regular), { size: 7, color: C.muted, lead: 9 });
        y -= 3;
        page.drawLine({ start: { x: MARGIN_X, y }, end: { x: PAGE_W - MARGIN_X, y }, thickness: 0.6, color: C.rule });
        y -= 7;
        break;
      case "heading":
        pendingHeading = block.text;
        break;
      case "paragraph": {
        const head = pendingHeading ? words(`${pendingHeading}.`, bold) : [];
        pendingHeading = null;
        rich([...head, ...words(block.text, regular)]);
        y -= gap;
        break;
      }
      case "bullet": {
        if (pendingHeading) {
          rich(words(`${pendingHeading}.`, bold));
          pendingHeading = null;
        }
        ensure(leading);
        page.drawCircle({ x: MARGIN_X + 4, y: y - bodySize * 0.62, size: 1.4, color: C.orange });
        rich(words(block.text, regular), { x: MARGIN_X + 11, width: CONTENT_W - 11 });
        y -= gap * 0.35;
        break;
      }
    }
  }

  // ---- Signatures --------------------------------------------------------------------------
  const SIG_H = 96;
  ensure(SIG_H + 18);
  y -= 2;
  rich(words("12. Signatures.", bold));
  y -= 3;

  const colGap = 14;
  const colW = (CONTENT_W - colGap) / 2;
  const top = y;
  const pad = 10;

  const fit = (t: string, f: PDFFont, s: number, w: number) => {
    let out = toWinAnsi(t);
    while (out.length > 3 && f.widthOfTextAtSize(out, s) > w) out = out.slice(0, -2) + "…";
    return out;
  };

  const drawScript = (text: string, x: number, baseline: number, maxW: number) => {
    const clean = toWinAnsi(text);
    const usable = clean === text.normalize("NFC"); // Great Vibes covers Latin text
    const f = usable ? script : oblique;
    let size = usable ? 23 : 14;
    while (size > 10 && f.widthOfTextAtSize(clean, size) > maxW) size -= 1;
    page.drawText(clean, { x, y: baseline, size, font: f, color: C.sigInk });
  };

  const column = (x: number, label: string, drawSig: (x: number, baseline: number, w: number) => void, details: string[]) => {
    page.drawRectangle({ x, y: top - SIG_H, width: colW, height: SIG_H, color: C.soft });
    page.drawRectangle({ x, y: top - 2.5, width: colW, height: 2.5, color: C.orange });
    page.drawText(fit(label.toUpperCase(), bold, 6.3, colW - pad * 2), { x: x + pad, y: top - 13, size: 6.3, font: bold, color: C.muted });
    const baseline = top - 41;
    drawSig(x + pad, baseline, colW - pad * 2);
    page.drawLine({ start: { x: x + pad, y: baseline - 5 }, end: { x: x + colW - pad, y: baseline - 5 }, thickness: 0.7, color: C.ink });
    let cy = baseline - 15;
    details.forEach((d, i) => {
      const f = i === 0 ? bold : regular;
      page.drawText(fit(d, f, 7.4, colW - pad * 2), { x: x + pad, y: cy, size: 7.4, font: f, color: i === 0 ? C.ink : C.body });
      cy -= 9.2;
    });
  };

  column(
    MARGIN_X,
    `For ${MOMAR_SIGNATORY.company}`,
    (x, baseline, w) => {
      if (founderImage) {
        const scale = Math.min(w / founderImage.width, 30 / founderImage.height);
        page.drawImage(founderImage, { x, y: baseline - 3, width: founderImage.width * scale, height: founderImage.height * scale });
      } else drawScript(MOMAR_SIGNATORY.signature, x, baseline, w);
    },
    [MOMAR_SIGNATORY.name, MOMAR_SIGNATORY.title, MOMAR_SIGNATORY.company, `Date: ${input.signedDate}`],
  );

  const partnerImage =
    input.signature.method === "drawn" && input.signature.png ? await doc.embedPng(input.signature.png) : null;
  column(
    MARGIN_X + colW + colGap,
    `For ${input.partner.company}`,
    (x, baseline, w) => {
      if (partnerImage) {
        const scale = Math.min(w / partnerImage.width, 32 / partnerImage.height);
        page.drawImage(partnerImage, { x, y: baseline - 4, width: partnerImage.width * scale, height: partnerImage.height * scale });
      } else drawScript(input.signature.text || input.partner.name, x, baseline, w);
    },
    [input.partner.name, input.partner.role, input.partner.company, `Date: ${input.signedDate}`],
  );
  y = top - SIG_H - 9;

  // ---- Audit trail (compact, two columns) ----------------------------------------------------
  const left: [string, string][] = [
    ["Agreement code", input.code],
    ["Template", `v${TEMPLATE_VERSION}`],
    ["Signer", `${input.partner.name}, ${input.partner.role}`],
    ["Organisation", `${input.partner.company}, ${input.partner.country}`],
  ];
  const right: [string, string][] = [
    ["Signed (UTC)", formatUtc(input.signedAt)],
    ["Signed (IST)", formatIst(input.signedAt)],
    ["Signature", input.signature.method === "drawn" ? "Drawn on screen" : "Typed name, adopted as signature"],
    ["Verify at", verifyLabel(input.code)],
  ];
  const AS = 6.6;
  const rowH = 8.6;
  const labelW = 68;
  const halfW = (CONTENT_W - 20) / 2;
  const boxH = 18 + (left.length + 2) * rowH + 14;
  ensure(boxH);

  const boxTop = y;
  page.drawRectangle({ x: MARGIN_X, y: boxTop - boxH, width: CONTENT_W, height: boxH, borderColor: C.rule, borderWidth: 0.8, color: C.white });
  page.drawRectangle({ x: MARGIN_X, y: boxTop - 14, width: CONTENT_W, height: 14, color: C.navy });
  page.drawText("AUDIT TRAIL", { x: MARGIN_X + 10, y: boxTop - 9.8, size: 6.6, font: bold, color: C.orange });
  const tag = `Signed electronically via ${APP_HOST}`;
  page.drawText(tag, { x: PAGE_W - MARGIN_X - 10 - regular.widthOfTextAtSize(tag, 6.4), y: boxTop - 9.8, size: 6.4, font: regular, color: C.white });

  let ay = boxTop - 24;
  left.forEach(([k, v], i) => {
    const [k2, v2] = right[i];
    page.drawText(k, { x: MARGIN_X + 10, y: ay, size: AS, font: bold, color: C.muted });
    page.drawText(fit(v, regular, AS, halfW - labelW), { x: MARGIN_X + 10 + labelW, y: ay, size: AS, font: regular, color: C.ink });
    const x2 = MARGIN_X + 10 + halfW + 10;
    page.drawText(k2, { x: x2, y: ay, size: AS, font: bold, color: C.muted });
    page.drawText(fit(v2, regular, AS, halfW - labelW), {
      x: x2 + labelW,
      y: ay,
      size: AS,
      font: regular,
      color: k2 === "Verify at" ? C.link : C.ink,
    });
    ay -= rowH;
  });
  page.drawText("Content SHA-256", { x: MARGIN_X + 10, y: ay, size: AS, font: bold, color: C.muted });
  page.drawText(input.contentSha256, { x: MARGIN_X + 10 + labelW, y: ay, size: 6.3, font: mono, color: C.ink });
  ay -= rowH;
  page.drawText("User agent", { x: MARGIN_X + 10, y: ay, size: AS, font: bold, color: C.muted });
  page.drawText(fit(input.userAgent || "not provided", regular, AS, CONTENT_W - 20 - labelW), {
    x: MARGIN_X + 10 + labelW,
    y: ay,
    size: AS,
    font: regular,
    color: C.ink,
  });
  page.drawText("The SHA-256 of this PDF file is recorded by MOMAR and shown on the verification page.", {
    x: MARGIN_X + 10,
    y: boxTop - boxH + 5,
    size: 6,
    font: oblique,
    color: C.muted,
  });

  // ---- Footer on every page ------------------------------------------------------------------
  const pages = doc.getPages();
  pages.forEach((p, i) => {
    p.drawLine({ start: { x: MARGIN_X, y: 30 }, end: { x: PAGE_W - MARGIN_X, y: 30 }, thickness: 0.5, color: C.rule });
    const leftText = `${input.code}  ·  Template v${TEMPLATE_VERSION}  ·  Verify at ${verifyLabel(input.code)}`;
    p.drawText(toWinAnsi(leftText), { x: MARGIN_X, y: 19, size: 6.6, font: regular, color: C.muted });
    const num = `Page ${i + 1} of ${pages.length}`;
    p.drawText(num, { x: PAGE_W - MARGIN_X - regular.widthOfTextAtSize(num, 6.6), y: 19, size: 6.6, font: regular, color: C.muted });
  });

  return { bytes: await doc.save({ useObjectStreams: false }), pages: pages.length };
}
