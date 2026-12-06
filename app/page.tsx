import { Footer, Header } from "@/components/Header";
import { SignFlow } from "@/components/SignFlow";

export default function Home() {
  // Public by nature (it is embedded in the page), read on the server so it can
  // stay a non-NEXT_PUBLIC variable as specified.
  const siteKey = process.env.TURNSTILE_SITE_KEY ?? "";

  return (
    <>
      <Header />
      <main className="flex flex-1 flex-col">
        <SignFlow siteKey={siteKey} />
      </main>
      <Footer />
    </>
  );
}
