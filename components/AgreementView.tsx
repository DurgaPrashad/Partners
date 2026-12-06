import { MOMAR_SIGNATORY, parseAgreement } from "@/lib/agreement";

interface Props {
  renderedText: string;
  partner: { name: string; role: string; company: string };
  date: string;
  /** Typed signature text or drawn PNG data URL to preview on the partner side. */
  partnerSignature?: { method: "typed"; text: string } | { method: "drawn"; dataUrl: string } | null;
}

export function AgreementView({ renderedText, partner, date, partnerSignature }: Props) {
  const blocks = parseAgreement(renderedText);
  const sigIndex = blocks.findIndex((b) => b.kind === "heading" && b.text.startsWith("12."));
  const body = sigIndex >= 0 ? blocks.slice(0, sigIndex) : blocks;

  return (
    <article className="paper overflow-hidden" aria-label="Letter of Intent">
      <div className="flex items-center justify-between gap-3 bg-navy px-5 py-4 [border-bottom:3px_solid_#E8834F]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/momar-logo.png" alt="MOMAR" className="h-6 w-auto" />
        <p className="text-right text-[10px] leading-tight font-bold tracking-wider">
          <span className="text-accent">PARTNER COLLABORATION</span>
          <br />
          <span className="text-white">LETTER OF INTENT</span>
        </p>
      </div>

      <div className="space-y-2.5 px-5 py-5 text-[13px] leading-relaxed sm:px-7">
        {body.map((b, i) => {
          switch (b.kind) {
            case "title":
              return (
                <h2 key={i} className="text-[16px] leading-snug font-bold text-[#141B2B]">
                  {b.text}
                </h2>
              );
            case "meta":
              return (
                <p key={i} className="border-b border-[#D9DEE7] pb-3 text-[12.5px] text-[#6B7385]">
                  {b.text}
                </p>
              );
            case "heading":
              return (
                <h3 key={i} className="pt-1.5 text-[13.5px] font-bold text-[#141B2B]">
                  {b.text}
                </h3>
              );
            case "bullet":
              return (
                <p key={i} className="relative pl-5">
                  <span className="absolute top-[0.62em] left-1 h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                  {b.text}
                </p>
              );
            default:
              return <p key={i}>{b.text}</p>;
          }
        })}

        <h3 className="pt-1.5 text-[13.5px] font-bold text-[#141B2B]">12. Signatures</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          <SignatureCard
            label={`For ${MOMAR_SIGNATORY.company}`}
            lines={[MOMAR_SIGNATORY.name, MOMAR_SIGNATORY.title, MOMAR_SIGNATORY.company, `Date: ${date}`]}
          >
            <span className="font-signature text-[34px] leading-none text-[#1B2F6B]">{MOMAR_SIGNATORY.signature}</span>
          </SignatureCard>
          <SignatureCard
            label={`For ${partner.company || "the Partner"}`}
            lines={[partner.name, partner.role, partner.company, `Date: ${date}`]}
          >
            {partnerSignature?.method === "typed" && partnerSignature.text.trim() ? (
              <span className="font-signature text-[34px] leading-none text-[#1B2F6B]">{partnerSignature.text}</span>
            ) : partnerSignature?.method === "drawn" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={partnerSignature.dataUrl} alt="Your drawn signature" className="h-14 w-auto max-w-full" />
            ) : (
              <span className="text-[12px] text-[#9AA3B5] italic">Your signature appears here</span>
            )}
          </SignatureCard>
        </div>
      </div>
    </article>
  );
}

function SignatureCard({ label, lines, children }: { label: string; lines: string[]; children: React.ReactNode }) {
  return (
    <div className="rounded-xl bg-[#F1F4F9] p-4 [border-top:3px_solid_#E8834F]">
      <p className="text-[10.5px] font-bold tracking-wider text-[#6B7385] uppercase">{label}</p>
      <div className="flex h-16 items-end border-b border-[#141B2B] pb-1">{children}</div>
      <div className="mt-2 text-[13px] leading-snug">
        {lines.map((l, i) => (
          <p key={i} className={i === 0 ? "font-semibold text-[#141B2B]" : "text-[#2B3445]"}>
            {l}
          </p>
        ))}
      </div>
    </div>
  );
}
