const STEPS = ["Details", "Review", "Sign", "Done"] as const;

export function Stepper({ step }: { step: 1 | 2 | 3 | 4 }) {
  return (
    <nav aria-label="Progress" className="mx-auto w-full max-w-2xl px-5">
      <ol className="flex items-center gap-2">
        {STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < step ? "done" : n === step ? "current" : "todo";
          return (
            <li key={label} className="flex flex-1 flex-col gap-2" aria-current={state === "current" ? "step" : undefined}>
              <div
                className={`h-1.5 rounded-full transition-colors ${
                  state === "todo" ? "bg-line" : state === "current" ? "bg-accent" : "bg-accent/60"
                }`}
              />
              <div className="flex items-center gap-1.5 text-[12px] font-medium">
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${
                    state === "todo"
                      ? "border border-line text-muted"
                      : state === "current"
                        ? "bg-accent text-navy"
                        : "bg-accent/25 text-accent"
                  }`}
                >
                  {state === "done" ? (
                    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                      <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                    </svg>
                  ) : (
                    n
                  )}
                </span>
                <span className={state === "todo" ? "text-muted" : "text-white"}>
                  <span className="sr-only">Step {n}: </span>
                  {label}
                  {state === "done" && <span className="sr-only"> (completed)</span>}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
