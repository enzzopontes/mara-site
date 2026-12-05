"use client";

import React, { useEffect, useRef } from "react";
import { Address } from "@/lib/addresses-manager";
import { AddressFlow } from "@/components/MapAddressPicker/AddressFlow";

interface AddressModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAddressSelect?: (address: Address) => void;
}

export function AddressModal({ isOpen, onClose, onAddressSelect }: AddressModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      document.body.dataset.addressModalOpen = "true";
      window.dispatchEvent(new CustomEvent("address-modal-state", { detail: { active: true } }));
    } else {
      delete document.body.dataset.addressModalOpen;
      window.dispatchEvent(new CustomEvent("address-modal-state", { detail: { active: false } }));
    }

    return () => {
      delete document.body.dataset.addressModalOpen;
      window.dispatchEvent(new CustomEvent("address-modal-state", { detail: { active: false } }));
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      const hasNestedDialog = Array.from(
        document.querySelectorAll('[role="dialog"], [role="alertdialog"], [data-nested-dialog="true"]')
      ).some((el) => el !== dialogRef.current);
      if (hasNestedDialog) return;
      onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center backdrop-blur-xs transition-opacity p-0 sm:p-4 bg-[rgba(36,18,10,0.5)]"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
        className="flex h-[92vh] sm:h-[680px] w-full sm:max-w-md lg:max-w-[720px] lg:h-[min(780px,90vh)] lg:rounded-[28px] flex-col overflow-hidden rounded-t-[28px] sm:rounded-3xl shadow-2xl transition-all bg-b-cream"
      >
        <AddressFlow
          isModal={true}
          onClose={onClose}
          onSuccess={(addr) => {
            if (onAddressSelect) onAddressSelect(addr);
            onClose();
          }}
        />
      </div>
    </div>
  );
}

export default AddressModal;
