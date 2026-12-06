import type { Metadata } from "next";
import { Footer, Header } from "@/components/Header";
import { VerifyForm } from "@/components/VerifyTools";

export const metadata: Metadata = {
  title: "Verify an agreement · MOMAR",
  description: "Check that a MOMAR partner agreement is genuine.",
};

export default function VerifyIndex() {
  return (
    <>
      <Header subtitle="Verification" />
      <main className="mx-auto w-full max-w-2xl flex-1 px-5 pt-6">
        <h1 className="text-[26px] font-bold tracking-tight">Verify an agreement</h1>
        <p className="mt-2 text-[15px] leading-relaxed text-muted">
          Enter the code printed at the bottom of every page of a MOMAR partner agreement.
        </p>
        <section className="mt-6 rounded-2xl border border-line bg-panel p-5">
          <VerifyForm />
        </section>
      </main>
      <Footer />
    </>
  );
}
