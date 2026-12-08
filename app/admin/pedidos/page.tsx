"use client"

import { appToast } from "@/lib/app-toast"

import { Suspense, useEffect, useState, useRef } from "react"
import { useAuth } from "@/lib/auth-context"
import { useRouter, useSearchParams } from "next/navigation"
import { AdminScreenSkeleton } from "@/components/admin/admin-screen-skeleton"
import { useAdminIsDesktop } from "@/components/admin/admin-kit"
import { AdminSheet, AdminSheetBlock, AdminSheetButton } from "@/components/admin/admin-sheet"
import { DesktopModal, DesktopModalButton } from "@/components/admin/admin-desktop-kit"
import { ComandaSheet, PedidosMobile, type PaperWidth } from "./pedidos-mobile"
import { PedidosDesktop } from "./pedidos-desktop"
import { ordersManager, type Order } from "@/lib/orders-manager"
import { adicionaisManager, type Adicional } from "@/lib/adicionais-manager"
import { isPickupDeliveryType } from "@/lib/waze"

import { isAdmin as checkIsAdminRole } from "@/lib/supabase/admin"
import { formatPaymentMethodLabel } from "@/lib/payment-label"

export default function AdminPedidosPage() {
  // useSearchParams (detalhe do pedido no mobile) exige um limite de Suspense
  return (
    <Suspense fallback={<AdminScreenSkeleton rows={8} />}>
      <AdminPedidosContent />
    </Suspense>
  )
}

function AdminPedidosContent() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const isDesktop = useAdminIsDesktop()
  const selectedOrderId = useSearchParams().get("pedido")
  const [comandaOrderId, setComandaOrderId] = useState<string | null>(null)
  const [paperWidth, setPaperWidth] = useState<PaperWidth>("80")
  const [isAdmin, setIsAdmin] = useState(false)
  const [orders, setOrders] = useState<Order[]>([])
  const [filter, setFilter] = useState<"all" | Order["status"]>("all")
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)
  const [permissionStatus, setPermissionStatus] = useState<string>("default")
  const [receiptOrder, setReceiptOrder] = useState<Order | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isInitialLoading, setIsInitialLoading] = useState(true)
  const [isOffline, setIsOffline] = useState(false)
  const isLoadingOrdersRef = useRef(false)
  const requestSeqRef = useRef(0)
  const [isTestingBark, setIsTestingBark] = useState(false)
  const [adicionaisCatalog, setAdicionaisCatalog] = useState<Record<string, Adicional>>({})
  const [pendingConfirm, setPendingConfirm] = useState<
    | { type: "delete"; orderId: string; orderNumber?: number }
    | { type: "cancel"; orderId: string; orderNumber?: number }
    | null
  >(null)

  useEffect(() => {
    adicionaisManager
      .getAllAdicionais()
      .then((list) => {
        const map: Record<string, Adicional> = {}
        list.forEach((ad) => {
          if (ad.id) map[ad.id] = ad
          if (ad.name) map[ad.name.trim().toLowerCase()] = ad
        })
        setAdicionaisCatalog(map)
      })
      .catch((err) => {
        console.warn("[AdminPedidos] Não foi possível carregar catálogo de adicionais:", err)
      })
  }, [])

  const getAdicionalPrice = (ad: any): number => {
    if (ad.price !== undefined && ad.price !== null && !isNaN(Number(ad.price)) && Number(ad.price) > 0) {
      return Number(ad.price)
    }
    if (ad.preco !== undefined && ad.preco !== null && !isNaN(Number(ad.preco)) && Number(ad.preco) > 0) {
      return Number(ad.preco)
    }
    if (ad.id && adicionaisCatalog[ad.id]?.price) {
      return Number(adicionaisCatalog[ad.id].price)
    }
    const key = (ad.name || ad.nome || "").trim().toLowerCase()
    if (key && adicionaisCatalog[key]?.price) {
      return Number(adicionaisCatalog[key].price)
    }
    return 0
  }

  const getItemAdicionaisTotal = (item: any): number => {
    if (!item.adicionais || !Array.isArray(item.adicionais)) return 0
    return item.adicionais.reduce((sum: number, ad: any) => {
      const qty = Number(ad.quantity || 1)
      const price = getAdicionalPrice(ad)
      return sum + price * qty
    }, 0)
  }

  const getItemUnitTotal = (item: any): number => {
    const basePrice = Number(item.price || 0)
    return basePrice + getItemAdicionaisTotal(item)
  }

  const getItemTotal = (item: any): number => {
    const qty = Number(item.quantity || 1)
    return getItemUnitTotal(item) * qty
  }

  const handleTestBarkAlarm = async () => {
    setIsTestingBark(true)
    try {
      const res = await fetch("/api/bark", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test" }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.success) {
        appToast.success("Alarme disparado", "Alarme sonoro crítico de teste disparado com sucesso no iPhone!")
      } else {
        console.error("Falha ao testar alarme Bark:", data.error)
        appToast.warning("Falha ao testar alarme", "Não foi possível testar o alarme. Verifique a configuração do serviço.")
      }
    } catch (err: any) {
      console.error("Erro ao acionar teste do alarme Bark:", err)
      appToast.error("Erro ao acionar teste", "Não foi possível concluir a ação. Tente novamente.")
    } finally {
      setIsTestingBark(false)
    }
  }

  useEffect(() => {
    if ("Notification" in window) {
      setPermissionStatus(Notification.permission)
    }

    if (!loading) {
      if (!user) {
        router.push("/login")
      } else {
        let active = true
        let interval: ReturnType<typeof setInterval> | null = null
        checkIsAdminRole(user.id)
          .then((allowed) => {
            if (!active) return
            if (allowed) {
              setIsAdmin(true)
              loadOrders(true)
              interval = setInterval(() => {
                loadOrders()
              }, 10000)
            } else {
              appToast.error("Acesso negado", "Você não tem permissão para acessar esta página.")
              router.push("/")
            }
          })
          .catch(() => {
            if (active) router.push("/")
          })
        return () => {
          active = false
          if (interval) clearInterval(interval)
        }
      }
    }
  }, [user, loading, router])

  useEffect(() => {
    if (typeof window === "undefined") return
    setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false)
    const handleOffline = () => setIsOffline(true)
    const handleOnline = () => {
      setIsOffline(false)
      if (isAdmin) {
        loadOrders(true)
      }
    }
    window.addEventListener("offline", handleOffline)
    window.addEventListener("online", handleOnline)
    return () => {
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener("online", handleOnline)
    }
  }, [isAdmin])

  const loadOrders = async (force = false) => {
    if (
      !force &&
      (isLoadingOrdersRef.current || (typeof navigator !== "undefined" && !navigator.onLine))
    ) {
      return
    }
    const seq = ++requestSeqRef.current
    isLoadingOrdersRef.current = true
    try {
      const todayOrders = await ordersManager.getTodayOrders()
      const activeOrders = await ordersManager.getActiveOrders()
      if (seq !== requestSeqRef.current) return
      const allOrders = [...activeOrders, ...todayOrders]
      const uniqueOrders = allOrders.filter(
        (order, index, self) => index === self.findIndex((t) => t.id === order.id)
      )

      setOrders(uniqueOrders)
      setLoadError(null)
    } catch (error) {
      if (seq !== requestSeqRef.current) return
      console.error("Erro ao carregar pedidos:", error)
      setLoadError("Não foi possível carregar os pedidos. Verifique sua conexão e tente novamente.")
    } finally {
      if (seq === requestSeqRef.current) {
        isLoadingOrdersRef.current = false
        setIsInitialLoading(false)
      }
    }
  }

  const handleRefresh = async () => {
    setIsRefreshing(true)
    await loadOrders(true)
    setIsRefreshing(false)
  }

  const handleStatusChange = async (orderId: string, status: Order["status"]) => {
    try {
      setUpdatingId(orderId)
      await ordersManager.updateOrderStatus(orderId, status as any)
      await loadOrders(true)
    } catch (error) {
      console.error("Erro ao atualizar status do pedido:", error)
      appToast.error("Erro ao atualizar", "Não foi possível atualizar o status do pedido.")
    } finally {
      setUpdatingId(null)
    }
  }

  const handleDeleteOrder = async (orderId: string) => {
    try {
      await ordersManager.deleteOrder(orderId)
      setOrders(prev => prev.filter(o => o.id !== orderId))
      if (selectedOrderId === orderId) window.history.replaceState(null, "", "/admin/pedidos")
      await loadOrders(true)
    } catch (error: any) {
      console.error("Erro ao deletar pedido:", error)
      appToast.error("Erro ao deletar pedido", "Não foi possível excluir o pedido. Tente novamente.")
    }
  }

  const handleConfirmAction = async () => {
    if (!pendingConfirm) return
    const action = pendingConfirm
    setPendingConfirm(null)
    if (action.type === "delete") {
      await handleDeleteOrder(action.orderId)
    } else {
      await handleStatusChange(action.orderId, "cancelled")
    }
  }

  const handlePrintReceipt = (order: Order) => {
    setPaperWidth("80")
    setReceiptOrder(order)
    setTimeout(() => {
      window.print()
    }, 150)
  }

  if (loading || !isAdmin || isInitialLoading) {
    return <AdminScreenSkeleton rows={8} />
  }

  const filteredOrders =
    filter === "all" ? orders : orders.filter((o) => (o.status as any) === filter)

  const stats = {
    total: orders.length,
    pending: orders.filter((o) => o.status === "pending").length,
    preparing: orders.filter((o) => o.status === "preparing").length,
    ready: orders.filter((o) => o.status === "ready").length,
    out_for_delivery: orders.filter((o) => (o.status as any) === "out_for_delivery").length,
    delivered: orders.filter((o) => o.status === "delivered").length,
    cancelled: orders.filter((o) => o.status === "cancelled").length,
  }

  const pricing = { getAdicionalPrice, getItemAdicionaisTotal, getItemUnitTotal, getItemTotal }
  const comandaOrder = orders.find((o) => o.id === comandaOrderId) ?? null

  const openComanda = (order: Order) => {
    setPaperWidth("58")
    setReceiptOrder(order)
    setComandaOrderId(order.id)
  }

  // Fecha a folha antes de imprimir para o popup não interferir na página impressa
  const printFromSheet = () => {
    setComandaOrderId(null)
    setTimeout(() => window.print(), 350)
  }

  const confirmTitle = pendingConfirm?.type === "delete" ? "Excluir pedido permanentemente?" : "Cancelar pedido?"
  const confirmText =
    pendingConfirm?.type === "delete"
      ? "Tem certeza que deseja DELETAR este pedido permanentemente?"
      : `Deseja realmente cancelar o pedido #${pendingConfirm?.orderNumber ?? ""}?`

  return (
    <div className="flex flex-col">
      {/* Comanda Térmica invisível na tela, visível apenas na impressão */}
      {receiptOrder && (
        <div id="thermal-receipt" className="hidden print:block print:w-[80mm] print:p-2 text-black font-mono text-xs leading-tight bg-white">
          <div className="text-center pb-2 border-b border-dashed border-black">
            <p className="font-bold text-sm">BATATA TOP GOURMET</p>
            <p className="text-[10px] text-gray-700">GESTOR DE PEDIDOS</p>
            <p className="font-bold text-base mt-1">PEDIDO #{receiptOrder.orderNumber || String(receiptOrder.id || "").slice(0, 5)}</p>
            <p className="text-[10px]">
              {new Date(receiptOrder.createdAt).toLocaleDateString("pt-BR")} - {new Date(receiptOrder.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
            </p>
            <div className="mt-1 font-bold text-xs uppercase px-2 py-0.5 border border-black inline-block">
              {isPickupDeliveryType(receiptOrder.deliveryType) ? ">>> RETIRADA NO BALCÃO <<<" : ">>> ENTREGA EM DOMICÍLIO <<<"}
            </div>
          </div>

          <div className="py-2 border-b border-dashed border-black space-y-1">
            <p><span className="font-bold">CLIENTE:</span> {receiptOrder.customerName}</p>
            <p><span className="font-bold">TELEFONE:</span> {receiptOrder.customerPhone}</p>
            {!isPickupDeliveryType(receiptOrder.deliveryType) && (
              <p><span className="font-bold">ENDEREÇO:</span> {receiptOrder.address}</p>
            )}
          </div>

          <div className="py-2 border-b border-dashed border-black">
            <p className="font-bold mb-1">ITENS DO PEDIDO:</p>
            {(receiptOrder.items || []).map((item, idx) => {
              const itemTotal = getItemTotal(item)
              return (
                <div key={idx} className="mb-2">
                  <div className="flex justify-between font-bold">
                    <span>{item.quantity}x {item.name}</span>
                    <span>R$ {itemTotal.toFixed(2)}</span>
                  </div>
                  {item.pastaType && (
                    <p className="text-[10px] pl-3 italic">Massa: {item.pastaType}</p>
                  )}
                  {item.adicionais && item.adicionais.length > 0 && (
                    <div className="pl-3 text-[10px] space-y-0.5">
                      {item.adicionais.map((ad: any, aIdx: number) => {
                        const adPrice = getAdicionalPrice(ad)
                        const adQty = Number(ad.quantity || 1)
                        return (
                          <div key={aIdx} className="flex justify-between">
                            <span>+ {adQty}x {ad.name || ad.nome}</span>
                            {adPrice > 0 ? (
                              <span>R$ {(adPrice * adQty).toFixed(2)}</span>
                            ) : (
                              <span>(Incluso)</span>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  )}
                  {item.notes && (
                    <p className="text-[10px] pl-3 font-semibold">Obs: {item.notes}</p>
                  )}
                </div>
              )
            })}
          </div>

          {(receiptOrder.couponCode || (receiptOrder.discountAmount ?? 0) > 0) && (
            <div className="my-2 p-1.5 border border-black border-dashed text-center">
              <p className="font-bold text-[11px]">
                &gt;&gt;&gt; CUPOM APLICADO: {receiptOrder.couponCode || "DESCONTO"} &lt;&lt;&lt;
              </p>
              <p className="text-[10px]">
                Desconto concedido: - R$ {(receiptOrder.discountAmount ?? 0).toFixed(2)}
              </p>
            </div>
          )}

          {receiptOrder.notes && (
            <div className="py-2 border-b border-dashed border-black">
              <p className="font-bold text-[10px]">OBSERVAÇÕES GERAIS:</p>
              <p className="text-[10px] italic">{receiptOrder.notes}</p>
            </div>
          )}

          <div className="py-2 border-b border-dashed border-black space-y-1 text-[10px]">
            <p>
              <span className="font-bold">TALHERES DESCARTÁVEIS:</span>{" "}
              {(receiptOrder.metadata?.wantsCutlery ?? (receiptOrder as any).wantsCutlery ?? (receiptOrder as any).wants_cutlery)
                ? "SIM (ENVIAR)"
                : "NÃO"}
            </p>
            <p><span className="font-bold">FORMA DE PAGAMENTO:</span> {formatPaymentMethodLabel(receiptOrder.paymentMethod).toUpperCase()}</p>
          </div>

          {(() => {
            const receiptItemsSubtotal = (receiptOrder.items || []).reduce(
              (sum, it) => sum + getItemTotal(it),
              0
            )
            const receiptDeliveryFee = isPickupDeliveryType(receiptOrder.deliveryType)
              ? 0
              : Number(receiptOrder.metadata?.delivery_fee ?? receiptOrder.metadata?.deliveryFee ?? Math.max(0, (receiptOrder.total || 0) - receiptItemsSubtotal + (receiptOrder.discountAmount || 0)))

            return (
              <div className="pt-2 text-right space-y-0.5">
                <div className="flex justify-between text-[11px]">
                  <span>Subtotal Itens:</span>
                  <span>R$ {receiptItemsSubtotal.toFixed(2)}</span>
                </div>
                {receiptDeliveryFee > 0 && (
                  <div className="flex justify-between text-[11px]">
                    <span>Taxa de Entrega:</span>
                    <span>R$ {receiptDeliveryFee.toFixed(2)}</span>
                  </div>
                )}
                {(receiptOrder.discountAmount ?? 0) > 0 && (
                  <div className="flex justify-between text-[11px] font-bold">
                    <span>Desconto ({receiptOrder.couponCode || "Cupom"}):</span>
                    <span>- R$ {(receiptOrder.discountAmount ?? 0).toFixed(2)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-sm pt-1 border-t border-black">
                  <span>TOTAL:</span>
                  <span>R$ {Number(receiptOrder.total || 0).toFixed(2)}</span>
                </div>
              </div>
            )
          })()}

          <div className="mt-4 pt-2 text-center text-[9px] border-t border-dashed border-black">
            <p>Batata Top Gourmet • Gestor de Pedidos</p>
          </div>
        </div>
      )}

      {!isDesktop ? (
        <div className="print:hidden">
          <PedidosMobile
            orders={orders}
            filteredOrders={filteredOrders}
            stats={stats}
            filter={filter}
            onFilterChange={setFilter}
            selectedId={selectedOrderId}
            onSelect={(id) => window.history.pushState(null, "", `/admin/pedidos?pedido=${encodeURIComponent(id)}`)}
            isRefreshing={isRefreshing}
            onRefresh={handleRefresh}
            isTestingBark={isTestingBark}
            onTestBark={handleTestBarkAlarm}
            isOffline={isOffline}
            loadError={loadError}
            onDismissError={() => setLoadError(null)}
            notificationsBlocked={permissionStatus === "denied"}
            updatingId={updatingId}
            onStatusChange={handleStatusChange}
            onConfirmRequest={(type, order) =>
              setPendingConfirm({ type, orderId: order.id, orderNumber: order.orderNumber })
            }
            onOpenComanda={openComanda}
            pricing={pricing}
          />
          <ComandaSheet
            order={comandaOrder}
            pricing={pricing}
            width={paperWidth}
            onWidthChange={setPaperWidth}
            onClose={() => setComandaOrderId(null)}
            onPrint={printFromSheet}
          />
        </div>
      ) : (
      <div className="print:hidden">
        <PedidosDesktop
          orders={orders}
          filteredOrders={filteredOrders}
          stats={stats}
          filter={filter}
          onFilterChange={setFilter}
          initialSelectedId={selectedOrderId}
          isRefreshing={isRefreshing}
          onRefresh={handleRefresh}
          isTestingBark={isTestingBark}
          onTestBark={handleTestBarkAlarm}
          isOffline={isOffline}
          loadError={loadError}
          onDismissError={() => setLoadError(null)}
          notificationsBlocked={permissionStatus === "denied"}
          updatingId={updatingId}
          onStatusChange={handleStatusChange}
          onConfirmRequest={(type, order) =>
            setPendingConfirm({ type, orderId: order.id, orderNumber: order.orderNumber })
          }
          onPrint={handlePrintReceipt}
          pricing={pricing}
        />
      </div>
      )}

      {!isDesktop ? (
        <AdminSheet
          open={Boolean(pendingConfirm)}
          onOpenChange={(open) => {
            if (!open) setPendingConfirm(null)
          }}
          title={confirmTitle}
          subtitle={pendingConfirm?.type === "delete" ? "Essa ação não pode ser desfeita." : undefined}
          footer={
            <>
              <AdminSheetButton variant="ghost" onClick={() => setPendingConfirm(null)}>
                Voltar
              </AdminSheetButton>
              <AdminSheetButton variant="danger" onClick={handleConfirmAction}>
                {pendingConfirm?.type === "delete" ? "Deletar pedido" : "Cancelar pedido"}
              </AdminSheetButton>
            </>
          }
        >
          <AdminSheetBlock>
            <p className="text-[13px] font-semibold">{confirmText}</p>
          </AdminSheetBlock>
        </AdminSheet>
      ) : (
      <DesktopModal
        open={Boolean(pendingConfirm)}
        onOpenChange={(open) => {
          if (!open) setPendingConfirm(null)
        }}
        width={520}
        title={confirmTitle}
        subtitle={pendingConfirm?.type === "delete" ? "Essa ação não pode ser desfeita." : undefined}
        footer={
          <>
            <DesktopModalButton variant="ghost" onClick={() => setPendingConfirm(null)}>
              Voltar
            </DesktopModalButton>
            <DesktopModalButton variant="danger" onClick={handleConfirmAction}>
              {pendingConfirm?.type === "delete" ? "Deletar pedido" : "Cancelar pedido"}
            </DesktopModalButton>
          </>
        }
      >
        <p className="text-[14px] font-medium text-[#1F1B16]">{confirmText}</p>
      </DesktopModal>
      )}

      {/* Regras CSS Globais para Impressão de Comanda Térmica 80mm */}
      <style>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #thermal-receipt,
          #thermal-receipt * {
            visibility: visible !important;
          }
          #thermal-receipt {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: ${paperWidth}mm !important;
            margin: 0 !important;
            padding: 8px !important;
            display: block !important;
            background: white !important;
            color: black !important;
          }
        }
      `}</style>
    </div>
  )
}
