import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { AdminDashboard } from "@/components/AdminDashboard";
import { Header } from "@/components/Header";
import { ADMIN_COOKIE, isAdminSession } from "@/lib/admin";
import { listAgreements } from "@/lib/agreements";

export const metadata: Metadata = { title: "Admin · MOMAR Partners" };

async function Data() {
  await connection(); // always render per request
  // Double-check the session here (proxy.ts already guards /admin).
  if (!isAdminSession((await cookies()).get(ADMIN_COOKIE)?.value)) redirect("/admin/login");
  let rows: Awaited<ReturnType<typeof listAgreements>> | null = null;
  try {
    rows = await listAgreements();
  } catch (err) {
    console.error("[admin]", err);
  }
  if (!rows) {
    return (
      <p role="alert" className="rounded-2xl border border-danger/40 bg-danger/10 p-5 text-danger">
        Couldn&apos;t load agreements from the database. Check DATABASE_URL.
      </p>
    );
  }
  return <AdminDashboard rows={rows} />;
}

export default function AdminPage() {
  return (
    <>
      <Header subtitle="Admin" />
      <main className="mx-auto w-full max-w-6xl flex-1 px-5 pt-4 pb-16">
        <Suspense fallback={<div className="h-96 animate-pulse rounded-2xl bg-panel" aria-busy="true" />}>
          <Data />
        </Suspense>
      </main>
    </>
  );
}
