"use client";

import React, { useCallback, useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@/lib/zod-resolver";
import { ChevronLeft, Info, Loader2 } from "lucide-react";
import {
  manualAddressSchema,
  maskCep,
  isValidCep,
  cepDigits,
  parseViaCep,
  isDeliveryCity,
  DELIVERY_CITY,
  DELIVERY_UF,
  type ManualAddressValues,
} from "@/lib/address-fallback";

export interface ManualAddressFormProps {
  isSaving: boolean;
  onBack: () => void;
  onSubmit: (values: ManualAddressValues) => void | Promise<void>;
  /** Mostra o aviso de que o mapa não carregou. */
  showMapNotice?: boolean;
}

type CepStatus = "idle" | "loading" | "found" | "not-found" | "offline" | "out-of-area";

const inputBase =
  "w-full min-h-[48px] px-3.5 rounded-2xl border bg-white text-base text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#E59500]/40 focus:border-[#E59500] disabled:opacity-60 max-lg:text-b-ink lg:text-b-ink max-lg:placeholder:text-b-ink-muted lg:placeholder:text-b-ink-muted max-lg:focus:ring-b-red/40 lg:focus:ring-b-red/40 max-lg:focus:border-b-red lg:focus:border-b-red";

export const ManualAddressForm: React.FC<ManualAddressFormProps> = ({
  isSaving,
  onBack,
  onSubmit,
  showMapNotice = true,
}) => {
  const {
    register,
    handleSubmit,
    setValue,
    watch,
    setFocus,
    formState: { errors },
  } = useForm<ManualAddressValues>({
    resolver: zodResolver(manualAddressSchema),
    defaultValues: {
      cep: "",
      street: "",
      number: "",
      semNumero: false,
      neighborhood: "",
      complement: "",
      semComplemento: false,
      reference_point: "",
    },
  });

  const [cepStatus, setCepStatus] = useState<CepStatus>("idle");
  const cepAbortRef = useRef<AbortController | null>(null);
  const semNumero = watch("semNumero");
  const semComplemento = watch("semComplemento");

  const lookupCep = useCallback(
    async (digits: string) => {
      cepAbortRef.current?.abort();
      const controller = new AbortController();
      cepAbortRef.current = controller;
      const timer = setTimeout(() => controller.abort(), 6000);
      setCepStatus("loading");
      try {
        const res = await fetch(`https://viacep.com.br/ws/${digits}/json/`, {
          signal: controller.signal,
        });
        if (!res.ok) throw new Error("http");
        const found = parseViaCep(await res.json());
        if (!found) {
          setCepStatus("not-found");
          return;
        }
        if (!isDeliveryCity(found.city, found.state)) {
          setCepStatus("out-of-area");
          return;
        }
        if (found.street) setValue("street", found.street, { shouldValidate: true });
        if (found.neighborhood) {
          setValue("neighborhood", found.neighborhood, { shouldValidate: true });
        }
        setCepStatus("found");
        setFocus(found.street ? "number" : "street");
      } catch {
        if (cepAbortRef.current === controller) setCepStatus("offline");
      } finally {
        clearTimeout(timer);
      }
    },
    [setValue, setFocus]
  );

  const cepField = register("cep");

  const cepMessage: Record<Exclude<CepStatus, "idle" | "loading">, string> = {
    found: "CEP encontrado. Confira os dados abaixo.",
    "not-found": "CEP não encontrado. Preencha o endereço manualmente.",
    offline: "Não deu para buscar o CEP agora. Preencha o endereço manualmente.",
    "out-of-area": "Esse CEP é de outra cidade. Entregamos apenas em Iacanga - SP.",
  };

  return (
    <div className="flex flex-col h-full min-h-0 flex-1 bg-white lg:bg-b-cream lg:font-b-body">
      <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-slate-100 shrink-0 max-lg:border-(--b-border) lg:border-(--b-border) lg:bg-b-cream lg:justify-start lg:gap-3 lg:px-7 lg:pt-6 lg:border-b-0">
        <button
          type="button"
          onClick={onBack}
          className="p-2 -m-2 text-[#E59500] hover:opacity-80 active:scale-95 transition-all cursor-pointer max-lg:text-b-red lg:text-b-red"
          aria-label="Voltar"
        >
          <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
        </button>
        <h1 className="text-[13px] font-extrabold tracking-wider text-slate-800 uppercase lg:flex-1 lg:normal-case max-lg:text-b-ink lg:text-b-ink max-lg:font-b-display lg:font-b-display max-lg:font-black lg:font-black max-lg:text-base lg:text-[26px] lg:leading-8 max-lg:tracking-[0.4px] lg:tracking-[0.4px]">
          Endereço de entrega
        </h1>
        <div className="w-6 lg:hidden" />
      </div>

      <form
        noValidate
        onSubmit={handleSubmit((v) => {
          if (cepStatus === "out-of-area") {
            setFocus("cep");
            return;
          }
          return onSubmit(v);
        })}
        className="flex-1 overflow-y-auto px-4 py-4 space-y-4 lg:px-7"
      >
        {showMapNotice && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-2xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-sm text-amber-900 max-lg:bg-[#FFF0C2] lg:bg-[#FFF0C2]"
          >
            <Info className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <p>Não conseguimos carregar o mapa agora. Digite seu endereço abaixo.</p>
          </div>
        )}

        {/* CEP */}
        <div className="space-y-1.5">
          <label htmlFor="addr-cep" className="text-sm font-bold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            CEP <span className="font-normal text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">(opcional)</span>
          </label>
          <div className="relative">
            <input
              id="addr-cep"
              type="text"
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              maxLength={9}
              aria-invalid={Boolean(errors.cep)}
              aria-describedby="addr-cep-msg"
              className={`${inputBase} ${errors.cep ? "border-red-400" : "border-slate-200 max-lg:border-(--b-border) lg:border-(--b-border)"}`}
              {...cepField}
              onChange={(e) => {
                const masked = maskCep(e.target.value);
                e.target.value = masked;
                cepField.onChange(e);
                if (isValidCep(masked)) {
                  void lookupCep(cepDigits(masked));
                } else {
                  cepAbortRef.current?.abort();
                  setCepStatus("idle");
                }
              }}
            />
            {cepStatus === "loading" && (
              <Loader2
                className="absolute right-3.5 top-1/2 -translate-y-1/2 w-4 h-4 animate-spin text-[#E59500] max-lg:text-b-red lg:text-b-red"
                aria-hidden="true"
              />
            )}
          </div>
          <p
            id="addr-cep-msg"
            aria-live="polite"
            className={`text-xs min-h-4 ${
              cepStatus === "found" ? "text-emerald-700" : cepStatus === "out-of-area" ? "text-red-600" : "text-slate-500 max-lg:text-b-ink-secondary lg:text-b-ink-secondary"
            }`}
          >
            {errors.cep?.message ||
              (cepStatus === "loading"
                ? "Buscando CEP..."
                : cepStatus !== "idle"
                  ? cepMessage[cepStatus]
                  : "")}
          </p>
        </div>

        {/* Rua */}
        <div className="space-y-1.5">
          <label htmlFor="addr-street" className="text-sm font-bold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            Rua
          </label>
          <input
            id="addr-street"
            type="text"
            autoComplete="address-line1"
            aria-invalid={Boolean(errors.street)}
            className={`${inputBase} ${errors.street ? "border-red-400" : "border-slate-200 max-lg:border-(--b-border) lg:border-(--b-border)"}`}
            {...register("street")}
          />
          {errors.street && <p className="text-xs text-red-600">{errors.street.message}</p>}
        </div>

        {/* Número */}
        <div className="space-y-1.5">
          <label htmlFor="addr-number" className="text-sm font-bold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            Número
          </label>
          <input
            id="addr-number"
            type="text"
            inputMode="numeric"
            disabled={semNumero}
            aria-invalid={Boolean(errors.number)}
            className={`${inputBase} ${errors.number ? "border-red-400" : "border-slate-200 max-lg:border-(--b-border) lg:border-(--b-border)"}`}
            {...register("number")}
          />
          {errors.number && <p className="text-xs text-red-600">{errors.number.message}</p>}
          <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 cursor-pointer max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#E59500] max-lg:accent-b-red lg:accent-b-red"
              {...register("semNumero", {
                onChange: (e) => {
                  if (e.target.checked) setValue("number", "", { shouldValidate: true });
                },
              })}
            />
            Endereço sem número
          </label>
        </div>

        {/* Bairro */}
        <div className="space-y-1.5">
          <label htmlFor="addr-neighborhood" className="text-sm font-bold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            Bairro
          </label>
          <input
            id="addr-neighborhood"
            type="text"
            autoComplete="address-level3"
            aria-invalid={Boolean(errors.neighborhood)}
            className={`${inputBase} ${errors.neighborhood ? "border-red-400" : "border-slate-200 max-lg:border-(--b-border) lg:border-(--b-border)"}`}
            {...register("neighborhood")}
          />
          {errors.neighborhood && (
            <p className="text-xs text-red-600">{errors.neighborhood.message}</p>
          )}
        </div>

        {/* Complemento */}
        <div className="space-y-1.5">
          <label htmlFor="addr-complement" className="text-sm font-bold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            Complemento
          </label>
          <input
            id="addr-complement"
            type="text"
            autoComplete="address-line2"
            placeholder="Casa, apto, bloco..."
            disabled={semComplemento}
            aria-invalid={Boolean(errors.complement)}
            className={`${inputBase} ${errors.complement ? "border-red-400" : "border-slate-200 max-lg:border-(--b-border) lg:border-(--b-border)"}`}
            {...register("complement")}
          />
          {errors.complement && <p className="text-xs text-red-600">{errors.complement.message}</p>}
          <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 cursor-pointer max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            <input
              type="checkbox"
              className="w-5 h-5 accent-[#E59500] max-lg:accent-b-red lg:accent-b-red"
              {...register("semComplemento", {
                onChange: (e) => {
                  if (e.target.checked) setValue("complement", "", { shouldValidate: true });
                },
              })}
            />
            Endereço sem complemento
          </label>
        </div>

        {/* Referência */}
        <div className="space-y-1.5">
          <label htmlFor="addr-reference" className="text-sm font-bold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            Ponto de referência <span className="font-normal text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">(opcional)</span>
          </label>
          <input
            id="addr-reference"
            type="text"
            placeholder="Ex.: perto da praça"
            aria-invalid={Boolean(errors.reference_point)}
            className={`${inputBase} ${errors.reference_point ? "border-red-400" : "border-slate-200 max-lg:border-(--b-border) lg:border-(--b-border)"}`}
            {...register("reference_point")}
          />
          {errors.reference_point && (
            <p className="text-xs text-red-600">{errors.reference_point.message}</p>
          )}
        </div>

        {/* Cidade fixa */}
        <div className="space-y-1.5">
          <label htmlFor="addr-city" className="text-sm font-bold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
            Cidade
          </label>
          <input
            id="addr-city"
            type="text"
            readOnly
            value={`${DELIVERY_CITY} - ${DELIVERY_UF}`}
            className={`max-lg:border-(--b-border) lg:border-(--b-border) max-lg:bg-b-cream lg:bg-b-cream max-lg:text-b-ink-secondary lg:text-b-ink-secondary ${inputBase} border-slate-200 bg-slate-50 text-slate-500`}
          />
          <p className="text-xs text-slate-500 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">Entregamos apenas em Iacanga - SP.</p>
        </div>

        <div className="sticky bottom-0 -mx-4 px-4 pt-3 pb-4 lg:-mx-7 lg:px-7 lg:bg-b-cream bg-white/95 backdrop-blur border-t border-slate-100 max-lg:border-(--b-border) lg:border-(--b-border)">
          <button
            type="submit"
            disabled={isSaving}
            className="w-full min-h-[48px] px-4 bg-[#E59500] hover:bg-[#D48600] active:scale-[0.99] text-white font-bold text-sm rounded-2xl lg:rounded-full lg:font-extrabold shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 max-lg:hover:bg-b-red-dark lg:hover:bg-b-red-dark max-lg:bg-b-red lg:bg-b-red max-lg:text-white lg:text-white"
          >
            {isSaving ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                <span>Salvando...</span>
              </>
            ) : (
              "Salvar endereço"
            )}
          </button>
        </div>
      </form>
    </div>
  );
};
