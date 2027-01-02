import React from "react";
import { POLICY_VERSION } from "../water-factory/TermsAndPolicy";

export function PolicyConsentCheckbox({
  checked,
  onChange,
  onOpenPolicy,
  actionLabel = "creating this workspace",
}) {
  return (
    <div className="space-y-1.5">
      <label className="flex items-start gap-2.5 cursor-pointer select-none text-xs text-[#344542] dark:text-[#D1DDD9]">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          required
          className="mt-0.5 h-4 w-4 rounded border-[#DDE3DA] dark:border-[#263A42] text-[#0B3B45] focus:ring-[#0B3B45] shrink-0"
        />
        <span className="leading-relaxed">
          By {actionLabel}, I confirm that I am authorized by my organization
          and agree to the{" "}
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              onOpenPolicy?.();
            }}
            className="font-semibold text-[#0B3B45] dark:text-cyan-300 underline hover:opacity-80"
          >
            Terms of Service &amp; Privacy Notice
          </button>{" "}
          (v.{POLICY_VERSION}), including branch limits, School SMS/WhatsApp
          and data-bundle charges, scheduled-message and 90-day history terms,
          and the organization's responsibilities for student records.
        </span>
      </label>
    </div>
  );
}
