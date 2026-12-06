import { ADMIN_COOKIE } from "@/lib/admin";

export async function POST() {
  return new Response(null, {
    status: 303,
    headers: { location: "/admin/login", "set-cookie": `${ADMIN_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` },
  });
}
