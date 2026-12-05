"use client";

import React, {
  useState,
  useEffect,
  useRef,
  useCallback,
} from "react";
import dynamic from "next/dynamic";
import {
  ChevronLeft,
  ChevronRight,
  Search,
  Crosshair,
  Home,
  Briefcase,
  MapPin,
  Check,
  MoreVertical,
  Pencil,
  Trash2,
  Loader2,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { addressesManager, Address } from "@/lib/addresses-manager";
import { mapsService, cleanStreetName, SearchAddressResult } from "@/lib/maps-service";
import { appToast } from "@/lib/app-toast";
import { useRouter } from "next/navigation";
import { OutOfAreaDialog } from "@/components/address-selection/out-of-area-dialog";
import { ManualAddressForm } from "@/components/address-selection/manual-address-form";
import { MapErrorBoundary } from "@/components/address-selection/map-error-boundary";
import { MeltDrips } from "@/components/melt-drips";
import {
  buildManualAddressPayload,
  type ManualAddressValues,
} from "@/lib/address-fallback";
import {
  IACANGA_CENTER,
  OUT_OF_AREA_MESSAGE,
  decidePinConfirmation,
  isInsideDeliveryBbox,
  isIacangaSP,
  isOutOfAreaDecision,
} from "@/lib/delivery-area";

// Leaflet usa window: carrega só no cliente
const LeafletAddressMap = dynamic(
  () => import("@/components/address-selection/leaflet-address-map"),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full w-full items-center justify-center bg-[#EFE9DD] max-lg:bg-b-cream-dark lg:bg-b-cream-dark" aria-busy="true">
        <Loader2 className="h-6 w-6 animate-spin text-[#E59500] lg:text-b-red max-lg:text-b-red" aria-label="Carregando mapa" />
      </div>
    ),
  }
);

export interface AddressFlowProps {
  onClose?: () => void;
  onSuccess?: (address: Address) => void;
  redirectUrl?: string;
  isModal?: boolean;
}

interface Coords {
  lat: number;
  lng: number;
}

const DEFAULT_IACANGA_COORDS: Coords = IACANGA_CENTER; // Centro de Iacanga - SP

const GUEST_STORAGE_KEY = "batata_top_guest_address";
const CIDADE_PERMITIDA = "Iacanga";
const UF_PERMITIDA = "SP";
const SEARCH_DEBOUNCE_MS = 400;
const MIN_SEARCH_CHARS = 3;

type NominatimResult = SearchAddressResult;

function normalizeText(value?: string | null): string {
  return (value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();
}

const isWithinDeliveryArea = isIacangaSP;

function getAddressLabelText(label?: string | null): string {
  const normalized = normalizeText(label);
  if (normalized === "casa") return "Casa";
  if (normalized === "trabalho") return "Trabalho";
  return "Outro";
}

function renderAddressIcon(label?: string | null) {
  const normalized = normalizeText(label);
  if (normalized === "casa") {
    return <Home className="w-6 h-6 stroke-[1.8]" />;
  }
  if (normalized === "trabalho") {
    return <Briefcase className="w-6 h-6 stroke-[1.8]" />;
  }
  return <MapPin className="w-6 h-6 stroke-[1.8]" />;
}

// -------------------------------------------------------------
// Pino Amarelo com Furo Central (Identico ao App)
// -------------------------------------------------------------
const FloatingCenterPin: React.FC<{ isMoving: boolean }> = ({ isMoving }) => {
  return (
    <div className="pointer-events-none absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-full flex flex-col items-center">
      <div
        className={`transition-all duration-180 ease-out will-change-transform ${
          isMoving ? "-translate-y-3.5 scale-105" : "translate-y-0 scale-100"
        }`}
      >
        <svg
          width="42"
          height="48"
          viewBox="0 0 42 48"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="drop-shadow-md"
        >
          <path
            d="M21 0C9.402 0 0 9.402 0 21C0 34.125 18.375 46.725 20.055 47.775a1.5 1.5 0 001.89 0C23.625 46.725 42 34.125 42 21 42 9.402 32.598 0 21 0Z"
            fill={isMoving ? "#9CA3AF" : "#E59500"}
            className={isMoving ? undefined : "lg:fill-b-red"}
          />
          <circle cx="21" cy="19" r="6" fill="#FFFFFF" />
          <circle cx="21" cy="19" r="3" fill={isMoving ? "#9CA3AF" : "#E59500"} className={isMoving ? undefined : "lg:fill-b-red"} />
        </svg>
      </div>

      <div
        className={`h-2.5 w-6 rounded-full bg-black/40 blur-[1px] transition-all duration-180 ${
          isMoving ? "scale-75 opacity-25" : "scale-100 opacity-60"
        }`}
      />
    </div>
  );
};

// -------------------------------------------------------------
// Mapa em Tela Cheia (OpenStreetMap + Leaflet)
// -------------------------------------------------------------
interface MapSelectorViewProps {
  center: Coords;
  mapFailed: boolean;
  outOfArea: boolean;
  isMoving: boolean;
  onDragStart: () => void;
  onCameraIdle: (coords: Coords) => void;
  onMapFatal: (reason: string) => void;
  onConfirm: () => void;
  isResolving: boolean;
  onBack: () => void;
  onLocateMe: () => void;
  onManual: () => void;
  isLocatingGps: boolean;
}

const MapSelectorView: React.FC<MapSelectorViewProps> = ({
  center,
  mapFailed,
  outOfArea,
  isMoving,
  onDragStart,
  onCameraIdle,
  onMapFatal,
  onConfirm,
  isResolving,
  onBack,
  onLocateMe,
  onManual,
  isLocatingGps,
}) => {
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isCameraPending, setIsCameraPending] = useState(false);

  // Limpa timer pendente ao desmontar
  useEffect(() => {
    return () => {
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
    };
  }, []);

  const handleMoveEnd = useCallback(
    (c: Coords) => {
      setIsCameraPending(true);
      if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
      idleTimerRef.current = setTimeout(() => {
        setIsCameraPending(false);
        onCameraIdle({ lat: c.lat, lng: c.lng });
      }, 200);
    },
    [onCameraIdle]
  );

  return (
    <div className="relative flex flex-col flex-1 h-full w-full bg-[#EFE9DD] overflow-hidden max-lg:bg-b-cream-dark lg:bg-b-cream-dark">
      {/* Header do Mapa com cantos inferiores arredondados */}
      <div className="z-30 flex items-center justify-between px-4 py-3.5 bg-white rounded-b-2xl shadow-sm shrink-0 lg:bg-b-cream lg:px-6 lg:py-4 lg:rounded-none lg:shadow-none">
        <button
          type="button"
          onClick={onBack}
          className="flex h-11 w-11 -ml-2 items-center justify-center text-[#E59500] lg:text-b-red hover:opacity-80 active:scale-95 transition-all cursor-pointer max-lg:text-b-red"
          title="Voltar"
          aria-label="Voltar"
        >
          <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
        </button>
        <h1 className="text-[13px] font-extrabold tracking-wider text-slate-800 uppercase lg:flex-1 lg:normal-case lg:tracking-normal lg:font-b-display lg:font-black lg:text-[26px] lg:leading-8 lg:text-b-ink max-lg:text-b-ink max-lg:font-b-display max-lg:font-black max-lg:text-base max-lg:tracking-[0.4px]">
          Endereço de entrega
        </h1>
        <div className="w-9" />
      </div>

      {/* Mapa */}
      <div className="relative flex-1 w-full h-full">
        {mapFailed ? (
          <div className="flex h-full w-full flex-col items-center justify-center bg-[#FAF8F5] px-6 pb-24 text-center max-lg:bg-b-cream">
            <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E59500]/15 text-[#E59500] lg:text-b-red max-lg:bg-[#FFE7A1] lg:bg-[#FFE7A1] max-lg:text-b-red">
              <MapPin className="h-7 w-7" />
            </div>
            <p className="text-sm font-extrabold text-slate-800 max-lg:text-b-ink lg:text-b-ink">Mapa indisponível no momento</p>
            <p className="mt-1.5 max-w-xs text-xs text-slate-500 leading-relaxed max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
              Não conseguimos carregar o mapa. Digite seu endereço manualmente, é rápido.
            </p>
            <button
              type="button"
              onClick={onManual}
              className="mt-4 min-h-11 rounded-2xl bg-[#E59500] lg:bg-b-red px-5 text-sm font-bold text-white shadow-md hover:bg-[#D48600] lg:hover:bg-b-red-dark active:scale-[0.99] cursor-pointer max-lg:hover:bg-b-red-dark max-lg:bg-b-red max-lg:text-white lg:text-white max-lg:rounded-full lg:rounded-full max-lg:font-extrabold lg:font-extrabold"
            >
              Digitar endereço manualmente
            </button>
          </div>
        ) : (
          <>
            <MapErrorBoundary
              onError={(e) => onMapFatal(e instanceof Error ? e.message : "render")}
              fallback={null}
            >
              <LeafletAddressMap
                center={center}
                onMoveStart={onDragStart}
                onMoveEnd={handleMoveEnd}
                onFatal={onMapFatal}
              />
            </MapErrorBoundary>
            <FloatingCenterPin isMoving={isMoving} />

            <button
              type="button"
              onClick={onManual}
              className="absolute left-3 top-3 z-30 min-h-11 rounded-full bg-white/95 px-4 text-xs font-bold text-slate-700 shadow-md hover:bg-white lg:border lg:border-(--b-border) lg:font-extrabold lg:text-[13px] lg:shadow-b-card active:scale-95 transition-all cursor-pointer max-lg:text-b-ink-secondary lg:text-b-ink-secondary"
            >
              Digitar endereço manualmente
            </button>
          </>
        )}

        {isResolving && !mapFailed && (
          <div
            role="status"
            className="pointer-events-none absolute top-16 left-1/2 -translate-x-1/2 z-30 flex items-center gap-2 rounded-full bg-white/95 px-3.5 py-1.5 shadow-md backdrop-blur-xs lg:border lg:border-(--b-border) lg:shadow-b-card"
          >
            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#E59500] lg:text-b-red max-lg:text-b-red" />
            <span className="text-xs font-semibold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">Identificando rua...</span>
          </div>
        )}

        {outOfArea && !isResolving && !mapFailed && (
          <div
            role="alert"
            className="absolute top-16 left-1/2 z-30 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl bg-[#C1440E] px-4 py-2.5 text-center text-xs font-bold text-white shadow-lg max-lg:bg-b-red lg:bg-b-red max-lg:text-white lg:text-white max-lg:rounded-full lg:rounded-full max-lg:font-extrabold lg:font-extrabold"
          >
            {OUT_OF_AREA_MESSAGE}. Mova o pino para dentro da cidade.
          </div>
        )}

        {/* Botão Flutuante de Localização Atual no Mapa (GPS) */}
        {!mapFailed && (
          <button
            type="button"
            onClick={onLocateMe}
            disabled={isLocatingGps}
            className="absolute bottom-24 right-4 z-30 w-12 h-12 bg-white text-slate-800 hover:text-[#E59500] active:scale-95 rounded-full shadow-xl border lg:shadow-b-card lg:right-4 border-slate-200/80 transition-all flex items-center justify-center cursor-pointer group disabled:opacity-75 max-lg:text-b-ink lg:text-b-ink max-lg:hover:text-b-red lg:hover:text-b-red max-lg:border-(--b-border) lg:border-(--b-border)"
            title="Minha localização atual"
            aria-label="Minha localização atual"
          >
            {isLocatingGps ? (
              <Loader2 className="w-6 h-6 text-[#E59500] lg:text-b-red animate-spin max-lg:text-b-red" />
            ) : (
              <Crosshair className="w-6 h-6 text-slate-700 group-hover:text-[#E59500] transition-colors stroke-[2.2] max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:group-hover:text-b-red lg:group-hover:text-b-red" />
            )}
          </button>
        )}
      </div>

      {/* Botão Inferior Flutuante Confirmar Endereço */}
      {!mapFailed && (
        <div className="absolute bottom-5 inset-x-4 z-30 max-w-md mx-auto">
          <button
            type="button"
            onClick={onConfirm}
            disabled={isResolving || isMoving || isCameraPending || outOfArea}
            className="w-full py-3.5 px-4 bg-[#E59500] lg:bg-b-red hover:bg-[#D48600] lg:hover:bg-b-red-dark active:scale-[0.99] text-white font-bold text-sm rounded-2xl shadow-lg lg:rounded-full lg:font-extrabold transition-all flex items-center justify-center cursor-pointer disabled:opacity-60 max-lg:hover:bg-b-red-dark max-lg:bg-b-red max-lg:text-white lg:text-white max-lg:rounded-full max-lg:font-extrabold"
          >
            {isResolving ? (
              <div className="flex items-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-white" />
                <span>Buscando local...</span>
              </div>
            ) : (
              "Confirmar endereço de entrega"
            )}
          </button>
        </div>
      )}
    </div>
  );
};

// -------------------------------------------------------------
// Componente Principal
// -------------------------------------------------------------
export const AddressFlow: React.FC<AddressFlowProps> = ({
  onClose,
  onSuccess,
  redirectUrl = "/cardapio",
  isModal = false,
}) => {
  const router = useRouter();
  const { user } = useAuth();

  const [step, setStep] = useState<"initial" | "search" | "map" | "details" | "manual">("initial");

  // Falha do mapa (Leaflet não carregou ou tiles OSM bloqueados): formulário manual segue disponível
  const [mapFailed, setMapFailed] = useState<boolean>(false);
  const handleMapFatal = useCallback((reason: string) => {
    console.warn("[AddressFlow] Mapa indisponível:", reason);
    setMapFailed(true);
  }, []);

  // Localização rápida do GPS (sem travar)
  const [currentCoords, setCurrentCoords] = useState<Coords>(DEFAULT_IACANGA_COORDS);
  const [gpsAddressText, setGpsAddressText] = useState<string>("");
  const [isDetectingGps, setIsDetectingGps] = useState<boolean>(false);

  // Estados do Mapa
  const [mapCoords, setMapCoords] = useState<Coords>(DEFAULT_IACANGA_COORDS);
  const [isMapMoving, setIsMapMoving] = useState<boolean>(false);
  const [isResolvingAddress, setIsResolvingAddress] = useState<boolean>(false);
  const [geocodeFailed, setGeocodeFailed] = useState<boolean>(false);

  // Endereço Decodificado
  const [selectedStreet, setSelectedStreet] = useState<string>("");
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string>("");
  const [selectedCity, setSelectedCity] = useState<string>("Iacanga");
  const [selectedState, setSelectedState] = useState<string>("SP");
  const [selectedCep, setSelectedCep] = useState<string>("");

  // Formulário de Detalhes
  const [needsNeighborhoodInput, setNeedsNeighborhoodInput] = useState<boolean>(false);
  const [bairroInput, setBairroInput] = useState<string>("");
  const [bairroError, setBairroError] = useState<string>("");
  const [numero, setNumero] = useState<string>("");
  const [semNumero, setSemNumero] = useState<boolean>(false);
  const [complemento, setComplemento] = useState<string>("");
  const [semComplemento, setSemComplemento] = useState<boolean>(false);
  const [pontoReferencia, setPontoReferencia] = useState<string>("");
  const [labelFavorito, setLabelFavorito] = useState<"Casa" | "Trabalho" | null>(null);
  const [editingAddressId, setEditingAddressId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Lista de Endereços Salvos
  const [savedAddresses, setSavedAddresses] = useState<Address[]>([]);

  // Modal de Ações dos 3 Pontos (Excluir / Editar) e Confirmação de Exclusão
  const [menuAddress, setMenuAddress] = useState<Address | null>(null);
  const [confirmDeleteAddress, setConfirmDeleteAddress] = useState<Address | null>(null);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Dialog de Fora da Área de Entrega
  const [outOfAreaOpen, setOutOfAreaOpen] = useState<boolean>(false);

  // Busca de endereço via Nominatim (Iacanga/SP)
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [searchSuggestions, setSearchSuggestions] = useState<NominatimResult[]>([]);
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchNotFound, setSearchNotFound] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<boolean>(false);
  const [searchActiveIndex, setSearchActiveIndex] = useState<number>(-1);
  const searchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const searchAbortRef = useRef<AbortController | null>(null);

  const geocodeRequestIdRef = useRef<number>(0);
  const preservedCoordsRef = useRef<Coords | null>(null);
  const hasExplicitCoordsRef = useRef<boolean>(false);

  useEffect(() => {
    return () => {
      if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
      if (searchAbortRef.current) searchAbortRef.current.abort();
    };
  }, []);

  useEffect(() => {
    if (!menuAddress && !confirmDeleteAddress) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      if (isDeleting) return;
      setMenuAddress(null);
      setConfirmDeleteAddress(null);
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [menuAddress, confirmDeleteAddress, isDeleting]);

  // Desativa Mobile Navbar enquanto o mapa estiver selecionado
  useEffect(() => {
    if (step === "map") {
      document.body.dataset.mapActive = "true";
      document.documentElement.dataset.mapActive = "true";
      window.dispatchEvent(new CustomEvent("map-view-active", { detail: { active: true } }));
    } else {
      delete document.body.dataset.mapActive;
      delete document.documentElement.dataset.mapActive;
      window.dispatchEvent(new CustomEvent("map-view-active", { detail: { active: false } }));
    }

    return () => {
      delete document.body.dataset.mapActive;
      delete document.documentElement.dataset.mapActive;
      window.dispatchEvent(new CustomEvent("map-view-active", { detail: { active: false } }));
    };
  }, [step]);

  // 1. Carrega endereços salvos
  const loadSavedAddresses = useCallback(async () => {
    if (user) {
      const list = await addressesManager.getUserAddresses(user.id);
      setSavedAddresses(list);
    } else {
      const raw = typeof window !== "undefined" ? localStorage.getItem(GUEST_STORAGE_KEY) : null;
      if (raw) {
        try {
          const parsed = JSON.parse(raw);
          if (parsed?.street) {
            setSavedAddresses([parsed]);
          } else {
            setSavedAddresses([]);
          }
        } catch {
          setSavedAddresses([]);
        }
      } else {
        setSavedAddresses([]);
      }
    }
  }, [user]);

  useEffect(() => {
    loadSavedAddresses();
  }, [loadSavedAddresses]);

  // 2. Geocodificador reverso via mapsService (rota própria /api/geocode/reverse)
  const applyReverseGeocode = useCallback(
    async (coords: Coords, updateGpsText = false) => {
      const reqId = ++geocodeRequestIdRef.current;
      setIsResolvingAddress(true);
      setGeocodeFailed(false);
      try {
        const raw = await mapsService.reverseGeocode(coords.lat, coords.lng);
        if (reqId !== geocodeRequestIdRef.current) return null;
        if (!raw) {
          setSelectedStreet("");
          setSelectedNeighborhood("");
          setSelectedCity("");
          setSelectedState("");
          setSelectedCep("");
          setGeocodeFailed(true);
          if (updateGpsText) {
            setGpsAddressText("Localização encontrada");
          }
          return null;
        }
        const data = {
          street: cleanStreetName(raw.street),
          neighborhood: raw.neighborhood,
          city: raw.city || "",
          state: raw.state || "",
          cep: raw.cep,
          formatted: raw.displayName || `${raw.street}, ${raw.neighborhood}`,
        };
        setSelectedStreet(data.street);
        setSelectedNeighborhood(data.neighborhood);
        setSelectedCity(data.city);
        setSelectedState(data.state);
        setSelectedCep(data.cep);
        setGeocodeFailed(false);
        if (updateGpsText) {
          if (data.formatted) {
            setGpsAddressText(data.formatted);
          } else if (data.city || data.state) {
            setGpsAddressText(`${data.city} - ${data.state}`);
          }
        }
        return data;
      } catch {
        if (reqId !== geocodeRequestIdRef.current) return null;
        setSelectedStreet("");
        setSelectedNeighborhood("");
        setSelectedCity("");
        setSelectedState("");
        setSelectedCep("");
        setGeocodeFailed(true);
        if (updateGpsText) {
          setGpsAddressText("Localização encontrada");
        }
        return null;
      } finally {
        if (reqId === geocodeRequestIdRef.current) {
          setIsResolvingAddress(false);
        }
      }
    },
    []
  );

  // 3. Obtenção de localização precisa via GPS com solicitação explícita se necessário
  const locateUser = useCallback(
    (forcePan = false): Promise<Coords | null> => {
      if (typeof window === "undefined" || !navigator.geolocation) {
        appToast.warning("GPS não suportado", "Seu dispositivo ou navegador não suporta geolocalização.");
        setIsDetectingGps(false);
        return Promise.resolve(null);
      }

      setIsDetectingGps(true);

      return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            let coords: Coords = {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
            };
            if (!isInsideDeliveryBbox(coords.lat, coords.lng)) {
              // Usuário fora de Iacanga: não leva o mapa para longe da cidade
              appToast.warning(OUT_OF_AREA_MESSAGE, "Mova o pino para o seu endereço dentro da cidade.");
              coords = DEFAULT_IACANGA_COORDS;
            }
            preservedCoordsRef.current = coords;
            hasExplicitCoordsRef.current = true;
            setCurrentCoords(coords);
            setMapCoords(coords);
            setIsDetectingGps(false);

            await applyReverseGeocode(coords, true);

            resolve(coords);
          },
          (error) => {
            setIsDetectingGps(false);
            setIsResolvingAddress(false);

            switch (error.code) {
              case error.PERMISSION_DENIED:
                appToast.warning(
                  "Permissão de GPS necessária",
                  "Libere o acesso à sua localização no navegador para encontrarmos seu endereço automaticamente."
                );
                break;
              case error.TIMEOUT:
                appToast.error(
                  "Tempo de GPS esgotado",
                  "O GPS demorou a responder. Você pode navegar e posicionar o pino no mapa."
                );
                break;
              default:
                appToast.error(
                  "Sinal de GPS indisponível",
                  "Não foi possível obter sua posição exata no momento. Mova o pino no mapa."
                );
                break;
            }
            resolve(null);
          },
          {
            enableHighAccuracy: true,
            timeout: 12000,
            maximumAge: 0,
          }
        );
      });
    },
    [applyReverseGeocode]
  );

  // Helpers de reset de formulário e busca Nominatim
  const resetNewAddressForm = useCallback(() => {
    setEditingAddressId(null);
    setNeedsNeighborhoodInput(false);
    setBairroInput("");
    setBairroError("");
    setNumero("");
    setSemNumero(false);
    setComplemento("");
    setSemComplemento(false);
    setPontoReferencia("");
    setLabelFavorito(null);
  }, []);

  const clearSearch = useCallback(() => {
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
    if (searchAbortRef.current) searchAbortRef.current.abort();
    setSearchQuery("");
    setSearchSuggestions([]);
    setSearchNotFound(false);
    setSearchError(false);
    setSearchActiveIndex(-1);
    setIsSearching(false);
  }, []);

  const handleSearchChange = useCallback((text: string) => {
    setSearchQuery(text);
    setSearchNotFound(false);
    setSearchError(false);
    setSearchActiveIndex(-1);

    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);

    const trimmed = text.trim();
    if (trimmed.length < MIN_SEARCH_CHARS) {
      if (searchAbortRef.current) searchAbortRef.current.abort();
      setSearchSuggestions([]);
      setIsSearching(false);
      return;
    }

    searchDebounceRef.current = setTimeout(async () => {
      if (searchAbortRef.current) searchAbortRef.current.abort();
      const controller = new AbortController();
      searchAbortRef.current = controller;

      setIsSearching(true);
      try {
        const data = await mapsService.searchAddress(trimmed, controller.signal);
        if (searchAbortRef.current !== controller || controller.signal.aborted) return;

        const filtered = (Array.isArray(data) ? data : []).filter((item) => {
          const itemLat = parseFloat(item.lat);
          const itemLng = parseFloat(item.lon);
          if (
            Number.isFinite(itemLat) &&
            Number.isFinite(itemLng) &&
            !isInsideDeliveryBbox(itemLat, itemLng)
          ) {
            return false;
          }
          const city =
            item.address?.city ||
            item.address?.town ||
            item.address?.municipality ||
            item.address?.village ||
            "";
          const state = item.address?.state || "";
          return (
            normalizeText(city) === "iacanga" &&
            (!state || normalizeText(state) === "sp" || normalizeText(state) === "sao paulo")
          );
        });

        setSearchSuggestions(filtered);
        setSearchActiveIndex(-1);
        setSearchNotFound(filtered.length === 0);
      } catch (err: any) {
        if (searchAbortRef.current !== controller || controller.signal.aborted) return;
        if (err?.name !== "AbortError") {
          setSearchSuggestions([]);
          setSearchError(true);
        }
      } finally {
        if (searchAbortRef.current === controller && !controller.signal.aborted) {
          setIsSearching(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);
  }, []);

  const handleSelectSearchSuggestion = (item: NominatimResult) => {
    const addr = item.address || {};
    const lat = parseFloat(item.lat);
    const lng = parseFloat(item.lon);
    const hasValidCoords = Number.isFinite(lat) && Number.isFinite(lng);
    const coords: Coords = hasValidCoords ? { lat, lng } : DEFAULT_IACANGA_COORDS;

    const street = cleanStreetName(
      addr.road || addr.pedestrian || item.display_name.split(",")[0] || ""
    );
    const neighborhood = addr.suburb || addr.neighbourhood || addr.quarter || "";
    const city = addr.city || addr.town || addr.municipality || addr.village || CIDADE_PERMITIDA;
    const state = addr.state || UF_PERMITIDA;

    geocodeRequestIdRef.current += 1;
    setIsResolvingAddress(false);
    setGeocodeFailed(false);
    preservedCoordsRef.current = coords;
    hasExplicitCoordsRef.current = hasValidCoords;

    resetNewAddressForm();
    setMapCoords(coords);
    setSelectedStreet(street);
    setSelectedNeighborhood(neighborhood);
    setSelectedCity(city);
    setSelectedState(state);
    setSelectedCep(addr.postcode || "");
    if (addr.house_number) {
      setNumero(addr.house_number);
    }

    clearSearch();
    setStep("map");
  };

  const handleOpenMapFromSearch = async () => {
    resetNewAddressForm();
    clearSearch();
    preservedCoordsRef.current = DEFAULT_IACANGA_COORDS;
    hasExplicitCoordsRef.current = true;
    setMapCoords(DEFAULT_IACANGA_COORDS);
    setStep("map");
    await applyReverseGeocode(DEFAULT_IACANGA_COORDS);
  };

  // 4. Clicar em "Usar localização atual": ABRE O MAPA E LOCALIZA COM PRECISÃO
  const handleUseCurrentLocation = async () => {
    resetNewAddressForm();
    if (mapFailed) {
      setStep("manual");
      return;
    }
    setStep("map"); // Abre o mapa imediatamente
    setIsResolvingAddress(true);

    const coords = await locateUser(true);
    if (!coords) {
      preservedCoordsRef.current = currentCoords;
      hasExplicitCoordsRef.current = true;
      setMapCoords(currentCoords);
      await applyReverseGeocode(currentCoords);
    }
  };

  // 5. Câmera do mapa estabilizou (usuário arrastou o mapa)
  const handleCameraIdle = useCallback(
    async (coords: Coords) => {
      setIsMapMoving(false);

      const preserved = preservedCoordsRef.current;
      if (
        preserved &&
        Math.abs(preserved.lat - coords.lat) < 0.0002 &&
        Math.abs(preserved.lng - coords.lng) < 0.0002
      ) {
        preservedCoordsRef.current = null;
        return;
      }
      preservedCoordsRef.current = null;

      hasExplicitCoordsRef.current = true;
      setMapCoords(coords);
      await applyReverseGeocode(coords);
    },
    [applyReverseGeocode]
  );

  // 6. Confirma no mapa -> valida área de entrega e vai para detalhes
  const handleConfirmMap = () => {
    if (isResolvingAddress || isMapMoving) return;
    const decision = decidePinConfirmation({
      lat: mapCoords.lat,
      lng: mapCoords.lng,
      city: selectedCity,
      state: selectedState,
      isResolving: isResolvingAddress,
      geocodeFailed,
    });
    if (!decision.ok) {
      if (decision.reason === "geocode_failed") {
        appToast.error(
          "Não foi possível identificar o endereço",
          "Mova o pino no mapa ou tente novamente em instantes."
        );
      } else if (isOutOfAreaDecision(decision)) {
        setOutOfAreaOpen(true);
      }
      return;
    }

    hasExplicitCoordsRef.current = true;
    const hasNeighborhood = Boolean(
      selectedNeighborhood && selectedNeighborhood.trim().length >= 2
    );
    setNeedsNeighborhoodInput(!hasNeighborhood);
    setBairroInput(hasNeighborhood ? selectedNeighborhood.trim() : "");
    setBairroError("");
    setStep("details");
  };

  const handleCloseOutOfArea = () => {
    setOutOfAreaOpen(false);
    if (step === "details") {
      setStep("map");
    }
  };

  const handleRecenterIacanga = async () => {
    setOutOfAreaOpen(false);
    preservedCoordsRef.current = DEFAULT_IACANGA_COORDS;
    hasExplicitCoordsRef.current = true;
    setMapCoords(DEFAULT_IACANGA_COORDS);
    setStep("map");
    await applyReverseGeocode(DEFAULT_IACANGA_COORDS);
  };

  // 7. Clicar em cima do endereço cadastrado: APENAS SELECIONA! Não abre mapa.
  const handleSelectSavedAddress = async (addr: Address) => {
    if (user) {
      const ok = await addressesManager.setDefaultAddress(user.id, addr.id);
      if (!ok) {
        appToast.error("Erro ao selecionar endereço", "Tente novamente em instantes.");
        return;
      }
    } else {
      localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify({ ...addr, is_default: true }));
    }

    window.dispatchEvent(new Event("address-changed"));
    appToast.success("Endereço selecionado!", `${addr.street}, ${addr.number}`);

    if (onSuccess) {
      onSuccess(addr);
    } else if (onClose) {
      onClose();
    } else {
      router.push(redirectUrl);
    }
  };

  // 8. Ação do Menu 3 Pontos: Solicitar confirmação antes de excluir
  const handleRequestDelete = () => {
    if (!menuAddress) return;
    setConfirmDeleteAddress(menuAddress);
    setMenuAddress(null);
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteAddress || isDeleting) return;
    const toDelete = confirmDeleteAddress;
    setIsDeleting(true);
    try {
      if (user) {
        const ok = await addressesManager.deleteAddress(toDelete.id, user.id);
        if (!ok) {
          appToast.error("Erro ao remover endereço.");
          return;
        }
      } else {
        localStorage.removeItem(GUEST_STORAGE_KEY);
      }

      setConfirmDeleteAddress(null);
      await loadSavedAddresses();
      window.dispatchEvent(new Event("address-changed"));
      appToast.success("Endereço removido com sucesso.");
    } catch (e) {
      console.error(e);
      appToast.error("Erro ao remover endereço.");
    } finally {
      setIsDeleting(false);
    }
  };

  // 9. Ação do Menu 3 Pontos: Editar
  const handleMenuEdit = () => {
    if (!menuAddress) return;
    const addr = menuAddress;
    setMenuAddress(null);

    // NEW-12 FIX: Preserva ID do endereço em edição, coordenadas, referência e label compatível com addresses_label_check
    setEditingAddressId(addr.id);
    setGeocodeFailed(false);
    setSelectedStreet(addr.street);
    setSelectedNeighborhood(addr.neighborhood);
    setSelectedCity(addr.city);
    setSelectedState(addr.state);
    setSelectedCep(addr.cep);

    const hasNeighborhood = Boolean(addr.neighborhood && addr.neighborhood.trim().length >= 2);
    setNeedsNeighborhoodInput(!hasNeighborhood);
    setBairroInput(hasNeighborhood ? addr.neighborhood.trim() : "");
    setBairroError("");

    if (addr.latitude != null && addr.longitude != null) {
      setMapCoords({ lat: Number(addr.latitude), lng: Number(addr.longitude) });
      hasExplicitCoordsRef.current = true;
    } else {
      setMapCoords(DEFAULT_IACANGA_COORDS);
      hasExplicitCoordsRef.current = false;
    }

    if (addr.number === "S/N") {
      setSemNumero(true);
      setNumero("");
    } else {
      setSemNumero(false);
      setNumero(addr.number || "");
    }

    if (!addr.complement) {
      setSemComplemento(true);
      setComplemento("");
    } else {
      setSemComplemento(false);
      setComplemento(addr.complement);
    }

    setPontoReferencia(addr.reference_point || "");
    const normalizedLabel = String(addr.label || "").toLowerCase();
    setLabelFavorito(
      normalizedLabel === "trabalho" ? "Trabalho" : normalizedLabel === "casa" ? "Casa" : null
    );

    // Abre direto na tela de detalhes
    setStep("details");
  };

  // 10. Salva endereço final
  const handleSaveFinalAddress = async () => {
    if (geocodeFailed || !isWithinDeliveryArea(selectedCity, selectedState)) {
      setOutOfAreaOpen(true);
      return;
    }

    const finalNeighborhood = needsNeighborhoodInput
      ? bairroInput.trim()
      : selectedNeighborhood.trim();

    if (finalNeighborhood.length < 2) {
      setNeedsNeighborhoodInput(true);
      setBairroError("O bairro precisa ter pelo menos 2 caracteres");
      appToast.warning("Bairro obrigatório", "Informe o bairro com pelo menos 2 caracteres.");
      return;
    }

    const finalNumber = semNumero ? "S/N" : numero.trim();
    const finalComplement = semComplemento ? "" : complemento.trim();

    if (!semNumero && !numero.trim()) {
      appToast.warning("Número obrigatório", "Preencha o número ou marque 'Endereço sem número'.");
      return;
    }

    if (!semComplemento && !complemento.trim()) {
      appToast.warning("Complemento obrigatório", "Preencha o complemento ou marque 'Endereço sem complemento'.");
      return;
    }

    setIsSaving(true);
    try {
      const dbLabel: "casa" | "trabalho" | null =
        labelFavorito === "Casa" ? "casa" : labelFavorito === "Trabalho" ? "trabalho" : null;

      const addressData: Omit<Address, "id"> = {
        user_id: user ? user.id : "guest",
        street: selectedStreet || "Endereço selecionado",
        number: finalNumber,
        complement: finalComplement,
        neighborhood: finalNeighborhood,
        city: CIDADE_PERMITIDA,
        state: UF_PERMITIDA,
        cep: selectedCep || "17180-000",
        is_default: true,
        label: dbLabel,
        reference_point: pontoReferencia.trim() || null,
        latitude: hasExplicitCoordsRef.current ? (mapCoords?.lat ?? null) : null,
        longitude: hasExplicitCoordsRef.current ? (mapCoords?.lng ?? null) : null,
      };

      let saved: Address | null = null;
      if (user) {
        if (editingAddressId) {
          saved = await addressesManager.updateAddress(editingAddressId, addressData);
        } else {
          saved = await addressesManager.addAddress(addressData);
        }
      } else {
        saved = { id: "guest-default", ...addressData };
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(saved));
      }

      if (!saved) {
        throw new Error("Não foi possível persistir o endereço.");
      }

      setEditingAddressId(null);
      window.dispatchEvent(new Event("address-changed"));
      appToast.success("Endereço salvo com sucesso!", `${saved.street}, ${saved.number}`);

      if (onSuccess && saved) {
        onSuccess(saved);
      } else if (onClose) {
        onClose();
      } else {
        router.push(redirectUrl);
      }
    } catch (e) {
      console.error(e);
      appToast.error("Erro ao salvar endereço.");
    } finally {
      setIsSaving(false);
    }
  };

  // 11. Fallback sem mapa: salva pelo mesmo caminho (addressesManager / localStorage de visitante)
  const handleSaveManualAddress = async (values: ManualAddressValues) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      // Melhor esforço: coordenadas pelo geocode do servidor (4s). Sem resultado => null.
      let coords: { lat: number; lng: number } | null = null;
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 4000);
        const q = `${values.street}${values.semNumero ? "" : `, ${values.number}`}, ${values.neighborhood}, ${CIDADE_PERMITIDA} ${UF_PERMITIDA}`;
        const results = await mapsService.searchAddress(q, controller.signal).finally(() => clearTimeout(timer));
        const hit = results.find((r) => {
          const a = r.address || {};
          const city = a.city || a.town || a.municipality || a.village || "";
          return normalizeText(city) === "iacanga";
        });
        if (hit) {
          const lat = parseFloat(hit.lat);
          const lng = parseFloat(hit.lon);
          if (Number.isFinite(lat) && Number.isFinite(lng)) coords = { lat, lng };
        }
      } catch {
        coords = null;
      }

      const payload = buildManualAddressPayload(values, coords);
      const addressData: Omit<Address, "id"> = {
        user_id: user ? user.id : "guest",
        ...payload,
        is_default: true,
        label: null,
      };

      let saved: Address | null = null;
      if (user) {
        saved = await addressesManager.addAddress(addressData);
      } else {
        saved = { id: "guest-default", ...addressData };
        localStorage.setItem(GUEST_STORAGE_KEY, JSON.stringify(saved));
      }
      if (!saved) throw new Error("Não foi possível persistir o endereço.");

      window.dispatchEvent(new Event("address-changed"));
      appToast.success("Endereço salvo com sucesso!", `${saved.street}, ${saved.number}`);

      if (onSuccess) {
        onSuccess(saved);
      } else if (onClose) {
        onClose();
      } else {
        router.push(redirectUrl);
      }
    } catch (e) {
      console.error(e);
      appToast.error("Erro ao salvar endereço.", "Confira os dados e tente novamente.");
    } finally {
      setIsSaving(false);
    }
  };

  const isDetailsValid =
    (!needsNeighborhoodInput || bairroInput.trim().length >= 2) &&
    (semNumero || numero.trim().length > 0) &&
    (semComplemento || complemento.trim().length > 0);

  const flowBody = (
      <div className={`max-lg:bg-b-cream max-lg:text-b-ink max-lg:font-b-body relative w-full h-full flex flex-col bg-[#FAF8F5] text-slate-800 lg:bg-b-cream lg:text-b-ink lg:font-b-body ${isModal ? "max-h-[92vh] rounded-3xl overflow-hidden shadow-2xl" : step === "map" ? "h-dvh overflow-hidden lg:h-[760px]" : "min-h-screen lg:min-h-[600px]"}`}>

        {/* ======================================================== */}
        {/* ESTADO 1: LISTA DE ENDEREÇOS E GPS                       */}
        {/* ======================================================== */}
        {step === "initial" && (
          <div className="flex flex-col h-full flex-1">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-4 bg-white border-b border-slate-100 shrink-0 lg:justify-start lg:gap-2 lg:px-7 lg:pt-7 lg:pb-3 lg:border-b-0 max-lg:justify-start max-lg:gap-3 max-lg:py-3 max-lg:border-b-0 max-lg:bg-b-red lg:bg-b-cream">
              <button
                type="button"
                onClick={onClose || (() => router.back())}
                className="p-1 text-[#E59500] lg:text-b-red hover:opacity-80 active:scale-95 transition-all cursor-pointer max-lg:w-11 max-lg:h-11 max-lg:p-0 max-lg:inline-flex max-lg:items-center max-lg:justify-center max-lg:rounded-full max-lg:bg-white/16 max-lg:text-white max-lg:hover:opacity-100 max-lg:hover:bg-white/25"
                title="Voltar"
              >
                <ChevronLeft className="w-6 h-6 stroke-[2.5] max-lg:w-[22px] max-lg:h-[22px]" />
              </button>
              <h1 className="text-[13px] font-extrabold tracking-wider text-slate-800 uppercase lg:flex-1 lg:normal-case lg:tracking-normal lg:font-b-display lg:font-black lg:text-[26px] lg:leading-8 lg:text-b-ink max-lg:flex-1 max-lg:min-w-0 max-lg:truncate max-lg:font-b-display max-lg:font-black max-lg:text-xl max-lg:leading-[26px] max-lg:tracking-[0.2px] max-lg:text-white">
                Endereço de entrega
              </h1>
              <div className="w-6 max-lg:hidden lg:hidden" />
            </div>
            {/* Redesign B: queijo escorrendo abaixo do topo vermelho */}
            <MeltDrips band={8} variant="hero" className="lg:hidden shrink-0" />

            <div className="p-4 space-y-4 flex-1 overflow-y-auto lg:px-7 lg:pb-7">
              {/* Campo de Busca */}
              <button
                type="button"
                onClick={() => {
                  clearSearch();
                  setStep("search");
                }}
                className="w-full flex items-center gap-2.5 px-3.5 py-3 bg-[#F0ECE4]/70 rounded-2xl cursor-pointer hover:bg-[#EAE4DC] transition-colors text-left lg:h-[56px] lg:rounded-full lg:px-5 lg:border lg:border-(--b-border) lg:shadow-b-card lg:gap-3 max-lg:bg-white lg:bg-white max-lg:hover:bg-b-cream-dark lg:hover:bg-b-cream-dark"
              >
                <Search className="w-4 h-4 text-[#E59500] lg:text-b-red shrink-0 max-lg:text-b-red" />
                <span className="text-xs text-slate-500 font-medium max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                  Buscar endereço e número
                </span>
              </button>

              {/* Botão Usar Localização Atual (com subtítulo instantâneo do GPS) */}
              <button
                type="button"
                onClick={handleUseCurrentLocation}
                className="w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red flex items-start gap-3 p-2.5 rounded-2xl hover:bg-white/80 active:scale-[0.99] transition-all cursor-pointer group lg:bg-white lg:border lg:border-(--b-border) lg:p-4 lg:rounded-[20px] lg:hover:bg-white lg:hover:border-b-red"
              >
                <span className="mt-0.5 p-1 rounded-full text-slate-700 group-hover:text-[#E59500] transition-colors max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:group-hover:text-b-red lg:group-hover:text-b-red">
                  <Crosshair className="w-5 h-5 stroke-[2]" />
                </span>
                <span className="block flex-1 min-w-0">
                  <span className="block text-sm font-bold text-slate-800 leading-snug max-lg:text-b-ink lg:text-b-ink">
                    Usar localização atual
                  </span>
                  <span className="block text-xs text-slate-500 leading-relaxed truncate mt-0.5 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    {isDetectingGps ? (
                      <span className="flex items-center gap-1.5 text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                        <Loader2 className="w-3 h-3 animate-spin text-[#E59500] lg:text-b-red max-lg:text-b-red" />
                        Obtendo sua localização atual...
                      </span>
                    ) : (
                      gpsAddressText || "Iacanga - SP"
                    )}
                  </span>
                </span>
              </button>

              <div className="pt-2 border-t border-slate-200/60 max-lg:border-(--b-border) lg:border-(--b-border)" />

              {/* Cards de Endereços Salvos (Borda Dourada e Check apenas quando is_default === true) */}
              {savedAddresses.length > 0 && (
                <div className="space-y-3">
                  {savedAddresses.map((addr, idx) => {
                    const isDefault = addr.is_default === true;
                    const labelText = getAddressLabelText(addr.label);
                    const extraLine = [addr.complement, addr.reference_point]
                      .filter(Boolean)
                      .join(" - ");

                    return (
                      <div
                        key={addr.id || idx}
                        className={`relative flex items-center justify-between p-4 bg-white rounded-2xl shadow-xs cursor-pointer active:scale-[0.99] transition-all lg:rounded-[20px] lg:shadow-b-card ${
                          isDefault
                            ? "border-2 border-[#E59500] max-lg:border-b-red lg:border-b-red"
                            : "border border-slate-200 hover:border-slate-300 max-lg:border-(--b-border) lg:border-(--b-border)"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => handleSelectSavedAddress(addr)}
                          className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-none after:absolute after:inset-0 after:rounded-2xl lg:after:rounded-[20px] focus-visible:after:ring-2 focus-visible:after:ring-b-red"
                        >
                          <span className="p-2 text-slate-700 shrink-0 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                            {renderAddressIcon(addr.label)}
                          </span>
                          <span className="block min-w-0 flex-1">
                            <span className="block text-sm font-bold text-slate-900 leading-tight truncate max-lg:text-b-ink lg:text-b-ink">
                              {labelText}
                            </span>
                            <span className="block text-xs text-slate-500 truncate mt-1 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                              {addr.street}, {addr.number} - {addr.neighborhood}, {addr.city} - {addr.state}
                            </span>
                            {extraLine && (
                              <span className="block text-[11px] text-slate-400 truncate mt-0.5 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                                {extraLine}
                              </span>
                            )}
                          </span>
                        </button>

                        <div className="relative z-10 flex items-center gap-2 pl-3 shrink-0">
                          {isDefault && (
                            <div className="flex items-center justify-center w-5 h-5 rounded-full bg-[#E59500] lg:bg-b-red text-white max-lg:bg-b-red max-lg:text-white lg:text-white">
                              <Check className="w-3.5 h-3.5 stroke-[3]" />
                            </div>
                          )}
                          {/* Botão dos 3 Pontos - Abre o Modal de Excluir / Editar */}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation(); // NÃO seleciona o endereço!
                              setMenuAddress(addr);
                            }}
                            className="p-1.5 rounded-full text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer max-lg:text-b-ink-muted lg:text-b-ink-muted max-lg:hover:text-b-ink lg:hover:text-b-ink max-lg:hover:bg-b-cream lg:hover:bg-b-cream"
                            title="Opções do endereço"
                          >
                            <MoreVertical className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* ======================================================== */}
            {/* BOTTOM SHEET DOS 3 PONTOS (EXCLUIR / EDITAR / CANCELAR)   */}
            {/* ======================================================== */}
            {menuAddress && (
              <div
                role="dialog"
                aria-modal="true"
                aria-labelledby="address-menu-title"
                data-nested-dialog="true"
                onClick={() => setMenuAddress(null)}
                className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs transition-opacity max-lg:bg-[rgba(36,18,10,0.5)] lg:bg-[rgba(36,18,10,0.5)]"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full sm:max-w-md bg-white rounded-t-3xl p-5 shadow-2xl lg:self-center lg:rounded-[28px] lg:bg-b-cream lg:font-b-body lg:p-6 animate-in slide-in-from-bottom duration-200"
                >
                  {/* Handle cinza no topo */}
                  <div className="w-12 h-1 bg-slate-300 rounded-full mx-auto mb-4 lg:hidden" />

                  {/* Nome do endereço */}
                  <h3 id="address-menu-title" className="text-base font-extrabold text-center text-slate-900 mb-5 max-lg:text-b-ink lg:text-b-ink lg:font-b-display lg:text-xl">
                    {getAddressLabelText(menuAddress.label)}
                  </h3>

                  {/* Botões Lado a Lado: Excluir e Editar */}
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <button
                      type="button"
                      onClick={handleRequestDelete}
                      className="flex items-center justify-center gap-2 py-3 px-4 border border-slate-200 rounded-2xl hover:bg-red-50 hover:border-red-200 hover:text-red-600 active:scale-[0.98] transition-all cursor-pointer text-slate-800 font-semibold text-sm lg:bg-white lg:rounded-full lg:font-extrabold max-lg:border-(--b-border) lg:border-(--b-border) max-lg:text-b-ink lg:text-b-ink"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Excluir</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleMenuEdit}
                      className="flex items-center justify-center gap-2 py-3 px-4 border border-slate-200 rounded-2xl hover:bg-slate-50 active:scale-[0.98] transition-all cursor-pointer text-slate-800 font-semibold text-sm lg:bg-white lg:rounded-full lg:font-extrabold max-lg:border-(--b-border) lg:border-(--b-border) max-lg:hover:bg-b-cream lg:hover:bg-b-cream max-lg:text-b-ink lg:text-b-ink"
                    >
                      <Pencil className="w-4 h-4" />
                      <span>Editar</span>
                    </button>
                  </div>

                  {/* Botão Cancelar Dourado */}
                  <button
                    type="button"
                    autoFocus
                    onClick={() => setMenuAddress(null)}
                    className="w-full py-2.5 text-center text-[#E59500] lg:text-b-red font-bold text-sm hover:opacity-80 active:scale-95 transition-all cursor-pointer max-lg:text-b-red"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}

            {/* ======================================================== */}
            {/* MODAL DE CONFIRMAÇÃO DE EXCLUSÃO                         */}
            {/* ======================================================== */}
            {confirmDeleteAddress && (
              <div
                role="dialog"
                aria-modal="true"
                data-nested-dialog="true"
                aria-labelledby="confirm-delete-address-title"
                onClick={() => !isDeleting && setConfirmDeleteAddress(null)}
                className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 max-lg:bg-[rgba(36,18,10,0.5)] lg:bg-[rgba(36,18,10,0.5)]"
              >
                <div
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-sm bg-white rounded-3xl p-6 shadow-2xl text-center lg:rounded-[28px] lg:bg-b-cream lg:font-b-body"
                >
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600">
                    <Trash2 className="h-6 w-6" />
                  </div>
                  <h3
                    id="confirm-delete-address-title"
                    className="text-base font-extrabold text-slate-900 max-lg:text-b-ink lg:text-b-ink lg:font-b-display lg:text-xl"
                  >
                    Excluir endereço?
                  </h3>
                  <p className="mt-2 text-xs text-slate-500 leading-relaxed max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    Tem certeza que deseja remover{" "}
                    <span className="font-semibold text-slate-700 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                      {confirmDeleteAddress.street}, {confirmDeleteAddress.number}
                    </span>
                    ? Essa ação não pode ser desfeita.
                  </p>

                  <div className="mt-5 grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      autoFocus
                      disabled={isDeleting}
                      onClick={() => setConfirmDeleteAddress(null)}
                      className="py-2.5 px-4 rounded-xl border border-slate-200 text-slate-700 font-semibold text-sm hover:bg-slate-50 transition-colors cursor-pointer disabled:opacity-60 lg:bg-white lg:rounded-full lg:h-12 lg:font-extrabold max-lg:border-(--b-border) lg:border-(--b-border) max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:bg-b-cream lg:hover:bg-b-cream"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={handleConfirmDelete}
                      className="py-2.5 px-4 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-60 lg:rounded-full lg:h-12 lg:bg-b-red lg:hover:bg-b-red-dark lg:font-extrabold"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-4 h-4 animate-spin" />
                      ) : (
                        "Excluir"
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ======================================================== */}
        {/* ESTADO 1.5: BUSCA DE ENDEREÇO (ROTA PRÓPRIA, IACANGA/SP) */}
        {/* ======================================================== */}
        {step === "search" && (
          <div className="flex flex-col h-full min-h-0 flex-1 bg-white lg:bg-b-cream">
            <div className="px-4 pt-4 pb-2 border-b border-slate-100 shrink-0 lg:px-7 lg:pt-6 lg:border-b-0 max-lg:border-(--b-border) lg:border-(--b-border)">
              <div className="flex items-center gap-2 px-3 py-2.5 bg-[#F0ECE4]/80 rounded-2xl border border-transparent lg:rounded-full lg:px-5 lg:py-1.5 lg:bg-white lg:border-(--b-border) lg:shadow-b-card focus-within:border-[#E59500] lg:focus-within:border-b-red transition-colors max-lg:bg-b-cream-dark max-lg:focus-within:border-b-red">
                <button
                  type="button"
                  onClick={() => {
                    clearSearch();
                    setStep("initial");
                  }}
                  className="flex h-11 w-11 -ml-2 items-center justify-center text-[#E59500] lg:text-b-red hover:opacity-80 active:scale-95 transition-all cursor-pointer shrink-0 max-lg:text-b-red"
                  title="Voltar"
                  aria-label="Voltar"
                >
                  <ChevronLeft className="w-5 h-5 stroke-[2.5]" />
                </button>
                <input
                  type="text"
                  autoFocus
                  role="combobox"
                  aria-expanded={searchSuggestions.length > 0}
                  aria-controls="address-search-listbox"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    searchActiveIndex >= 0 ? `address-search-option-${searchActiveIndex}` : undefined
                  }
                  aria-label="Buscar endereço e número"
                  value={searchQuery}
                  onChange={(e) => handleSearchChange(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "ArrowDown" && searchSuggestions.length > 0) {
                      e.preventDefault();
                      setSearchActiveIndex((i) => (i + 1) % searchSuggestions.length);
                    } else if (e.key === "ArrowUp" && searchSuggestions.length > 0) {
                      e.preventDefault();
                      setSearchActiveIndex((i) =>
                        i <= 0 ? searchSuggestions.length - 1 : i - 1
                      );
                    } else if (e.key === "Enter" && searchActiveIndex >= 0) {
                      e.preventDefault();
                      handleSelectSearchSuggestion(searchSuggestions[searchActiveIndex]);
                    } else if (e.key === "Escape" && searchQuery) {
                      e.preventDefault();
                      clearSearch();
                    }
                  }}
                  placeholder="Buscar endereço e número"
                  className="flex-1 min-h-11 bg-transparent text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none max-lg:text-b-ink lg:text-b-ink max-lg:placeholder:text-b-ink-muted lg:placeholder:text-b-ink-muted"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="flex h-11 w-11 -mr-2 items-center justify-center text-slate-400 hover:text-slate-600 cursor-pointer shrink-0 max-lg:text-b-ink-muted lg:text-b-ink-muted max-lg:hover:text-b-ink lg:hover:text-b-ink"
                    aria-label="Limpar busca"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
              <p className="text-[10px] text-slate-400 text-right mt-1.5 pr-1 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                Dados © OpenStreetMap contributors • Iacanga - SP
              </p>
            </div>

            <div className="flex-1 overflow-y-auto p-4 lg:px-7" aria-live="polite">
              {isSearching && (
                <div className="flex items-center justify-center py-8 gap-2 text-slate-500 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                  <Loader2 className="w-5 h-5 animate-spin text-[#E59500] lg:text-b-red max-lg:text-b-red" />
                  <span className="text-xs font-medium">Buscando endereços em Iacanga...</span>
                </div>
              )}

              {!isSearching && searchSuggestions.length > 0 && (
                <div className="divide-y divide-slate-100 max-lg:divide-b-border lg:divide-b-border">
                  <ul id="address-search-listbox" role="listbox" aria-label="Endereços encontrados">
                    {searchSuggestions.map((item, idx) => (
                      <li
                        key={String(item.place_id)}
                        id={`address-search-option-${idx}`}
                        role="option"
                        aria-selected={idx === searchActiveIndex}
                      >
                        <button
                          type="button"
                          tabIndex={-1}
                          onClick={() => handleSelectSearchSuggestion(item)}
                          className={`max-lg:hover:bg-b-cream w-full min-h-11 flex items-center gap-3 py-3 px-2 hover:bg-[#FAF8F5] rounded-xl text-left transition-colors cursor-pointer lg:hover:bg-white lg:px-4 lg:rounded-[16px] ${
                            idx === searchActiveIndex ? "bg-[#FAF8F5] ring-2 ring-[#E59500]/40 max-lg:bg-b-cream max-lg:ring-b-red/40 lg:ring-b-red/40" : ""
                          }`}
                        >
                          <MapPin className="w-4 h-4 text-[#E59500] lg:text-b-red shrink-0 max-lg:text-b-red" />
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-semibold text-slate-800 truncate max-lg:text-b-ink lg:text-b-ink">
                              {item.address?.road || item.display_name.split(",")[0]}
                            </p>
                            <p className="text-xs text-slate-500 truncate mt-0.5 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                              {item.display_name}
                            </p>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400 shrink-0 max-lg:text-b-ink-muted lg:text-b-ink-muted" />
                        </button>
                      </li>
                    ))}
                  </ul>
                  <div className="pt-4 text-center">
                    <button
                      type="button"
                      onClick={handleOpenMapFromSearch}
                      className="min-h-11 text-sm font-bold text-[#E59500] lg:text-b-red hover:underline cursor-pointer max-lg:text-b-red"
                    >
                      Buscar pelo mapa
                    </button>
                  </div>
                </div>
              )}

              {!isSearching && searchError && (
                <div role="alert" className="py-10 px-4 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-800 max-lg:text-b-ink lg:text-b-ink">
                    Não conseguimos buscar agora
                  </p>
                  <p className="text-xs text-slate-500 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    Verifique sua conexão e tente de novo, ou escolha o ponto pelo mapa.
                  </p>
                  <button
                    type="button"
                    onClick={() => handleSearchChange(searchQuery)}
                    className="mt-2 mr-4 min-h-11 text-sm font-bold text-[#E59500] lg:text-b-red hover:underline cursor-pointer max-lg:text-b-red"
                  >
                    Tentar novamente
                  </button>
                  <button
                    type="button"
                    onClick={handleOpenMapFromSearch}
                    className="mt-2 min-h-11 text-sm font-bold text-[#E59500] lg:text-b-red hover:underline cursor-pointer max-lg:text-b-red"
                  >
                    Buscar pelo mapa
                  </button>
                </div>
              )}

              {!isSearching && !searchError && searchNotFound && (
                <div className="py-10 px-4 text-center space-y-2">
                  <p className="text-sm font-bold text-slate-800 max-lg:text-b-ink lg:text-b-ink">
                    Não encontramos esse endereço
                  </p>
                  <p className="text-xs text-slate-500 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    Verifique o que você digitou e tente de novo. Ou busque pelo mapa.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenMapFromSearch}
                    className="mt-2 inline-flex items-center gap-1.5 min-h-11 text-sm font-bold text-[#E59500] lg:text-b-red hover:underline cursor-pointer max-lg:text-b-red"
                  >
                    Buscar pelo mapa
                  </button>
                </div>
              )}

              {!isSearching && !searchError && !searchNotFound && searchSuggestions.length === 0 && (
                <div className="py-10 px-4 text-center space-y-2">
                  <p className="text-xs text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                    Digite pelo menos {MIN_SEARCH_CHARS} caracteres para buscar em Iacanga - SP.
                  </p>
                  <button
                    type="button"
                    onClick={handleOpenMapFromSearch}
                    className="mt-2 inline-flex items-center gap-1.5 min-h-11 text-sm font-bold text-[#E59500] lg:text-b-red hover:underline cursor-pointer max-lg:text-b-red"
                  >
                    Buscar pelo mapa
                  </button>
                </div>
              )}

              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => {
                    clearSearch();
                    setStep("manual");
                  }}
                  className="min-h-11 text-xs font-semibold text-slate-500 hover:text-slate-700 underline cursor-pointer max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:text-b-ink lg:hover:text-b-ink"
                >
                  Digitar endereço manualmente
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ======================================================== */}
        {/* ESTADO 2: MAPA EM TELA CHEIA                             */}
        {/* ======================================================== */}
        {step === "map" && (
          <MapSelectorView
            center={mapCoords}
            mapFailed={mapFailed}
            outOfArea={
              !isResolvingAddress &&
              !isMapMoving &&
              isOutOfAreaDecision(
                decidePinConfirmation({
                  lat: mapCoords.lat,
                  lng: mapCoords.lng,
                  city: selectedCity,
                  state: selectedState,
                  geocodeFailed,
                })
              )
            }
            isMoving={isMapMoving}
            onDragStart={() => {
              preservedCoordsRef.current = null;
              setIsMapMoving(true);
            }}
            onMapFatal={handleMapFatal}
            onManual={() => setStep("manual")}
            onCameraIdle={handleCameraIdle}
            onConfirm={handleConfirmMap}
            isResolving={isResolvingAddress}
            onBack={() => setStep("initial")}
            onLocateMe={() => locateUser(true)}
            isLocatingGps={isDetectingGps}
          />
        )}

        {/* ======================================================== */}
        {/* ESTADO 3: FORMULÁRIO DE COMPLEMENTO                      */}
        {/* ======================================================== */}
        {step === "details" && (
          <div className="flex flex-col h-full min-h-0 flex-1 bg-white lg:bg-b-cream">
            {/* Header */}
            <div className="flex items-center justify-between px-5 py-3.5 bg-white border-b border-slate-100 shrink-0 lg:justify-start lg:gap-2 lg:px-7 lg:pt-7 lg:pb-3 lg:border-b-0 max-lg:border-(--b-border) lg:bg-b-cream">
              <button
                type="button"
                onClick={() => setStep("map")}
                className="p-1 text-[#E59500] lg:text-b-red hover:opacity-80 active:scale-95 transition-all cursor-pointer max-lg:text-b-red"
                title="Voltar ao mapa"
              >
                <ChevronLeft className="w-6 h-6 stroke-[2.5]" />
              </button>
              <h1 className="text-[13px] font-extrabold tracking-wider text-slate-800 uppercase lg:flex-1 lg:normal-case lg:tracking-normal lg:font-b-display lg:font-black lg:text-[26px] lg:leading-8 lg:text-b-ink max-lg:text-b-ink max-lg:font-b-display max-lg:font-black max-lg:text-base max-lg:tracking-[0.4px]">
                Endereço de entrega
              </h1>
              <div className="w-6 lg:hidden" />
            </div>

            <div className="flex-1 overflow-y-auto pb-6">
              {/* Miniatura do Mapa com Ajustar Marcador */}
              <div className="relative h-44 w-full bg-[#E5F2E9] overflow-hidden border-b border-slate-100 max-lg:border-(--b-border) lg:border-(--b-border)">
                {!mapFailed && (
                  <MapErrorBoundary onError={() => {}} fallback={null}>
                    <LeafletAddressMap center={mapCoords} interactive={false} />
                  </MapErrorBoundary>
                )}

                <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full flex flex-col items-center">
                  <svg width="34" height="40" viewBox="0 0 42 48" fill="none">
                    <path
                      d="M21 0C9.402 0 0 9.402 0 21C0 34.125 18.375 46.725 20.055 47.775a1.5 1.5 0 001.89 0C23.625 46.725 42 34.125 42 21 42 9.402 32.598 0 21 0Z"
                      fill="#E59500"
                      className="lg:fill-b-red"
                    />
                    <circle cx="21" cy="19" r="6" fill="#FFFFFF" />
                    <circle cx="21" cy="19" r="3" fill="#E59500" className="lg:fill-b-red" />
                  </svg>
                  <div className="h-2 w-5 rounded-full bg-black/40 blur-[1px]" />
                </div>

                <button
                  type="button"
                  onClick={() => setStep("map")}
                  className="absolute bottom-3 left-1/2 -translate-x-1/2 px-4 py-1.5 bg-white text-slate-700 text-xs font-semibold rounded-full shadow-md hover:bg-slate-50 transition-all cursor-pointer max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:bg-b-cream lg:hover:bg-b-cream"
                >
                  Ajustar marcador
                </button>
              </div>

              {/* Rua e Bairro */}
              <div className="flex items-start justify-between px-5 py-4 border-b border-slate-100 lg:mx-7 lg:mt-4 lg:rounded-[20px] lg:bg-white lg:shadow-b-card lg:border-b-0 max-lg:border-(--b-border) lg:border-(--b-border)">
                <div className="min-w-0 flex-1">
                  <h2 className="text-sm font-extrabold text-slate-900 leading-snug max-lg:text-b-ink lg:text-b-ink">
                    {selectedStreet || "Localização selecionada"}
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    {(needsNeighborhoodInput ? bairroInput.trim() : selectedNeighborhood)
                      ? `${needsNeighborhoodInput ? bairroInput.trim() : selectedNeighborhood} - `
                      : ""}
                    {selectedCity}/{selectedState}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setStep("map")}
                  className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer max-lg:text-b-ink-muted lg:text-b-ink-muted max-lg:hover:text-b-ink lg:hover:text-b-ink"
                  title="Editar localização"
                >
                  <Pencil className="w-4 h-4 stroke-[2]" />
                </button>
              </div>

              {/* Campos */}
              <div className="p-5 space-y-4 lg:px-7">
                {/* Bairro obrigatório quando reverse geocode não retornou bairro */}
                {needsNeighborhoodInput && (
                  <div>
                    <input
                      type="text"
                      value={bairroInput}
                      maxLength={60}
                      onChange={(e) => {
                        setBairroInput(e.target.value);
                        if (bairroError) setBairroError("");
                      }}
                      placeholder="Bairro *"
                      className={`max-lg:text-b-ink lg:text-b-ink w-full px-3.5 py-3 text-sm text-slate-800 rounded-xl lg:rounded-[14px] lg:px-4 lg:h-[52px] lg:font-semibold border bg-white transition-colors focus:outline-none ${
                        bairroError
                          ? "border-red-500 focus:border-red-500"
                          : "border-slate-200 focus:border-[#E59500] max-lg:border-(--b-border) lg:border-(--b-border) max-lg:focus:border-b-red lg:focus:border-b-red"
                      }`}
                    />
                    <div className="flex items-center justify-between mt-1 px-1">
                      <span className="text-xs text-red-500">
                        {bairroError}
                      </span>
                      <span className="text-[11px] text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                        {bairroInput.length}/60
                      </span>
                    </div>
                  </div>
                )}

                {/* Número */}
                <div>
                  <input
                    type="text"
                    value={numero}
                    disabled={semNumero}
                    maxLength={60}
                    onChange={(e) => setNumero(e.target.value)}
                    placeholder="Número *"
                    className={`max-lg:text-b-ink lg:text-b-ink w-full px-3.5 py-3 text-sm text-slate-800 rounded-xl lg:rounded-[14px] lg:px-4 lg:h-[52px] lg:font-semibold border transition-colors focus:outline-none ${
                      semNumero
                        ? "bg-slate-100 border-slate-200 text-slate-400 max-lg:bg-b-cream max-lg:border-(--b-border) lg:border-(--b-border) max-lg:text-b-ink-muted lg:text-b-ink-muted"
                        : "bg-white border-slate-200 focus:border-[#E59500] max-lg:border-(--b-border) lg:border-(--b-border) max-lg:focus:border-b-red lg:focus:border-b-red"
                    }`}
                  />
                  <div className="flex items-center justify-between mt-1 px-1">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={semNumero}
                        onChange={(e) => {
                          setSemNumero(e.target.checked);
                          if (e.target.checked) setNumero("");
                        }}
                        className="w-4 h-4 rounded text-[#E59500] lg:text-b-red border-slate-300 focus:ring-[#E59500] max-lg:text-b-red max-lg:border-(--b-border) lg:border-(--b-border) max-lg:focus:ring-b-red lg:focus:ring-b-red"
                      />
                      <span className="text-xs text-slate-600 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                        Endereço sem número
                      </span>
                    </label>
                    <span className="text-[11px] text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                      {numero.length}/60
                    </span>
                  </div>
                </div>

                {/* Complemento */}
                <div>
                  <input
                    type="text"
                    value={complemento}
                    disabled={semComplemento}
                    maxLength={60}
                    onChange={(e) => setComplemento(e.target.value)}
                    placeholder="Complemento *"
                    className={`max-lg:text-b-ink lg:text-b-ink w-full px-3.5 py-3 text-sm text-slate-800 rounded-xl lg:rounded-[14px] lg:px-4 lg:h-[52px] lg:font-semibold border transition-colors focus:outline-none ${
                      semComplemento
                        ? "bg-slate-100 border-slate-200 text-slate-400 max-lg:bg-b-cream max-lg:border-(--b-border) lg:border-(--b-border) max-lg:text-b-ink-muted lg:text-b-ink-muted"
                        : "bg-white border-slate-200 focus:border-[#E59500] max-lg:border-(--b-border) lg:border-(--b-border) max-lg:focus:border-b-red lg:focus:border-b-red"
                    }`}
                  />
                  <div className="flex items-center justify-between mt-1 px-1">
                    <label className="flex items-center gap-2 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={semComplemento}
                        onChange={(e) => {
                          setSemComplemento(e.target.checked);
                          if (e.target.checked) setComplemento("");
                        }}
                        className="w-4 h-4 rounded text-[#E59500] lg:text-b-red border-slate-300 focus:ring-[#E59500] max-lg:text-b-red max-lg:border-(--b-border) lg:border-(--b-border) max-lg:focus:ring-b-red lg:focus:ring-b-red"
                      />
                      <span className="text-xs text-slate-600 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                        Endereço sem complemento
                      </span>
                    </label>
                    <span className="text-[11px] text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                      {complemento.length}/60
                    </span>
                  </div>
                </div>

                {/* Referência */}
                <div>
                  <input
                    type="text"
                    value={pontoReferencia}
                    maxLength={280}
                    onChange={(e) => setPontoReferencia(e.target.value)}
                    placeholder="Ponto de referência (opcional)"
                    className="w-full px-3.5 py-3 text-sm text-slate-800 rounded-xl lg:rounded-[14px] lg:px-4 lg:h-[52px] lg:font-semibold border border-slate-200 bg-white transition-colors focus:border-[#E59500] focus:outline-none max-lg:text-b-ink lg:text-b-ink max-lg:border-(--b-border) lg:border-(--b-border) max-lg:focus:border-b-red lg:focus:border-b-red"
                  />
                  <div className="flex justify-end mt-1 px-1">
                    <span className="text-[11px] text-slate-400 max-lg:text-b-ink-muted lg:text-b-ink-muted">
                      {pontoReferencia.length}/280
                    </span>
                  </div>
                </div>

                {/* Favoritar */}
                <div className="pt-2">
                  <p className="text-xs font-bold text-slate-800 mb-2.5 max-lg:text-b-ink lg:text-b-ink">
                    Favoritar endereço
                  </p>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() =>
                        setLabelFavorito(labelFavorito === "Casa" ? null : "Casa")
                      }
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        labelFavorito === "Casa"
                          ? "bg-[#E59500] lg:bg-b-red text-white shadow-xs max-lg:bg-b-red max-lg:text-white lg:text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 lg:border lg:border-(--b-border) max-lg:bg-b-cream max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:bg-b-cream-dark lg:hover:bg-b-cream-dark"
                      }`}
                    >
                      <Home className="w-3.5 h-3.5 stroke-[2.2]" />
                      Casa
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setLabelFavorito(
                          labelFavorito === "Trabalho" ? null : "Trabalho"
                        )
                      }
                      className={`flex items-center gap-2 px-4 py-2.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                        labelFavorito === "Trabalho"
                          ? "bg-[#E59500] lg:bg-b-red text-white shadow-xs max-lg:bg-b-red max-lg:text-white lg:text-white"
                          : "bg-slate-100 text-slate-700 hover:bg-slate-200 lg:border lg:border-(--b-border) max-lg:bg-b-cream max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:bg-b-cream-dark lg:hover:bg-b-cream-dark"
                      }`}
                    >
                      <Briefcase className="w-3.5 h-3.5 stroke-[2.2]" />
                      Trabalho
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Botão Ver batatas */}
            <div className="sticky bottom-0 inset-x-0 p-4 bg-white border-t border-slate-100 shadow-md shrink-0 lg:bg-b-cream lg:px-7 lg:pb-7 lg:border-t-0 lg:shadow-none max-lg:border-(--b-border) lg:border-(--b-border)">
              <button
                type="button"
                disabled={!isDetailsValid || isSaving}
                onClick={handleSaveFinalAddress}
                className={`w-full py-3.5 px-4 rounded-2xl font-bold text-sm transition-all shadow-sm flex items-center justify-center cursor-pointer lg:rounded-full lg:font-extrabold ${
                  isDetailsValid && !isSaving
                    ? "bg-[#E59500] lg:bg-b-red text-white hover:bg-[#D48600] lg:hover:bg-b-red-dark active:scale-[0.99] max-lg:hover:bg-b-red-dark max-lg:bg-b-red max-lg:text-white lg:text-white"
                    : "bg-[#F3EFE8] text-[#B0AAA2] cursor-not-allowed shadow-none max-lg:bg-b-cream max-lg:text-b-ink-muted lg:text-b-ink-muted"
                }`}
              >
                {isSaving ? (
                  <div className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Salvando endereço...</span>
                  </div>
                ) : (
                  "Ver batatas"
                )}
              </button>
            </div>
          </div>
        )}

        {step === "manual" && (
          <ManualAddressForm
            isSaving={isSaving}
            showMapNotice={mapFailed}
            onBack={() => setStep("initial")}
            onSubmit={handleSaveManualAddress}
          />
        )}

        <OutOfAreaDialog
          isOpen={outOfAreaOpen}
          onClose={handleCloseOutOfArea}
          onRecenterIacanga={handleRecenterIacanga}
        />
      </div>
  );
  return flowBody;
};

export default AddressFlow;
