"use client";

import { Suspense, useEffect, useRef, useState, useCallback } from "react";
import { useSearchParams, useRouter } from "next/navigation";
import Link from "next/link";
import { Plus, Search, X, Loader2, Tags, Phone, ChevronRight, UserRound, Trash2, Layers, Archive } from "lucide-react";
import ConfirmDialog from "@/components/ConfirmDialog";
import MarkLostDialog from "@/components/MarkLostDialog";
import Pagination from "@/components/Pagination";
import CustomerLeadsModal from "@/components/CustomerLeadsModal";
import { rememberListUrl } from "@/lib/listState";
import toast from "react-hot-toast";
import { leadsApi, leadTypesApi } from "@/lib/api";
import { isSuperAdmin } from "@/lib/auth";
import { ACTIVE_STATUSES, SOURCES, STATUS_COLORS, defaultBadge } from "@/lib/leadOptions";
import LeadTypesManager, { type LeadTypeRow } from "@/components/LeadTypesManager";

// Lost leads have their own Super Admin section, so they aren't offered here.
const STATUSES = ACTIVE_STATUSES.filter((s) => s !== "Lost");
const PAGE_SIZE = 20;

// Dashboard cards link here with one of these set.
const QUICK_FILTERS: Record<string, string> = {
  contacted: "Contacted (call or WhatsApp logged)",
  followUpDue: "Follow-ups due",
  slaBreached: "Had an SLA breach",
};

interface LeadRow {
  _id: string; leadCode: string; name: string; mobile: string; source: string;
  status: string; priority: string; createdAt: string; leadType?: string;
  assignedTo?: { name: string } | null;
  // Set when the list is grouped by customer.
  customerLeadCount?: number;
  // When the customer last got in touch again about this lead.
  lastEnquiryAt?: string;
  // Set when the customer booked on the website after this enquiry.
  booking?: { bookingId?: string; daysAfterEnquiry?: number };
}

function LeadsContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [leads, setLeads] = useState<LeadRow[]>([]);
  const [loading, setLoading] = useState(true);
  // Page, search and filters come from the URL so a refresh or coming back from
  // a lead restores exactly this view.
  const [search, setSearch] = useState(searchParams.get("q") || "");
  const [debouncedSearch, setDebouncedSearch] = useState(searchParams.get("q") || "");
  const [statusFilter, setStatusFilter] = useState(searchParams.get("status") || "");
  const [leadTypeFilter, setLeadTypeFilter] = useState(searchParams.get("leadType") || "");
  // One row per customer (mobile number) unless switched to every lead.
  const [byCustomer, setByCustomer] = useState(searchParams.get("view") !== "all");
  const [totalLeads, setTotalLeads] = useState(0);
  const [day, setDay] = useState(["today", "yesterday"].includes(searchParams.get("day") || "") ? searchParams.get("day")! : "");
  const [dayCounts, setDayCounts] = useState<{ all: number; today: number; yesterday: number } | null>(null);
  const [viewingCustomer, setViewingCustomer] = useState<{ mobile: string; name: string } | null>(null);
  const [quickFilter, setQuickFilter] = useState(
    Object.keys(QUICK_FILTERS).find((k) => searchParams.get(k) === "true") || ""
  );
  const [typeRows, setTypeRows] = useState<LeadTypeRow[]>([]);
  const leadTypes = typeRows.map((t) => t.name);
  const [showTypes, setShowTypes] = useState(false);
  const [typesEditable, setTypesEditable] = useState(true);
  const [canManageTypes, setCanManageTypes] = useState(false);
  const [page, setPage] = useState(Math.max(parseInt(searchParams.get("page") || "1") || 1, 1));
  const [deleting, setDeleting] = useState<LeadRow | null>(null);
  const [losing, setLosing] = useState<LeadRow | null>(null);
  const [loseBusy, setLoseBusy] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [showCreate, setShowCreate] = useState(searchParams.get("create") === "1");
  const [form, setForm] = useState({
    name: "", mobile: "", email: "", source: "Manual", pickupLocation: "",
    dropLocation: "", travelDate: "", vehicleRequirement: "", notes: "", leadType: "",
  });
  const [submitting, setSubmitting] = useState(false);

  const loadLeadTypes = useCallback(() => {
    leadTypesApi.getAll()
      .then(({ data }) => { setTypeRows(data.data || []); setTypesEditable(data.editable !== false); })
      .catch(() => {});
  }, []);

  useEffect(() => { loadLeadTypes(); setCanManageTypes(isSuperAdmin()); }, [loadLeadTypes]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(search.trim()), 350);
    return () => clearTimeout(t);
  }, [search]);

  // Search runs on the server so it covers every page, not just this one.
  const load = useCallback(() => {
    setLoading(true);
    const params: Record<string, string | number> = { page, limit: PAGE_SIZE };
    if (statusFilter) params.status = statusFilter;
    if (leadTypeFilter) params.leadType = leadTypeFilter;
    if (quickFilter) params[quickFilter] = "true";
    if (debouncedSearch) params.search = debouncedSearch;
    if (byCustomer) params.groupByCustomer = "true";
    if (day) params.day = day;
    leadsApi.getAll(params)
      .then(({ data }) => {
        setLeads(data.data || []); setPages(data.pages || 1); setTotal(data.total || 0); setTotalLeads(data.totalLeads ?? data.total ?? 0);
        setDayCounts(data.dayCounts || null);
      })
      .catch(() => toast.error("Failed to load leads"))
      .finally(() => setLoading(false));
  }, [page, statusFilter, leadTypeFilter, quickFilter, debouncedSearch, byCustomer, day]);

  useEffect(() => { load(); }, [load]);

  // Back to page 1 only when a filter actually changes, not on first load.
  const filterKey = [statusFilter, leadTypeFilter, quickFilter, debouncedSearch, byCustomer, day].join("|");
  const lastFilterKey = useRef(filterKey);
  useEffect(() => {
    if (lastFilterKey.current === filterKey) return;
    lastFilterKey.current = filterKey;
    setPage(1);
  }, [filterKey]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (statusFilter) params.set("status", statusFilter);
    if (leadTypeFilter) params.set("leadType", leadTypeFilter);
    if (quickFilter) params.set(quickFilter, "true");
    if (debouncedSearch) params.set("q", debouncedSearch);
    if (!byCustomer) params.set("view", "all");
    if (day) params.set("day", day);
    if (page > 1) params.set("page", String(page));
    const url = `/leads${params.toString() ? `?${params}` : ""}`;
    router.replace(url, { scroll: false });
    rememberListUrl("leads", url);
  }, [statusFilter, leadTypeFilter, quickFilter, debouncedSearch, byCustomer, day, page, router]);

  const clearQuickFilter = () => setQuickFilter("");

  const confirmDelete = async () => {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await leadsApi.remove(deleting._id);
      toast.success(`${deleting.name} deleted`);
      setDeleting(null);
      // Stay on this view; step back a page if that was its last lead.
      if (leads.length === 1 && page > 1) setPage((p) => p - 1);
      else load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete lead");
    } finally {
      setDeleteBusy(false);
    }
  };

  const confirmLost = async (reason: string) => {
    if (!losing) return;
    setLoseBusy(true);
    try {
      await leadsApi.markLost(losing._id, reason);
      toast.success(`${losing.name} marked Lost`);
      setLosing(null);
      // The lead leaves this list; step back a page if that was its last one.
      if (leads.length === 1 && page > 1) setPage((p) => p - 1);
      else load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to mark lead as lost");
    } finally {
      setLoseBusy(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name || !form.mobile) { toast.error("Name and mobile are required"); return; }
    setSubmitting(true);
    try {
      const { data } = await leadsApi.create(form);
      toast.success(data?.merged
        ? `This customer already has an open lead (${data.data?.leadCode}); the enquiry was added to it`
        : "Lead created");
      setShowCreate(false);
      setForm({ name: "", mobile: "", email: "", source: "Manual", pickupLocation: "", dropLocation: "", travelDate: "", vehicleRequirement: "", notes: "", leadType: "" });
      load();
      loadLeadTypes();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to create lead");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-[1500px] space-y-5 pb-20 lg:pb-2">
      <div className="flex items-end justify-between flex-wrap gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#e6531c]">Customer pipeline</p>
          <h1 className="mt-1 text-3xl font-black tracking-tight text-[#191b23]">Leads</h1>
          <p className="mt-1 text-sm text-[#777d89]">
            {byCustomer
              ? <>{total.toLocaleString("en-IN")} customers · {totalLeads.toLocaleString("en-IN")} total enquiries</>
              : <>{total.toLocaleString("en-IN")} total enquiries</>}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canManageTypes && (
            <button onClick={() => setShowTypes(true)} className="flex items-center gap-2 rounded-xl border border-[#dfe2e7] bg-white px-4 py-2.5 text-sm font-bold text-[#4d5360] transition hover:border-[#f15a24]/50 hover:text-[#dc4e1b]">
              <Tags size={16} /> Manage types
            </button>
          )}
          <button onClick={() => setShowCreate(true)} className="flex items-center gap-2 rounded-xl bg-[#f15a24] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#dd4e1b]">
            <Plus size={16} /> Add lead
          </button>
        </div>
      </div>

      <div role="group" aria-label="Filter by day" className="grid grid-cols-3 gap-2 sm:flex">
        {([["", "All leads", "all"], ["today", "Today", "today"], ["yesterday", "Yesterday", "yesterday"]] as const).map(([value, label, key]) => (
          <button key={key} type="button" onClick={() => setDay(value)} aria-pressed={day === value}
            className={`flex flex-col items-center gap-0.5 rounded-xl border px-4 py-2.5 text-sm font-bold transition sm:flex-row sm:gap-2 ${day === value ? "border-[#f15a24] bg-[#f15a24] text-white" : "border-[#e1e3e8] bg-white text-[#4d5360] hover:border-[#f15a24]/50 hover:text-[#dc4e1b]"}`}>
            {label}
            <span className={`rounded-full px-2 py-0.5 text-xs tabular-nums ${day === value ? "bg-white/25" : "bg-[#f3f4f6]"}`}>
              {dayCounts ? dayCounts[key].toLocaleString("en-IN") : "–"}
            </span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap gap-3 rounded-2xl border border-[#e7e9ed] bg-white p-3.5 shadow-[0_2px_8px_rgba(24,28,40,0.025)] sm:p-4">
        <div className="relative flex-1 min-w-[200px]">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9096a2]" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, mobile, lead ID..."
            className="w-full rounded-xl border border-[#e1e3e8] bg-[#fbfbfc] py-2.5 pl-9 pr-3 text-sm outline-none transition focus:border-[#f15a24] focus:bg-white focus:ring-4 focus:ring-[#f15a24]/10" />
        </div>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}
          className="w-full rounded-xl border border-[#e1e3e8] bg-white px-3 py-2.5 text-sm text-[#454b58] outline-none transition focus:border-[#f15a24] focus:ring-4 focus:ring-[#f15a24]/10 sm:w-auto">
          <option value="">All Status</option>
          {STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
        <select value={leadTypeFilter} onChange={(e) => setLeadTypeFilter(e.target.value)} aria-label="Lead type filter"
          className="w-full rounded-xl border border-[#e1e3e8] bg-white px-3 py-2.5 text-sm text-[#454b58] outline-none transition focus:border-[#f15a24] focus:ring-4 focus:ring-[#f15a24]/10 sm:w-auto">
          <option value="">All Lead Types</option>
          <option value="none">Not set</option>
          {leadTypes.map((t) => <option key={t} value={t}>{t}</option>)}
        </select>
        <label className="flex w-full cursor-pointer select-none items-center gap-2 rounded-xl border border-[#e1e3e8] bg-white px-3 py-2.5 text-sm font-semibold text-[#454b58] sm:w-auto">
          <input type="checkbox" checked={byCustomer} onChange={(e) => setByCustomer(e.target.checked)} className="h-4 w-4 accent-[#f15a24]" />
          One row per customer
        </label>
      </div>

      {quickFilter && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#858b97]">Showing:</span>
          <button onClick={clearQuickFilter}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#f15a24]/30 bg-[#fff1e9] px-3 py-1.5 font-bold text-[#db4d16] transition hover:bg-[#ffe4d6]">
            {QUICK_FILTERS[quickFilter]} <X size={12} />
          </button>
        </div>
      )}

      <div className="relative overflow-hidden rounded-2xl border border-[#e7e9ed] bg-white shadow-[0_2px_8px_rgba(24,28,40,0.025)]">
        {/* Keeps the current rows on screen while the next page loads. */}
        {loading && leads.length > 0 && (
          <div className="absolute inset-x-0 top-0 z-20 h-0.5 overflow-hidden bg-[#f15a24]/15"><div className="h-full w-1/3 animate-pulse bg-[#f15a24]" /></div>
        )}
        {loading && leads.length === 0 ? (
          <div className="flex items-center justify-center py-16 text-[#9096a2]"><Loader2 size={20} className="animate-spin text-[#f15a24]" /></div>
        ) : leads.length === 0 ? (
          <div className="py-16 text-center text-sm text-[#858b97]">No leads found</div>
        ) : (
          <div className={loading ? "opacity-60 transition-opacity" : "transition-opacity"}>
          {/* Phones get a card list; the wide table starts at tablet width. */}
          <ul className="divide-y divide-[#eff0f3] md:hidden">
            {leads.map((l, i) => {
              const badge = STATUS_COLORS[l.status] || defaultBadge;
              return (
                <li key={l._id}>
                  <div role="link" tabIndex={0} onClick={() => router.push(`/leads/${l._id}`)}
                    onKeyDown={(e) => { if (e.key === "Enter") router.push(`/leads/${l._id}`); }}
                    className="block cursor-pointer px-4 py-4 transition-colors active:bg-[#fff5ef]">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex min-w-0 items-start gap-3">
                        <span className="serial-number mt-0.5 shrink-0">{(page - 1) * PAGE_SIZE + i + 1}</span>
                        <div className="min-w-0">
                          <p className="truncate font-bold text-[#262a34]">{l.name}</p>
                          <p className="mt-0.5 font-mono text-[11px] text-[#9297a2]">
                            {l.leadCode} · {new Date(l.createdAt).toLocaleDateString("en-IN")}
                          </p>
                          {l.lastEnquiryAt && (
                            <p className="mt-0.5 text-[11px] font-semibold text-[#c24714]">
                              Called again {new Date(l.lastEnquiryAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                            </p>
                          )}
                          {byCustomer && <ViewAllButton lead={l} onOpen={setViewingCustomer} />}
                        </div>
                      </div>
                      <span className="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ backgroundColor: badge.bg, color: badge.text }}>
                        {l.status}
                      </span>
                    </div>

                    <div className="mt-3 flex items-center justify-between gap-3 pl-11">
                      <a href={`tel:${l.mobile}`} onClick={(e) => e.stopPropagation()}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#f5f6f8] px-2.5 py-1.5 text-sm font-semibold text-[#363b47]">
                        <Phone size={13} className="text-[#31945c]" /> {l.mobile}
                      </a>
                      <div className="flex shrink-0 items-center gap-1">
                        {canManageTypes && (
                          <>
                            <button type="button" onClick={(e) => { e.stopPropagation(); setLosing(l); }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Mark ${l.name} as Lost`}
                              className="grid h-8 w-8 place-items-center rounded-lg text-[#c27a1b] hover:bg-[#fff3e6]"><Archive size={15} /></button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); setDeleting(l); }} onKeyDown={(e) => e.stopPropagation()} aria-label={`Delete ${l.name}`}
                              className="grid h-8 w-8 place-items-center rounded-lg text-[#d64a42] hover:bg-[#fdeeee]"><Trash2 size={15} /></button>
                          </>
                        )}
                        <ChevronRight size={18} className="text-[#b3b7c0]" />
                      </div>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-1.5 pl-11 text-[11px] font-semibold">
                      <span className="rounded-md border border-[#e7e9ed] px-2 py-0.5 text-[#626878]">{l.source}</span>
                      <span className={`rounded-md border px-2 py-0.5 ${l.leadType ? "border-[#f15a24]/25 bg-[#fff5ef] text-[#c24714]" : "border-dashed border-[#d9dce2] text-[#9ca1ab]"}`}>
                        {l.leadType || "Type not set"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-md border border-[#e7e9ed] px-2 py-0.5 text-[#626878]">
                        <UserRound size={11} /> {l.assignedTo?.name || "Unassigned"}
                      </span>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="table-scroll hidden overflow-x-auto md:block">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="whitespace-nowrap border-b border-[#e8e9ed] bg-[#f7f8fa] text-left text-[10px] font-bold uppercase tracking-[0.14em] text-[#818794]">
                  <th className="w-12 px-2.5 py-3">S.No</th>
                  <th className="px-2.5 py-3">Lead</th>
                  {byCustomer && <th className="px-2.5 py-3">Leads</th>}
                  <th className="px-2.5 py-3">Mobile</th>
                  <th className="px-2.5 py-3">Source / Type</th>
                  <th className="px-2.5 py-3">Assigned To</th>
                  <th className="px-2.5 py-3">Status</th>
                  <th className="hidden px-2.5 py-3 min-[1400px]:table-cell">Created</th>
                  {canManageTypes && <th className="px-2.5 py-3">Action</th>}
                </tr>
              </thead>
              <tbody>
                {leads.map((l, i) => {
                  const badge = STATUS_COLORS[l.status] || defaultBadge;
                  return (
                    <tr key={l._id} onClick={() => router.push(`/leads/${l._id}`)}
                      className={`cursor-pointer border-b border-[#eff0f3] transition-colors hover:bg-[#fff5ef] ${i % 2 === 1 ? "bg-[#fafbfc]" : "bg-white"}`}>
                      <td className="px-2.5 py-2.5"><span className="serial-number">{(page - 1) * PAGE_SIZE + i + 1}</span></td>
                      <td className="px-2.5 py-2.5">
                        <p className="max-w-[150px] truncate font-bold text-[#262a34] min-[1400px]:max-w-[220px]" title={l.name}>{l.name}</p>
                        <p className="font-mono text-[11px] text-[#9297a2]">{l.leadCode}</p>
                      </td>
                      {byCustomer && (
                        <td className="px-2.5 py-2.5">
                          {(l.customerLeadCount || 1) > 1
                            ? <ViewAllButton lead={l} onOpen={setViewingCustomer} />
                            : <span className="text-xs text-[#9ca1ab]">1</span>}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-2.5 py-2.5 font-medium tabular-nums text-[#363b47]">{l.mobile}</td>
                      <td className="whitespace-nowrap px-2.5 py-2.5 text-xs">
                        <p className="text-[#4A4A6A]">{l.source}</p>
                        {/* Read-only here; it's changed from the lead's own page. */}
                        {l.leadType
                          ? <p className="mt-0.5 font-semibold text-[#c24714]">{l.leadType}</p>
                          : <p className="mt-0.5 text-[#b3b7c0]">Type not set</p>}
                      </td>
                      <td className="max-w-[120px] px-2.5 py-2.5 text-xs leading-snug text-[#4A4A6A]">{l.assignedTo?.name || "Unassigned"}</td>
                      <td className="px-2.5 py-2.5">
                        <span className="whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-bold" style={{ backgroundColor: badge.bg, color: badge.text }}>{l.status}</span>
                        {l.lastEnquiryAt && (
                          <p className="mt-1.5 whitespace-nowrap text-[11px] font-semibold text-[#c24714]">
                            Called again {new Date(l.lastEnquiryAt).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}
                          </p>
                        )}
                        {l.booking?.bookingId && (
                          <p className="mt-1.5 whitespace-nowrap text-[11px] font-semibold text-[#1f7a43]" title={l.booking.bookingId}>
                            Booked {l.booking.daysAfterEnquiry ? `after ${l.booking.daysAfterEnquiry}d` : "same day"}
                          </p>
                        )}
                        {/* The Created column is hidden on narrower screens; the date sits under the status. */}
                        <p className="mt-1.5 text-[11px] text-[#9090A8] min-[1400px]:hidden">{new Date(l.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" })}</p>
                      </td>
                      <td className="hidden whitespace-nowrap px-2.5 py-2.5 text-[#9090A8] text-xs min-[1400px]:table-cell">{new Date(l.createdAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "2-digit" })}</td>
                      {canManageTypes && (
                        <td className="px-2.5 py-2.5">
                          <div className="flex items-center gap-1">
                            <button type="button" onClick={(e) => { e.stopPropagation(); setLosing(l); }} aria-label={`Mark ${l.name} as Lost`} title="Mark as Lost"
                              className="grid h-8 w-8 place-items-center rounded-lg text-[#c27a1b] transition hover:bg-[#fff3e6]"><Archive size={15} /></button>
                            <button type="button" onClick={(e) => { e.stopPropagation(); setDeleting(l); }} aria-label={`Delete ${l.name}`} title="Delete lead"
                              className="grid h-8 w-8 place-items-center rounded-lg text-[#d64a42] transition hover:bg-[#fdeeee]"><Trash2 size={15} /></button>
                          </div>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          </div>
        )}
        <Pagination page={page} pages={pages} total={total} pageSize={PAGE_SIZE} onChange={setPage} label={byCustomer ? "customers" : "leads"} />
      </div>

      {showCreate && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center px-4 overflow-y-auto py-8">
          <div className="bg-white rounded-2xl p-6 max-w-lg w-full shadow-2xl my-auto">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-bold text-[#0F0F1A] text-lg">Add Lead</h3>
              <button onClick={() => setShowCreate(false)} className="text-[#9090A8] hover:text-[#0F0F1A]"><X size={20} /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input required placeholder="Customer Name" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none" />
                <input required placeholder="Mobile Number" value={form.mobile} onChange={(e) => setForm((f) => ({ ...f, mobile: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none" />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input type="email" placeholder="Email (optional)" value={form.email} onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none" />
                <select value={form.source} onChange={(e) => setForm((f) => ({ ...f, source: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none bg-white">
                  {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input placeholder="Pickup Location" value={form.pickupLocation} onChange={(e) => setForm((f) => ({ ...f, pickupLocation: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none" />
                <input placeholder="Drop Location" value={form.dropLocation} onChange={(e) => setForm((f) => ({ ...f, dropLocation: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none" />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input type="date" value={form.travelDate} onChange={(e) => setForm((f) => ({ ...f, travelDate: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none" />
                <input placeholder="Vehicle Requirement" value={form.vehicleRequirement} onChange={(e) => setForm((f) => ({ ...f, vehicleRequirement: e.target.value }))}
                  className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none" />
              </div>
              <select aria-label="Lead Type" value={form.leadType} onChange={(e) => setForm((f) => ({ ...f, leadType: e.target.value }))}
                className="w-full border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none bg-white">
                <option value="">Lead Type (optional)</option>
                {leadTypes.map((t) => <option key={t} value={t}>{t}</option>)}
              </select>
              <textarea placeholder="Notes" rows={2} value={form.notes} onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                className="w-full border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2.5 text-sm outline-none resize-none" />
              <div className="flex gap-3 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="flex-1 py-3 rounded-xl border-2 border-[#E4E5EF] font-bold text-sm text-[#4A4A6A]">Cancel</button>
                <button type="submit" disabled={submitting} className="flex-1 py-3 rounded-xl bg-[#E8540A] hover:bg-[#c94508] text-white font-bold text-sm disabled:opacity-60">
                  {submitting ? "Creating..." : "Create Lead"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {viewingCustomer && (
        <CustomerLeadsModal mobile={viewingCustomer.mobile} name={viewingCustomer.name} onClose={() => setViewingCustomer(null)} />
      )}

      {losing && (
        <MarkLostDialog name={losing.name} leadCode={losing.leadCode} busy={loseBusy} onConfirm={confirmLost} onCancel={() => setLosing(null)} />
      )}

      {deleting && (
        <ConfirmDialog
          title="Delete this lead?"
          message={<><span className="font-bold text-[#262a34]">{deleting.name}</span> ({deleting.leadCode}) will be removed from all lists and counts. Its history is kept.</>}
          busy={deleteBusy}
          onConfirm={confirmDelete}
          onCancel={() => setDeleting(null)}
        />
      )}

      {showTypes && (
        <LeadTypesManager
          types={typeRows}
          editable={typesEditable}
          onChanged={() => { loadLeadTypes(); load(); }}
          onClose={() => setShowTypes(false)}
        />
      )}
    </div>
  );
}

export default function LeadsPage() {
  return (
    <Suspense fallback={null}>
      <LeadsContent />
    </Suspense>
  );
}

// Shown on a customer's row when they have more than one lead.
function ViewAllButton({ lead, onOpen }: { lead: LeadRow; onOpen: (c: { mobile: string; name: string }) => void }) {
  if (!lead.customerLeadCount || lead.customerLeadCount < 2) return null;
  return (
    <button type="button"
      onClick={(e) => { e.stopPropagation(); onOpen({ mobile: lead.mobile, name: lead.name }); }}
      onKeyDown={(e) => e.stopPropagation()}
      title={`See all ${lead.customerLeadCount} leads from this customer`}
      aria-label={`View all ${lead.customerLeadCount} leads`}
      className="mt-1 inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border border-[#f15a24]/30 bg-[#fff1e9] px-2.5 py-1 text-[11px] font-bold text-[#db4d16] transition hover:bg-[#ffe4d6] md:mt-0">
      {/* Count only on narrower desktops, so the table fits without scrolling sideways. */}
      <Layers size={12} /> <span className="md:hidden min-[1400px]:inline">View all ({lead.customerLeadCount})</span>
      <span className="hidden md:inline min-[1400px]:hidden">{lead.customerLeadCount}</span>
    </button>
  );
}
