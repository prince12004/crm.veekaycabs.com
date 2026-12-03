"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Loader2, Phone, UserRound, X } from "lucide-react";
import { leadsApi } from "@/lib/api";
import { STATUS_COLORS, defaultBadge } from "@/lib/leadOptions";

interface CustomerLead {
  _id: string; leadCode: string; name: string; status: string; source: string; leadType?: string;
  createdAt: string; reason?: string; assignedTo?: { name: string } | null;
}

interface Props {
  mobile: string;
  name: string;
  onClose: () => void;
}

// Every lead one customer (one mobile number) has made, newest first.
export default function CustomerLeadsModal({ mobile, name, onClose }: Props) {
  const router = useRouter();
  const [leads, setLeads] = useState<CustomerLead[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    leadsApi.getCustomerLeads(mobile)
      .then(({ data }) => setLeads(data.data.leads || []))
      .catch(() => setFailed(true));
  }, [mobile]);

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 px-4 py-8" onClick={onClose}>
      <div role="dialog" aria-labelledby="customer-leads-title" onClick={(e) => e.stopPropagation()}
        className="my-auto w-full max-w-3xl rounded-2xl bg-white shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-[#eef0f3] p-5">
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#e6531c]">All leads for this customer</p>
            <h3 id="customer-leads-title" className="mt-1 truncate text-lg font-black text-[#191b23]">{name}</h3>
            <a href={`tel:${mobile}`} className="mt-0.5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#4d5360]">
              <Phone size={13} className="text-[#31945c]" /> {mobile}
            </a>
          </div>
          <button onClick={onClose} aria-label="Close" className="text-[#9090A8] hover:text-[#0F0F1A]"><X size={20} /></button>
        </div>

        {!leads ? (
          <div className="flex items-center justify-center py-14 text-sm text-[#858b97]">
            {failed ? "Could not load this customer's leads" : <Loader2 size={20} className="animate-spin text-[#f15a24]" />}
          </div>
        ) : (
          <>
            <p className="px-5 pt-4 text-xs font-semibold text-[#777d89]">{leads.length} {leads.length === 1 ? "lead" : "leads"}, newest first · click one to open it</p>
            <ul className="max-h-[65dvh] divide-y divide-[#eff0f3] overflow-y-auto px-2 pb-3 pt-2">
              {leads.map((l, i) => {
                const badge = STATUS_COLORS[l.status] || defaultBadge;
                return (
                  <li key={l._id}>
                    <button onClick={() => router.push(`/leads/${l._id}`)} className="w-full rounded-xl px-3 py-3 text-left transition hover:bg-[#fff5ef]">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-3">
                          <span className="serial-number mt-0.5 shrink-0">{i + 1}</span>
                          <div className="min-w-0">
                            <p className="font-mono text-xs font-bold text-[#262a34]">{l.leadCode}</p>
                            <p className="mt-0.5 text-[11px] text-[#9297a2]">
                              {new Date(l.createdAt).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                            </p>
                          </div>
                        </div>
                        <span className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ backgroundColor: badge.bg, color: badge.text }}>{l.status}</span>
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1.5 pl-11 text-[11px] font-semibold">
                        <span className="rounded-md border border-[#e7e9ed] px-2 py-0.5 text-[#626878]">{l.source}</span>
                        {l.leadType && <span className="rounded-md border border-[#f15a24]/25 bg-[#fff5ef] px-2 py-0.5 text-[#c24714]">{l.leadType}</span>}
                        <span className="inline-flex items-center gap-1 rounded-md border border-[#e7e9ed] px-2 py-0.5 text-[#626878]">
                          <UserRound size={11} /> {l.assignedTo?.name || "Unassigned"}
                        </span>
                        {l.reason && <span className="rounded-md bg-[#f7f8fa] px-2 py-0.5 font-normal text-[#777d89]">Reason: {l.reason}</span>}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
