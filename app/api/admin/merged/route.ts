import { PDFDocument } from "pdf-lib";
import { isAdminRequest } from "@/lib/admin";
import { getPdfs } from "@/lib/agreements";
import { isValidCode } from "@/lib/code";

/**
 * GET /api/admin/merged?all=1            → every signed PDF in one file
 * GET /api/admin/merged?codes=A,B,C      → just those, in signing order
 */
export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const url = new URL(request.url);
  const codes = url.searchParams.get("all")
    ? ("all" as const)
    : (url.searchParams.get("codes") || "").split(",").map((c) => c.trim().toUpperCase()).filter(isValidCode);
  if (codes !== "all" && codes.length === 0) return Response.json({ error: "no_codes" }, { status: 400 });

  try {
    const files = await getPdfs(codes);
    if (!files.length) return Response.json({ error: "not_found" }, { status: 404 });
    const merged = await PDFDocument.create();
    merged.setTitle(`MOMAR partner agreements (${files.length})`);
    for (const f of files) {
      const src = await PDFDocument.load(f.pdf);
      const pages = await merged.copyPages(src, src.getPageIndices());
      pages.forEach((p) => merged.addPage(p));
    }
    const bytes = await merged.save();
    const stamp = new Date().toISOString().slice(0, 10);
    return new Response(Buffer.from(bytes), {
      headers: {
        "content-type": "application/pdf",
        "content-disposition": `attachment; filename="momar-partner-agreements-${stamp}.pdf"`,
        "cache-control": "private, no-store",
      },
    });
  } catch (err) {
    console.error("[admin:merged]", err);
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
