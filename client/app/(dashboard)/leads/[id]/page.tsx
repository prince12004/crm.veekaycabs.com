"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Phone, MessageCircle, StickyNote, Loader2, Clock, User as UserIcon, Trash2, Archive } from "lucide-react";
import toast from "react-hot-toast";
import { leadsApi, leadTypesApi, usersApi } from "@/lib/api";
import { getCrmUser } from "@/lib/auth";
import { ACTIVE_STATUSES, REASON_REQUIRED, SUPER_ADMIN_REVIEW } from "@/lib/leadOptions";
import LeadTypeSelect from "@/components/LeadTypeSelect";
import ConfirmDialog from "@/components/ConfirmDialog";
import MarkLostDialog from "@/components/MarkLostDialog";
import { lastList } from "@/lib/listState";

interface SalespersonOption { _id: string; name: string; isActive: boolean; role: string; }

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const user = getCrmUser();
  const [lead, setLead] = useState<any>(null);
  const [activities, setActivities] = useState<any[]>([]);
  const [otherLeads, setOtherLeads] = useState<any[]>([]);
  const [pastBookings, setPastBookings] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [salespersons, setSalespersons] = useState<SalespersonOption[]>([]);
  const [noteText, setNoteText] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [confirmingLost, setConfirmingLost] = useState(false);
  const [loseBusy, setLoseBusy] = useState(false);
  // Where "Back" goes: the list (with its page, search and filters) this lead was opened from.
  const [back, setBack] = useState({ url: "/leads", label: "Back to Leads" });
  useEffect(() => { setBack(lastList()); }, []);
  const [leadTypes, setLeadTypes] = useState<string[]>([]);

  const load = useCallback(() => {
    setLoading(true);
    leadsApi.getById(id)
      .then(({ data }) => {
        setLead(data.data.lead);
        setActivities(data.data.activities || []);
        setOtherLeads(data.data.otherLeadsForMobile || []);
        setPastBookings(data.data.pastBookings || []);
        setFollowUp(data.data.lead.nextFollowUpAt ? data.data.lead.nextFollowUpAt.slice(0, 16) : "");
      })
      .catch(() => toast.error("Failed to load lead"))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    leadTypesApi.getAll().then(({ data }) => setLeadTypes((data.data || []).map((t: { name: string }) => t.name))).catch(() => {});
  }, []);

  useEffect(() => {
    if (user?.role === "super_admin") {
      usersApi.getAll().then(({ data }) => setSalespersons(data.data.filter((u: any) => u.role === "salesperson"))).catch(() => {});
    }
  }, [user?.role]);

  const handleStatusChange = async (newStatus: string) => {
    let reason: string | undefined;
    if (REASON_REQUIRED.includes(newStatus)) {
      reason = window.prompt(`Why is this lead "${newStatus}"?`) || "";
      if (!reason.trim()) { toast.error("A reason is required"); return; }
    }
    setSavingStatus(true);
    try {
      const { data } = await leadsApi.update(id, { status: newStatus, reason });
      // A salesperson can't open a lead once it's Lost or sent to Super Admin,
      // so they go back to the exact list view they came from. Super Admin
      // stays here and sees the lead update in place.
      if (user?.role !== "super_admin" && (newStatus === "Lost" || SUPER_ADMIN_REVIEW.includes(newStatus))) {
        if (newStatus === "Lost") toast.success("Lead marked Lost and moved to Lost Leads");
        else if (newStatus === "Interested" && !data.notification?.sent) {
          toast.error("Lead moved to Super Admin, but the WhatsApp alert could not be sent");
        } else {
          toast.success("Lead sent to Super Admin for review");
        }
        router.push(back.url);
        return;
      }
      toast.success(newStatus === "Lost" ? "Lead marked Lost" : "Status updated");
      toast.success("Status updated");
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update status");
    } finally {
      setSavingStatus(false);
    }
  };

  const handleMarkLost = async (reason: string) => {
    setLoseBusy(true);
    try {
      await leadsApi.markLost(id, reason);
      toast.success("Lead marked Lost");
      setConfirmingLost(false);
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to mark lead as lost");
    } finally {
      setLoseBusy(false);
    }
  };

  const handleDelete = async () => {
    setDeleteBusy(true);
    try {
      await leadsApi.remove(id);
      toast.success("Lead deleted");
      router.push(back.url);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete lead");
      setDeleteBusy(false);
    }
  };

  const handleAssign = async (salespersonId: string) => {
    if (!salespersonId) return;
    try {
      await leadsApi.assign(id, salespersonId);
      toast.success("Lead assigned");
      load();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to assign");
    }
  };

  const handleActivity = async (type: "call" | "whatsapp" | "note") => {
    const message = type === "note" ? noteText : window.prompt(`${type === "call" ? "Call" : "WhatsApp"} notes (optional)`) || "";
    if (type === "note" && !noteText.trim()) { toast.error("Enter a note"); return; }
    try {
      await leadsApi.addActivity(id, { type, message });
      toast.success("Logged");
      if (type === "note") setNoteText("");
      load();
    } catch {
      toast.error("Failed to log activity");
    }
  };

  const handleFollowUpSave = async () => {
    if (!followUp) return;
    try {
      await leadsApi.update(id, { nextFollowUpAt: new Date(followUp).toISOString() });
      toast.success("Follow-up scheduled");
      load();
    } catch {
      toast.error("Failed to schedule follow-up");
    }
  };

  if (loading || !lead) {
    return <div className="flex items-center justify-center py-20"><Loader2 size={24} className="animate-spin text-[#E8540A]" /></div>;
  }

  const isLost = lead.status === "Lost";
  // An older status stays visible on the lead it's on, but can't be picked again.
  const statusOptions = ACTIVE_STATUSES.includes(lead.status) ? ACTIVE_STATUSES : [lead.status, ...ACTIVE_STATUSES];
  const slaActive = lead.assignedTo && !lead.firstActionAt && lead.status !== "Booking Confirmed" && ![...SUPER_ADMIN_REVIEW, "Lost", "Cancelled"].includes(lead.status);

  return (
    <div className="crm-detail-theme mx-auto min-h-full w-full max-w-none space-y-5 pb-20 lg:pb-2">
      <button onClick={() => router.push(back.url)} className="flex items-center gap-1.5 text-sm text-[#4A4A6A] hover:text-[#E8540A]">
        <ArrowLeft size={15} /> {back.label}
      </button>

      {isLost && (
        <div className="rounded-2xl border border-[#FECACA] bg-[#FEF2F2] px-5 py-3 text-sm text-[#991B1B]">
          <span className="font-bold">Lost lead.</span> {lead.reason ? `Reason: ${lead.reason}. ` : ""}Pick another status to bring it back to the leads list.
        </div>
      )}

      {lead.booking?.bookingId && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 rounded-2xl border border-[#bbe5c8] bg-[#effaf3] px-5 py-3 text-sm text-[#1f6b3a]">
          <span className="font-bold">Booked on the website · {lead.booking.bookingId}</span>
          <span>
            {new Date(lead.booking.bookedAt).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}
            {" · "}{lead.booking.daysAfterEnquiry === 0 ? "same day as the enquiry" : `${lead.booking.daysAfterEnquiry} ${lead.booking.daysAfterEnquiry === 1 ? "day" : "days"} after the enquiry`}
            {lead.booking.amount ? ` · ₹${Number(lead.booking.amount).toLocaleString("en-IN")}` : ""}
            {lead.booking.status === "cancelled" ? " · booking since cancelled" : ""}
          </span>
        </div>
      )}

      <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-[#9090A8] text-xs font-mono">{lead.leadCode}</p>
          <h1 className="text-xl font-black text-[#0F0F1A]">{lead.name}</h1>
          <p className="text-[#4A4A6A] text-sm">{lead.mobile} {lead.email ? `· ${lead.email}` : ""}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {slaActive && lead.slaDeadline && (
            <div className="flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-full bg-[#FEF3C7] text-[#92400E]">
              <Clock size={12} /> SLA due {new Date(lead.slaDeadline).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}
            </div>
          )}
          <select value={lead.status} disabled={savingStatus} onChange={(e) => handleStatusChange(e.target.value)}
            className="border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2 text-sm font-semibold outline-none bg-white">
            {statusOptions.map((s) => <option key={s} value={s} disabled={!ACTIVE_STATUSES.includes(s)}>{s}</option>)}
          </select>
          {user?.role === "super_admin" && !isLost && (
            <button onClick={() => setConfirmingLost(true)} className="flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#f0d9b5] px-3 py-2 text-sm font-semibold text-[#c27a1b] transition hover:bg-[#fff3e6]">
              <Archive size={14} /> Mark Lost
            </button>
          )}
          {user?.role === "super_admin" && (
            <button onClick={() => setConfirmingDelete(true)} className="flex items-center gap-1.5 rounded-xl border-[1.5px] border-[#f5c2c2] px-3 py-2 text-sm font-semibold text-[#d64a42] transition hover:bg-[#fdeeee]">
              <Trash2 size={14} /> Delete
            </button>
          )}
        </div>
      </div>

      {confirmingLost && (
        <MarkLostDialog name={lead.name} leadCode={lead.leadCode} busy={loseBusy} onConfirm={handleMarkLost} onCancel={() => setConfirmingLost(false)} />
      )}

      {confirmingDelete && (
        <ConfirmDialog
          title="Delete this lead?"
          message={<><span className="font-bold text-[#262a34]">{lead.name}</span> ({lead.leadCode}) will be removed from all lists and counts. Its history is kept.</>}
          busy={deleteBusy}
          onConfirm={handleDelete}
          onCancel={() => setConfirmingDelete(false)}
        />
      )}

      <div className="grid md:grid-cols-3 gap-5">
        <div className="md:col-span-2 space-y-5">
          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
            <h3 className="font-bold text-[#0F0F1A] text-sm mb-4">Trip Details</h3>
            <div className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div><p className="text-[#9090A8] text-xs">Source</p><p className="font-semibold text-[#0F0F1A]">{lead.source}</p></div>
              <div><p className="text-[#9090A8] text-xs">Priority</p><p className="font-semibold text-[#0F0F1A]">{lead.priority}</p></div>
              <div>
                <p className="text-[#9090A8] text-xs">Lead Type</p>
                <LeadTypeSelect
                  leadId={lead._id}
                  value={lead.leadType}
                  types={leadTypes}
                  onSaved={(leadType) => setLead((l: any) => ({ ...l, leadType }))}
                  className="mt-1 w-full max-w-[240px] rounded-lg border border-[#E4E5EF] bg-white px-2 py-1 text-sm font-semibold text-[#0F0F1A] outline-none focus:border-[#E8540A]"
                />
              </div>
              {(lead.utm?.campaign || lead.utm?.term) && (
                <div><p className="text-[#9090A8] text-xs">Campaign / Keyword</p><p className="font-semibold text-[#0F0F1A]">{[lead.utm.campaign, lead.utm.term].filter(Boolean).join(" · ")}</p></div>
              )}
              <div><p className="text-[#9090A8] text-xs">Pickup</p><p className="font-semibold text-[#0F0F1A]">{lead.pickupLocation || "—"}</p></div>
              <div><p className="text-[#9090A8] text-xs">Drop</p><p className="font-semibold text-[#0F0F1A]">{lead.dropLocation || "—"}</p></div>
              <div><p className="text-[#9090A8] text-xs">Travel Date</p><p className="font-semibold text-[#0F0F1A]">{lead.travelDate ? new Date(lead.travelDate).toLocaleDateString("en-IN") : "—"}</p></div>
              <div><p className="text-[#9090A8] text-xs">Vehicle</p><p className="font-semibold text-[#0F0F1A]">{lead.vehicleRequirement || "—"}</p></div>
            </div>
            {lead.notes && <p className="text-sm text-[#4A4A6A] mt-4 bg-[#F8F9FC] rounded-xl p-3">{lead.notes}</p>}
          </div>

          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
            <h3 className="font-bold text-[#0F0F1A] text-sm mb-4">Quick Actions</h3>
            <div className="flex flex-wrap gap-2 mb-4">
              <button onClick={() => handleActivity("call")} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#D1FAE5] text-[#065F46] text-xs font-bold">
                <Phone size={13} /> Log Call
              </button>
              <button onClick={() => handleActivity("whatsapp")} className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                <MessageCircle size={13} /> Log WhatsApp
              </button>
            </div>
            <div className="flex gap-2">
              <input value={noteText} onChange={(e) => setNoteText(e.target.value)} placeholder="Add a note..."
                className="flex-1 border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2 text-sm outline-none" />
              <button onClick={() => handleActivity("note")} className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#E8540A] text-white text-xs font-bold transition-colors hover:bg-[#c94508]">
                <StickyNote size={13} /> Add
              </button>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
            <h3 className="font-bold text-[#0F0F1A] text-sm mb-4">Activity Timeline</h3>
            {activities.length === 0 ? (
              <p className="text-[#9090A8] text-sm">No activity yet.</p>
            ) : (
              <div className="space-y-3">
                {activities.map((a, index) => (
                  <div key={a._id} className="flex gap-3 text-sm border-b border-[#F1F2F7] pb-3 last:border-0">
                    <span className="serial-number shrink-0">{index + 1}</span>
                    <div>
                      <p className="text-[#0F0F1A]">{a.message || a.type}</p>
                      <p className="text-[#9090A8] text-xs">{a.by?.name || "System"} · {new Date(a.createdAt).toLocaleString("en-IN")}</p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-5">
          {user?.role === "super_admin" && (
            <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
              <h3 className="font-bold text-[#0F0F1A] text-sm mb-3 flex items-center gap-1.5"><UserIcon size={14} /> Assignment</h3>
              <p className="text-xs text-[#9090A8] mb-2">Currently: {lead.assignedTo?.name || "Unassigned"}</p>
              <select defaultValue="" onChange={(e) => handleAssign(e.target.value)}
                className="w-full border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2 text-sm outline-none bg-white">
                <option value="">{lead.assignedTo ? "Reassign to..." : "Assign to..."}</option>
                {salespersons.map((s) => <option key={s._id} value={s._id} disabled={!s.isActive}>{s.name}{!s.isActive ? " (inactive)" : ""}</option>)}
              </select>
            </div>
          )}

          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
            <h3 className="font-bold text-[#0F0F1A] text-sm mb-3">Next Follow-up</h3>
            <input type="datetime-local" value={followUp} onChange={(e) => setFollowUp(e.target.value)}
              className="w-full border-[1.5px] border-[#E4E5EF] focus:border-[#E8540A] rounded-xl px-3 py-2 text-sm outline-none mb-2" />
            <button onClick={handleFollowUpSave} className="w-full py-2 rounded-xl bg-[#E8540A] text-white text-xs font-bold transition-colors hover:bg-[#c94508]">Save</button>
          </div>

          <div className="bg-white rounded-2xl border border-[#E4E5EF] p-5">
            <h3 className="font-bold text-[#0F0F1A] text-sm mb-3">Customer History</h3>
            {otherLeads.length === 0 && pastBookings.length === 0 ? (
              <p className="text-[#9090A8] text-xs">No previous leads or bookings for this number.</p>
            ) : (
              <div className="space-y-2 text-xs">
                {otherLeads.map((l, index) => (
                  <p key={l._id} className="flex items-center gap-2 text-[#4A4A6A]"><span className="serial-number">{index + 1}</span><span>Lead {l.leadCode} — {l.status} ({new Date(l.createdAt).toLocaleDateString("en-IN")})</span></p>
                ))}
                {pastBookings.map((b, index) => (
                  <p key={b._id} className="flex items-center gap-2 font-semibold text-[#065F46]"><span className="serial-number">{index + 1}</span><span>Booking {b.bookingId} — Rs. {b.totalAmount?.toLocaleString("en-IN")}</span></p>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
