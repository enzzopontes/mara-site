"use client"

import React, { useState, useEffect, useRef } from "react"
import { useAuth } from "@/lib/auth-context"
import { useCart } from "@/lib/cart-context"
import { usePathname } from "next/navigation"
import { ChevronRight, User } from "lucide-react"

interface GuestTopbarProps {
  onOpenAuth?: () => void
  desktopOnly?: boolean
}

export function GuestTopbar({ onOpenAuth, desktopOnly = false }: GuestTopbarProps) {
  const { user, loading, openAuthModal } = useAuth()
  const { items } = useCart()
  const pathname = usePathname()
  const [isMapActive, setIsMapActive] = useState(false)
  const [isExiting, setIsExiting] = useState(false)
  // undefined = sessão ainda não resolvida (não conta como visitante)
  const prevUserRef = useRef<typeof user | undefined>(undefined)
  // Só anima a saída se o aviso estava mesmo na tela como visitante
  const asideRef = useRef<HTMLElement>(null)
  const wasVisibleRef = useRef(false)

  useEffect(() => {
    if (!user) wasVisibleRef.current = asideRef.current !== null
  })

  // Monitora alterações do estado do mapa e modal de endereço
  useEffect(() => {
    const checkDataset = () => {
      const active =
        document.body.dataset.mapActive === "true" ||
        document.documentElement.dataset.mapActive === "true" ||
        document.body.dataset.addressModalOpen === "true"
      setIsMapActive(active)
    }

    const handleMapState = () => {
      checkDataset()
    }

    window.addEventListener("map-view-active", handleMapState)
    window.addEventListener("address-modal-state", handleMapState)

    const observer = new MutationObserver(checkDataset)
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ["data-map-active", "data-address-modal-open"],
    })
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-map-active", "data-address-modal-open"],
    })

    checkDataset()

    return () => {
      window.removeEventListener("map-view-active", handleMapState)
      window.removeEventListener("address-modal-state", handleMapState)
      observer.disconnect()
    }
  }, [])

  // Gerencia a animação elástica de saída ao autenticar (spring exit com antecipação)
  useEffect(() => {
    if (loading) return
    if (prevUserRef.current === null && user && wasVisibleRef.current) {
      setIsExiting(true)
      const timer = setTimeout(() => {
        setIsExiting(false)
      }, 450)
      prevUserRef.current = user
      return () => clearTimeout(timer)
    }
    prevUserRef.current = user
  }, [user, loading])

  // Se carregando inicial ou se já logado (e não estiver no meio da saída elástica)
  if (loading || (user && !isExiting)) {
    return null
  }

  const handleAction = () => {
    if (onOpenAuth) {
      onOpenAuth()
    } else {
      openAuthModal()
    }
  }

  // Rotas sem aviso, iguais no desktop e no mobile
  const isHiddenRoute =
    !pathname ||
    pathname === "/checkout" ||
    pathname.startsWith("/checkout") ||
    pathname === "/carrinho" ||
    pathname.startsWith("/auth") ||
    pathname.startsWith("/login") ||
    pathname.startsWith("/cadastro") ||
    pathname.startsWith("/enderecos") ||
    pathname.startsWith("/selecionar-endereco") ||
    pathname.startsWith("/cupons") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/perfil/pagamentos") ||
    pathname.startsWith("/reset-password")

  if (isHiddenRoute) return null

  // 1. MODO DESKTOP TOPBAR (Renderizado no topo do Header caso desktopOnly=true)
  if (desktopOnly) {
    if (user) return null

    return (
      <aside
        ref={asideRef}
        aria-label="Aviso para clientes convidados"
        className="hidden lg:block w-full bg-b-yellow text-b-ink font-b-body py-3 px-8 xl:px-20 relative z-30 transition-all duration-300"
      >
        {/* Redesign B desktop: faixa amarela com ícone, título e botão vermelho (Figma 92:3417) */}
        <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white" aria-hidden="true">
              <User className="h-5 w-5 text-b-ink" />
            </span>
            <div className="min-w-0">
              <button
                type="button"
                onClick={handleAction}
                className="block text-left text-[15px] font-black leading-5 text-b-ink hover:text-b-red-dark transition-colors cursor-pointer"
              >
                Entrar ou cadastrar-se
              </button>
              <p className="truncate text-[13px] font-semibold text-b-ink-secondary">
                Explore mais com sua conta Batata Top.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleAction}
            className="flex min-h-11 shrink-0 items-center gap-1.5 px-6 bg-b-red hover:bg-b-red-dark active:scale-95 text-white text-sm font-extrabold rounded-full transition-all duration-150 cursor-pointer"
          >
            <span>Entrar ou cadastrar-se</span>
          </button>
        </div>
      </aside>
    )
  }

  // 2. MODO BANNER FLUTUANTE INFERIOR (Idêntico ao App Móvel com Física Elástica)
  // /contato: no mobile o banner flutuante cobre botões (no desktop ele fica no fluxo da página)
  if (isMapActive || pathname.startsWith("/contato")) return null

  const totalCartItems = items.reduce((sum, item) => sum + item.quantity, 0)
  const hasCartItems = totalCartItems > 0

  // Posicionamento dinâmico (redesign B, < 1024px):
  // - Sem sacola: 15px acima da navbar flutuante (68px + respiro inferior), igual ao app.
  // - Com sacola: sobe acima da etiqueta inclinada da sacola para não sobrepor.
  const safeBottom = "max(env(safe-area-inset-bottom), 10px)"
  const bottomOffset = hasCartItems ? `calc(138px + ${safeBottom})` : `calc(91px + ${safeBottom})`

  const animationClass = isExiting ? "banner-elastic-exit" : "banner-elastic-enter"

  return (
    <aside
      ref={asideRef}
      aria-label="Aviso para clientes convidados"
      className="lg:hidden fixed left-4 right-4 z-40 transition-[bottom,transform] duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] pointer-events-auto select-none font-b-body"
      style={{ bottom: bottomOffset }}
    >
      <div className={animationClass}>
        <button
          type="button"
          onClick={handleAction}
          className="b-press w-full min-h-16 flex items-center gap-3 bg-white border border-(--b-border) rounded-[20px] py-3 px-4 shadow-b-navbar text-left cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red"
        >
          <span className="w-10 h-10 shrink-0 rounded-full bg-[#FFE7A1] flex items-center justify-center" aria-hidden="true">
            <User className="w-5 h-5 text-b-red" />
          </span>
          <span className="flex-1 min-w-0 flex flex-col">
            <span className="text-[13px] leading-[17px] font-semibold text-b-ink-secondary mb-px">
              Explore mais com sua conta Batata Top
            </span>
            <span className="text-base leading-[21px] font-black text-b-red">
              Entrar ou cadastrar-se
            </span>
          </span>
          <ChevronRight className="w-[18px] h-[18px] shrink-0 text-b-red" aria-hidden="true" />
        </button>
      </div>
    </aside>
  )
}
