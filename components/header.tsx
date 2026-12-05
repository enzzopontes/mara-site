"use client"

import Link from "next/link"
import {
  ShoppingCart,
  ShieldAlert,
  Search,
  User,
  ChevronDown,
  Home,
  UtensilsCrossed,
  Package,
  MapPin,
  ShoppingBag,
} from "lucide-react"
import { useCart } from "@/lib/cart-context"
import { useAuth } from "@/lib/auth-context"
import { useState, useEffect, useRef } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import Image from "next/image"
import { AddressModal } from "@/components/address-modal"
import { GuestTopbar } from "@/components/guest-topbar"
import { addressesManager } from "@/lib/addresses-manager"
import { storeStatusManager } from "@/lib/store-status-manager"
import { isAdmin as checkIsAdmin } from "@/lib/supabase/admin"
import { MeltDrips } from "@/components/melt-drips"
import { formatMoneyBR } from "@/lib/b-home"
import { pickName } from "@/lib/display-name"

interface HeaderProps {
  variant?: "default" | "simple"
}

function getTimeGreeting(): string {
  const h = new Date().getHours()
  if (h >= 5 && h < 12) return "Bom dia"
  if (h >= 12 && h < 18) return "Boa tarde"
  return "Boa noite"
}

function getFirstName(fullName?: string | null): string | null {
  const raw = fullName?.trim()
  if (!raw) return null
  const first = raw.split(/\s+/)[0]
  if (!first) return null
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase()
}

export function Header({ variant = "default" }: HeaderProps) {
  const router = useRouter()
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { items, subtotal } = useCart()
  const { user, loading: authLoading, openAuthModal } = useAuth()

  const [mounted, setMounted] = useState(false)
  const [timeGreeting, setTimeGreeting] = useState("Olá")
  const [searchTerm, setSearchTerm] = useState(searchParams.get("q") || "")
  const [defaultAddress, setDefaultAddress] = useState<string>("Iacanga - SP")
  const [addressLoading, setAddressLoading] = useState(true)
  const [isAddressModalOpen, setIsAddressModalOpen] = useState(false)
  // Redesign B desktop: busca discreta no header (abre um campo sob o botão de lupa).
  const [desktopSearchOpen, setDesktopSearchOpen] = useState(false)
  const [isOpen, setIsOpen] = useState(true)
  const [statusLoading, setStatusLoading] = useState(true)
  const [isAdmin, setIsAdmin] = useState(false)
  const [isHeaderHidden, setIsHeaderHidden] = useState(false)

  const hiddenRef = useRef(false)
  const addressRequestIdRef = useRef(0)
  const headerWrapperRef = useRef<HTMLDivElement>(null)
  // Redesign B (Início < 1024px): topo vermelho fica compacto ao rolar (busca aparece,
  // pílula do endereço some e o queijo pinga), igual ao header da Início do app.
  const bHeaderRef = useRef<HTMLElement>(null)
  const [bCompactActive, setBCompactActive] = useState(false)


  const totalItems = items.reduce((sum, item) => sum + item.quantity, 0)
  const firstName = user ? getFirstName(pickName(user.user_metadata?.full_name, user.user_metadata?.name)) : null
  const greeting = firstName ? `${timeGreeting}, ${firstName}` : timeGreeting

  useEffect(() => {
    setTimeGreeting(getTimeGreeting())
    setMounted(true)
  }, [])

  useEffect(() => {
    if (!user) {
      setIsAdmin(false)
      return
    }
    let active = true
    checkIsAdmin(user.id)
      .then((res) => {
        if (active) setIsAdmin(Boolean(res))
      })
      .catch(() => {
        if (active) setIsAdmin(false)
      })
    return () => {
      active = false
    }
  }, [user])

  const loadDefaultAddress = async (isActive: () => boolean = () => true) => {
    if (authLoading || !isActive()) return
    const requestId = ++addressRequestIdRef.current
    const isCurrent = () => isActive() && requestId === addressRequestIdRef.current
    setAddressLoading(true)
    try {
      let nextAddress = "Iacanga - SP"
      if (user) {
        const addresses = await addressesManager.getUserAddresses(user.id)
        const def = addresses.find((a) => a.is_default) || addresses[0]
        if (def) {
          nextAddress = `${def.street}, ${def.number}`
        }
      } else {
        const guestAddr = typeof window !== "undefined" ? localStorage.getItem("batata_top_guest_address") : null
        if (guestAddr) {
          try {
            const parsed = JSON.parse(guestAddr)
            if (parsed?.street && parsed?.number) {
              nextAddress = `${parsed.street}, ${parsed.number}`
            }
          } catch {
            nextAddress = "Iacanga - SP"
          }
        }
      }
      if (isCurrent()) setDefaultAddress(nextAddress)
    } catch {
      if (isCurrent()) setDefaultAddress("Iacanga - SP")
    } finally {
      if (isCurrent()) setAddressLoading(false)
    }
  }

  useEffect(() => {
    if (authLoading) return
    let active = true
    const isActive = () => active
    loadDefaultAddress(isActive)
    const handleAddressChange = () => loadDefaultAddress(isActive)
    window.addEventListener("address-changed", handleAddressChange)
    return () => {
      active = false
      window.removeEventListener("address-changed", handleAddressChange)
    }
  }, [user, authLoading])

  useEffect(() => {
    let active = true
    const updateStoreStatus = async () => {
      try {
        const status = await storeStatusManager.getStatus()
        if (active) setIsOpen(status.isOpen)
      } catch (err) {
        console.error("Erro ao carregar status da loja:", err)
      } finally {
        if (active) setStatusLoading(false)
      }
    }
    updateStoreStatus()
    window.addEventListener("store-status-changed", updateStoreStatus)
    const interval = setInterval(updateStoreStatus, 10000)
    return () => {
      active = false
      window.removeEventListener("store-status-changed", updateStoreStatus)
      clearInterval(interval)
    }
  }, [])

  // Sincronização de scroll suave entre Header e CategoryBar
  useEffect(() => {
    if (pathname !== "/" && pathname !== "/cardapio") {
      hiddenRef.current = false
      setIsHeaderHidden(false)
      return
    }

    const onHeaderScrollSwap = (event: Event) => {
      const customEvent = event as CustomEvent<{ headerHidden?: boolean }>
      if (typeof customEvent.detail?.headerHidden === "boolean") {
        hiddenRef.current = customEvent.detail.headerHidden
        setIsHeaderHidden(customEvent.detail.headerHidden)
      }
    }

    const handleScroll = () => {
      if (window.scrollY <= 45 && hiddenRef.current) {
        hiddenRef.current = false
        setIsHeaderHidden(false)
      }
    }

    window.addEventListener("header-scroll-swap", onHeaderScrollSwap)
    window.addEventListener("scroll", handleScroll, { passive: true })
    if (window.scrollY <= 45) {
      hiddenRef.current = false
      setIsHeaderHidden(false)
    }

    return () => {
      window.removeEventListener("header-scroll-swap", onHeaderScrollSwap)
      window.removeEventListener("scroll", handleScroll)
    }
  }, [pathname])

  useEffect(() => {
    if (pathname !== "/cardapio") return
    const onCatalogSearch = (e: Event) => {
      const customEvent = e as CustomEvent<{ query?: string }>
      if (typeof customEvent.detail?.query === "string") {
        setSearchTerm(customEvent.detail.query)
      }
    }
    window.addEventListener("catalog-search", onCatalogSearch)
    return () => window.removeEventListener("catalog-search", onCatalogSearch)
  }, [pathname])

  useEffect(() => {
    if (pathname !== "/") return
    let rafId: number | null = null
    let lastActive = false
    const update = () => {
      rafId = null
      const el = bHeaderRef.current
      if (!el) return
      const hero = document.getElementById("b-home-hero")
      // Mesmo intervalo do app: progresso de 0 a 1 entre (altura do vermelho - 48) e (- 8).
      const c = hero ? hero.offsetHeight : 140
      const y = window.scrollY
      const progress = Math.min(1, Math.max(0, (y - (c - 48)) / 40))
      el.style.setProperty("--b-compact", String(progress))
      const active = progress > 0.5
      if (active !== lastActive) {
        lastActive = active
        setBCompactActive(active)
      }
    }
    const onScroll = () => {
      if (rafId === null) rafId = window.requestAnimationFrame(update)
    }
    update()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })
    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [pathname])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    if (searchTerm.trim()) {
      setDesktopSearchOpen(false)
      router.push(`/cardapio?q=${encodeURIComponent(searchTerm.trim())}`)
    }
  }

  const isActive = (path: string) => {
    if (!pathname) return false
    if (path === "/" && pathname === "/") return true
    if (path === "/perfil") return pathname === "/perfil" || pathname.startsWith("/perfil/")
    if (path !== "/" && path !== "#" && pathname.startsWith(path)) return true
    return false
  }

  const hideHeader = isHeaderHidden && (pathname === "/" || pathname === "/cardapio")

  useEffect(() => {
    if (hideHeader && headerWrapperRef.current) {
      const active = document.activeElement
      if (active instanceof HTMLElement && headerWrapperRef.current.contains(active)) {
        active.blur()
      }
    }
  }, [hideHeader])

  // Checkout: o header só é montado no desktop (>= 1024px, via DesktopHeaderB); abaixo disso a tela tem o próprio topo.
  const isCheckout = pathname === "/checkout" || pathname?.startsWith("/checkout")
  if (pathname?.startsWith("/admin")) return null

  if (variant === "simple") {
    return (
      <header className="w-full bg-white border-b border-[#ECE7E0] h-16 sticky top-0 z-40 flex items-center">
        <div className="container mx-auto px-4 flex justify-center">
          <Link href="/" className="relative w-11 h-11 transition-transform hover:scale-105">
            <Image
              src="/brand/logo.png"
              alt="batata top Delivery"
              fill
              className="rounded-full object-contain pointer-events-none"
              priority
            />
          </Link>
        </div>
      </header>
    )
  }

  const isPerfil = pathname === "/perfil" || pathname?.startsWith("/perfil") || pathname === "/meus-dados"
  const isInitialLoading = !mounted || authLoading || addressLoading
  const isHome = pathname === "/"
  // Redesign B (< 1024px): o Cardápio desenha o próprio topo vermelho (MenuStickyNav), igual ao app.
  const isCardapio = pathname === "/cardapio"
  // Redesign B (< 1024px): estas telas desenham o próprio topo vermelho.
  const hasOwnBTop =
    pathname === "/pedidos" || pathname?.startsWith("/pedidos/") || pathname === "/notificacoes" || pathname === "/excluir-conta" ||
    pathname === "/cupons" || pathname === "/termos" || pathname === "/privacidade" || pathname === "/reembolso"
  const avatarInitial = firstName ? firstName.charAt(0) : null

  return (
    <>
      {isHome && (
        /* ── Header da Início no redesign B (somente < 1024px) ── */
        <header
          ref={bHeaderRef}
          className="lg:hidden sticky top-0 z-40 w-full bg-b-red font-b-body"
          style={{ "--b-compact": 0 } as React.CSSProperties}
        >
          <div className="flex items-center gap-2.5 min-h-[68px] px-5 py-3">
            <button
              type="button"
              onClick={() => setIsAddressModalOpen(true)}
              aria-label={`Endereço de entrega: ${defaultAddress}`}
              className="b-press relative flex h-[38px] min-w-0 shrink items-center -ml-0.5 mr-auto px-3 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/70 rounded-[19px]"
            >
              <span
                aria-hidden="true"
                className="absolute inset-0 rounded-[19px] bg-white/16"
                style={{ opacity: "calc(1 - var(--b-compact))" }}
              />
              {isInitialLoading ? (
                <span className="relative block h-3.5 w-40 rounded bg-white/25 animate-pulse" />
              ) : (
                <span className="relative flex min-w-0 items-center gap-1.5 text-white">
                  <MapPin className="h-[17px] w-[17px] shrink-0" aria-hidden="true" />
                  <span className="truncate text-sm leading-[18px] font-extrabold">{defaultAddress}</span>
                  <ChevronDown className="h-[15px] w-[15px] shrink-0" aria-hidden="true" />
                </span>
              )}
            </button>

            <div
              aria-hidden={!bCompactActive}
              inert={!bCompactActive}
              style={{
                opacity: "var(--b-compact)",
                transform: "scale(calc(0.85 + var(--b-compact) * 0.15))",
              }}
            >
              <Link
                href="/cardapio"
                aria-label="Buscar no cardápio"
                className="b-press flex h-10 w-10 items-center justify-center rounded-full bg-white/16 text-white"
              >
                <Search className="h-[18px] w-[18px]" aria-hidden="true" />
              </Link>
            </div>

            {user ? (
              <Link
                href="/perfil"
                aria-label="Abrir perfil"
                className="b-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-b-yellow text-b-ink"
              >
                {avatarInitial ? (
                  <span className="font-b-display text-lg leading-[22px]">{avatarInitial}</span>
                ) : (
                  <User className="h-[18px] w-[18px] fill-current" aria-hidden="true" />
                )}
              </Link>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                aria-label="Abrir perfil"
                className="b-press flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-b-yellow text-b-ink cursor-pointer"
              >
                <User className="h-[18px] w-[18px] fill-current" aria-hidden="true" />
              </button>
            )}
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-0 right-0 top-full -mt-px"
            style={{ opacity: "var(--b-compact)" }}
          >
            <MeltDrips band={0} variant="compact" />
          </div>
        </header>
      )}

      {/* Aviso de convidado no desktop: fora do bloco fixo, rola com a página e não altera a altura do header */}
      <GuestTopbar onOpenAuth={openAuthModal} desktopOnly={true} />

      {/* ── Header do redesign B no desktop (>= 1024px): faixa vermelha + queijo escorrendo ──
          A faixa do queijo é transparente entre as gotas e não captura cliques. */}
      <div className="max-lg:hidden sticky top-0 z-40 pointer-events-none font-b-body">
        <header className="pointer-events-auto bg-b-red">
          <div className="mx-auto flex h-[111px] w-full max-w-[1440px] items-center justify-between gap-4 px-8 pt-[18px] pb-[10px] xl:px-16">
            <Link
              href="/"
              aria-label="Batata Top - Página Inicial"
              className="relative block h-[66px] w-[140px] shrink-0 rounded-[14px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-yellow xl:h-[83px] xl:w-[220px]"
            >
              <Image
                src="/images/batata-top-estendida.png"
                alt="Batata Top Delivery"
                fill
                sizes="220px"
                priority
                className="pointer-events-none object-contain"
              />
            </Link>

            <nav aria-label="Navegação principal" className="flex items-center gap-1.5">
              {[
                { href: "/", label: "Início" },
                { href: "/cardapio", label: "Cardápio" },
                { href: "/pedidos", label: "Pedidos" },
                { href: "/ajuda", label: "Ajuda" },
              ].map((link) => {
                const active = isActive(link.href)
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={`rounded-full px-3 py-2.5 text-base leading-[22px] font-black transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-b-red xl:px-5 ${
                      active ? "bg-b-yellow text-b-ink" : "text-white hover:bg-white/14"
                    }`}
                  >
                    {link.label}
                  </Link>
                )
              })}
              {isAdmin && (
                <Link
                  href="/admin"
                  title="Painel Administrativo"
                  aria-label="Painel Administrativo"
                  className="ml-1 flex h-10 w-10 items-center justify-center rounded-full text-white transition-colors hover:bg-white/14 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-yellow"
                >
                  <ShieldAlert className="h-5 w-5" aria-hidden="true" />
                </Link>
              )}
            </nav>

            <div className="flex min-w-0 items-center gap-3">
              {/* Status da loja (a Início já mostra o seu no topo da página) */}
              {!isHome && !statusLoading && (
                <span
                  title={isOpen ? "Loja aberta" : "Loja fechada"}
                  className="flex shrink-0 items-center gap-1.5 text-sm leading-[19px] font-extrabold text-white/90"
                >
                  <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${isOpen ? "bg-[#22C55E]" : "bg-b-yellow"}`} />
                  <span className="max-xl:sr-only">{isOpen ? "Aberto" : "Fechado"}</span>
                  <span className="xl:hidden sr-only">{isOpen ? "Loja aberta" : "Loja fechada"}</span>
                </span>
              )}

              {/* Busca no cardápio: Início e Cardápio já têm o próprio campo */}
              {!isHome && !isCardapio && (
                <div className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setDesktopSearchOpen((v) => !v)}
                    aria-label="Buscar no cardápio"
                    aria-expanded={desktopSearchOpen}
                    aria-controls="b-desktop-header-search"
                    title="Buscar no cardápio"
                    className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-white/14 text-white transition-colors hover:bg-white/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-yellow"
                  >
                    <Search className="h-[18px] w-[18px]" aria-hidden="true" />
                  </button>
                  {desktopSearchOpen && (
                    <form
                      id="b-desktop-header-search"
                      role="search"
                      onSubmit={handleSearch}
                      onKeyDown={(e) => {
                        if (e.key === "Escape") setDesktopSearchOpen(false)
                      }}
                      className="absolute right-0 top-[calc(100%+10px)] z-50 flex h-[52px] w-[320px] items-center gap-2 rounded-full border border-(--b-border) bg-white pr-1.5 pl-4 shadow-b-navbar focus-within:ring-2 focus-within:ring-b-yellow"
                    >
                      <Search className="h-[18px] w-[18px] shrink-0 text-b-ink-muted" aria-hidden="true" />
                      <input
                        type="search"
                        autoFocus
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Buscar no cardápio..."
                        aria-label="Buscar produtos"
                        className="h-full min-w-0 flex-1 bg-transparent text-sm font-semibold text-b-ink placeholder:text-b-ink-muted outline-none [&::-webkit-search-cancel-button]:hidden"
                      />
                      <button
                        type="submit"
                        className="h-10 shrink-0 rounded-full bg-b-red px-4 text-sm font-extrabold text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red focus-visible:ring-offset-2"
                      >
                        Buscar
                      </button>
                    </form>
                  )}
                </div>
              )}

              <button
                type="button"
                onClick={() => setIsAddressModalOpen(true)}
                title="Alterar endereço de entrega"
                aria-label={`Endereço de entrega: ${defaultAddress}. Alterar`}
                className="flex h-[42px] min-w-[132px] shrink items-center gap-2 rounded-full bg-white/14 px-3.5 xl:px-4 text-white transition-colors hover:bg-white/20 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-yellow"
              >
                <MapPin className="h-[18px] w-[18px] shrink-0 text-b-yellow" aria-hidden="true" />
                {isInitialLoading ? (
                  <span className="block h-3.5 w-28 rounded bg-white/25 animate-pulse" />
                ) : (
                  <span className="min-w-0 max-w-[150px] truncate text-sm leading-[19px] font-extrabold xl:max-w-[220px]">
                    {defaultAddress}
                  </span>
                )}
                <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              </button>

              <Link
                href="/checkout"
                prefetch={false}
                aria-label={
                  totalItems > 0
                    ? `Ver sacola: ${totalItems} ${totalItems === 1 ? "item" : "itens"}, ${formatMoneyBR(subtotal)}`
                    : "Ver sacola"
                }
                aria-current={isCheckout ? "page" : undefined}
                className={`flex h-11 shrink-0 items-center gap-2 rounded-full px-[18px] ${isCheckout ? "bg-white text-b-red" : "bg-b-yellow text-b-ink"} transition-transform hover:scale-[1.02] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-b-red motion-reduce:transition-none`}
              >
                <ShoppingBag className="h-[18px] w-[18px]" aria-hidden="true" />
                <span className="text-sm leading-[19px] font-black tabular-nums whitespace-nowrap">
                  {totalItems > 0 ? (
                    <>
                      {/* Abaixo de xl só o valor, para o header caber em 1024px (o aria-label mantém a contagem) */}
                      <span className="max-xl:hidden">{`${totalItems} ${totalItems === 1 ? "item" : "itens"} · `}</span>
                      {formatMoneyBR(subtotal)}
                    </>
                  ) : (
                    "Sacola"
                  )}
                </span>
              </Link>

              {user ? (
                <Link
                  href="/perfil"
                  aria-label="Abrir perfil"
                  aria-current={isActive("/perfil") ? "page" : undefined}
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-b-yellow text-b-ink transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-b-red motion-reduce:transition-none"
                >
                  {avatarInitial ? (
                    <span className="font-b-display text-xl leading-6">{avatarInitial}</span>
                  ) : (
                    <User className="h-5 w-5 fill-current" aria-hidden="true" />
                  )}
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={openAuthModal}
                  aria-label="Entrar ou cadastrar-se"
                  title="Entrar ou cadastrar-se"
                  className="flex h-[46px] w-[46px] shrink-0 items-center justify-center rounded-full bg-b-yellow text-b-ink transition-transform hover:scale-105 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-b-red motion-reduce:transition-none"
                >
                  <User className="h-5 w-5 fill-current" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>
        </header>
        <div
          aria-hidden="true"
          className="h-[46px] w-full bg-repeat-x"
          style={{ backgroundImage: "url(/images/b-desktop/queijo-topo.svg)", backgroundSize: "1440px 46px", backgroundPosition: "center top" }}
        />
      </div>

      <div
        ref={headerWrapperRef}
        aria-hidden={hideHeader}
        inert={hideHeader}
        className={`${isPerfil ? "hidden" : "lg:hidden"} ${isHome || isCardapio || hasOwnBTop ? "max-lg:hidden" : ""} sticky top-0 z-40 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${
          hideHeader
            ? "-translate-y-full pointer-events-none"
            : "translate-y-0 opacity-100 pointer-events-auto"
        }`}
      >
        <header className="w-full h-16 bg-[#FFFFFF] border-b border-[#ECE7E0]">
          <div className="max-w-7xl mx-auto h-16 px-4 sm:px-8 flex items-center justify-between gap-3">
          {/* Left: Dynamic Greeting + Address Selector */}
          <div className="flex items-center gap-3 min-w-0 flex-1 lg:flex-initial">
            <button
              type="button"
              onClick={() => setIsAddressModalOpen(true)}
              className="flex flex-col items-start min-w-0 text-left active:scale-[0.98] transition-transform cursor-pointer group"
              title="Alterar endereço de entrega"
            >
              {isInitialLoading ? (
                <div className="flex flex-col gap-1.5 py-0.5">
                  <div className="h-3 w-24 bg-[#F3F0EB] rounded animate-pulse" />
                  <div className="h-4 w-36 sm:w-44 bg-[#F3F0EB] rounded animate-pulse" />
                </div>
              ) : (
                <>
                  <span className="text-xs font-medium text-[#717171] leading-tight truncate max-w-[200px] sm:max-w-[260px]">
                    {greeting}
                  </span>
                  <div className="flex items-center gap-1 min-w-0 max-w-[210px] xs:max-w-[240px] sm:max-w-[300px]">
                    <span className="text-sm sm:text-base font-bold text-[#1A1A1A] truncate leading-snug group-hover:text-[#E3A008] transition-colors">
                      {defaultAddress}
                    </span>
                    <ChevronDown className="h-4 w-4 text-[#1A1A1A] flex-shrink-0 transition-transform group-hover:translate-y-0.5" />
                  </div>
                </>
              )}
            </button>
          </div>

          {/* Center: Compact Store Status Badge (+ subtle integrated search on Desktop) */}
          <div className="flex items-center gap-4 flex-shrink-0">
            {statusLoading ? (
              <div className="h-5 w-16 bg-[#F3F0EB] rounded-full animate-pulse" />
            ) : (
              <div
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full select-none"
                aria-label={isOpen ? "Loja aberta" : "Loja fechada"}
              >
                <span
                  className={`inline-block w-2 h-2 rounded-full ${
                    isOpen ? "bg-[#22C55E] animate-pulse" : "bg-[#E63535]"
                  }`}
                />
                <span className="text-xs sm:text-sm font-medium text-[#717171]">
                  {isOpen ? "Aberto" : "Fechado"}
                </span>
              </div>
            )}

            <form onSubmit={handleSearch} className="hidden lg:block w-44 xl:w-72">
              <div className="relative flex items-center w-full">
                <Search className="absolute left-3 h-4 w-4 text-[#717171] pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value)
                    if (pathname === "/cardapio") {
                      window.dispatchEvent(new CustomEvent("catalog-search", { detail: { query: e.target.value } }))
                    }
                  }}
                  placeholder="Buscar no cardápio..."
                  aria-label="Buscar produtos"
                  className="w-full bg-[#F7F5F0] border border-[#ECE7E0] focus:border-[#E3A008] focus:bg-white rounded-full h-10 pl-9 pr-4 text-sm text-[#1A1A1A] placeholder:text-[#717171] outline-none transition-colors"
                />
              </div>
            </form>
          </div>

          {/* Right: Desktop Quick Links + Minimalist Circular Cart Button */}
          <div className="flex items-center gap-3 sm:gap-4 flex-shrink-0">
            <nav
              aria-label="Navegação principal"
              className="hidden lg:flex items-center gap-3 xl:gap-5 text-sm font-semibold"
            >
              <Link
                href="/"
                aria-current={isActive("/") ? "page" : undefined}
                className={`flex items-center gap-1.5 transition-colors hover:text-[#E3A008] ${
                  isActive("/") ? "text-[#E3A008]" : "text-[#1A1A1A]"
                }`}
              >
                <Home className="h-4 w-4" />
                <span>Início</span>
              </Link>
              <Link
                href="/cardapio"
                aria-current={isActive("/cardapio") ? "page" : undefined}
                className={`flex items-center gap-1.5 transition-colors hover:text-[#E3A008] ${
                  isActive("/cardapio") ? "text-[#E3A008]" : "text-[#1A1A1A]"
                }`}
              >
                <UtensilsCrossed className="h-4 w-4" />
                <span>Cardápio</span>
              </Link>
              <Link
                href="/pedidos"
                aria-current={isActive("/pedidos") ? "page" : undefined}
                className={`flex items-center gap-1.5 transition-colors hover:text-[#E3A008] ${
                  isActive("/pedidos") ? "text-[#E3A008]" : "text-[#1A1A1A]"
                }`}
              >
                <Package className="h-4 w-4" />
                <span>Pedidos</span>
              </Link>
              {user ? (
                <Link
                  href="/perfil"
                  aria-current={isActive("/perfil") ? "page" : undefined}
                  className={`flex items-center gap-1.5 transition-colors hover:text-[#E3A008] ${
                    isActive("/perfil") ? "text-[#E3A008]" : "text-[#1A1A1A]"
                  }`}
                >
                  <User className="h-4 w-4" />
                  <span>Perfil</span>
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={openAuthModal}
                  className="flex items-center gap-1.5 transition-colors hover:text-[#E3A008] text-[#1A1A1A] cursor-pointer"
                >
                  <User className="h-4 w-4" />
                  <span>Entrar</span>
                </button>
              )}
              {isAdmin && (
                <Link
                  href="/admin"
                  className="p-1.5 hover:bg-[#F3F0EB] rounded-full text-[#C1440E] transition-colors"
                  title="Painel Administrativo"
                >
                  <ShieldAlert className="h-4 w-4" />
                </Link>
              )}
            </nav>

            <Link
              href="/checkout"
              prefetch={false}
              className="w-10 h-10 rounded-full bg-[#F3F0EB] hover:bg-[#ECE7E0] flex items-center justify-center relative active:scale-[0.98] transition-transform flex-shrink-0"
              aria-label="Ver sacola"
            >
              <ShoppingCart className="text-[#1A1A1A] h-5 w-5" />
              {totalItems > 0 && (
                <span className="bg-[#E63535] text-white text-[10px] font-bold min-w-[18px] h-[18px] px-1 rounded-full border-2 border-white absolute -top-1 -right-1 flex items-center justify-center leading-none">
                  {totalItems}
                </span>
              )}
            </Link>
          </div>
        </div>
      </header>
    </div>

      <AddressModal
        isOpen={isAddressModalOpen}
        onClose={() => setIsAddressModalOpen(false)}
      />
    </>
  )
}
