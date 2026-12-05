"use client"

import { useEffect, useRef } from "react"
import { Minus, Plus } from "lucide-react"
import "leaflet/dist/leaflet.css"
import {
  IACANGA_MAP_BOUNDS,
  MAP_DEFAULT_ZOOM,
  MAP_MAX_ZOOM,
  MAP_MIN_POSITION_ZOOM,
  MAP_MIN_ZOOM,
  shouldAbandonMap,
} from "@/lib/delivery-area"

export interface LeafletAddressMapProps {
  center: { lat: number; lng: number }
  /** false = miniatura estática (sem gestos nem controles). */
  interactive?: boolean
  onMoveStart?: () => void
  /** Disparado ao terminar qualquer movimento (arrasto, zoom ou setView). */
  onMoveEnd?: (coords: { lat: number; lng: number }) => void
  /** Leaflet ou tiles falharam: o pai deve oferecer o formulário manual. */
  onFatal?: (reason: string) => void
  className?: string
}

const COORD_EPSILON = 0.00005

/**
 * Mapa OpenStreetMap (Leaflet puro). O pino fica no pai, fixo no centro do mapa.
 * Carregado só no cliente (next/dynamic, ssr: false).
 */
export default function LeafletAddressMap({
  center,
  interactive = true,
  onMoveStart,
  onMoveEnd,
  onFatal,
  className = "",
}: LeafletAddressMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const mapRef = useRef<any>(null)
  const centerRef = useRef(center)
  centerRef.current = center
  const cbRef = useRef({ onMoveStart, onMoveEnd, onFatal })
  cbRef.current = { onMoveStart, onMoveEnd, onFatal }

  // Inicializa o Leaflet uma vez
  useEffect(() => {
    let disposed = false
    const el = containerRef.current
    if (!el) return

    import("leaflet")
      .then((mod) => {
        if (disposed || !containerRef.current || mapRef.current) return
        const L = mod.default ?? mod

        const b = IACANGA_MAP_BOUNDS
        const bounds = L.latLngBounds([b.south, b.west], [b.north, b.east])

        const map = L.map(containerRef.current, {
          center: [centerRef.current.lat, centerRef.current.lng],
          zoom: MAP_DEFAULT_ZOOM,
          minZoom: MAP_MIN_ZOOM,
          maxZoom: MAP_MAX_ZOOM,
          maxBounds: bounds,
          maxBoundsViscosity: 1.0,
          zoomControl: false,
          attributionControl: false,
          dragging: interactive,
          touchZoom: interactive,
          scrollWheelZoom: interactive,
          doubleClickZoom: interactive,
          boxZoom: false,
          keyboard: interactive,
          tap: false,
        } as Record<string, unknown>)

        const stats = { loaded: 0, errors: 0 }
        let fatal = false
        const layer = L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: MAP_MAX_ZOOM,
          maxNativeZoom: 19,
          crossOrigin: false,
        })
        layer.on("tileload", () => {
          stats.loaded += 1
        })
        layer.on("tileerror", () => {
          stats.errors += 1
          if (!fatal && shouldAbandonMap(stats)) {
            fatal = true
            cbRef.current.onFatal?.("tiles")
          }
        })
        layer.addTo(map)

        map.on("movestart", () => cbRef.current.onMoveStart?.())
        map.on("moveend", () => {
          const c = map.getCenter()
          cbRef.current.onMoveEnd?.({ lat: c.lat, lng: c.lng })
        })

        mapRef.current = map
        // Garante tamanho correto após layout (modal/animações)
        setTimeout(() => {
          if (!disposed && mapRef.current) mapRef.current.invalidateSize()
        }, 120)
      })
      .catch(() => {
        if (!disposed) cbRef.current.onFatal?.("leaflet-import")
      })

    return () => {
      disposed = true
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Recentraliza quando o centro vem de fora (GPS, busca, recentrar) e difere do atual
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const cur = map.getCenter()
    if (
      Math.abs(cur.lat - center.lat) <= COORD_EPSILON &&
      Math.abs(cur.lng - center.lng) <= COORD_EPSILON
    ) {
      return
    }
    map.setView([center.lat, center.lng], Math.max(map.getZoom(), MAP_MIN_POSITION_ZOOM + 1), {
      animate: interactive,
    })
  }, [center, interactive])

  // Caso o mapa inicialize depois do primeiro center (import assíncrono), o center inicial já é usado em L.map.

  const zoomBy = (delta: number) => {
    const map = mapRef.current
    if (!map) return
    if (delta > 0) map.zoomIn()
    else map.zoomOut()
  }

  return (
    <div className={`max-lg:bg-b-cream-dark lg:bg-b-cream-dark relative isolate z-0 h-full w-full overflow-hidden bg-[#EFE9DD] ${className}`}>
      <div
        ref={containerRef}
        className="absolute inset-0 h-full w-full"
        role="application"
        aria-label="Mapa de Iacanga para escolher o endereço de entrega"
        style={{ touchAction: interactive ? "none" : undefined }}
      />

      {interactive && (
        <div className="absolute bottom-44 right-4 z-[500] flex flex-col overflow-hidden rounded-xl border border-slate-200/80 bg-white shadow-lg max-lg:border-(--b-border) lg:border-(--b-border)">
          <button
            type="button"
            onClick={() => zoomBy(1)}
            className="flex h-11 w-11 items-center justify-center border-b border-slate-100 text-slate-700 transition-colors hover:bg-slate-50 active:bg-slate-100 max-lg:border-(--b-border) lg:border-(--b-border) max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:bg-b-cream lg:hover:bg-b-cream max-lg:active:bg-b-cream-dark lg:active:bg-b-cream-dark"
            aria-label="Aproximar mapa"
          >
            <Plus className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={() => zoomBy(-1)}
            className="flex h-11 w-11 items-center justify-center text-slate-700 transition-colors hover:bg-slate-50 active:bg-slate-100 max-lg:text-b-ink-secondary lg:text-b-ink-secondary max-lg:hover:bg-b-cream lg:hover:bg-b-cream max-lg:active:bg-b-cream-dark lg:active:bg-b-cream-dark"
            aria-label="Afastar mapa"
          >
            <Minus className="h-5 w-5" />
          </button>
        </div>
      )}

      <a
        href="https://www.openstreetmap.org/copyright"
        target="_blank"
        rel="noopener noreferrer"
        className={`max-lg:text-b-ink-secondary lg:text-b-ink-secondary absolute left-1.5 z-[500] rounded bg-white/85 px-1.5 py-0.5 text-[10px] text-slate-600 ${
          interactive ? "bottom-[5.25rem]" : "bottom-1.5"
        }`}
      >
        © OpenStreetMap contributors
      </a>
    </div>
  )
}
