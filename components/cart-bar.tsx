"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { useCart } from "@/lib/cart-context"
import { useAuth } from "@/lib/auth-context"
import { shouldShowMobileTabBar } from "@/lib/mobile-tab-routes"
import { storeStatusManager, type StoreStatus } from "@/lib/store-status-manager"
import { buildCartTagPath, CART_TAG_ROTATION_DEG, formatCartTagText } from "@/lib/b-home"

const DEFAULT_TAG_SIZE = { width: 212, height: 48 }

// A entrada animada acontece só na primeira vez que a sacola aparece com itens; voltar de uma rota
// oculta (ex.: /admin -> home) não repete a animação.
let cartEntryPlayed = false

function BagIcon() {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
      <path
        d="M5 7H19L20 19.5C20.08 20.33 19.43 21 18.6 21H5.4C4.57 21 3.92 20.33 4 19.5L5 7Z"
        stroke="var(--b-cream)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M9 7V6C9 4.34 10.34 3 12 3C13.66 3 15 4.34 15 6V7"
        stroke="var(--b-cream)"
        strokeWidth={2}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

interface CartTagBProps {
  text: string
  bottom: string
  onClick: (e: React.MouseEvent) => void
}

/** Etiqueta inclinada da sacola do redesign B (port de Batatop-app/components/CartBar.js). */
function CartTagB({ text, bottom, onClick }: CartTagBProps) {
  const linkRef = useRef<HTMLAnchorElement>(null)
  const [size, setSize] = useState(DEFAULT_TAG_SIZE)
  const [animateEntry] = useState(() => !cartEntryPlayed)

  useEffect(() => {
    const el = linkRef.current
    if (!el) return
    const update = () => {
      const width = el.offsetWidth
      const height = el.offsetHeight
      if (width <= 0 || height <= 0) return
      setSize((prev) =>
        Math.abs(prev.width - width) < 0.5 && Math.abs(prev.height - height) < 0.5 ? prev : { width, height },
      )
    }
    update()
    if (typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const path = useMemo(
    () => buildCartTagPath(size.width, size.height, { tipWidth: 22, rightRadius: 12, tipRadius: 4 }),
    [size.width, size.height],
  )

  return (
    <div className="lg:hidden fixed right-[22px] z-[49] font-b-body" style={{ bottom }}>
      <div style={{ transform: `rotate(${CART_TAG_ROTATION_DEG}deg)` }}>
        <div className={animateEntry ? "b-tag-enter" : undefined}>
          <Link
            ref={linkRef}
            href="/checkout"
            onClick={onClick}
            aria-label={`Ver sacola: ${text}`}
            className="b-press relative block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-ink focus-visible:ring-offset-2 rounded-xl"
            style={{ maxWidth: "calc(100vw - 44px)" }}
          >
            {path && (
              <svg
                aria-hidden="true"
                focusable="false"
                className="absolute left-0 top-0 overflow-visible"
                width={size.width}
                height={size.height + 6}
                viewBox={`0 0 ${size.width} ${size.height + 6}`}
              >
                <g transform="translate(0 3)">
                  <path d={path} fill="rgba(36, 18, 10, 0.18)" />
                </g>
                <path d={path} fill="var(--b-red)" />
                <circle cx={21} cy={size.height / 2} r={4.75} fill="var(--b-cream)" />
              </svg>
            )}
            <span className="relative flex min-h-12 min-w-[212px] items-center justify-center gap-2 py-3 pl-[38px] pr-[22px]">
              <BagIcon />
              {/* Texto "Ver sacola" só para leitores/testes e2e: o rótulo visível segue o do app */}
              <span className="sr-only">Ver sacola</span>
              <span className="truncate text-sm leading-[18px] font-black text-white">{text}</span>
            </span>
          </Link>
        </div>
      </div>
    </div>
  )
}

const hasLocalAuthToken = (): boolean => {
  if (typeof window === "undefined") return false
  try {
    const hasCookie = Boolean(
      document.cookie &&
        (document.cookie.includes("sb-") ||
          document.cookie.includes("supabase.auth.token"))
    )
    const hasStorage = Object.keys(localStorage).some(
      (k) => k.startsWith("sb-") || k.includes("supabase.auth.token")
    )
    return hasCookie || hasStorage
  } catch {
    return false
  }
}

export function CartBar() {
  const pathname = usePathname()
  const { items, getTotalPrice } = useCart()
  const { user, loading: authLoading, openAuthModal } = useAuth()
  const [isMapActive, setIsMapActive] = useState(false)
  const [isDeliveryFeeEnabled, setIsDeliveryFeeEnabled] = useState(true)
  const [deliveryFee, setDeliveryFee] = useState(0)
  const [statusLoaded, setStatusLoaded] = useState(false)

  useEffect(() => {
    let active = true
    const applyStatus = (status?: StoreStatus | null) => {
      if (!active || !status) return
      setIsDeliveryFeeEnabled(Boolean(status.isDeliveryFeeEnabled))
      setDeliveryFee(typeof status.deliveryFee === "number" ? status.deliveryFee : 0)
      setStatusLoaded(true)
    }

    storeStatusManager.getStatus().then(applyStatus).catch(() => {})

    const handleStatusChange = (e: Event) => {
      const detail = (e as CustomEvent<StoreStatus>).detail
      if (detail) {
        applyStatus(detail)
      } else {
        storeStatusManager.getStatus().then(applyStatus).catch(() => {})
      }
    }

    window.addEventListener("store-status-changed", handleStatusChange)
    return () => {
      active = false
      window.removeEventListener("store-status-changed", handleStatusChange)
    }
  }, [])

  useEffect(() => {
    const handleMapState = (e: any) => {
      setIsMapActive(Boolean(e.detail?.active))
    }

    const checkDataset = () => {
      const active =
        document.body.dataset.mapActive === "true" ||
        document.documentElement.dataset.mapActive === "true" ||
        document.body.dataset.addressModalOpen === "true"
      setIsMapActive(active)
    }

    window.addEventListener("map-view-active", handleMapState)
    window.addEventListener("address-modal-state", handleMapState)

    const observer = new MutationObserver(checkDataset)
    observer.observe(document.body, { attributes: true, attributeFilter: ["data-map-active", "data-address-modal-open"] })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-map-active", "data-address-modal-open"] })

    checkDataset()

    return () => {
      window.removeEventListener("map-view-active", handleMapState)
      window.removeEventListener("address-modal-state", handleMapState)
      observer.disconnect()
    }
  }, [])

  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0)
  const totalPrice = getTotalPrice()
  const previousTotalRef = useRef(0)
  const [animateCapsule, setAnimateCapsule] = useState(false)

  // Sacola restaurada do armazenamento não é "novidade": entra sem animação.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem("batata top-cart") || "[]")
      if (Array.isArray(saved) && saved.length > 0) cartEntryPlayed = true
    } catch {}
  }, [])

  // Sacola esvaziada: a próxima inclusão volta a animar.
  useEffect(() => {
    if (previousTotalRef.current > 0 && totalItems === 0) cartEntryPlayed = false
    if (previousTotalRef.current === 0 && totalItems > 0) setAnimateCapsule(!cartEntryPlayed)
    previousTotalRef.current = totalItems
  }, [totalItems])

  // Regras estritas de ocultação da Barra Flutuante da Sacola
  const isHiddenRoute =
    !pathname ||
    pathname === "/checkout" ||
    pathname.startsWith("/checkout") ||
    pathname === "/carrinho" ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/cadastro") ||
    pathname.startsWith("/enderecos") ||
    pathname.startsWith("/cupons") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/payments") ||
    pathname.startsWith("/perfil/pagamentos") ||
    pathname.startsWith("/excluir-conta") ||
    pathname.startsWith("/selecionar-endereco") ||
    pathname.startsWith("/reset-password")

  const isVisible = totalItems > 0 && !isHiddenRoute && !isMapActive && !(authLoading && !user)

  // Marcado no pai, depois do efeito acima: num efeito do filho, rodava antes e anulava a entrada da cápsula.
  useEffect(() => {
    if (isVisible) cartEntryPlayed = true
  }, [isVisible])

  // Exibir somente quando totalItems > 0 e não estiver em rota restrita nem com mapa ativo
  // Também só aparece depois de resolvida a sessão, para não mostrar um estado de verificação.
  if (!isVisible) {
    return null
  }

  // Verifica se a TabBar móvel está visível para calcular o offset inferior
  const isMainTab =
    pathname === "/" ||
    pathname === "/cardapio" ||
    pathname === "/pedidos" ||
    pathname === "/perfil" ||
    pathname === "/profile"

  // Se a TabBar estiver ativa no mobile, fica acima dela (bottom-16 = 64px)
  const bottomPositionClass = isMainTab
    ? "bottom-16 lg:bottom-0"
    : "bottom-0"

  const handleCheckoutClick = (e: React.MouseEvent) => {
    // 1. Se autenticado ou com token presente nos cookies/localStorage, permite navegação direta
    if (user || hasLocalAuthToken()) {
      return
    }

    // 2. Usuário comprovadamente não autenticado: abre modal de auth
    e.preventDefault()
    openAuthModal()
  }

  // Redesign B (< 1024px): vértice da etiqueta 14px sobre a navbar flutuante, igual ao app.
  const safeBottom = "max(env(safe-area-inset-bottom), 10px)"
  // A navbar agora também aparece em subpáginas (lib/mobile-tab-routes), então a etiqueta acompanha.
  const tagBottom = shouldShowMobileTabBar(pathname) ? `calc(70px + ${safeBottom})` : `calc(${safeBottom} + 8px)`

  // No detalhe do pedido a etiqueta cobriria o botão "Copiar Código Pix" no mobile
  const isOrderDetail = pathname.startsWith("/pedidos/")

  return (
    <>
    {!isOrderDetail && (
      <CartTagB
        text={formatCartTagText(totalItems, totalPrice)}
        bottom={tagBottom}
        onClick={handleCheckoutClick}
      />
    )}
    {/* Desktop: cápsula flutuante do redesign B no canto inferior direito.
        data-cart-capsule reserva respiro no rodapé (app/globals.css). */}
    <aside
      aria-label="Resumo da sacola flutuante"
      data-cart-capsule
      onAnimationEnd={() => setAnimateCapsule(false)}
      className={`max-lg:hidden fixed right-6 bottom-6 z-[49] font-b-body ${animateCapsule ? "b-tag-enter" : ""}`}
    >
      <div className="flex items-center gap-4 rounded-full border border-(--b-border) bg-white py-2 pr-2 pl-3 shadow-b-navbar">
        <Link
          href="/checkout"
          onClick={handleCheckoutClick}
          className="group flex min-w-0 items-center gap-2.5 rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red"
        >
          <Image src="/brand/logo.png" alt="Batata Top" width={48} height={48} className="h-12 w-12 shrink-0 object-contain" />
          <span className="flex flex-col">
            <span className="text-xs leading-4 font-bold whitespace-nowrap text-b-ink-secondary">
              {!statusLoaded ? (
                "Total sem entrega"
              ) : isDeliveryFeeEnabled && deliveryFee > 0 ? (
                <>
                  Total + entrega{" "}
                  <strong className="font-black text-b-ink">R$ {deliveryFee.toFixed(2).replace(".", ",")}</strong>
                </>
              ) : (
                <>
                  Total com <strong className="font-black text-b-ink">entrega grátis</strong>
                </>
              )}
            </span>
            <span className="flex items-baseline gap-1.5 whitespace-nowrap">
              <span className="font-b-display text-lg leading-6 font-black text-b-ink group-hover:text-b-red">
                R$ {totalPrice.toFixed(2).replace(".", ",")}
              </span>
              <span className="text-xs font-semibold text-b-ink-muted">
                / {totalItems} {totalItems === 1 ? "item" : "itens"}
              </span>
            </span>
          </span>
        </Link>
        <Link
          href="/checkout"
          onClick={handleCheckoutClick}
          className="flex h-12 items-center rounded-full bg-b-red px-6 text-[15px] font-black whitespace-nowrap text-white transition-[background-color,transform] hover:bg-b-red-dark active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-ink focus-visible:ring-offset-2"
        >
          Ver sacola
        </Link>
      </div>
    </aside>
    </>
  )
}
