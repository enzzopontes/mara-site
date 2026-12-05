import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { z } from 'zod';
import { authenticateRequestUser } from '@/lib/supabase/route-auth';
import { assertSameOriginForCookieAuth } from '@/lib/security-csrf';
import { isAdminUser } from '@/lib/supabase/admin-server';
import { claimAdminAlert, deliverAdminAlert, isAlertTaken } from '@/lib/admin-order-alert';
import { adminAlertDeps } from '@/lib/admin-order-alert-deps';
import { ADMIN_ORDERS_CHANNEL_ID, sendExpoPush } from '@/lib/push-notifications';

function getCorsOrigin(req: NextRequest): string {
  const origin = req.headers.get('origin') || '';
  const defaultOrigin =
    process.env.NEXT_PUBLIC_SITE_URL || 'https://www.batatatopiacanga.com.br';

  if (!origin) {
    return defaultOrigin;
  }

  const allowedOrigins = [
    process.env.NEXT_PUBLIC_SITE_URL,
    'https://batatatopiacanga.com.br',
    'https://www.batatatopiacanga.com.br',
    'https://batatatop.vercel.app',
  ].filter(Boolean) as string[];

  const isLocalOrigin =
    process.env.NODE_ENV !== 'production' &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin);

  return allowedOrigins.includes(origin) || isLocalOrigin ? origin : defaultOrigin;
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL ou SUPABASE_SERVICE_ROLE_KEY nao configuradas');
  }

  return createClient(url, key);
}

export async function OPTIONS(req: NextRequest) {
  return new NextResponse(null, {
    status: 200,
    headers: {
      'Access-Control-Allow-Origin': getCorsOrigin(req),
      'Access-Control-Allow-Methods': 'POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
      'Vary': 'Origin',
    },
  });
}

export async function POST(req: NextRequest) {
  const corsOrigin = getCorsOrigin(req);
  const corsHeaders = { 'Access-Control-Allow-Origin': corsOrigin, 'Vary': 'Origin' };

  try {
    if (!assertSameOriginForCookieAuth(req)) {
      return NextResponse.json(
        { success: false, error: 'Origem da requisição não permitida' },
        { status: 403, headers: corsHeaders }
      );
    }

    const supabase = getSupabaseAdmin();
    const user = await authenticateRequestUser(req, supabase);
    if (!user) {
      return NextResponse.json(
        { success: false, error: 'Usuário não autenticado' },
        { status: 401, headers: corsHeaders },
      );
    }

    let rawBody: unknown;
    try {
      rawBody = await req.json();
    } catch {
      return NextResponse.json(
        { success: false, error: 'JSON inválido' },
        { status: 400, headers: corsHeaders },
      );
    }

    const parsed = z.object({ orderId: z.string().uuid() }).safeParse(rawBody);
    if (!parsed.success) {
      return NextResponse.json(
        { success: false, error: 'orderId inválido' },
        { status: 400, headers: corsHeaders },
      );
    }

    const { orderId } = parsed.data;

    const { data: order, error: orderError } = await supabase
      .from('orders')
      .select(`
        id, user_id, customer_name, customer_phone, status, metadata, order_number,
        delivery_type, customer_address, customer_complement, customer_neighborhood,
        payment_method, total_amount, notes,
        order_items (id, product_name, quantity, product_price, adicionais)
      `)
      .eq('id', orderId)
      .single();

    if (orderError || !order) {
      return NextResponse.json(
        { success: false, error: 'Pedido nao encontrado' },
        { status: 404, headers: corsHeaders },
      );
    }

    // Dono do pedido OU admin pelos e-mails mestres ou profile.role
    let isAdmin = isAdminUser(user);
    if (!isAdmin) {
      const { data: prof } = await supabase.from('profiles').select('role').eq('id', user.id).single();
      if (prof?.role === 'admin') {
        isAdmin = true;
      }
    }
    const isOwner = order.user_id === user.id;

    if (!isAdmin && !isOwner) {
      return NextResponse.json(
        { success: false, error: 'Acesso negado: você não é dono nem admin deste pedido' },
        { status: 403, headers: corsHeaders },
      );
    }

    // Pedido DEVE estar em status 'pending' e NÃO online (pedidos online geram push no webhook)
    const isPaymentOnline =
      order.metadata?.payment_online === true ||
      !!order.metadata?.paid_at ||
      !!order.metadata?.mp_payment_id;

    if (order.status !== 'pending' || isPaymentOnline) {
      return NextResponse.json(
        {
          success: false,
          error: 'Pedido não elegível para notificação manual (deve ter status "pending" e pagamento offline)',
        },
        { status: 409, headers: corsHeaders },
      );
    }

    // Trava anti-repetição: se já foi notificado, responder 200 sem enviar de novo
    if (isAlertTaken(order.metadata)) {
      return NextResponse.json(
        {
          success: true,
          message: 'Notificação já enviada anteriormente',
          skipped: true,
        },
        { status: 200, headers: corsHeaders },
      );
    }

    // Buscar tokens do cliente cadastrados em user_push_tokens
    const { data: userTokenRows } = await supabase
      .from('user_push_tokens')
      .select('expo_push_token')
      .eq('user_id', order.user_id);

    const uniqueUserTokens = [
      ...new Set(
        (userTokenRows || [])
          .map((t) => t.expo_push_token)
          .filter(Boolean)
      ),
    ] as string[];

    // Reserva atômica ANTES do envio para travar concorrência (mesma RPC da Edge Function
    // notify-admin-order; somente service_role). Também limita claims por usuário.
    const { data: claim, error: claimError } = await supabase.rpc('claim_admin_push', {
      p_order_id: order.id,
      p_user_id: user.id,
      p_is_admin: isAdmin,
    });

    // Reserva local quando a RPC falha (ausente, grant, erro) ou diz already_sent: a RPC não
    // distingue reserva presa (sem admin_push_sent_at há mais de 2 min) de aviso enviado.
    if (claimError || claim?.reason === 'already_sent') {
      if (claimError) {
        console.error('[notify-new-order] claim_admin_push falhou:', claimError.code, claimError.message);
      }
      const fallback = await claimAdminAlert(supabase, order.id);
      if (!fallback.claimed) {
        if (fallback.reason === 'already_sent') {
          return NextResponse.json(
            { success: true, message: 'Notificação já enviada anteriormente', skipped: true },
            { status: 200, headers: corsHeaders },
          );
        }
        return NextResponse.json(
          { success: false, error: 'Erro interno ao processar notificação' },
          { status: 500, headers: corsHeaders },
        );
      }
    } else if (!claim?.claimed) {
      if (claim?.reason === 'rate_limited') {
        return NextResponse.json(
          { success: false, skipped: true, error: 'Muitas notificações em pouco tempo' },
          { status: 429, headers: corsHeaders },
        );
      }
      return NextResponse.json(
        { success: false, skipped: true, error: 'Pedido não elegível para notificação' },
        { status: 409, headers: corsHeaders },
      );
    }

    const alert = await deliverAdminAlert(supabase, order, adminAlertDeps);

    // Falha de entrega: reserva já liberada; 502 faz o cliente tentar de novo
    if (alert.status === 'failed' && alert.reason !== 'no_recipients') {
      return NextResponse.json(
        { success: false, error: 'Falha no envio de notificações push' },
        { status: 502, headers: corsHeaders },
      );
    }

    // Aviso ao cliente só depois do admin, para o retry não duplicar
    const etaMin = Number(order.metadata?.eta_minutes) || 30;
    const etaMax = order.metadata?.eta_minutes ? etaMin + 15 : 45;
    const customerMessages = uniqueUserTokens.map((to) => ({
      to,
      title: 'Pedido confirmado',
      body: `Estamos preparando seu pedido. Previsão de entrega: ${etaMin} a ${etaMax} min`,
      sound: 'default',
      priority: 'high',
      data: {
        orderId: order.id,
        screen: 'pedidos',
        url: `/pedidos/${order.id}`,
      },
      android: {
        color: '#FFB800',
        priority: 'high',
      },
    }));

    let customerPushResult: any = null;
    try {
      customerPushResult = await sendExpoPush(customerMessages);
    } catch (err: any) {
      console.warn('[notify-new-order] push do cliente falhou:', err?.message || err);
    }

    // Cliente comum não recebe tickets/erros do Expo nem contagem de aparelhos
    if (!isAdmin) {
      return NextResponse.json({ success: true }, { headers: corsHeaders });
    }

    return NextResponse.json(
      {
        success: true,
        sent_admin: alert.adminCount,
        sent_customer: customerMessages.length,
        channelId: ADMIN_ORDERS_CHANNEL_ID,
        push: alert.pushResult,
        push_customer: customerPushResult,
      },
      { headers: corsHeaders },
    );
  } catch (err: unknown) {
    console.error('[notify-new-order] Erro interno:', err);
    return NextResponse.json(
      { success: false, error: 'Erro interno ao processar notificação' },
      { status: 500, headers: corsHeaders },
    );
  }
}
