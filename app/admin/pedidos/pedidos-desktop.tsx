"use client"

// Gestor de Pedidos a partir de 1024px: lista (5 col) + detalhe (7 col), cada um com scroll próprio.
// Frame 02-pedidos-detalhe-desktop.png / SPEC-desktop.md 4.2. Só apresentação: dados, polls,
// impressão e ações continuam na página (page.tsx).

import { useEffect, useMemo, useState, type ReactNode } from "react"
import {
  BellRing,
  Bike,
  CheckCircle,
  ChefHat,
  CreditCard,
  FileText,
  MapPin,
  MessageCircle,
  MousePointerClick,
  Navigation,
  Phone,
  Printer,
  RefreshCw,
  ShoppingBag,
  Sparkles,
  Store,
  Ticket,
  Trash2,
  Utensils,
  XCircle,
  type LucideIcon,
} from "lucide-react"
import {
  DesktopButton,
  DesktopCard,
  DesktopChips,
  DesktopEmptyState,
  DesktopNotice,
  DesktopPage,
  DesktopPageHeader,
  DesktopPill,
  desktopButtonClass,
  desktopFocus,
  type DesktopTone,
} from "@/components/admin/admin-desktop-kit"
import { formatBRL, getWhatsAppUrl } from "@/components/admin/admin-format"
import type { Order } from "@/lib/orders-manager"
import { buildWazeNavigationUrl, isPickupDeliveryType } from "@/lib/waze"
import { cn } from "@/lib/utils"
import { formatPaymentMethodLabel } from "@/lib/payment-label"

type Filter = "all" | Order["status"]

interface Pricing {
  getAdicionalPrice: (ad: any) => number
  getItemAdicionaisTotal: (item: any) => number
  getItemUnitTotal: (item: any) => number
  getItemTotal: (item: any) => number
}

const STATUS: Record<string, { label: string; tone: DesktopTone; bar: string; progress: number; className?: string }> = {
  awaiting_payment: { label: "Aguardando Pix", tone: "amber", bar: "bg-[#E3A008]", progress: 8 },
  pending: { label: "Pendente", tone: "red", bar: "bg-[#C1440E]", progress: 15 },
  preparing: { label: "Em preparo", tone: "amber", bar: "bg-[#E3A008]", progress: 45 },
  ready: { label: "Pronto", tone: "purple", bar: "bg-[#7C3AED]", progress: 70 },
  out_for_delivery: { label: "Em rota", tone: "blue", bar: "bg-[#2563EB]", progress: 85 },
  delivered: { label: "Entregue", tone: "green", bar: "bg-[#15803D]", progress: 100 },
  cancelled: {
    label: "Cancelado",
    tone: "neutral",
    bar: "bg-[#C1440E]/40",
    progress: 100,
    className: "bg-[#1F1B16]/[0.07] text-[#C1440E]",
  },
}

const statusOf = (order: Order) => STATUS[order.status] || STATUS.pending
const orderNumberLabel = (order: Order) => order.orderNumber || String(order.id || "").slice(0, 5)
const orderTime = (order: Order) =>
  new Date(order.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
const wantsCutleryOf = (order: Order) =>
  Boolean(order.metadata?.wantsCutlery ?? (order as any).wantsCutlery ?? (order as any).wants_cutlery)
const hasCouponOf = (order: Order) => Boolean(order.couponCode || (order.discountAmount ?? 0) > 0)

function getNextAction(order: Order): { label: string; status: Order["status"]; icon: LucideIcon } | null {
  switch (order.status) {
    case "pending":
      return { label: "Iniciar preparo", status: "preparing", icon: ChefHat }
    case "preparing":
      return { label: "Marcar pronto", status: "ready", icon: CheckCircle }
    case "ready":
      return isPickupDeliveryType(order.deliveryType)
        ? { label: "Cliente retirou", status: "delivered", icon: CheckCircle }
        : { label: "Despachar (em rota)", status: "out_for_delivery", icon: Bike }
    case "out_for_delivery":
      return { label: "Confirmar entrega", status: "delivered", icon: CheckCircle }
    default:
      return null
  }
}

export interface PedidosDesktopProps {
  orders: Order[]
  filteredOrders: Order[]
  stats: Record<"total" | "pending" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled", number>
  filter: Filter
  onFilterChange: (filter: Filter) => void
  initialSelectedId: string | null
  isRefreshing: boolean
  onRefresh: () => void
  isTestingBark: boolean
  onTestBark: () => void
  isOffline: boolean
  loadError: string | null
  onDismissError: () => void
  notificationsBlocked: boolean
  updatingId: string | null
  onStatusChange: (orderId: string, status: Order["status"]) => void
  onConfirmRequest: (type: "cancel" | "delete", order: Order) => void
  onPrint: (order: Order) => void
  pricing: Pricing
}

export function PedidosDesktop({
  orders,
  filteredOrders,
  stats,
  filter,
  onFilterChange,
  initialSelectedId,
  isRefreshing,
  onRefresh,
  isTestingBark,
  onTestBark,
  isOffline,
  loadError,
  onDismissError,
  notificationsBlocked,
  updatingId,
  onStatusChange,
  onConfirmRequest,
  onPrint,
  pricing,
}: PedidosDesktopProps) {
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId)

  // Só a ordem de exibição muda aqui: mais recentes primeiro
  const list = useMemo(
    () => [...filteredOrders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [filteredOrders],
  )
  const selected = list.find((o) => o.id === selectedId) ?? list[0] ?? null

  // Fixa o pedido exibido: um pedido novo no poll não pode trocar o detalhe sob o cursor.
  useEffect(() => {
    if (list.length === 0 || list.some((o) => o.id === selectedId)) return
    setSelectedId(list[0].id)
  }, [list, selectedId])

  const chips = [
    { value: "all" as Filter, label: "Todos", count: stats.total },
    { value: "pending" as Filter, label: "Pendentes", count: stats.pending },
    { value: "preparing" as Filter, label: "Em preparo", count: stats.preparing },
    { value: "ready" as Filter, label: "Prontos", count: stats.ready },
    { value: "out_for_delivery" as Filter, label: "Em rota", count: stats.out_for_delivery },
    { value: "delivered" as Filter, label: "Entregues", count: stats.delivered },
    { value: "cancelled" as Filter, label: "Cancelados", count: stats.cancelled },
  ]

  return (
    <DesktopPage>
      <DesktopPageHeader
        live
        kicker="Ao vivo"
        title="Gestor de Pedidos"
        subtitle="Operação em tempo real com controle de rota, comanda e WhatsApp"
        actions={
          <>
            <DesktopButton
              variant="danger"
              onClick={onTestBark}
              disabled={isTestingBark}
              title="Disparar som de alarme crítico no iPhone via Bark"
            >
              <BellRing aria-hidden className={cn("h-4 w-4", isTestingBark && "motion-safe:animate-bounce")} />
              {isTestingBark ? "Disparando..." : "Testar alarme no iPhone"}
            </DesktopButton>
            <DesktopButton onClick={onRefresh} disabled={isRefreshing}>
              <RefreshCw aria-hidden className={cn("h-4 w-4", isRefreshing && "animate-spin")} />
              {isRefreshing ? "Atualizando..." : "Atualizar"}
            </DesktopButton>
          </>
        }
      />

      <DesktopChips options={chips} value={filter} onChange={onFilterChange} ariaLabel="Filtrar pedidos por status" />

      {notificationsBlocked && (
        <DesktopNotice
          tone="warning"
          icon={BellRing}
          title="Notificações bloqueadas no navegador"
          description="Permita o envio de notificações nas configurações para receber alertas de pedidos em segundo plano."
        />
      )}
      {isOffline && (
        <DesktopNotice
          tone="offline"
          title="Você está offline"
          description="As atualizações automáticas estão pausadas e serão retomadas assim que a conexão voltar."
        />
      )}
      {loadError && (
        <DesktopNotice
          tone="error"
          title="Não foi possível carregar os pedidos"
          description={loadError}
          onRetry={onRefresh}
          onDismiss={onDismissError}
        />
      )}

      <div className="grid h-[calc(100dvh-296px)] min-h-[560px] grid-cols-12 gap-5">
        {/* Lista */}
        <DesktopCard padded={false} className="col-span-5 flex min-h-0 flex-col overflow-hidden">
          <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-2 pt-4">
            <p className="text-[13px] font-bold text-[#1F1B16] tabular-nums">
              {list.length} {list.length === 1 ? "pedido" : "pedidos"}
            </p>
            <p className="text-[12px] font-medium text-[#9C9188]">Mais recentes primeiro</p>
          </div>

          {list.length === 0 ? (
            <div className="flex flex-1 items-center justify-center p-5">
              <DesktopEmptyState
                icon={ShoppingBag}
                title={loadError && orders.length === 0 ? "Pedidos indisponíveis no momento" : "Nenhum pedido encontrado nesta seção"}
                description={
                  loadError && orders.length === 0
                    ? "Tente atualizar a lista. Se continuar, confira a conexão."
                    : "Quando novos pedidos chegarem, eles aparecerão aqui instantaneamente."
                }
                action={
                  filter !== "all" && orders.length > 0 ? (
                    <DesktopButton variant="ghost" onClick={() => onFilterChange("all")}>
                      Ver todos
                    </DesktopButton>
                  ) : undefined
                }
                className="w-full"
              />
            </div>
          ) : (
            <ul aria-label="Pedidos" className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto overscroll-contain px-3 pb-3">
              {list.map((order) => (
                <li key={order.id}>
                  <OrderRow
                    order={order}
                    selected={selected?.id === order.id}
                    onSelect={() => setSelectedId(order.id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </DesktopCard>

        {/* Detalhe */}
        <DesktopCard padded={false} className="col-span-7 min-h-0 overflow-y-auto overscroll-contain">
          {selected ? (
            <OrderDetail
              key={selected.id}
              order={selected}
              updating={updatingId === selected.id}
              onStatusChange={onStatusChange}
              onConfirmRequest={onConfirmRequest}
              onPrint={onPrint}
              pricing={pricing}
            />
          ) : (
            <div className="flex h-full items-center justify-center p-6">
              <DesktopEmptyState
                icon={MousePointerClick}
                title="Nenhum pedido selecionado"
                description="Escolha um pedido na lista para ver itens, cliente e ações."
                className="w-full"
              />
            </div>
          )}
        </DesktopCard>
      </div>
    </DesktopPage>
  )
}

function OrderRow({ order, selected, onSelect }: { order: Order; selected: boolean; onSelect: () => void }) {
  const status = statusOf(order)
  const pickup = isPickupDeliveryType(order.deliveryType)
  const summary = (order.items || []).map((it) => `${it.quantity}x ${it.name}`).join(" · ")
  const place = pickup ? "Retirada no balcão" : order.address || "Endereço não informado"

  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      className={cn(
        "flex w-full flex-col gap-1 rounded-[18px] border-[1.5px] px-4 py-3 text-left transition-colors duration-150",
        selected
          ? "border-[#E3A008]/45 bg-[#E3A008]/10 shadow-[0_6px_16px_rgba(227,160,8,0.12)]"
          : "border-transparent hover:bg-white/80",
        desktopFocus,
      )}
    >
      <span className="flex items-center gap-2">
        <span className="text-[16px] font-extrabold tabular-nums text-[#1F1B16]">#{orderNumberLabel(order)}</span>
        <DesktopPill tone={status.tone} className={status.className}>
          {status.label}
        </DesktopPill>
        <span className="ml-auto text-[16px] font-extrabold tabular-nums text-[#1F1B16]">{formatBRL(order.total)}</span>
      </span>
      <span className="text-[12px] font-medium text-[#6B6157] tabular-nums">
        {orderTime(order)} · {order.customerName}
      </span>
      {summary && <span className="truncate text-[13px] font-semibold text-[#1F1B16]">{summary}</span>}
      <span className="truncate text-[12px] font-medium text-[#9C9188]">
        {place} · {formatPaymentMethodLabel(order.paymentMethod)}
      </span>
      <span aria-hidden className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-[#1F1B16]/[0.07]">
        <span className={cn("block h-full rounded-full", status.bar)} style={{ width: `${status.progress}%` }} />
      </span>
    </button>
  )
}

function SectionLabel({ children }: { children: ReactNode }) {
  return <h3 className="text-[11px] font-bold uppercase tracking-[0.04em] text-[#6B6157]">{children}</h3>
}

function InfoRow({ icon: Icon, label, children }: { icon: LucideIcon; label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-3">
      <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] border border-[#ECE7E0] bg-white text-[#6B6157]">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[10px] font-bold uppercase tracking-[0.04em] text-[#9C9188]">{label}</p>
        <div className="break-words text-[13px] font-bold text-[#1F1B16]">{children}</div>
      </div>
    </div>
  )
}

function OrderDetail({
  order,
  updating,
  onStatusChange,
  onConfirmRequest,
  onPrint,
  pricing,
}: {
  order: Order
  updating: boolean
  onStatusChange: (orderId: string, status: Order["status"]) => void
  onConfirmRequest: (type: "cancel" | "delete", order: Order) => void
  onPrint: (order: Order) => void
  pricing: Pricing
}) {
  const status = statusOf(order)
  const pickup = isPickupDeliveryType(order.deliveryType)
  const next = getNextAction(order)
  const closed = order.status === "delivered" || order.status === "cancelled"
  const hasCoupon = hasCouponOf(order)
  const label = orderNumberLabel(order)
  const whatsappUrl = getWhatsAppUrl(order.customerPhone, order.customerName, order.orderNumber)
  const wazeUrl = pickup ? null : buildWazeNavigationUrl(order)
  const items = order.items || []
  const subtotal = items.reduce((sum, it) => sum + pricing.getItemTotal(it), 0)
  const deliveryFee = pickup
    ? 0
    : Number(
        order.metadata?.delivery_fee ??
          order.metadata?.deliveryFee ??
          Math.max(0, (order.total || 0) - subtotal + (order.discountAmount || 0)),
      )
  const discount = Number(order.discountAmount || 0)

  return (
    <article aria-label={`Pedido #${label}`} className="flex flex-col gap-4 p-6">
      {/* Topo */}
      <div className="flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h2 className="text-[24px] font-extrabold leading-tight tracking-[-0.01em] text-[#1F1B16] tabular-nums">Pedido #{label}</h2>
          <DesktopPill tone={status.tone} className={status.className}>
            {status.label}
          </DesktopPill>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {pickup ? (
            <DesktopPill tone="purple">
              <Store aria-hidden className="h-3 w-3" /> Balcão / Retirada
            </DesktopPill>
          ) : (
            <DesktopPill tone="blue">
              <Bike aria-hidden className="h-3 w-3" /> Entrega
            </DesktopPill>
          )}
          {wantsCutleryOf(order) ? (
            <DesktopPill tone="green">
              <Utensils aria-hidden className="h-3 w-3" /> Com talheres
            </DesktopPill>
          ) : (
            <DesktopPill tone="neutral">
              <Utensils aria-hidden className="h-3 w-3 opacity-60" /> Sem talheres
            </DesktopPill>
          )}
          {hasCoupon && (
            <DesktopPill tone="green">
              <Ticket aria-hidden className="h-3 w-3" /> Cupom: {order.couponCode || "Aplicado"} (-{formatBRL(discount)})
            </DesktopPill>
          )}
        </div>
        <p className="text-[13px] font-medium text-[#6B6157] tabular-nums">
          Horário {orderTime(order)} · {order.customerName}
        </p>
      </div>

      {/* Ações */}
      <div className="flex flex-wrap items-center gap-2.5 border-b border-[#ECE7E0] pb-4">
        {!closed && next && (
          <DesktopButton onClick={() => onStatusChange(order.id, next.status)} disabled={updating}>
            <next.icon aria-hidden className="h-4 w-4" />
            {updating ? "Atualizando..." : next.label}
          </DesktopButton>
        )}
        {!closed && (
          <DesktopButton variant="danger" onClick={() => onConfirmRequest("cancel", order)} disabled={updating}>
            <XCircle aria-hidden className="h-4 w-4" />
            Cancelar
          </DesktopButton>
        )}
        <DesktopButton variant="ghost" onClick={() => onPrint(order)} title="Imprimir comanda térmica do pedido">
          <Printer aria-hidden className="h-4 w-4" />
          Comanda
        </DesktopButton>
        <DesktopButton
          variant="danger"
          icon
          onClick={() => onConfirmRequest("delete", order)}
          aria-label={`Excluir pedido #${label}`}
          title="Excluir registro"
          className="ml-auto"
        >
          <Trash2 aria-hidden className="h-4 w-4" />
        </DesktopButton>
      </div>

      <div className="grid grid-cols-7 gap-5">
        {/* Coluna A: itens */}
        <section className="col-span-4 flex min-w-0 flex-col gap-3">
          <SectionLabel>Itens do pedido ({items.length})</SectionLabel>
          {items.map((item, idx) => {
            const adicionais: any[] = Array.isArray(item.adicionais) ? item.adicionais : []
            const hasAdicionais = adicionais.length > 0
            return (
              <div key={idx} className="flex flex-col gap-3 rounded-[18px] border border-[#ECE7E0] bg-white/90 p-3.5">
                <div className="flex items-start gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#E3A008]/14 text-[13px] font-extrabold text-[#A16207] tabular-nums">
                    {item.quantity}x
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="break-words text-[14px] font-extrabold leading-snug text-[#1F1B16]">{item.name}</p>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <DesktopPill tone="neutral">Base: {formatBRL(Number(item.price || 0))}</DesktopPill>
                      {item.pastaType && <DesktopPill tone="amber">Massa: {item.pastaType}</DesktopPill>}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[16px] font-extrabold text-[#C1440E] tabular-nums">{formatBRL(pricing.getItemTotal(item))}</p>
                    {hasAdicionais && (
                      <p className="text-[10px] font-semibold text-[#9C9188] tabular-nums">
                        {item.quantity > 1 ? `${item.quantity}x ` : ""}({formatBRL(pricing.getItemUnitTotal(item))} un.)
                      </p>
                    )}
                  </div>
                </div>

                {hasAdicionais && (
                  <div className="flex flex-col gap-1.5 rounded-[14px] border border-[#E3A008]/35 bg-[#E3A008]/[0.07] p-2.5">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-[0.04em]">
                      <span className="flex items-center gap-1.5 text-[#A16207]">
                        <Sparkles aria-hidden className="h-3.5 w-3.5" />
                        Adicionais do item ({adicionais.length})
                      </span>
                      <span className="text-[#C1440E] tabular-nums">
                        <span className="normal-case">Total adicionais: </span>+{" "}
                        {formatBRL(pricing.getItemAdicionaisTotal(item) * Number(item.quantity || 1))}
                      </span>
                    </div>
                    {adicionais.map((ad, aIdx) => {
                      const price = pricing.getAdicionalPrice(ad)
                      const qty = Number(ad.quantity || 1)
                      return (
                        <div key={aIdx} className="flex items-center justify-between gap-2 rounded-[10px] bg-white px-2.5 py-1.5 text-[12px]">
                          <span className="min-w-0 truncate font-semibold text-[#1F1B16]">
                            {qty}x {ad.name || ad.nome}
                          </span>
                          {price > 0 ? (
                            <span className="shrink-0 font-bold text-[#15803D] tabular-nums">+ {formatBRL(price * qty)}</span>
                          ) : (
                            <span className="shrink-0 text-[11px] font-medium text-[#9C9188]">Incluso</span>
                          )}
                        </div>
                      )
                    })}
                  </div>
                )}

                {item.notes && (
                  <p className="flex items-start gap-1.5 rounded-[10px] bg-[#E3A008]/10 px-2.5 py-1.5 text-[12px] font-medium text-[#A16207]">
                    <FileText aria-hidden className="mt-0.5 h-3 w-3 shrink-0" />
                    <span className="break-words">Obs do item: {item.notes}</span>
                  </p>
                )}
              </div>
            )
          })}

          {order.notes && (
            <div className="rounded-[18px] border border-[#E3A008]/35 bg-[#E3A008]/[0.08] p-3.5">
              <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.04em] text-[#C1440E]">
                <FileText aria-hidden className="h-3.5 w-3.5" /> Observações do cliente
              </p>
              <p className="mt-1 whitespace-pre-wrap break-words text-[13px] font-medium text-[#1F1B16]">{order.notes}</p>
            </div>
          )}
        </section>

        {/* Coluna B: cliente, destino e totais */}
        <section className="col-span-3 flex min-w-0 flex-col gap-3">
          <SectionLabel>Cliente e destino</SectionLabel>
          <div className="flex flex-col gap-3 rounded-[18px] border border-[#ECE7E0] bg-white/90 p-3.5">
            <InfoRow icon={Phone} label="Telefone">
              {order.customerPhone || "Não informado"}
            </InfoRow>
            {whatsappUrl && (
              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Conversar no WhatsApp com ${order.customerName || "cliente"} sobre o pedido #${label}`}
                className={desktopButtonClass("success", { className: "w-full min-w-0" })}
              >
                <MessageCircle aria-hidden className="h-4 w-4" />
                WhatsApp
              </a>
            )}
            <div className="border-t border-[#ECE7E0]" />
            <InfoRow icon={MapPin} label={pickup ? "Local de retirada" : "Endereço de entrega"}>
              {pickup ? "Retirada no balcão da loja" : order.address || "Endereço não informado"}
            </InfoRow>
            {wazeUrl && (
              <a
                href={wazeUrl}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`Abrir endereço do pedido #${label} no Waze`}
                className={desktopButtonClass("dark", { className: "w-full min-w-0" })}
              >
                <Navigation aria-hidden className="h-4 w-4" />
                Abrir no Waze
              </a>
            )}
            <div className="border-t border-[#ECE7E0]" />
            <InfoRow icon={CreditCard} label="Forma de pagamento">
              <span className="uppercase">{formatPaymentMethodLabel(order.paymentMethod)}</span>
            </InfoRow>
          </div>

          {hasCoupon && (
            <div className="flex items-center gap-3 rounded-[18px] border border-[#15803D]/25 bg-[#15803D]/10 p-3">
              <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-[#15803D] text-white">
                <Ticket className="h-4 w-4" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[10px] font-bold uppercase tracking-[0.04em] text-[#15803D]">Cupom ativo</p>
                <p className="truncate text-[13px] font-extrabold uppercase text-[#1F1B16]">{order.couponCode || "Desconto aplicado"}</p>
              </div>
              <span className="shrink-0 text-[14px] font-extrabold text-[#15803D] tabular-nums">- {formatBRL(discount)}</span>
            </div>
          )}

          <div className="flex flex-col gap-1.5 rounded-[18px] border border-[#ECE7E0] bg-white/90 p-3.5 text-[12px]">
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[#6B6157]">Subtotal dos itens</span>
              <span className="font-bold text-[#1F1B16] tabular-nums">{formatBRL(subtotal)}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="font-medium text-[#6B6157]">{pickup ? "Retirada no balcão" : "Taxa de entrega"}</span>
              <span className="font-bold text-[#1F1B16] tabular-nums">{deliveryFee > 0 ? formatBRL(deliveryFee) : "Grátis"}</span>
            </div>
            {hasCoupon && (
              <div className="flex items-center justify-between gap-2 font-bold text-[#15803D]">
                <span className="min-w-0 truncate">Desconto do cupom ({order.couponCode || "Cupom"})</span>
                <span className="shrink-0 tabular-nums">- {formatBRL(discount)}</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-3 rounded-[18px] border border-[#E3A008]/40 bg-[#E3A008]/[0.12] px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.04em] text-[#6B6157]">Total a pagar</p>
              <p className="truncate text-[11px] font-bold uppercase text-[#6B6157]">{formatPaymentMethodLabel(order.paymentMethod)}</p>
            </div>
            <p className="shrink-0 text-[28px] font-extrabold leading-none tracking-[-0.01em] text-[#C1440E] tabular-nums">
              {formatBRL(order.total)}
            </p>
          </div>
        </section>
      </div>
    </article>
  )
}
