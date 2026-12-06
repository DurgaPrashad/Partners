import { getPublicAgreement } from "@/lib/agreements";

/** Public verification: non-sensitive fields only (never email, name or IP hash). */
export async function GET(_request: Request, ctx: RouteContext<"/api/verify/[code]">) {
  const { code } = await ctx.params;
  try {
    const agreement = await getPublicAgreement(code);
    if (!agreement) {
      return Response.json({ valid: false, status: "not_found" }, { status: 404, headers: { "cache-control": "no-store" } });
    }
    return Response.json(
      { valid: agreement.status === "signed", ...agreement },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    console.error("[verify]", err);
    return Response.json({ error: "server_error" }, { status: 500 });
  }
}
