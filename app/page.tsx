import { Footer, Header } from "@/components/Header";
import { SignForm } from "@/components/SignForm";

export default function Home() {
  // Turnstile turns on only when both keys are configured.
  const siteKey = process.env.TURNSTILE_SITE_KEY && process.env.TURNSTILE_SECRET_KEY ? process.env.TURNSTILE_SITE_KEY : "";

  return (
    <>
      <Header />
      <main className="flex flex-1 flex-col pt-4">
        <SignForm siteKey={siteKey} />
      </main>
      <Footer />
    </>
  );
}
