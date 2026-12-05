"use client"

import type { ReactNode } from "react"
import Link from "next/link"
import { Button } from "@/components/ui/button"
import { ScrollReveal } from "@/components/ui/scroll-reveal"
import { ProductCard } from "@/components/product-card"
import { AlertCircle, ChevronRight, RefreshCw, UtensilsCrossed } from "lucide-react"
import { DEFAULT_CATEGORIES, type Category } from "@/lib/categories-db"
import { normalizeLegacyCategorySlug } from "@/lib/category-icons"
import type { Product } from "@/lib/products-db"

export interface FeaturedCategorySection {
  category: Category
  products: Product[]
  showRanking: boolean
}

export interface FeaturedProductsProps {
  products?: Product[]
  featuredSections?: FeaturedCategorySection[]
  categoryRulesBySlug?: Record<string, { allowsAddons: boolean; allowsNotes: boolean }>
  mostRequestedProductId?: string | null
  loadError?: boolean
  topBatatas?: Product[]
  topMacarrao?: Product[]
  topBatatasNames?: string[]
  topMacarraoNames?: string[]
  afterFeaturedSlot?: ReactNode
  /** "b" = redesign B (mobile < 1024px); "b-desktop" = redesign B no desktop (>= 1024px). */
  variant?: "default" | "b" | "b-desktop"
  className?: string
}

// Título de seção no padrão B (Fraunces + "Ver todos" vermelho), igual ao app.
export function SectionHeaderB({
  title,
  actionLabel,
  href,
  badgeText,
  badgeColor,
  desc,
}: {
  title: string
  actionLabel?: string
  href?: string
  badgeText?: string | null
  badgeColor?: string | null
  desc?: string | null
}) {
  return (
    <div className="flex flex-col gap-0.5 px-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 shrink items-center gap-2">
          <h2 className="min-w-0 shrink font-b-display text-[22px] leading-[27px] tracking-[-0.3px] text-b-ink line-clamp-2">
            {title}
          </h2>
          {badgeText ? (
            <span
              className="shrink-0 truncate rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.3px] text-white"
              style={{ backgroundColor: badgeColor || "var(--b-red)" }}
            >
              {badgeText}
            </span>
          ) : null}
        </div>
        {href && actionLabel ? (
          <Link
            href={href}
            className="flex min-h-8 shrink-0 items-center text-[13px] leading-[17px] font-extrabold text-b-red"
          >
            {actionLabel}
          </Link>
        ) : null}
      </div>
      {desc ? <p className="text-xs leading-4 font-semibold text-b-ink-muted">{desc}</p> : null}
    </div>
  )
}

export function FeaturedProducts({
  products = [],
  featuredSections,
  categoryRulesBySlug,
  topBatatas,
  topMacarrao,
  mostRequestedProductId,
  loadError = false,
  afterFeaturedSlot,
  variant = "default",
  className = "",
}: FeaturedProductsProps) {
  // Lista de batatas e macarrão separadas com fallback legado quando featuredSections não é passado
  const batatasList =
    topBatatas && topBatatas.length > 0
      ? topBatatas
      : products.filter((p) => normalizeLegacyCategorySlug(p.category) === "batata" || !p.category)

  const macarraoList =
    topMacarrao && topMacarrao.length > 0
      ? topMacarrao
      : products.filter((p) => normalizeLegacyCategorySlug(p.category) === "macarrao")

  const defaultBatataCategory =
    DEFAULT_CATEGORIES.find((c) => c.slug === "batata") ?? DEFAULT_CATEGORIES[1]
  const defaultMacarraoCategory =
    DEFAULT_CATEGORIES.find((c) => c.slug === "macarrao") ?? DEFAULT_CATEGORIES[2]

  const effectiveSections: FeaturedCategorySection[] = (
    featuredSections !== undefined
      ? featuredSections
      : [
          {
            category: defaultBatataCategory,
            products: batatasList,
            showRanking: true,
          },
          {
            category: defaultMacarraoCategory,
            products: macarraoList,
            showRanking: true,
          },
        ]
  ).filter((section) => section.products.length > 0)

  // Todos os produtos agregados
  const sectionProducts = effectiveSections.flatMap((section) => section.products)
  const allAvailableProducts = [...sectionProducts, ...products].filter(
    (item, index, self) => index === self.findIndex((t) => t.id === item.id),
  )

  // 1. Produtos em Destaque (Carrossel Horizontal)
  const featuredProducts = allAvailableProducts.filter((p) => p.isFeatured || p.is_featured)
  const displayFeatured =
    featuredProducts.length > 0
      ? featuredProducts
      : allAvailableProducts.slice(0, 6)

  // 2. Produtos em Promoção com Desconto Real Ativo (Lista Vertical com Foto à Direita)
  const promoProducts = allAvailableProducts.filter((p) => {
    const orig = p.originalPrice ?? p.original_price ?? null
    return orig !== null && orig > p.price
  })
  // Fallback para exibir seções de oferta caso não haja no banco ainda
  const displayPromos = promoProducts.length > 0 ? promoProducts : []

  const isLoadErrorEmpty = loadError && products.length === 0
  const isEmpty = allAvailableProducts.length === 0 && !loadError
  const hasTopBlocks = isLoadErrorEmpty || isEmpty || displayFeatured.length > 0
  const hasBottomBlocks = displayPromos.length > 0 || effectiveSections.length > 0 || !isLoadErrorEmpty

  // ── Redesign B desktop (>= 1024px), fiel ao Figma "Desktop · Início" ──
  if (variant === "b-desktop") {
    const sectionTitle = (title: string, href?: string, actionLabel = "Ver todos", badgeText?: string | null, badgeColor?: string | null, desc?: string | null) => (
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <h2 className="min-w-0 font-b-display text-[32px] leading-10 tracking-[-0.3px] text-b-ink">{title}</h2>
            {badgeText ? (
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-black uppercase tracking-[0.3px] text-white"
                style={{ backgroundColor: badgeColor || "var(--b-red)" }}
              >
                {badgeText}
              </span>
            ) : null}
          </div>
          {href ? (
            <Link
              href={href}
              className="shrink-0 rounded text-[15px] leading-5 font-extrabold text-b-red hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red"
            >
              {actionLabel}
            </Link>
          ) : null}
        </div>
        {desc ? <p className="text-[15px] leading-5 font-bold text-b-ink-secondary">{desc}</p> : null}
      </div>
    )

    return (
      <div className={`mx-auto flex w-full max-w-[1440px] flex-col gap-16 px-8 pt-16 pb-[88px] font-b-body xl:px-20 ${className}`.trim()}>
        {(isLoadErrorEmpty || isEmpty || displayFeatured.length > 0) && (
          <ScrollReveal as="section" className="flex flex-col gap-5">
            {sectionTitle("Destaques", "/cardapio")}
            {isLoadErrorEmpty || isEmpty ? (
              <div
                role={isLoadErrorEmpty ? "alert" : undefined}
                className="flex flex-col items-center gap-2 rounded-[26px] border border-(--b-border) bg-white p-8 text-center"
              >
                {isLoadErrorEmpty ? (
                  <AlertCircle className="h-8 w-8 text-b-red" aria-hidden="true" />
                ) : (
                  <UtensilsCrossed className="h-8 w-8 text-b-cardboard" aria-hidden="true" />
                )}
                <p className="text-base leading-5 font-extrabold text-b-ink">
                  {isLoadErrorEmpty ? "Não foi possível carregar o cardápio agora" : "Cardápio em atualização"}
                </p>
                <p className="text-sm leading-5 font-semibold text-b-ink-secondary">
                  {isLoadErrorEmpty
                    ? "Tente novamente em alguns instantes para ver nossos produtos."
                    : "Em breve novos pratos disponíveis."}
                </p>
                {isLoadErrorEmpty && (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="mt-1 inline-flex min-h-10 items-center gap-1.5 rounded-full bg-b-red px-5 text-sm leading-5 font-extrabold text-white cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red focus-visible:ring-offset-2"
                  >
                    <RefreshCw className="h-4 w-4" aria-hidden="true" />
                    Tentar novamente
                  </button>
                )}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-5 xl:grid-cols-4">
                {displayFeatured.map((product) => (
                  <ProductCard
                    key={`bd-feat-${product.id}`}
                    product={product}
                    layout="b-desk-tile"
                    isMostRequested={Boolean(mostRequestedProductId && product.id === mostRequestedProductId)}
                    categoryRules={categoryRulesBySlug?.[normalizeLegacyCategorySlug(product.category)]}
                  />
                ))}
              </div>
            )}
          </ScrollReveal>
        )}

        {afterFeaturedSlot}

        {displayPromos.length > 0 && (
          <section className="flex flex-col gap-4">
            <ScrollReveal>{sectionTitle("Promoções Imperdíveis", "/cardapio", "Aproveitar ofertas")}</ScrollReveal>
            <div className="grid grid-cols-2 gap-x-10 gap-y-4">
              {displayPromos.map((product) => (
                <ScrollReveal key={`bd-promo-${product.id}`} className="grid">
                  <ProductCard
                    product={product}
                    layout="b-desk-row"
                    categoryRules={categoryRulesBySlug?.[normalizeLegacyCategorySlug(product.category)]}
                  />
                </ScrollReveal>
              ))}
            </div>
          </section>
        )}

        {effectiveSections.length > 0 && (
          <div className="grid grid-cols-2 items-start gap-x-10 gap-y-16">
            {effectiveSections.map((section) => {
              const cat = section.category
              const slugNorm = normalizeLegacyCategorySlug(cat.slug)
              const title =
                slugNorm === "batata"
                  ? "Batatas Recheadas Mais Pedidas"
                  : slugNorm === "macarrao"
                  ? "Massas e Macarrão Mais Pedidos"
                  : section.showRanking
                  ? `${cat.name} Mais Pedidos`
                  : cat.name
              return (
                <section
                  key={`bd-${cat.id}`}
                  data-d-section-slug={cat.slug}
                  className="flex min-w-0 flex-col gap-4 scroll-mt-[232px]"
                >
                  <ScrollReveal>
                    {sectionTitle(
                      title,
                      `/cardapio?category=${encodeURIComponent(cat.slug)}`,
                      "Ver todos",
                      cat.badge_text,
                      cat.badge_color,
                      cat.description,
                    )}
                  </ScrollReveal>
                  {section.products.map((product) => (
                    <ScrollReveal key={`bd-${cat.id}-${product.id}`}>
                      <ProductCard
                        product={product}
                        layout="b-desk-row"
                        isMostRequested={Boolean(mostRequestedProductId && product.id === mostRequestedProductId)}
                        categoryRules={{ allowsAddons: cat.allows_addons, allowsNotes: cat.allows_notes }}
                      />
                    </ScrollReveal>
                  ))}
                </section>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // ── Redesign B (port de Batatop-app/app/index.js) ──
  if (variant === "b") {
    return (
      <div className={`font-b-body pb-7 ${className}`.trim()}>
        {(isLoadErrorEmpty || isEmpty || displayFeatured.length > 0) && (
          <ScrollReveal as="section" className="flex flex-col gap-3.5 pt-7">
            <SectionHeaderB title="Destaques" actionLabel="Ver todos" href="/cardapio" />
            {isLoadErrorEmpty || isEmpty ? (
              <div
                role={isLoadErrorEmpty ? "alert" : undefined}
                className="mx-5 flex flex-col items-center gap-2 rounded-[20px] border border-(--b-border) bg-white p-5 text-center"
              >
                {isLoadErrorEmpty ? (
                  <AlertCircle className="h-7 w-7 text-b-red" aria-hidden="true" />
                ) : (
                  <UtensilsCrossed className="h-7 w-7 text-b-cardboard" aria-hidden="true" />
                )}
                <p className="text-sm leading-[18px] font-extrabold text-b-ink">
                  {isLoadErrorEmpty ? "Não foi possível carregar o cardápio agora" : "Cardápio em atualização"}
                </p>
                <p className="text-xs leading-4 font-semibold text-b-ink-secondary">
                  {isLoadErrorEmpty
                    ? "Tente novamente em alguns instantes para ver nossos produtos."
                    : "Em breve novos pratos disponíveis."}
                </p>
                {isLoadErrorEmpty && (
                  <button
                    type="button"
                    onClick={() => window.location.reload()}
                    className="b-press mt-1 inline-flex min-h-9 items-center gap-1.5 rounded-full bg-b-red px-4 text-xs leading-4 font-extrabold text-white cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    Tentar novamente
                  </button>
                )}
              </div>
            ) : (
              <div className="flex items-stretch gap-3 overflow-x-auto no-scrollbar px-5 py-1">
                {displayFeatured.map((product) => (
                  <div key={`b-feat-${product.id}`} className="flex shrink-0">
                    <ProductCard
                      product={product}
                      layout="b-mini"
                      categoryRules={categoryRulesBySlug?.[normalizeLegacyCategorySlug(product.category)]}
                    />
                  </div>
                ))}
              </div>
            )}
          </ScrollReveal>
        )}

        {afterFeaturedSlot}

        {effectiveSections.map((section) => {
          const cat = section.category
          const slugNorm = normalizeLegacyCategorySlug(cat.slug)
          const title =
            slugNorm === "batata"
              ? "Batatas Recheadas Mais Pedidas"
              : slugNorm === "macarrao"
              ? "Massas e Macarrão Mais Pedidos"
              : section.showRanking
              ? `${cat.name} Mais Pedidos`
              : cat.name
          return (
            <section
              key={`b-${cat.id}`}
              data-b-section-slug={cat.slug}
              className="flex flex-col gap-3.5 pt-7 scroll-mt-[146px]"
            >
              <ScrollReveal>
                <SectionHeaderB
                  title={title}
                  actionLabel="Ver todos"
                  href={`/cardapio?category=${encodeURIComponent(cat.slug)}`}
                  badgeText={cat.badge_text}
                  badgeColor={cat.badge_color}
                  desc={cat.description}
                />
              </ScrollReveal>
              <div className="flex flex-col gap-3 px-5">
                {section.products.map((product) => (
                  <ScrollReveal key={`b-${cat.id}-${product.id}`}>
                    <ProductCard
                      product={product}
                      layout="b-row"
                      categoryRules={{ allowsAddons: cat.allows_addons, allowsNotes: cat.allows_notes }}
                    />
                  </ScrollReveal>
                ))}
              </div>
            </section>
          )
        })}
      </div>
    )
  }

  const topBlocks = (
    <>
        {isLoadErrorEmpty && (
          <div
            role="alert"
            className="rounded-2xl bg-[#F7F4EF] border border-[#ECE7E0] p-6 text-center flex flex-col sm:flex-row items-center justify-between gap-4"
          >
            <div className="flex flex-col sm:flex-row items-center gap-3 text-center sm:text-left">
              <span className="p-2 rounded-lg bg-[#FEF8EC] text-[#C1440E] shrink-0">
                <AlertCircle className="w-5 h-5" />
              </span>
              <div>
                <h2 className="text-base font-bold text-[#1F1B16]">
                  Não foi possível carregar o cardápio agora
                </h2>
                <p className="text-xs text-[#6B6157] mt-0.5">
                  Tente novamente em alguns instantes para ver nossos produtos.
                </p>
              </div>
            </div>
            <Button
              type="button"
              onClick={() => window.location.reload()}
              className="shrink-0 w-full sm:w-auto h-11 bg-[#E3A008] hover:bg-[#B5860A] text-[#1F1B16] font-bold text-sm px-6 rounded-xl shadow-xs transition-colors"
            >
              <RefreshCw className="w-4 h-4 mr-2" />
              Tentar novamente
            </Button>
          </div>
        )}

        {isEmpty && (
          <div className="rounded-2xl bg-[#F7F4EF] border border-[#ECE7E0] p-6 text-center">
            <h2 className="text-base font-bold text-[#1F1B16]">
              Cardápio em atualização
            </h2>
            <p className="text-xs text-[#6B6157] mt-1">
              Em breve novos pratos disponíveis.
            </p>
          </div>
        )}

        {/* ========================================================
            SEÇÃO 1: CARROSSEL HORIZONTAL DE DESTAQUES (Estilo iFood)
           ======================================================== */}
        {displayFeatured.length > 0 && (
          <div>
            <ScrollReveal className="flex items-center justify-between gap-4 mb-4 sm:mb-6 pb-3 border-b border-[#ECE7E0]">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-[#1F1B16] tracking-tight">
                  Destaques da Casa
                </h2>
                <p className="text-xs text-[#6B6157] mt-0.5">
                  Os pratos mais amados de Iacanga em evidência
                </p>
              </div>

              <Link href="/cardapio" className="shrink-0">
                <span className="text-xs font-bold text-[#C1440E] hover:text-[#8A6100] flex items-center gap-0.5 transition-colors">
                  Ver cardápio completo
                  <ChevronRight className="w-4 h-4" />
                </span>
              </Link>
            </ScrollReveal>

            {/* Carrossel Horizontal com Snap e Scroll Suave */}
            <ScrollReveal className="flex gap-3 sm:gap-4 overflow-x-auto pb-4 pt-1 snap-x snap-mandatory scroll-smooth scroll-px-4 sm:scroll-px-0 no-scrollbar -mx-4 px-4 sm:mx-0 sm:px-0">
              {displayFeatured.map((product) => (
                <div
                  key={`feat-${product.id}`}
                  className="w-[230px] sm:w-[260px] shrink-0 snap-start flex flex-col"
                >
                  <ProductCard
                    product={product}
                    isMostRequested={Boolean(
                      mostRequestedProductId && product.id === mostRequestedProductId,
                    )}
                    categoryRules={
                      categoryRulesBySlug?.[normalizeLegacyCategorySlug(product.category)]
                    }
                    layout="vertical"
                  />
                </div>
              ))}
            </ScrollReveal>
          </div>
        )}
    </>
  )

  const bottomBlocks = (
    <>
        {/* ========================================================
            SEÇÃO 2: PROMOÇÕES (Lista Vertical com Foto à Direita)
           ======================================================== */}
        {displayPromos.length > 0 && (
          <div>
            <ScrollReveal className="flex items-center justify-between gap-4 mb-4 sm:mb-6 pb-3 border-b border-[#ECE7E0]">
              <div>
                <h2 className="text-lg sm:text-xl font-black text-[#1F1B16] tracking-tight">
                  Promoções Imperdíveis
                </h2>
                <p className="text-xs text-[#6B6157] mt-0.5">
                  Preços especiais e descontos exclusivos por tempo limitado
                </p>
              </div>

              <Link href="/cardapio" className="shrink-0">
                <span className="text-xs font-bold text-[#008941] hover:text-[#006831] flex items-center gap-0.5 transition-colors">
                  Aproveitar ofertas
                  <ChevronRight className="w-4 h-4" />
                </span>
              </Link>
            </ScrollReveal>

            {/* Grade 2 Colunas no Desktop com foto à direita */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-4">
              {displayPromos.map((product) => (
                <ScrollReveal key={`promo-${product.id}`} className="grid">
                  <ProductCard
                    product={product}
                    categoryRules={
                      categoryRulesBySlug?.[normalizeLegacyCategorySlug(product.category)]
                    }
                    layout="horizontal"
                  />
                </ScrollReveal>
              ))}
            </div>
          </div>
        )}

        {/* ========================================================
            SEÇÕES DINÂMICAS POR CATEGORIA (Grid Padronizado)
           ======================================================== */}
        {effectiveSections.map((section) => {
          const cat = section.category
          const slugNorm = normalizeLegacyCategorySlug(cat.slug)
          const title =
            slugNorm === "batata"
              ? "Batatas Recheadas Mais Pedidas"
              : slugNorm === "macarrao"
              ? "Massas e Macarrão Mais Pedidos"
              : section.showRanking
              ? `${cat.name} Mais Pedidos`
              : cat.name
          const ctaLabel =
            slugNorm === "batata"
              ? "Ver todas as batatas"
              : slugNorm === "macarrao"
              ? "Ver todas as massas"
              : "Ver todas"

          return (
            <div key={cat.id}>
              <ScrollReveal className="flex items-center justify-between gap-4 mb-4 sm:mb-6 pb-3 border-b border-[#ECE7E0]">
                <div className="min-w-0">
                  <div className={cat.badge_text ? "flex items-center gap-2 min-w-0" : "min-w-0"}>
                    <h2 className="text-lg sm:text-xl font-black text-[#1F1B16] tracking-tight min-w-0">
                      {title}
                    </h2>
                    {cat.badge_text && (
                      <span
                        style={{ backgroundColor: cat.badge_color || "#C1440E" }}
                        className="inline-flex items-center text-white uppercase tracking-wide text-[10px] font-extrabold px-2 py-0.5 rounded-full leading-none shadow-2xs shrink-0"
                      >
                        {cat.badge_text}
                      </span>
                    )}
                  </div>
                  {cat.description && (
                    <p className="text-xs text-[#6B6157] mt-0.5">{cat.description}</p>
                  )}
                </div>

                <Link
                  href={`/cardapio?category=${encodeURIComponent(cat.slug)}`}
                  className="shrink-0"
                >
                  <span className="text-xs font-bold text-[#C1440E] hover:text-[#8A6100] flex items-center gap-0.5 transition-colors">
                    {ctaLabel}
                    <ChevronRight className="w-4 h-4" />
                  </span>
                </Link>
              </ScrollReveal>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-4">
                {section.products.map((product, idx) => (
                  <ScrollReveal key={`${cat.id}-${product.id}`} className="relative group">
                    {section.showRanking && (
                      <div className="absolute top-2 left-2 z-10 pointer-events-none">
                        <span
                          className={`inline-flex items-center justify-center font-black text-[10px] sm:text-[11px] px-2 py-0.5 rounded-full shadow-2xs ${
                            idx === 0
                              ? "bg-[#E3A008] text-[#1F1B16]"
                              : idx === 1
                              ? "bg-[#C1440E] text-white"
                              : idx === 2
                              ? "bg-[#8A6100] text-white"
                              : "bg-white/95 text-[#6B6157] border border-[#ECE7E0]"
                          }`}
                        >
                          {idx + 1}º
                        </span>
                      </div>
                    )}
                    <ProductCard
                      product={product}
                      rank={null}
                      isMostRequested={Boolean(
                        mostRequestedProductId && product.id === mostRequestedProductId,
                      )}
                      categoryRules={{
                        allowsAddons: cat.allows_addons,
                        allowsNotes: cat.allows_notes,
                      }}
                      layout="vertical"
                    />
                  </ScrollReveal>
                ))}
              </div>
            </div>
          )
        })}

        {/* Banner de Personalização / Montar do seu jeito */}
        {!isLoadErrorEmpty && (
          <ScrollReveal className="rounded-2xl bg-[#F7F4EF] border border-[#ECE7E0] p-6 text-center flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="text-center sm:text-left">
              <h3 className="text-base font-bold text-[#1F1B16]">
                Quer montar do seu jeito?
              </h3>
              <p className="text-xs text-[#6B6157] mt-0.5">
                Escolha seus recheios favoritos, adicionais generosos e monte sua batata personalizada.
              </p>
            </div>
            <Button
              asChild
              className="shrink-0 w-full sm:w-auto h-11 bg-[#E3A008] hover:bg-[#B5860A] text-[#1F1B16] font-bold text-sm px-6 rounded-xl shadow-xs transition-colors"
            >
              <Link href="/cardapio">Abrir cardápio</Link>
            </Button>
          </ScrollReveal>
        )}
    </>
  )

  if (afterFeaturedSlot) {
    return (
      <>
        {hasTopBlocks && (
          <section className="pt-6 pb-8 sm:pt-8 sm:pb-10 bg-white">
            <div className="container mx-auto px-4 max-w-5xl space-y-10 sm:space-y-14">
              {topBlocks}
            </div>
          </section>
        )}

        {afterFeaturedSlot}

        {hasBottomBlocks && (
          <section className="py-8 sm:py-12 bg-white">
            <div className="container mx-auto px-4 max-w-5xl space-y-10 sm:space-y-14">
              {bottomBlocks}
            </div>
          </section>
        )}
      </>
    )
  }

  return (
    <section className="py-8 sm:py-12 bg-white">
      <div className="container mx-auto px-4 max-w-5xl space-y-10 sm:space-y-14">
        {topBlocks}
        {bottomBlocks}
      </div>
    </section>
  )
}
