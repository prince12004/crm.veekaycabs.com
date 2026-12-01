"use client";

import { Loader2, Trash2 } from "lucide-react";

interface Props {
  title: string;
  message: React.ReactNode;
  confirmLabel?: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

// Confirmation popup for destructive actions such as deleting a lead.
export default function ConfirmDialog({ title, message, confirmLabel = "Delete", busy, onConfirm, onCancel }: Props) {
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 px-4" onClick={busy ? undefined : onCancel}>
      <div role="alertdialog" aria-labelledby="confirm-title" onClick={(e) => e.stopPropagation()}
        className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-2xl">
        <span className="grid h-11 w-11 place-items-center rounded-xl bg-[#fdeeee] text-[#d64a42]"><Trash2 size={20} /></span>
        <h3 id="confirm-title" className="mt-4 text-lg font-black text-[#191b23]">{title}</h3>
        <div className="mt-2 text-sm leading-6 text-[#747987]">{message}</div>
        <div className="mt-5 flex gap-3">
          <button type="button" onClick={onCancel} disabled={busy} className="flex-1 rounded-xl border-2 border-[#E4E5EF] py-2.5 text-sm font-bold text-[#4A4A6A] disabled:opacity-50">Cancel</button>
          <button type="button" onClick={onConfirm} disabled={busy}
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#d64a42] py-2.5 text-sm font-bold text-white hover:bg-[#bf3f38] disabled:opacity-60">
            {busy && <Loader2 size={15} className="animate-spin" />} {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
