"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useEffect, type FormEvent, type ReactNode } from "react"
import { Search } from "lucide-react"
import { storeStatusManager, type StoreStatus } from "@/lib/store-status-manager"
import { RestaurantHeaderCard } from "@/components/restaurant-header-card"
import { MeltDrips } from "@/components/melt-drips"
import { ProductCard } from "@/components/product-card"
import { useAuth } from "@/lib/auth-context"
import { getFirstName, getGreeting } from "@/lib/b-home"
import { pickName } from "@/lib/display-name"

// Mesmo texto da busca do app (Batatop-app/components/home/HomeHero.js).
const SEARCH_PLACEHOLDER = "Buscar em Batata Top - Delivery"

interface Product {
  id: string
  name: string
  description: string
  price: number
  image: string
  category?: string
}

interface HeroProps {
  mostRequestedProduct?: Product
  totalOrders?: number
  customerPhotos?: string[]
  totalCustomers?: number
  /** Redesign B (< 1024px): categorias e banners dentro do card da loja. */
  mobileSlot?: ReactNode
  /** Redesign B desktop (>= 1024px): faixa de categorias logo abaixo da abertura. */
  desktopCategories?: ReactNode
  /** Redesign B desktop (>= 1024px): banner de campanhas ao lado da cartela de fidelidade. */
  desktopPromo?: ReactNode
  /** true quando o produto em destaque é de fato o mais pedido (ranking real). */
  isMostRequestedReal?: boolean
  /** Regras da categoria do produto em destaque (adicionais/observação) para o diálogo. */
  featuredCategoryRules?: { allowsAddons: boolean; allowsNotes: boolean }
}

export function Hero({
  mostRequestedProduct,
  totalOrders = 0,
  customerPhotos = [],
  totalCustomers = 0,
  mobileSlot,
  desktopCategories,
  desktopPromo,
  isMostRequestedReal = false,
  featuredCategoryRules,
}: HeroProps) {
  const { user } = useAuth()
  const router = useRouter()
  const [desktopSearch, setDesktopSearch] = useState("")
  const handleDesktopSearch = (e: FormEvent) => {
    e.preventDefault()
    const term = desktopSearch.trim()
    router.push(term ? `/cardapio?q=${encodeURIComponent(term)}` : "/cardapio")
  }
  // Saudação depende do relógio do cliente: calcula só após montar (sem mismatch de SSR).
  const [timeGreeting, setTimeGreeting] = useState<string | null>(null)
  useEffect(() => {
    setTimeGreeting(getGreeting())
  }, [])
  const firstName = getFirstName(
    pickName(user?.user_metadata?.full_name, user?.user_metadata?.name),
  )
  const greeting = timeGreeting ? (firstName ? `${timeGreeting}, ${firstName}` : timeGreeting) : "Olá"

  const [storeStatus, setStoreStatus] = useState<StoreStatus | null>(null)
  const [isStoreOpen, setIsStoreOpen] = useState(true)
  const [waitTime, setWaitTime] = useState({ min: 30, max: 45 })
  const [deliveryFee, setDeliveryFee] = useState(0)
  const [isDeliveryFeeEnabled, setIsDeliveryFeeEnabled] = useState(false)

  const [superPromoActive, setSuperPromoActive] = useState(false)
  const [superPromoImage, setSuperPromoImage] = useState<string | undefined>()
  const [itemPromoActive, setItemPromoActive] = useState(false)
  const [itemPromoImage, setItemPromoImage] = useState<string | undefined>()

  useEffect(() => {
    async function loadStatus() {
      try {
        const status = await storeStatusManager.getStatus()
        setStoreStatus(status)
        setIsStoreOpen(status.isOpen ?? true)
        setWaitTime({ min: status.waitTimeMin || 30, max: status.waitTimeMax || 45 })
        setIsDeliveryFeeEnabled(status.isDeliveryFeeEnabled ?? false)
        setDeliveryFee(Number(status.deliveryFee) || 0)

        if (status.superPromo?.isActive) {
          setSuperPromoActive(true)
          const imgUrl =
            status.superPromo.useUrl && status.superPromo.imageUrl
              ? status.superPromo.imageUrl
              : status.superPromo.imageId
              ? `/api/images/${status.superPromo.imageId}`
              : undefined
          setSuperPromoImage(imgUrl)
        } else {
          setSuperPromoActive(false)
        }

        if (status.itemPromo?.isActive) {
          setItemPromoActive(true)
          const imgUrl =
            status.itemPromo.useUrl && status.itemPromo.imageUrl
              ? status.itemPromo.imageUrl
              : status.itemPromo.imageId
              ? `/api/images/${status.itemPromo.imageId}`
              : undefined
          setItemPromoImage(imgUrl)
        } else {
          setItemPromoActive(false)
        }
      } catch {}
    }

    loadStatus()
  }, [])

  const promoImage = superPromoImage || itemPromoImage
  const hasPromo = (superPromoActive || itemPromoActive) && !!promoImage

  // Seção única para os dois layouts: o RestaurantHeaderCard é montado UMA vez (variant "responsive"),
  // sem duplicar o fetch de /api/feedbacks/public nem o useLoyalty. Cada layout é alternado só por CSS.
  return (
    <section className="font-b-body" aria-label="Início">
    {/* ── Redesign B (< 1024px): topo vermelho com saudação, busca e queijo escorrendo ── */}
    <div className="lg:hidden">
      <div id="b-home-hero" className="bg-b-red px-5 pt-1 pb-[22px]">
        {/* Título da página para leitores de tela (o h1 visível do card padrão só existe >= 1024px). */}
        <h1 className="sr-only">Batata Top</h1>
        <h2
          className={`font-b-display text-[30px] leading-9 tracking-[-0.4px] text-white line-clamp-2 transition-opacity duration-200 ${
            timeGreeting ? "opacity-100" : "opacity-0"
          }`}
        >
          {greeting}
        </h2>
        <p className="mt-1 text-[13px] leading-[18px] font-semibold text-white/85 text-balance">
          Batatas • Massas • Omeletes • Saladas • Bebidas
        </p>
        <Link
          href="/cardapio"
          aria-label="Buscar no cardápio"
          className="mt-4 flex h-12 items-center gap-2.5 rounded-b-pill bg-white px-[18px] active:opacity-85 transition-opacity"
        >
          <Search className="h-[18px] w-[18px] shrink-0 text-b-ink-muted" aria-hidden="true" />
          <span className="flex-1 truncate text-sm leading-[18px] font-semibold text-b-ink-muted">
            {SEARCH_PLACEHOLDER}
          </span>
        </Link>
      </div>
      <MeltDrips band={12} variant="hero" className="-mt-px" />
    </div>

      <div>
        {/* Card de Identidade do Restaurante com Barra de Fidelidade e Métricas Reais
            (B < 1024px com categorias e banners dentro; B desktop >= 1024px via renderDesktopB) */}
        <RestaurantHeaderCard
          variant="responsive"
          storeStatus={storeStatus}
          isOpen={isStoreOpen}
          waitTimeMin={waitTime.min}
          waitTimeMax={waitTime.max}
          isDeliveryFeeEnabled={isDeliveryFeeEnabled}
          deliveryFee={deliveryFee}
          totalOrders={totalOrders}
          renderDesktopB={({ stats, loyalty }) => (
            <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-16 px-8 pt-8 xl:px-20">
              {/* Abertura: status, saudação, busca e números reais + foto do mais pedido */}
              <div className="flex items-center gap-10 xl:gap-16">
                <div className="flex min-w-0 flex-1 flex-col items-start gap-[22px]">
                  <h1 className="sr-only">Batata Top</h1>
                  <span
                    className={`inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-[13px] leading-[18px] font-black ${
                      isStoreOpen ? "bg-b-green/12 text-b-green" : "bg-b-red/10 text-b-red"
                    }`}
                  >
                    <span aria-hidden="true" className={`h-2 w-2 rounded-full ${isStoreOpen ? "bg-b-green" : "bg-b-red"}`} />
                    {isStoreOpen ? "Aberto agora" : "Fechado agora"}
                  </span>
                  <h2
                    className={`font-b-display text-[56px] leading-[62px] tracking-[-1.2px] text-b-ink transition-opacity duration-200 xl:text-[76px] xl:leading-[80px] xl:tracking-[-1.5px] ${
                      timeGreeting ? "opacity-100" : "opacity-0"
                    }`}
                  >
                    {greeting}.
                  </h2>
                  {/* Texto só após montar: no SSR o ramo mobile já traz o mesmo subtítulo, e o DOM não deve tê-lo duplicado.
                      O nbsp reserva a altura da linha (sem salto de layout). */}
                  <p className="text-[19px] leading-[26px] font-bold text-b-ink-secondary xl:text-[22px] xl:leading-[30px]">
                    {timeGreeting ? "Batatas • Massas • Omeletes • Saladas • Bebidas" : "\u00A0"}
                  </p>
                  <form
                    role="search"
                    onSubmit={handleDesktopSearch}
                    className="flex h-16 w-full max-w-[560px] items-center gap-3 rounded-full border border-(--b-border) bg-white pr-2.5 pl-[22px] shadow-[0_6px_9px_rgb(36_18_10/0.09)] focus-within:ring-2 focus-within:ring-b-red"
                  >
                    <Search className="h-[22px] w-[22px] shrink-0 text-b-ink-muted" aria-hidden="true" />
                    <input
                      type="search"
                      value={desktopSearch}
                      onChange={(e) => setDesktopSearch(e.target.value)}
                      placeholder={SEARCH_PLACEHOLDER}
                      aria-label="Buscar no cardápio"
                      className="min-w-0 flex-1 bg-transparent text-base leading-[22px] font-semibold text-b-ink placeholder:text-b-ink-muted outline-none"
                    />
                    <button
                      type="submit"
                      className="shrink-0 rounded-full bg-b-red px-[22px] py-3 text-[15px] leading-5 font-black text-white transition-colors hover:bg-b-red-dark cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-ink focus-visible:ring-offset-2"
                    >
                      Buscar
                    </button>
                  </form>
                  {stats}
                </div>

                {mostRequestedProduct && (
                  <div className="relative h-[368px] w-[416px] shrink-0 xl:h-[460px] xl:w-[520px]">
                    <div className="absolute top-0 left-0 h-[460px] w-[520px] origin-top-left scale-[0.8] xl:scale-100">
                      <div aria-hidden="true" className="absolute top-[10px] left-[60px] h-[440px] w-[440px] rounded-full bg-b-cream-dark" />
                      <div className="absolute top-[30px] left-[80px] h-[400px] w-[400px] overflow-hidden rounded-full border-[10px] border-white bg-b-cream-dark shadow-[0_18px_44px_rgb(36_18_10/0.22)]">
                        {mostRequestedProduct.image ? (
                          <img
                            src={mostRequestedProduct.image}
                            alt={mostRequestedProduct.name}
                            className="h-full w-full object-cover"
                            fetchPriority="high"
                          />
                        ) : null}
                      </div>
                      {isMostRequestedReal && (
                        <span className="absolute top-[52px] left-[372px] rotate-6 rounded-[999px_999px_999px_6px] bg-b-red px-3.5 py-2 text-[13px] leading-[18px] font-black text-white shadow-[0_6px_12px_rgb(36_18_10/0.22)]">
                          Mais pedido
                        </span>
                      )}
                      <div className="absolute top-[330px] left-0">
                        <ProductCard product={mostRequestedProduct} layout="b-desk-float" categoryRules={featuredCategoryRules} />
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {desktopCategories}

              {/* Campanhas + cartela de fidelidade */}
              <div className="flex items-stretch gap-6">
                <div className="min-w-0 flex-[0_1_820px] empty:hidden">{desktopPromo}</div>
                <div className="min-w-[300px] flex-1">{loyalty}</div>
              </div>

              {/* Banner de Oferta Especial (>= 1024px) */}
              {hasPromo && (
                <Link
                  href="/cardapio"
                  className="block overflow-hidden rounded-[32px] bg-white shadow-[0_6px_9px_rgb(36_18_10/0.09)] aspect-[2.8/1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red focus-visible:ring-offset-4 focus-visible:ring-offset-b-cream"
                >
                  <img src={promoImage} alt="Promoção Batata Top" className="h-full w-full object-cover" />
                </Link>
              )}
            </div>
          )}
        >
          {mobileSlot}

          {/* Banner de Oferta Especial (redesign B, < 1024px) */}
          {hasPromo && (
            <div className="px-5 pt-6">
              <Link
                href="/cardapio"
                className="b-press block overflow-hidden rounded-b-pill bg-white shadow-b-card aspect-[2.6/1] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red"
              >
                <img src={promoImage} alt="Promoção Batata Top" className="w-full h-full object-contain" />
              </Link>
            </div>
          )}
        </RestaurantHeaderCard>
      </div>
    </section>
  )
}
