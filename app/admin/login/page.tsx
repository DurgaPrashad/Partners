import type { Metadata } from "next";
import { Suspense } from "react";
import { Header } from "@/components/Header";

export const metadata: Metadata = { title: "Admin sign in · MOMAR Partners" };

const MESSAGES: Record<string, string> = {
  invalid: "Wrong email or password.",
  rate: "Too many attempts. Try again in an hour.",
  server: "Something went wrong. Please try again.",
};

async function ErrorMessage({ searchParams }: { searchParams: PageProps<"/admin/login">["searchParams"] }) {
  const error = (await searchParams).error;
  const msg = typeof error === "string" ? MESSAGES[error] : undefined;
  if (!msg) return null;
  return (
    <p role="alert" className="mb-4 rounded-xl border border-danger/40 bg-danger/10 px-4 py-3 text-[14px] text-danger">
      {msg}
    </p>
  );
}

export default function AdminLogin({ searchParams }: PageProps<"/admin/login">) {
  return (
    <>
      <Header subtitle="Admin" />
      <main className="mx-auto w-full max-w-md flex-1 px-5 pt-10 pb-16">
        <h1 className="text-[26px] font-bold tracking-tight">Admin sign in</h1>
        <p className="mt-2 text-[15px] text-muted">See every signed partner agreement and download the PDFs.</p>
        <section className="mt-6 rounded-2xl border border-line bg-panel p-5">
          <Suspense fallback={null}>
            <ErrorMessage searchParams={searchParams} />
          </Suspense>
          <form method="post" action="/api/admin/login" className="space-y-4">
            <div>
              <label htmlFor="email" className="mb-1.5 block text-[14px] font-semibold">
                Email
              </label>
              <input id="email" name="email" type="email" autoComplete="username" required className="field" />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-[14px] font-semibold">
                Password
              </label>
              <input id="password" name="password" type="password" autoComplete="current-password" required className="field" />
            </div>
            <button type="submit" className="btn-primary w-full">
              Sign in
            </button>
          </form>
        </section>
      </main>
    </>
  );
}
