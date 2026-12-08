"use client"

import { useEffect, useRef, type ReactNode } from "react"
import {
  BellRing,
  Bike,
  CheckCircle,
  ChefHat,
  ChevronRight,
  MessageCircle,
  Navigation,
  Printer,
  RefreshCw,
  ShoppingBag,
  WifiOff,
  type LucideIcon,
} from "lucide-react"
import {
  AdminButton,
  AdminChips,
  AdminEmptyState,
  AdminErrorBanner,
  AdminHeader,
  AdminHeaderAction,
  AdminPill,
  AdminScreen,
  GlassCard,
  adminButtonClass,
  adminFocus,
  type AdminTone,
} from "@/components/admin/admin-kit"
import { AdminSegmented, AdminSheet, AdminSheetBlock, AdminSheetButton } from "@/components/admin/admin-sheet"
import { formatBRL, getWhatsAppUrl } from "@/components/admin/admin-format"
import { appToast } from "@/lib/app-toast"
import type { Order } from "@/lib/orders-manager"
import { buildWazeNavigationUrl, isPickupDeliveryType } from "@/lib/waze"
import { cn } from "@/lib/utils"
import { formatPaymentMethodLabel } from "@/lib/payment-label"

export type PedidosFilter = "all" | Order["status"]
export type PaperWidth = "58" | "80"

const STATUS: Record<string, { label: string; tone: AdminTone; bar: string; progress: number }> = {
  awaiting_payment: { label: "Aguardando Pix", tone: "amber", bar: "bg-[#E3A008]", progress: 8 },
  pending: { label: "Pendente", tone: "red", bar: "bg-[#C1440E]", progress: 15 },
  preparing: { label: "Preparo", tone: "amberText", bar: "bg-[#A16207]", progress: 50 },
  ready: { label: "Pronto", tone: "blue", bar: "bg-[#2563EB]", progress: 70 },
  out_for_delivery: { label: "Em rota", tone: "purple", bar: "bg-[#7C3AED]", progress: 85 },
  delivered: { label: "Entregue", tone: "green", bar: "bg-[#15803D]", progress: 100 },
  cancelled: { label: "Cancelado", tone: "red", bar: "bg-[#C1440E]", progress: 100 },
}

const statusOf = (order: Order) => STATUS[order.status] || STATUS.pending
const orderNumberLabel = (order: Order) => order.orderNumber || String(order.id || "").slice(0, 5)
const orderTime = (order: Order) =>
  new Date(order.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
const wantsCutleryOf = (order: Order) =>
  Boolean(order.metadata?.wantsCutlery ?? (order as any).wantsCutlery ?? (order as any).wants_cutlery)
const hasCouponOf = (order: Order) => Boolean(order.couponCode || (order.discountAmount ?? 0) > 0)

interface Pricing {
  getAdicionalPrice: (ad: any) => number
  getItemAdicionaisTotal: (item: any) => number
  getItemUnitTotal: (item: any) => number
  getItemTotal: (item: any) => number
}

function getTotals(order: Order, pricing: Pricing) {
  const subtotal = (order.items || []).reduce((sum, it) => sum + pricing.getItemTotal(it), 0)
  const deliveryFee = isPickupDeliveryType(order.deliveryType)
    ? 0
    : Number(
        order.metadata?.delivery_fee ??
          order.metadata?.deliveryFee ??
          Math.max(0, (order.total || 0) - subtotal + (order.discountAmount || 0)),
      )
  return { subtotal, deliveryFee }
}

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

/** Texto da comanda para a prévia e para copiar. */
function buildReceiptText(order: Order, pricing: Pricing, width: PaperWidth) {
  const cols = width === "58" ? 32 : 42
  const line = "-".repeat(cols)
  const row = (left: string, right: string) =>
    left.length + right.length < cols
      ? left + " ".repeat(cols - left.length - right.length) + right
      : `${left}\n${right.padStart(cols)}`
  const num = (v: number) => v.toFixed(2).replace(".", ",")
  const pickup = isPickupDeliveryType(order.deliveryType)
  const { subtotal, deliveryFee } = getTotals(order, pricing)
  const out = [
    "BATATA TOP GOURMET",
    `Pedido #${orderNumberLabel(order)} · ${new Date(order.createdAt).toLocaleDateString("pt-BR")} ${orderTime(order)}`,
    pickup ? "RETIRADA NO BALCÃO" : "ENTREGA EM DOMICÍLIO",
    line,
    `Cliente: ${order.customerName}`,
    `Telefone: ${order.customerPhone}`,
  ]
  if (!pickup) out.push(`Endereço: ${order.address}`)
  out.push(line)
  for (const item of order.items || []) {
    out.push(row(`${item.quantity}x ${item.name}`, num(pricing.getItemTotal(item))))
    if (item.pastaType) out.push(`  Massa: ${item.pastaType}`)
    for (const ad of item.adicionais || []) {
      const qty = Number(ad.quantity || 1)
      const price = pricing.getAdicionalPrice(ad)
      out.push(row(`  + ${qty}x ${ad.name || ad.nome}`, price > 0 ? num(price * qty) : "(Incluso)"))
    }
    if (item.notes) out.push(`  Obs: ${item.notes}`)
  }
  out.push(line)
  if (order.notes) out.push(`Obs. gerais: ${order.notes}`)
  out.push(`Talheres: ${wantsCutleryOf(order) ? "SIM (ENVIAR)" : "NÃO"}`)
  out.push(`Pagamento: ${formatPaymentMethodLabel(order.paymentMethod).toUpperCase()}`)
  out.push(line, row("Subtotal", num(subtotal)))
  if (deliveryFee > 0) out.push(row("Taxa de entrega", num(deliveryFee)))
  if (hasCouponOf(order)) out.push(row(`Desconto (${order.couponCode || "Cupom"})`, `-${num(order.discountAmount || 0)}`))
  out.push(row("TOTAL", num(Number(order.total || 0))))
  return out.join("\n")
}

export function ComandaSheet({
  order,
  pricing,
  width,
  onWidthChange,
  onClose,
  onPrint,
}: {
  order: Order | null
  pricing: Pricing
  width: PaperWidth
  onWidthChange: (width: PaperWidth) => void
  onClose: () => void
  onPrint: () => void
}) {
  const text = order ? buildReceiptText(order, pricing, width) : ""
  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text)
      appToast.success("Comanda copiada", "Cole onde precisar.")
    } catch {
      appToast.error("Não foi possível copiar", "Selecione o texto da prévia e copie manualmente.")
    }
  }
  return (
    <AdminSheet
      open={Boolean(order)}
      onOpenChange={(open) => {
        if (!open) onClose()
      }}
      title="Comanda térmica"
      subtitle={order ? `Pedido #${orderNumberLabel(order)}` : undefined}
      footer={
        <>
          <AdminSheetButton variant="ghost" onClick={handleCopy}>
            Copiar
          </AdminSheetButton>
          <AdminSheetButton onClick={onPrint}>Imprimir</AdminSheetButton>
        </>
      }
    >
      <AdminSegmented<PaperWidth>
        ariaLabel="Largura do papel"
        options={[
          { value: "58", label: "58 mm" },
          { value: "80", label: "80 mm" },
        ]}
        value={width}
        onChange={onWidthChange}
        className="shrink-0"
      />
      <AdminSheetBlock className="shrink-0">
        <pre className="whitespace-pre-wrap break-words font-mono text-[11px] font-medium leading-relaxed">{text}</pre>
      </AdminSheetBlock>
    </AdminSheet>
  )
}

function Row({ label, value, strong }: { label: ReactNode; value: ReactNode; strong?: boolean }) {
  return (
    <div className={cn("flex items-start justify-between gap-3 text-[13px]", strong && "text-[15px]")}>
      <span className="min-w-0 break-words font-medium text-[#6B6157]">{label}</span>
      <span className={cn("max-w-[65%] break-words text-right font-bold", strong && "font-extrabold")}>{value}</span>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <GlassCard>
      <h2 className="text-[10px] font-extrabold uppercase tracking-wide text-[#9C9188]">{title}</h2>
      {children}
    </GlassCard>
  )
}

export interface PedidosMobileProps {
  orders: Order[]
  filteredOrders: Order[]
  stats: Record<"total" | "pending" | "preparing" | "ready" | "out_for_delivery" | "delivered" | "cancelled", number>
  filter: PedidosFilter
  onFilterChange: (filter: PedidosFilter) => void
  selectedId: string | null
  onSelect: (id: string) => void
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
  onOpenComanda: (order: Order) => void
  pricing: Pricing
}

export function PedidosMobile(props: PedidosMobileProps) {
  const { orders, selectedId } = props
  const selected = selectedId ? orders.find((o) => o.id === selectedId) : undefined
  const listScroll = useRef(0)
  const wasDetail = useRef(false)

  // O <main> do layout é quem rola: topo no detalhe, posição anterior ao voltar
  useEffect(() => {
    const scroller = document.querySelector("main")
    if (selectedId) scroller?.scrollTo(0, 0)
    else if (wasDetail.current) scroller?.scrollTo(0, listScroll.current)
    wasDetail.current = Boolean(selectedId)
  }, [selectedId])

  const open = (id: string) => {
    listScroll.current = document.querySelector("main")?.scrollTop ?? 0
    props.onSelect(id)
  }

  const banners = (
    <>
      {props.isOffline && (
        <div role="status" className="flex items-start gap-3 rounded-[18px] border border-[#E3A008]/30 bg-[#E3A008]/10 p-3.5">
          <WifiOff aria-hidden className="h-5 w-5 shrink-0 text-[#A16207]" />
          <p className="text-[12px] font-semibold">
            Você está offline. As atualizações automáticas estão pausadas e serão retomadas assim que a conexão voltar.
          </p>
        </div>
      )}
      {props.loadError && (
        <div className="flex flex-col gap-1">
          <AdminErrorBanner title={props.loadError} onRetry={props.onRefresh} />
          <button
            type="button"
            onClick={props.onDismissError}
            className={cn("min-h-10 self-end px-2 text-[12px] font-bold text-[#6B6157]", adminFocus)}
          >
            Dispensar
          </button>
        </div>
      )}
    </>
  )

  if (selectedId) {
    return selected ? (
      <OrderDetail {...props} order={selected} banners={banners} />
    ) : (
      <AdminScreen header={<AdminHeader variant="inner" backHref="/admin/pedidos" title="Pedido" />}>
        {banners}
        <GlassCard>
          <AdminEmptyState
            icon={ShoppingBag}
            title="Pedido não encontrado"
            description="Ele pode ter sido excluído ou não faz mais parte da fila de hoje. Volte para a lista."
          />
        </GlassCard>
      </AdminScreen>
    )
  }

  const chips: { value: PedidosFilter; label: string; count: number }[] = [
    { value: "all", label: "Todos", count: props.stats.total },
    { value: "pending", label: "Pendentes", count: props.stats.pending },
    { value: "preparing", label: "Preparo", count: props.stats.preparing },
    { value: "ready", label: "Prontos", count: props.stats.ready },
    { value: "out_for_delivery", label: "Em rota", count: props.stats.out_for_delivery },
    { value: "delivered", label: "Entregues", count: props.stats.delivered },
    { value: "cancelled", label: "Cancelados", count: props.stats.cancelled },
  ]

  return (
    <AdminScreen
      header={
        <AdminHeader
          title="Pedidos"
          kicker={
            <span className="flex items-center gap-1.5">
              <span aria-hidden className={cn("h-1.5 w-1.5 rounded-full", props.isOffline ? "bg-[#C1440E]" : "bg-[#22C55E]")} />
              {props.isOffline ? "Offline" : "Ao vivo"}
            </span>
          }
          action={
            <>
              <AdminHeaderAction
                icon={BellRing}
                label={props.isTestingBark ? "Disparando alarme" : "Testar alarme no iPhone"}
                onClick={() => {
                  if (!props.isTestingBark) props.onTestBark()
                }}
                className={props.isTestingBark ? "animate-pulse text-[#C1440E]" : undefined}
              />
              <AdminHeaderAction
                icon={RefreshCw}
                label="Atualizar pedidos"
                onClick={() => {
                  if (!props.isRefreshing) props.onRefresh()
                }}
                className={props.isRefreshing ? "[&>svg]:animate-spin" : undefined}
              />
            </>
          }
        />
      }
    >
      {props.notificationsBlocked && (
        <div className="flex items-start gap-3 rounded-[18px] border border-[#E3A008]/30 bg-[#E3A008]/10 p-3.5">
          <BellRing aria-hidden className="h-5 w-5 shrink-0 text-[#A16207]" />
          <p className="text-[12px] font-semibold">
            As notificações estão bloqueadas no navegador. Permita o envio de notificações nas configurações para receber
            alertas de pedidos em segundo plano.
          </p>
        </div>
      )}
      <AdminChips ariaLabel="Filtrar pedidos por status" options={chips} value={props.filter} onChange={props.onFilterChange} />
      {banners}

      {props.loadError && orders.length === 0 ? null : props.filteredOrders.length === 0 ? (
        <GlassCard>
          <AdminEmptyState
            icon={ShoppingBag}
            title="Nenhum pedido encontrado nesta seção"
            description="Quando novos pedidos chegarem, eles aparecerão aqui instantaneamente."
            action={
              props.filter !== "all" ? (
                <AdminButton variant="ghost" onClick={() => props.onFilterChange("all")}>
                  Ver todos
                </AdminButton>
              ) : undefined
            }
          />
        </GlassCard>
      ) : (
        <ul className="flex flex-col gap-3">
          {props.filteredOrders.map((order) => {
            const status = statusOf(order)
            const next = getNextAction(order)
            const pickup = isPickupDeliveryType(order.deliveryType)
            return (
              <li key={order.id}>
                <GlassCard>
                  <button
                    type="button"
                    onClick={() => open(order.id)}
                    aria-label={`Ver detalhes do pedido ${orderNumberLabel(order)}, ${order.customerName}, ${status.label}`}
                    className={cn("flex w-full flex-col gap-2.5 rounded-[14px] text-left", adminFocus)}
                  >
                    <span className="flex items-start justify-between gap-3">
                      <span className="min-w-0">
                        <span className="block text-[20px] font-extrabold leading-tight">#{orderNumberLabel(order)}</span>
                        <span className="block truncate text-[12px] font-medium text-[#6B6157]">
                          {orderTime(order)} · {order.customerName}
                        </span>
                      </span>
                      <span className="flex items-center gap-1">
                        <AdminPill tone={status.tone}>{status.label}</AdminPill>
                        <ChevronRight aria-hidden className="h-4 w-4 text-[#9C9188]" />
                      </span>
                    </span>
                    <span aria-hidden className="block h-[5px] overflow-hidden rounded-full bg-[#1F1B16]/[0.07]">
                      <span className={cn("block h-full rounded-full", status.bar)} style={{ width: `${status.progress}%` }} />
                    </span>
                    <span className="block text-[13px] font-semibold">
                      {(order.items || []).map((item, idx) => (
                        <span key={idx} className="block break-words">
                          {item.quantity}× {item.name}
                          {item.pastaType ? ` · Massa: ${item.pastaType}` : ""}
                          {(item.adicionais || []).map((ad: any, j: number) => (
                            <span key={j} className="block text-[12px] text-[#6B6157]">
                              + {Number(ad.quantity || 1) > 1 ? `${ad.quantity}× ` : ""}
                              {ad.name || ad.nome}
                            </span>
                          ))}
                          {item.notes && <span className="block text-[12px] text-[#A16207]">Obs: {item.notes}</span>}
                        </span>
                      ))}
                    </span>
                    {order.notes && (
                      <span className="block break-words text-[12px] font-semibold text-[#A16207]">Obs: {order.notes}</span>
                    )}
                    <span className="block break-words text-[12px] font-medium text-[#6B6157]">
                      {pickup ? "Retirada no balcão" : order.address || "Endereço não informado"} ·{" "}
                      {formatPaymentMethodLabel(order.paymentMethod)}
                    </span>
                    <span className="flex flex-wrap gap-1.5">
                      <AdminPill tone={pickup ? "purple" : "blue"}>{pickup ? "Retirada" : "Entrega"}</AdminPill>
                      <AdminPill tone={wantsCutleryOf(order) ? "green" : "neutral"}>
                        {wantsCutleryOf(order) ? "Com talheres" : "Sem talheres"}
                      </AdminPill>
                      {hasCouponOf(order) && (
                        <AdminPill tone="green">
                          Cupom {order.couponCode || "aplicado"} (-{formatBRL(order.discountAmount)})
                        </AdminPill>
                      )}
                    </span>
                  </button>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <span className="mr-auto text-[20px] font-extrabold tabular-nums">{formatBRL(order.total)}</span>
                    <AdminButton
                      variant="ghost"
                      onClick={() => props.onOpenComanda(order)}
                      aria-label={`Comanda do pedido ${orderNumberLabel(order)}`}
                      className="w-11 px-0"
                    >
                      <Printer aria-hidden className="h-5 w-5" />
                    </AdminButton>
                    {next ? (
                      <AdminButton
                        onClick={() => props.onStatusChange(order.id, next.status)}
                        disabled={props.updatingId === order.id}
                      >
                        {props.updatingId === order.id ? "Atualizando..." : next.label}
                      </AdminButton>
                    ) : (
                      <AdminButton variant="ghost" onClick={() => open(order.id)}>
                        Detalhes
                      </AdminButton>
                    )}
                  </div>
                </GlassCard>
              </li>
            )
          })}
        </ul>
      )}
    </AdminScreen>
  )
}

function OrderDetail({
  order,
  banners,
  pricing,
  updatingId,
  onStatusChange,
  onConfirmRequest,
  onOpenComanda,
}: PedidosMobileProps & { order: Order; banners: ReactNode }) {
  const status = statusOf(order)
  const pickup = isPickupDeliveryType(order.deliveryType)
  const next = getNextAction(order)
  const whatsappUrl = getWhatsAppUrl(order.customerPhone, order.customerName, order.orderNumber)
  const wazeUrl = pickup ? null : buildWazeNavigationUrl(order)
  const { subtotal, deliveryFee } = getTotals(order, pricing)
  const busy = updatingId === order.id
  const closed = order.status === "delivered" || order.status === "cancelled"
  const NextIcon = next?.icon

  return (
    <AdminScreen
      header={
        <AdminHeader
          variant="inner"
          backHref="/admin/pedidos"
          backLabel="Voltar para pedidos"
          kicker={`${status.label} · ${pickup ? "Retirada" : "Entrega"}`}
          title={`Pedido #${orderNumberLabel(order)}`}
        />
      }
    >
      {banners}
      <div className="grid auto-cols-fr grid-flow-col gap-3">
        {whatsappUrl && (
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Conversar no WhatsApp com ${order.customerName || "cliente"}`}
            className={adminButtonClass("ghost")}
          >
            <MessageCircle aria-hidden className="h-4 w-4" /> WhatsApp
          </a>
        )}
        <AdminButton variant="ghost" onClick={() => onOpenComanda(order)}>
          <Printer aria-hidden className="h-4 w-4" /> Comanda
        </AdminButton>
      </div>

      <Section title="Dados do cliente">
        <Row label="Nome" value={order.customerName} />
        <Row label="Telefone" value={order.customerPhone} />
        <Row label="Horário" value={orderTime(order)} />
      </Section>

      <Section title={pickup ? "Local de retirada" : "Endereço de entrega"}>
        <p className="break-words text-[13px] font-semibold">
          {pickup ? "Retirada no Balcão da Loja" : order.address || "Endereço não informado"}
        </p>
        {wazeUrl && (
          <a href={wazeUrl} target="_blank" rel="noopener noreferrer" className={adminButtonClass("dark", "w-full")}>
            <Navigation aria-hidden className="h-4 w-4" /> Abrir no Waze
          </a>
        )}
      </Section>

      <Section title="Pagamento e preferências">
        <Row label="Forma de pagamento" value={formatPaymentMethodLabel(order.paymentMethod)} />
        <Row label="Enviar talheres" value={wantsCutleryOf(order) ? "Sim" : "Não"} />
      </Section>

      {order.notes && (
        <Section title="Observações do cliente">
          <p className="whitespace-pre-wrap break-words text-[13px] font-semibold">{order.notes}</p>
        </Section>
      )}

      <Section title={`Itens do pedido (${(order.items || []).length})`}>
        {(order.items || []).map((item, idx) => {
          const adicionais = item.adicionais || []
          return (
            <div key={idx} className="flex flex-col gap-1 border-b border-[#ECE7E0] pb-2 last:border-0 last:pb-0">
              <Row label={`${item.quantity}× ${item.name}`} value={formatBRL(pricing.getItemTotal(item))} />
              <p className="text-[11px] font-medium text-[#9C9188]">
                Base: {formatBRL(item.price)}
                {item.pastaType ? ` · Massa: ${item.pastaType}` : ""}
                {adicionais.length > 0 ? ` · ${formatBRL(pricing.getItemUnitTotal(item))} un.` : ""}
              </p>
              {adicionais.map((ad: any, j: number) => {
                const qty = Number(ad.quantity || 1)
                const price = pricing.getAdicionalPrice(ad)
                return (
                  <div key={j} className="flex justify-between gap-3 pl-2 text-[12px] font-medium text-[#6B6157]">
                    <span className="min-w-0 break-words">
                      + {qty}× {ad.name || ad.nome}
                    </span>
                    <span className="shrink-0">{price > 0 ? `+ ${formatBRL(price * qty)}` : "Incluso"}</span>
                  </div>
                )
              })}
              {adicionais.length > 0 && (
                <p className="text-right text-[11px] font-bold text-[#A16207]">
                  Total adicionais: + {formatBRL(pricing.getItemAdicionaisTotal(item) * item.quantity)}
                </p>
              )}
              {item.notes && <p className="text-[12px] font-semibold text-[#A16207]">Obs do item: {item.notes}</p>}
            </div>
          )
        })}
      </Section>

      <Section title="Resumo financeiro">
        <Row label="Subtotal" value={formatBRL(subtotal)} />
        <Row
          label={pickup ? "Retirada no balcão" : "Taxa de entrega"}
          value={deliveryFee > 0 ? formatBRL(deliveryFee) : "Grátis"}
        />
        {hasCouponOf(order) && (
          <Row label={`Desconto (${order.couponCode || "Cupom"})`} value={`- ${formatBRL(order.discountAmount)}`} />
        )}
        <Row strong label="Total" value={formatBRL(order.total)} />
      </Section>

      {next && NextIcon && (
        <AdminButton onClick={() => onStatusChange(order.id, next.status)} disabled={busy} className="h-12 w-full">
          <NextIcon aria-hidden className="h-4 w-4" /> {busy ? "Atualizando..." : next.label}
        </AdminButton>
      )}
      <div className="grid auto-cols-fr grid-flow-col gap-3">
        {!closed && (
          <AdminButton variant="danger" onClick={() => onConfirmRequest("cancel", order)} disabled={busy}>
            Cancelar pedido
          </AdminButton>
        )}
        <AdminButton variant="danger" onClick={() => onConfirmRequest("delete", order)}>
          Excluir
        </AdminButton>
      </div>
    </AdminScreen>
  )
}
