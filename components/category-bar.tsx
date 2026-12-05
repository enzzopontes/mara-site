"use client"

import { ScrollReveal } from "@/components/ui/scroll-reveal"
import type React from "react"
import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { DEFAULT_CATEGORIES, getCategoryHref, type Category } from "@/lib/categories-db"
import {
  DEFAULT_HOME_GRID_LAYOUT,
  getFloatingCategoryIconCssVars,
  normalizeHomeGridLayout,
  type HomeGridLayout,
} from "@/lib/home-grid-layout"
import { CategoryIcon } from "@/components/category-icon"
import { normalizeLegacyCategorySlug } from "@/lib/category-icons"
import { computeCircleRowLayout } from "@/lib/b-home"

const DEFAULT_HOME_BAR_ITEMS = DEFAULT_CATEGORIES.filter(
  (c) => c.is_active && (c.show_on_home_bar_mobile || c.show_on_home_bar_desktop),
)

export interface CategoryBarProps {
  items?: Category[]
  layout?: HomeGridLayout
}

export function CategoryBar({
  items = DEFAULT_HOME_BAR_ITEMS,
  layout = DEFAULT_HOME_GRID_LAYOUT,
}: CategoryBarProps) {
  const gridRef = useRef<HTMLDivElement>(null)
  const [isFloating, setIsFloating] = useState(false)
  const isFloatingRef = useRef(false)
  const visibleItems = items.filter(
    (c) => c.show_on_home_bar_mobile || c.show_on_home_bar_desktop,
  )
  const hasMobileItems = visibleItems.some((c) => c.show_on_home_bar_mobile)
  const hasDesktopItems = visibleItems.some((c) => c.show_on_home_bar_desktop)
  const [activeId, setActiveId] = useState<string>(() => visibleItems[0]?.id ?? "")
  const gridLayout = useMemo(() => normalizeHomeGridLayout(layout), [layout])

  useEffect(() => {
    if (visibleItems.length === 0) {
      if (isFloatingRef.current) {
        isFloatingRef.current = false
        setIsFloating(false)
        window.dispatchEvent(
          new CustomEvent("header-scroll-swap", { detail: { headerHidden: false } }),
        )
      }
      return
    }

    let rafId: number | null = null

    const checkScroll = () => {
      if (!gridRef.current) return
      const rect = gridRef.current.getBoundingClientRect()
      const currentFloating = isFloatingRef.current
      let shouldFloat = currentFloating

      // Quando o topo da grade de categorias alcança o topo da tela (<= 64px, altura do header)
      // O header sobe suavemente e a barra de categorias desce
      if (rect.width === 0 && rect.height === 0) {
        shouldFloat = false
      } else if (!currentFloating && rect.top <= 64) {
        shouldFloat = true
      } else if (currentFloating && (rect.top >= 80 || window.scrollY <= 40)) {
        shouldFloat = false
      }

      if (shouldFloat !== currentFloating) {
        isFloatingRef.current = shouldFloat
        setIsFloating(shouldFloat)
        window.dispatchEvent(
          new CustomEvent("header-scroll-swap", { detail: { headerHidden: shouldFloat } })
        )
      }
    }

    const onScroll = () => {
      if (rafId !== null) return
      rafId = window.requestAnimationFrame(() => {
        checkScroll()
        rafId = null
      })
    }

    checkScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    window.addEventListener("resize", onScroll, { passive: true })

    return () => {
      window.removeEventListener("scroll", onScroll)
      window.removeEventListener("resize", onScroll)
      if (rafId !== null) window.cancelAnimationFrame(rafId)
    }
  }, [visibleItems.length])

  if (visibleItems.length === 0) return null

  const orderedItems = [...visibleItems].sort(
    (a, b) => a.home_bar_order - b.home_bar_order || a.name.localeCompare(b.name),
  )
  const todosItem = orderedItems.find((c) => c.slug === "todos")
  const floatingItems = todosItem
    ? [todosItem, ...orderedItems.filter((c) => c.id !== todosItem.id)]
    : orderedItems
  const sectionVisibilityClass =
    hasMobileItems && !hasDesktopItems
      ? "sm:hidden"
      : !hasMobileItems && hasDesktopItems
        ? "hidden sm:block"
        : ""
  const floatingNavVisibilityClass =
    hasMobileItems && !hasDesktopItems
      ? "flex sm:hidden"
      : !hasMobileItems && hasDesktopItems
        ? "hidden sm:flex"
        : "flex"

  const gridVars = {
    "--cat-cols-m": String(gridLayout.mobile_columns),
    "--cat-cols-d": String(gridLayout.desktop_columns),
    "--cat-pad-m": `${gridLayout.mobile_card_padding}px`,
    "--cat-pad-d": `${gridLayout.desktop_card_padding}px`,
    "--cat-gap-m": `${gridLayout.mobile_card_gap}px`,
    "--cat-gap-d": `${gridLayout.desktop_card_gap}px`,
    "--cat-icon-m": `${gridLayout.mobile_icon_size}px`,
    "--cat-icon-d": `${gridLayout.desktop_icon_size}px`,
    "--cat-text-m": `${gridLayout.mobile_label_size}px`,
    "--cat-text-d": `${gridLayout.desktop_label_size}px`,
    "--cat-radius-m": `${gridLayout.mobile_card_radius}px`,
    "--cat-radius-d": `${gridLayout.desktop_card_radius}px`,
  } as React.CSSProperties
  const floatingIconVars = useMemo(
    () => getFloatingCategoryIconCssVars(gridLayout) as React.CSSProperties,
    [gridLayout],
  )

  return (
    <>
      {/* 1. Grade de Categorias "Gordinhas" no fluxo da página (estilo App Batata Top) */}
      <section
        ref={gridRef}
        aria-label="Categorias"
        className={`py-4 px-4 bg-white border-b border-[#ECE7E0] ${sectionVisibilityClass}`.trim()}
      >
        <div className="container mx-auto max-w-5xl">
          <div
            style={gridVars}
            className="grid [grid-auto-rows:1fr] items-stretch [grid-template-columns:repeat(var(--cat-cols-m),minmax(0,1fr))] sm:[grid-template-columns:repeat(var(--cat-cols-d),minmax(0,1fr))] [gap:var(--cat-gap-m)] sm:[gap:var(--cat-gap-d)]"
          >
            {orderedItems.map((cat) => {
              const isActive = activeId === cat.id
              const href = getCategoryHref(cat)
              const showMobile = cat.show_on_home_bar_mobile
              const showDesktop = cat.show_on_home_bar_desktop
              const itemGridVisibility =
                showMobile && !showDesktop
                  ? "grid sm:hidden min-w-0"
                  : !showMobile && showDesktop
                    ? "hidden sm:grid min-w-0"
                    : "grid min-w-0"
              return (
                <ScrollReveal key={cat.id} className={itemGridVisibility}>
                  <Link
                    href={href}
                    onClick={() => setActiveId(cat.id)}
                    className={`group relative flex flex-col items-center justify-center min-w-0 h-full [padding:var(--cat-pad-m)] sm:[padding:var(--cat-pad-d)] [border-radius:var(--cat-radius-m)] sm:[border-radius:var(--cat-radius-d)] border transition-all active:scale-[0.95] ${
                      isActive
                        ? "bg-[#FEF8EC] border-[#E3A008] shadow-xs"
                        : "bg-[#F7F4EF] hover:bg-[#FEF8EC] border-[#ECE7E0] hover:border-[#E3A008]/60 shadow-2xs"
                    }`}
                  >
                    {cat.badge_text && (
                      <span
                        style={{ backgroundColor: cat.badge_color || "#C1440E" }}
                        className="absolute top-1.5 right-1.5 z-10 max-w-[calc(100%-0.75rem)] truncate text-white uppercase tracking-wide text-[9px] font-extrabold px-1.5 py-0.5 rounded-full leading-none shadow-2xs pointer-events-none"
                      >
                        {cat.badge_text}
                      </span>
                    )}
                    <div className="aspect-square [width:var(--cat-icon-m)] sm:[width:var(--cat-icon-d)] max-w-full flex items-center justify-center mb-1.5 sm:mb-2">
                      <CategoryIcon
                        iconUrl={cat.icon_url}
                        iconType={cat.icon_type}
                        iconScale={cat.icon_scale}
                        fallbackIcon={cat.fallback_icon}
                        accentColor={cat.accent_color}
                        alt={cat.name}
                        sizeClassName="w-full h-full"
                        iconClassName="w-[54%] h-[54%]"
                        className="drop-shadow-[0_4px_8px_rgba(0,0,0,0.08)] group-hover:scale-105 transition-transform"
                      />
                    </div>
                    <span
                      className={`[font-size:var(--cat-text-m)] sm:[font-size:var(--cat-text-d)] leading-[1.333] sm:leading-[1.429] font-bold text-center truncate w-full transition-colors ${
                        isActive ? "text-[#A16207]" : "text-[#1A1A1A] group-hover:text-[#A16207]"
                      }`}
                    >
                      {cat.name}
                    </span>
                  </Link>
                </ScrollReveal>
              )
            })}
          </div>
        </div>
      </section>

      {/* 2. Barra Flutuante de Categorias Fixa no topo com transição suave */}
      <nav
        aria-label="Categorias fixas no topo"
        aria-hidden={!isFloating}
        inert={!isFloating}
        className={`fixed top-0 left-0 right-0 z-40 h-[60px] bg-white/95 backdrop-blur-md shadow-sm border-b border-[#ECE7E0] ${floatingNavVisibilityClass} items-center transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] ${
          isFloating
            ? "translate-y-0 opacity-100 pointer-events-auto"
            : "-translate-y-full opacity-0 pointer-events-none"
        }`}
      >
        <div className="container mx-auto px-4 max-w-5xl w-full">
          <div
            className="flex items-center justify-start md:justify-center gap-2.5 overflow-x-auto no-scrollbar py-1.5 px-1 mx-auto"
            style={{ scrollbarWidth: "none", msOverflowStyle: "none", ...floatingIconVars }}
          >
            {floatingItems.map((cat) => {
              const isActive = activeId === cat.id
              const href = getCategoryHref(cat)
              const itemFloatVisibility =
                cat.show_on_home_bar_mobile && !cat.show_on_home_bar_desktop
                  ? "flex sm:hidden"
                  : !cat.show_on_home_bar_mobile && cat.show_on_home_bar_desktop
                    ? "hidden sm:flex"
                    : "flex"
              if (cat.slug === "todos") {
                return (
                  <Link
                    key={cat.id}
                    href={href}
                    aria-label={cat.name || "Ver mais"}
                    onClick={() => setActiveId(cat.id)}
                    className={`group ${itemFloatVisibility} items-center justify-center shrink-0 w-10 h-10 rounded-full border transition-all active:scale-[0.98] ${
                      isActive
                        ? "bg-[#FEF8EC] border-[#E3A008]"
                        : "bg-[#F3F0EB] md:bg-white border-[#ECE7E0] hover:border-[#E3A008]/50"
                    }`}
                  >
                    <CategoryIcon
                      iconUrl={cat.icon_url}
                      iconType={cat.icon_type}
                      iconScale={cat.icon_scale}
                      fallbackIcon={cat.fallback_icon}
                      accentColor={cat.accent_color}
                      alt=""
                      sizeClassName="[width:var(--float-todos-m)] [height:var(--float-todos-m)] md:[width:var(--float-todos-d)] md:[height:var(--float-todos-d)]"
                      iconClassName="w-4 h-4"
                      className="rounded-full drop-shadow-[0_2px_4px_rgba(0,0,0,0.12)] transition-transform duration-200 group-hover:scale-105"
                    />
                  </Link>
                )
              }
              return (
                <Link
                  key={cat.id}
                  href={href}
                  onClick={() => setActiveId(cat.id)}
                  className={`group relative ${itemFloatVisibility} items-center shrink-0 py-1 active:scale-[0.98] transition-transform`}
                >
                  <span
                    className={`h-9 [padding-left:var(--float-pad-l-m)] md:[padding-left:var(--float-pad-l-d)] pr-3.5 rounded-full flex items-center gap-1.5 text-xs font-bold leading-none transition-colors border ${
                      isActive
                        ? "bg-[#FEF8EC] border-[#E3A008] text-[#A16207]"
                        : "bg-[#F3F0EB] md:bg-white border-[#ECE7E0] text-[#1A1A1A] hover:border-[#E3A008]/50"
                    }`}
                  >
                    <span>{cat.name}</span>
                    {cat.badge_text && (
                      <span
                        style={{ backgroundColor: cat.badge_color || "#C1440E" }}
                        className="text-white uppercase tracking-wide text-[8px] font-extrabold px-1.5 py-0.5 rounded-full leading-none"
                      >
                        {cat.badge_text}
                      </span>
                    )}
                  </span>
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-0.5 top-1/2 -translate-y-1/2 [width:calc(var(--float-icon-m)+6px)] [height:calc(var(--float-icon-m)+6px)] md:[width:calc(var(--float-icon-d)+6px)] md:[height:calc(var(--float-icon-d)+6px)] flex items-center justify-center"
                  >
                    <CategoryIcon
                      iconUrl={cat.icon_url}
                      iconType={cat.icon_type}
                      iconScale={cat.icon_scale}
                      fallbackIcon={cat.fallback_icon}
                      accentColor={cat.accent_color}
                      alt=""
                      sizeClassName="[width:var(--float-icon-m)] [height:var(--float-icon-m)] md:[width:var(--float-icon-d)] md:[height:var(--float-icon-d)]"
                      iconClassName="w-4 h-4"
                      className="drop-shadow-[0_2px_4px_rgba(0,0,0,0.12)] transition-transform duration-200 group-hover:scale-105"
                    />
                  </span>
                </Link>
              )
            })}
          </div>
        </div>
      </nav>
    </>
  )
}

// ═════════════════════════════════════════════════════════════════════════════
// Redesign B (< 1024px): círculos soltos + faixa creme de chips fixa ao rolar.
// Port de Batatop-app/components/home/HomeCategories.js.
// ═════════════════════════════════════════════════════════════════════════════
const B_CIRCLE = 58
const B_DESKTOP_HEADER_HEIGHT = 111
// O queijo do header desce 46px abaixo da faixa vermelha; os chips fixos começam depois dele.
const B_DESKTOP_DRIP_HEIGHT = 46
const B_DESKTOP_STRIP_BOTTOM = B_DESKTOP_HEADER_HEIGHT + 48 + 44 + 12
const B_HEADER_HEIGHT = 68
const B_STRIP_HEIGHT = 18 + 38 + 10

function getBadgeText(cat: Category): string | null {
  return typeof cat.badge_text === "string" && cat.badge_text.trim().length > 0 ? cat.badge_text.trim() : null
}

export function CategoryBarB({ items = DEFAULT_HOME_BAR_ITEMS }: { items?: Category[] }) {
  const sectionRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(375)
  const [showChips, setShowChips] = useState(false)
  const [activeSlug, setActiveSlug] = useState<string | null>(null)

  const list = useMemo(
    () =>
      items
        .filter((c) => c.show_on_home_bar_mobile)
        .sort((a, b) => a.home_bar_order - b.home_bar_order || a.name.localeCompare(b.name)),
    [items],
  )

  // Largura real para decidir: distribui sem rolar ou vira fileira rolável.
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const update = () => {
      const w = Math.round(el.getBoundingClientRect().width)
      if (w > 0) setWidth((prev) => (prev === w ? prev : w))
    }
    update()
    if (typeof ResizeObserver === "undefined") return
    const ro = new ResizeObserver(update)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Faixa de chips: aparece quando os círculos passam por baixo do header + faixa.
  // Chip ativo = seção por categoria sob a faixa (data-b-section-slug na Início).
  useEffect(() => {
    if (list.length === 0) return
    let rafId: number | null = null
    const update = () => {
      rafId = null
      const el = sectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const visible = rect.height > 0
      // A faixa sai quando o rodapé chega na altura dela.
      const footer = document.querySelector('footer[role="contentinfo"]')
      const footerReached = Boolean(footer && footer.getBoundingClientRect().top < B_HEADER_HEIGHT + B_STRIP_HEIGHT)
      setShowChips(visible && !footerReached && rect.bottom < B_HEADER_HEIGHT + B_STRIP_HEIGHT)
      const line = B_HEADER_HEIGHT + B_STRIP_HEIGHT + 12
      let current: string | null = null
      document.querySelectorAll<HTMLElement>("[data-b-section-slug]").forEach((sec) => {
        if (sec.getBoundingClientRect().top <= line) current = sec.dataset.bSectionSlug ?? null
      })
      setActiveSlug(current)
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
  }, [list.length])

  if (list.length === 0) return null

  const layout = computeCircleRowLayout(width, list.length, { slot: B_CIRCLE })

  return (
    <>
      <div ref={sectionRef} className="pt-[22px] font-b-body">
        <nav
          aria-label="Categorias"
          className={`flex px-5 py-1 ${layout.scrollable ? "overflow-x-auto no-scrollbar" : "justify-center"}`}
          style={{ gap: layout.gap }}
        >
          {list.map((cat) => {
            const badgeText = getBadgeText(cat)
            return (
              <Link
                key={cat.id}
                href={getCategoryHref(cat)}
                aria-label={cat.name}
                className="b-press flex shrink-0 flex-col items-center focus-visible:outline-none group"
                style={{ width: layout.slot }}
              >
                <span className="relative flex h-[58px] w-[58px] items-center justify-center rounded-full bg-white shadow-b-card group-focus-visible:ring-2 group-focus-visible:ring-b-red">
                  <CategoryIcon
                    iconUrl={cat.icon_url}
                    iconType={cat.icon_type}
                    iconScale={cat.icon_scale}
                    fallbackIcon={cat.fallback_icon}
                    accentColor={cat.accent_color}
                    alt=""
                    sizeClassName="w-[38px] h-[38px]"
                    iconClassName="w-[60%] h-[60%]"
                  />
                  {badgeText && (
                    <span
                      className="absolute -top-1 -right-2 max-w-[66px] truncate rounded-full px-[5px] py-[1.5px] text-[8.5px] font-black uppercase tracking-[0.3px] text-white"
                      style={{ backgroundColor: cat.badge_color || "var(--b-red)" }}
                    >
                      {badgeText}
                    </span>
                  )}
                </span>
                <span className="mt-2 w-[78px] truncate text-center text-xs leading-4 font-bold text-b-ink">
                  {cat.name}
                </span>
              </Link>
            )
          })}
        </nav>
      </div>

      {/* Faixa creme com chips fixa logo abaixo do header vermelho */}
      <nav
        aria-label="Categorias fixas no topo"
        aria-hidden={!showChips}
        inert={!showChips}
        className={`lg:hidden fixed left-0 right-0 z-30 bg-b-cream pt-[18px] pb-2.5 font-b-body transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
          showChips ? "opacity-100 translate-y-0" : "opacity-0 -translate-y-2.5 pointer-events-none motion-reduce:translate-y-0"
        }`}
        style={{ top: B_HEADER_HEIGHT }}
      >
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar px-5">
          {list.map((cat) => {
            const active = Boolean(
              activeSlug && normalizeLegacyCategorySlug(cat.slug) === normalizeLegacyCategorySlug(activeSlug),
            )
            return (
              <Link
                key={cat.id}
                href={getCategoryHref(cat)}
                aria-current={active ? "true" : undefined}
                className={`b-press flex h-[38px] shrink-0 items-center gap-1.5 rounded-[19px] pl-1.5 pr-3.5 shadow-b-card ${
                  active ? "bg-b-ink text-white" : "bg-white text-b-ink"
                }`}
              >
                <CategoryIcon
                  iconUrl={cat.icon_url}
                  iconType={cat.icon_type}
                  iconScale={cat.icon_scale}
                  fallbackIcon={cat.fallback_icon}
                  accentColor={cat.accent_color}
                  alt=""
                  sizeClassName="w-7 h-7"
                  iconClassName="w-4 h-4"
                />
                <span className="truncate text-[13px] leading-[17px] font-extrabold">{cat.name}</span>
              </Link>
            )
          })}
        </div>
      </nav>
    </>
  )
}

/**
 * Redesign B desktop (>= 1024px): faixa de chips da Início (Figma "Desktop · Início" > categorias).
 * Usa as mesmas categorias do admin marcadas para a barra desktop, na ordem configurada.
 */
export function CategoryChipsDesktopB({ items = DEFAULT_HOME_BAR_ITEMS }: { items?: Category[] }) {
  const list = items
    .filter((c) => c.show_on_home_bar_desktop)
    .sort((a, b) => a.home_bar_order - b.home_bar_order || a.name.localeCompare(b.name))

  const sectionRef = useRef<HTMLElement>(null)
  const [stuck, setStuck] = useState(false)

  // A faixa fixa aparece quando os chips originais passam por baixo do header e sai no rodapé.
  useEffect(() => {
    let rafId: number | null = null
    const update = () => {
      rafId = null
      const el = sectionRef.current
      if (!el) return
      const rect = el.getBoundingClientRect()
      const footer = document.querySelector('footer[role="contentinfo"]')
      // Sai quando o rodapé ocupa a metade de baixo da tela (em telas altas ele nunca chega à faixa).
      const footerReached = Boolean(
        footer && footer.getBoundingClientRect().top < Math.max(B_DESKTOP_STRIP_BOTTOM, window.innerHeight / 2),
      )
      setStuck(rect.height > 0 && rect.bottom < B_DESKTOP_HEADER_HEIGHT + B_DESKTOP_DRIP_HEIGHT && !footerReached)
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
  }, [list.length])

  if (list.length === 0) return null

  // Na Início, o chip fixo rola até a seção da categoria; sem seção, segue o link para o cardápio.
  const scrollToSection = (e: React.MouseEvent, cat: Category) => {
    if (cat.kind === "home_shortcut" || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    const slug = normalizeLegacyCategorySlug(cat.slug)
    const target = Array.from(document.querySelectorAll<HTMLElement>("[data-d-section-slug]")).find(
      (el) => normalizeLegacyCategorySlug(el.dataset.dSectionSlug) === slug,
    )
    if (!target) return
    e.preventDefault()
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" })
  }

  return (
    <>
    <nav ref={sectionRef} aria-label="Categorias" className="font-b-body">
      <ul className="flex flex-wrap gap-3">
        {list.map((cat, idx) => {
          const primary = idx === 0
          const badgeText = getBadgeText(cat)
          return (
            <li key={cat.id}>
              <Link
                href={getCategoryHref(cat)}
                className={`group relative flex h-[60px] items-center gap-2.5 rounded-full py-2 pr-5 pl-2 transition-[transform,box-shadow] duration-150 hover:-translate-y-px hover:shadow-[0_6px_12px_rgb(36_18_10/0.12)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red focus-visible:ring-offset-2 focus-visible:ring-offset-b-cream motion-reduce:transition-none ${
                  primary ? "bg-b-ink text-white" : "border border-(--b-border) bg-white text-b-ink"
                }`}
              >
                <span
                  className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${
                    primary ? "bg-b-yellow" : "bg-b-cream"
                  }`}
                >
                  <CategoryIcon
                    iconUrl={cat.icon_url}
                    iconType={cat.icon_type}
                    iconScale={cat.icon_scale}
                    fallbackIcon={cat.fallback_icon}
                    accentColor={cat.accent_color}
                    alt=""
                    sizeClassName="w-[30px] h-[30px]"
                    iconClassName="w-[70%] h-[70%]"
                  />
                </span>
                <span className="text-[15px] leading-5 font-black whitespace-nowrap">{cat.name}</span>
                {badgeText && (
                  <span
                    className="absolute -top-2 right-2 max-w-[90px] truncate rounded-full px-1.5 py-0.5 text-[9px] font-black uppercase tracking-[0.3px] text-white"
                    style={{ backgroundColor: cat.badge_color || "var(--b-red)" }}
                  >
                    {badgeText}
                  </span>
                )}
              </Link>
            </li>
          )
        })}
      </ul>
    </nav>

    {/* Fica sob o header (z-40): o queijo escorre por cima do respiro superior da faixa */}
    <nav
      aria-label="Categorias fixas no topo"
      aria-hidden={!stuck}
      inert={!stuck}
      className={`max-lg:hidden fixed inset-x-0 z-30 border-b border-(--b-border) bg-b-cream pt-[48px] pb-3 font-b-body transition-[opacity,transform] duration-200 motion-reduce:transition-none ${
        stuck ? "opacity-100 translate-y-0" : "pointer-events-none opacity-0 -translate-y-2.5"
      }`}
      style={{ top: B_DESKTOP_HEADER_HEIGHT }}
    >
      <ul className="mx-auto flex w-fit max-w-full gap-2.5 overflow-x-auto no-scrollbar px-8">
        {list.map((cat) => (
          <li key={cat.id} className="shrink-0">
            <Link
              href={getCategoryHref(cat)}
              onClick={(e) => scrollToSection(e, cat)}
              className="flex h-11 items-center gap-2 rounded-full border border-(--b-border) bg-white pr-4 pl-2 text-b-ink hover:border-b-red focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-b-red"
            >
              <CategoryIcon
                iconUrl={cat.icon_url}
                iconType={cat.icon_type}
                iconScale={cat.icon_scale}
                fallbackIcon={cat.fallback_icon}
                accentColor={cat.accent_color}
                alt=""
                sizeClassName="w-7 h-7"
                iconClassName="w-4 h-4"
              />
              <span className="text-sm font-black whitespace-nowrap">{cat.name}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
    </>
  )
}
