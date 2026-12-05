// Aviso de pedido novo ao admin, no máximo uma vez por pedido.
// Sem imports de runtime: as dependências de envio são injetadas (testável com node --test).

export type AlertDeps = {
  buildContent: (order: any, items: any[]) => any
  buildMessages: (tokens: string[], content: any) => Record<string, unknown>[]
  sendPush: (messages: Record<string, unknown>[]) => Promise<any>
  sendBark: (order: any) => Promise<{ success: boolean; error?: string }>
}

export type AlertResult = {
  status: 'sent' | 'skipped' | 'failed'
  reason?: string
  adminCount?: number
  pushResult?: any
}

const ORDER_COLUMNS = `
  id, status, metadata, updated_at, order_number, customer_name, customer_phone,
  delivery_type, customer_address, customer_complement, customer_neighborhood,
  payment_method, total_amount, notes,
  order_items (id, product_name, quantity, product_price, adicionais)
`

const STALE_CLAIM_MS = 2 * 60 * 1000

/** Reserva sem confirmação de envio há mais de 2 min está presa (função morreu) e conta como não enviada. */
export function isAlertTaken(metadata: any): boolean {
  if (String(metadata?.admin_push_sent) !== 'true') return false
  if (metadata.admin_push_sent_at || !metadata.admin_push_claimed_at) return true
  return !(Date.now() - Date.parse(metadata.admin_push_claimed_at) > STALE_CLAIM_MS)
}

async function saveAlertState(supabase: any, orderId: string, patch: Record<string, unknown>) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const { error } = await supabase.rpc('merge_order_metadata', { order_id: orderId, patch })
      if (!error) return
      console.error(`[admin-alert] merge_order_metadata falhou (${attempt}/3):`, error.message)
    } catch (err: any) {
      console.error(`[admin-alert] merge_order_metadata falhou (${attempt}/3):`, err?.message || err)
    }
    if (attempt < 3) await new Promise((r) => setTimeout(r, 300 * attempt))
  }
}

/**
 * Reserva atômica por compare-and-swap em updated_at: só uma execução grava admin_push_sent.
 * Serve para pedido pago (status 'preparing'), que a RPC claim_admin_push recusa.
 */
export async function claimAdminAlert(supabase: any, orderId: string) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const { data: order, error } = await supabase
      .from('orders')
      .select(ORDER_COLUMNS)
      .eq('id', orderId)
      .maybeSingle()
    if (error) return { claimed: false as const, reason: 'read_error' }
    if (!order) return { claimed: false as const, reason: 'not_found' }
    if (order.status !== 'pending' && order.status !== 'preparing') {
      return { claimed: false as const, reason: 'invalid_status' }
    }
    if (isAlertTaken(order.metadata)) {
      return { claimed: false as const, reason: 'already_sent' }
    }

    const { data: rows, error: updateError } = await supabase
      .from('orders')
      .update({
        metadata: {
          ...(order.metadata || {}),
          admin_push_sent: true,
          admin_push_claimed_at: new Date().toISOString(),
          admin_push_sent_at: null,
        },
      })
      .eq('id', orderId)
      .eq('updated_at', order.updated_at)
      .select('id')
    if (updateError) return { claimed: false as const, reason: 'write_error' }
    if (rows?.length) return { claimed: true as const, order }
    // Outra escrita entrou no meio: relê e tenta de novo.
  }
  return { claimed: false as const, reason: 'conflict' }
}

/** Envia push (e Bark) de um pedido já reservado. Libera a reserva se o admin não foi avisado. */
export async function deliverAdminAlert(supabase: any, order: any, deps: AlertDeps): Promise<AlertResult> {
  let adminCount = 0
  let pushResult: any = null
  let pushDelivered = false
  let barkDelivered = false
  let tokenReadFailed = false
  const alreadyBarkSent = Number(order.metadata?.bark_attempts || 0) > 0

  const sendAdminPush = async () => {
    try {
      const { data: rows, error } = await supabase.from('admin_push_tokens').select('expo_push_token')
      if (error) {
        tokenReadFailed = true
        throw new Error(error.message)
      }
      const tokens = [...new Set((rows || []).map((r: any) => r.expo_push_token).filter(Boolean))] as string[]
      adminCount = tokens.length
      if (!tokens.length) {
        console.warn('[admin-alert] Nenhum token de admin cadastrado')
        return
      }
      const content = deps.buildContent(order, order.order_items || [])
      pushResult = await deps.sendPush(deps.buildMessages(tokens, content))
      // Expo responde HTTP 200 mesmo com ticket de erro (ex.: DeviceNotRegistered, InvalidCredentials).
      const tickets = ([] as any[]).concat(pushResult?.result?.data || [])
      const failed = tickets.filter((t) => t?.status === 'error')
      if (failed.length) {
        console.error('[admin-alert] Expo recusou:', failed.map((t) => t.details?.error || t.message).join(', '))
      }
      pushDelivered = Boolean(pushResult?.ok) && (!tickets.length || failed.length < tickets.length)
    } catch (err: any) {
      console.error('[admin-alert] Falha no envio de push:', err?.message || err)
    }
  }

  const sendAdminBark = async () => {
    if (alreadyBarkSent) return
    try {
      barkDelivered = (await deps.sendBark(order)).success
    } catch (err: any) {
      console.warn('[admin-alert] Bark fail-safe:', err?.message || err)
    }
  }

  await Promise.all([sendAdminPush(), sendAdminBark()])

  const delivered = pushDelivered || barkDelivered
  const now = new Date().toISOString()
  await saveAlertState(supabase, order.id, {
    ...(delivered
      ? { admin_push_sent: true, admin_push_sent_at: now }
      : { admin_push_sent: false, admin_push_sent_at: null, admin_push_failed_at: now }),
    ...(barkDelivered ? { bark_attempts: 1, bark_last_sent_at: now } : {}),
  })

  console.log(`[admin-alert] pedido ${order.id}: push=${pushDelivered} bark=${barkDelivered} tokens=${adminCount}`)

  if (delivered) return { status: 'sent', adminCount, pushResult }
  return { status: 'failed', reason: adminCount || tokenReadFailed ? 'delivery_failed' : 'no_recipients', adminCount, pushResult }
}

/** Pedido pago (webhook, pix-status, cartão). Nunca lança. */
export async function alertPaidOrder(supabase: any, orderId: string, deps: AlertDeps): Promise<AlertResult> {
  try {
    const claim = await claimAdminAlert(supabase, orderId)
    if (!claim.claimed) {
      console.log(`[admin-alert] pedido ${orderId} ignorado: ${claim.reason}`)
      const retryable = ['read_error', 'write_error', 'conflict'].includes(claim.reason)
      return { status: retryable ? 'failed' : 'skipped', reason: claim.reason }
    }
    return await deliverAdminAlert(supabase, claim.order, deps)
  } catch (err: any) {
    console.error('[admin-alert] Erro inesperado:', err?.message || err)
    return { status: 'failed', reason: 'exception' }
  }
}
