import Image from "next/image";
import Link from "next/link";

export function Header({ subtitle = "Partner Agreement" }: { subtitle?: string }) {
  return (
    <header className="mx-auto flex w-full max-w-2xl items-center justify-between px-5 pt-5 pb-3">
      <Link href="/" className="flex items-center gap-3" aria-label="MOMAR partner agreement home">
        <Image src="/momar-logo.png" alt="MOMAR" width={132} height={30} priority className="h-[26px] w-auto" />
      </Link>
      <div className="flex items-center gap-1.5 rounded-full border border-line bg-panel/70 px-3 py-1.5 text-xs text-muted">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path
            d="M7 11V8a5 5 0 0 1 10 0v3M6 11h12a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1Z"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <span>{subtitle}</span>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="mx-auto w-full max-w-2xl px-5 pt-8 pb-32 text-center text-xs leading-relaxed text-muted">
      <p>
        MOMAR Exploration Technologies ·{" "}
        <a className="text-link hover:underline" href="https://momar.si" target="_blank" rel="noreferrer">
          momar.si
        </a>{" "}
        ·{" "}
        <Link className="text-link hover:underline" href="/verify">
          Verify an agreement
        </Link>
      </p>
    </footer>
  );
}
