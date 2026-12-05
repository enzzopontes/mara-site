"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2 } from "lucide-react";
import { AddressFlow } from "@/components/MapAddressPicker/AddressFlow";
import { sanitizeReturnUrl } from "@/lib/security-auth";
import { DesktopHeaderB, DesktopFooterB } from "@/components/desktop-b-chrome";

function SelecionarEnderecoContent() {
  const searchParams = useSearchParams();
  const redirectTo = sanitizeReturnUrl(searchParams.get("redirect"), "/cardapio");

  return (
    <>
      <DesktopHeaderB />
      {/* Desktop: fluxo dentro de um card central de 640px entre o header e o rodapé B. */}
      <div className="min-h-screen w-full bg-[#FAF8F5] flex justify-center max-lg:bg-b-cream lg:min-h-0 lg:bg-b-cream lg:px-6 lg:-mt-[46px] lg:pt-[102px] lg:pb-14">
        <div className="w-full max-w-lg min-h-screen bg-white shadow-xl flex flex-col lg:max-w-[720px] lg:bg-b-cream lg:min-h-0 lg:overflow-hidden lg:rounded-[28px] lg:shadow-b-card">
          <AddressFlow redirectUrl={redirectTo} />
        </div>
      </div>
      <DesktopFooterB />
    </>
  );
}

export default function SelecionarEnderecoPage() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-full items-center justify-center bg-[#FAF8F5] max-lg:bg-b-cream">
          <div className="flex flex-col items-center gap-3">
            <Loader2 className="h-8 w-8 animate-spin text-[#E59500] max-lg:text-b-red" />
            <p className="text-sm font-semibold text-slate-600 max-lg:text-b-ink-secondary">
              Carregando endereço...
            </p>
          </div>
        </div>
      }
    >
      <SelecionarEnderecoContent />
    </Suspense>
  );
}
