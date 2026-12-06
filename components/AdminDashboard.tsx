"use client";

import { useMemo, useState } from "react";
import type { AdminAgreement } from "@/lib/agreements";

const fmtDate = (s: string) =>
  new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(s)) + " IST";

export function AdminDashboard({ rows }: { rows: AdminAgreement[] }) {
  const [query, setQuery] = useState("");
  const [type, setType] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [open, setOpen] = useState<AdminAgreement | null>(null);

  const types = useMemo(() => Array.from(new Set(rows.map((r) => r.partnership_type))).sort(), [rows]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!type || r.partnership_type === type) &&
        (!q ||
          [r.code, r.partner_name, r.partner_role, r.partner_company, r.partner_country, r.partner_email ?? ""]
            .join(" ")
            .toLowerCase()
            .includes(q)),
    );
  }, [rows, query, type]);

  const last30 = rows.filter((r) => r.recent).length;
  const countries = new Set(rows.map((r) => r.partner_country.trim().toLowerCase())).size;
  const allVisibleSelected = filtered.length > 0 && filtered.every((r) => selected.has(r.code));

  const toggle = (code: string) =>
    setSelected((s) => {
      const n = new Set(s);
      if (n.has(code)) n.delete(code);
      else n.add(code);
      return n;
    });

  const toggleAll = () =>
    setSelected((s) => {
      const n = new Set(s);
      if (allVisibleSelected) filtered.forEach((r) => n.delete(r.code));
      else filtered.forEach((r) => n.add(r.code));
      return n;
    });

  const selectedCodes = Array.from(selected);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-[26px] font-bold tracking-tight">Partner agreements</h1>
          <p className="mt-1 text-[14px] text-muted">Every Letter of Intent signed at partners.momar.si, stored in Supabase.</p>
        </div>
        <form method="post" action="/api/admin/logout">
          <button className="min-h-10 rounded-lg border border-line px-3 text-[13px] font-semibold hover:bg-panel">Sign out</button>
        </form>
      </div>

      <div className="mt-5 grid grid-cols-3 gap-3">
        <Stat label="Signed" value={rows.length} />
        <Stat label="Last 30 days" value={last30} />
        <Stat label="Countries" value={countries} />
      </div>

      {/* Toolbar */}
      <div className="mt-5 flex flex-col gap-3 rounded-2xl border border-line bg-panel p-4 lg:flex-row lg:items-center">
        <input
          type="search"
          className="field lg:max-w-xs"
          placeholder="Search name, company, email, code…"
          aria-label="Search agreements"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="field lg:max-w-[230px]" aria-label="Filter by partnership type" value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All partnership types</option>
          {types.map((t) => (
            <option key={t}>{t}</option>
          ))}
        </select>
        <div className="flex flex-wrap gap-2 lg:ml-auto">
          <a
            href={selectedCodes.length ? `/api/admin/merged?codes=${selectedCodes.join(",")}` : undefined}
            aria-disabled={!selectedCodes.length}
            className={`btn-primary min-h-11 text-[14px] ${selectedCodes.length ? "" : "pointer-events-none opacity-40"}`}
          >
            Download selected ({selectedCodes.length}) as one PDF
          </a>
          <a
            href={rows.length ? "/api/admin/merged?all=1" : undefined}
            className={`btn-ghost min-h-11 text-[14px] ${rows.length ? "" : "pointer-events-none opacity-40"}`}
          >
            All PDFs in one
          </a>
          <a href="/api/admin/export" className="btn-ghost min-h-11 text-[14px]">
            Export CSV
          </a>
        </div>
      </div>

      {rows.length === 0 ? (
        <p className="mt-6 rounded-2xl border border-dashed border-line p-10 text-center text-muted">
          No agreements yet. They appear here as soon as a partner signs.
        </p>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-2xl border border-line bg-panel">
          <table className="w-full min-w-[860px] text-left text-[14px]">
            <thead className="border-b border-line text-[12px] tracking-wide text-muted uppercase">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input type="checkbox" aria-label="Select all shown" checked={allVisibleSelected} onChange={toggleAll} className="h-4 w-4 accent-[#E8834F]" />
                </th>
                <th className="px-3 py-3">Partner</th>
                <th className="px-3 py-3">Organisation</th>
                <th className="px-3 py-3">Type</th>
                <th className="px-3 py-3">Signed</th>
                <th className="px-3 py-3">Code</th>
                <th className="px-3 py-3 text-right">PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {filtered.map((r) => (
                <tr key={r.code} className={selected.has(r.code) ? "bg-accent/5" : "hover:bg-panel-2/60"}>
                  <td className="px-4 py-3">
                    <input type="checkbox" aria-label={`Select ${r.code}`} checked={selected.has(r.code)} onChange={() => toggle(r.code)} className="h-4 w-4 accent-[#E8834F]" />
                  </td>
                  <td className="px-3 py-3">
                    <button type="button" onClick={() => setOpen(r)} className="text-left font-semibold hover:text-link">
                      {r.partner_name}
                    </button>
                    <p className="text-[12.5px] text-muted">{r.partner_role}</p>
                    {r.partner_email && <p className="text-[12.5px] text-link">{r.partner_email}</p>}
                  </td>
                  <td className="px-3 py-3">
                    {r.partner_company}
                    <p className="text-[12.5px] text-muted">{r.partner_country}</p>
                  </td>
                  <td className="px-3 py-3">{r.partnership_type}</td>
                  <td className="px-3 py-3 whitespace-nowrap">{fmtDate(r.signed_at)}</td>
                  <td className="px-3 py-3 font-mono text-[12.5px]">
                    {r.code}
                    {r.status !== "signed" && <span className="ml-2 rounded bg-danger/15 px-1.5 py-0.5 text-[11px] text-danger">{r.status}</span>}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <button type="button" onClick={() => setOpen(r)} className="rounded-lg px-2.5 py-1.5 font-semibold text-link hover:bg-panel-2">
                      View
                    </button>
                    <a href={`/api/pdf/${r.code}?download=1`} className="rounded-lg px-2.5 py-1.5 font-semibold text-link hover:bg-panel-2">
                      Download
                    </a>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-muted">
                    Nothing matches your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {open && <Viewer row={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-line bg-panel px-4 py-3">
      <p className="text-[12px] text-muted">{label}</p>
      <p className="mt-0.5 text-[24px] font-bold">{value}</p>
    </div>
  );
}

function Viewer({ row, onClose }: { row: AdminAgreement; onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Agreement ${row.code}`}
      className="fixed inset-0 z-50 flex justify-end bg-black/60 backdrop-blur-sm"
      onClick={onClose}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
    >
      <div className="flex h-full w-full max-w-3xl flex-col bg-navy shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="min-w-0">
            <p className="truncate text-[17px] font-semibold">
              {row.partner_name} · {row.partner_company}
            </p>
            <p className="font-mono text-[12.5px] text-muted">{row.code}</p>
          </div>
          <div className="flex shrink-0 gap-2">
            <a href={`/api/pdf/${row.code}?download=1`} className="btn-primary min-h-10 px-4 text-[14px]">
              Download
            </a>
            <button type="button" autoFocus onClick={onClose} className="min-h-10 rounded-lg border border-line px-3 text-[14px]" aria-label="Close">
              ✕
            </button>
          </div>
        </div>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-b border-line px-5 py-4 text-[13px] sm:grid-cols-3">
          <Item k="Role" v={row.partner_role} />
          <Item k="Country" v={row.partner_country} />
          <Item k="Email" v={row.partner_email || "—"} />
          <Item k="Type" v={row.partnership_type} />
          <Item k="Signed" v={fmtDate(row.signed_at)} />
          <Item k="Signature" v={row.signature_method === "drawn" ? "Drawn" : "Typed"} />
          <div className="col-span-full">
            <dt className="text-muted">PDF SHA-256</dt>
            <dd className="font-mono text-[11.5px] break-all">{row.document_sha256}</dd>
          </div>
        </dl>
        <iframe src={`/api/pdf/${row.code}`} title={`PDF ${row.code}`} className="w-full flex-1 bg-white" />
      </div>
    </div>
  );
}

function Item({ k, v }: { k: string; v: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-muted">{k}</dt>
      <dd className="truncate">{v}</dd>
    </div>
  );
}
