import { isAdminRequest } from "@/lib/admin";
import { listAgreements } from "@/lib/agreements";

const cell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  // Quote, and neutralise spreadsheet formulas.
  return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
};

/** GET /api/admin/export → CSV of all agreements (admin only). */
export async function GET(request: Request) {
  if (!isAdminRequest(request)) return Response.json({ error: "unauthorized" }, { status: 401 });
  const rows = await listAgreements();
  const cols = [
    "code", "signed_at", "partner_name", "partner_role", "partner_company", "partner_country",
    "partner_email", "partnership_type", "signature_method", "status", "document_sha256",
  ] as const;
  const csv = [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\r\n");
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="momar-partners-${new Date().toISOString().slice(0, 10)}.csv"`,
      "cache-control": "private, no-store",
    },
  });
}
