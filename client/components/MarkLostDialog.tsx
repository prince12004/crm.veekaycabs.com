"use client";

import { useState } from "react";
import { Archive, Loader2 } from "lucide-react";

interface Props {
  name: string;
  leadCode: string;
  busy?: boolean;
  onConfirm: (reason: string) => void;
  onCancel: () => void;
}

// Asks why a lead is lost, then marks it from the screen it was clicked on.
export default function MarkLostDialog({ name, leadCode, busy, onConfirm, onCancel }: Props) {
  const [reason, setReason] = useState("");
  const ready = reason.trim().length > 0;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4" onClick={busy ? undefined : onCancel}>
      <form role="dialog" aria-labelledby="lost-title" onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => { e.preventDefault(); if (ready && !busy) onConfirm(reason.trim()); }}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#fff3e6] text-[#c27a1b]"><Archive size={20} /></span>
        <h3 id="lost-title" className="mt-4 text-lg font-black text-[#191b23]">Mark this lead as Lost?</h3>
        <p className="mt-2 text-sm leading-6 text-[#747987]">
          <span className="font-bold text-[#262a34]">{name}</span> ({leadCode}) moves to Lost Leads and leaves the main list.
        </p>
        <label className="mt-4 block text-xs font-bold text-[#4A4A6A]">Reason</label>
        <textarea autoFocus value={reason} onChange={(e) => setReason(e.target.value)} maxLength={300} rows={3}
          placeholder="Why was this lead lost?"
          className="mt-1 w-full resize-none rounded-xl border-[1.5px] border-[#E4E5EF] px-3 py-2 text-sm outline-none focus:border-[#E8540A]" />
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="flex-1 rounded-xl border-2 border-[#E4E5EF] py-2.5 text-sm font-bold text-[#4A4A6A] disabled:opacity-50">Cancel</button>
          <button type="submit" disabled={!ready || busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#c27a1b] py-2.5 text-sm font-bold text-white hover:bg-[#a96816] disabled:opacity-50">
            {busy && <Loader2 size={15} className="animate-spin" />} Mark Lost
          </button>
        </div>
      </form>
    </div>
  );
}
