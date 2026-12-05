import { NextRequest, NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { buildExpoPushMessages, sendExpoPush } from '@/lib/push-notifications';
import { alertPaidOrder } from '@/lib/admin-order-alert';
import { adminAlertDeps } from '@/lib/admin-order-alert-deps';
import { validateWebhookSignature } from '@/lib/security-transport';
import { sendPurchaseToMeta } from '@/lib/meta-capi';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRole = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRole) {
    console.error('[webhook] Supabase URL ou SERVICE_ROLE_KEY não configurados');
    return null;
  }
  return createClient(url, serviceRole);
}

export async function POST(req: NextRequest) {
  try {
    const secret = process.env.MERCADO_PAGO_WEBHOOK_SECRET;
    if (!secret) {
      console.error('[webhook] MERCADO_PAGO_WEBHOOK_SECRET não configurado');
      return NextResponse.json({ error: 'internal_error' }, { status: 500 });
    }

    // 1. Assinatura x-signature OBRIGATÓRIA antes de qualquer checagem de dados
    const signatureHeader = req.headers.get('x-signature');
    const requestId = req.headers.get('x-request-id') || '';

    if (!signatureHeader) {
      console.error('[webhook] Assinatura ausente ou incompleta');
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    // 2. Extração de dataId e type
    const url = req.nextUrl;
    let dataId = url.searchParams.get('data.id') || url.searchParams.get('id') || '';
    let type = url.searchParams.get('type') || url.searchParams.get('topic') || '';

    let body: any = null;
    if (!dataId || !type) {
      try {
        body = await req.json();
        dataId = dataId || body?.data?.id || body?.id || '';
        type = type || body?.type || (body?.action?.startsWith('payment') ? 'payment' : '');
      } catch {
        // Body não é JSON ou está vazio
      }
    }

    if (!dataId) {
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    // 3. Validação consolidada de assinatura HMAC + janela de tolerância anti-replay
    const signatureCheck = validateWebhookSignature({
      secret,
      signatureHeader,
      requestId,
      dataId: String(dataId),
      toleranceSeconds: 600,
    });

    if (!signatureCheck.isValid) {
      console.error('[webhook] Falha na validação de assinatura:', signatureCheck.error);
      return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    // Simulação ou teste disparado pelo painel do Mercado Pago (id 123456)
    if (dataId === '123456') {
      return NextResponse.json({ received: true, ignored: 'test_simulation_event' }, { status: 200 });
    }

    // Processar apenas type === 'payment'
    if (type !== 'payment') {
      return NextResponse.json({ received: true, ignored: 'not_payment_event' }, { status: 200 });
    }

    const token = process.env.MERCADO_PAGO_ACCESS_TOKEN;
    if (!token) {
      console.error('[webhook] MERCADO_PAGO_ACCESS_TOKEN ausente');
      return NextResponse.json({ error: 'internal_error' }, { status: 500 });
    }

    // Buscar o pagamento no Mercado Pago (GET /v1/payments/{id})
    let mpRes: Response;
    try {
      mpRes = await fetch(`https://api.mercadopago.com/v1/payments/${dataId}`, {
        headers: { Authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(10000),
      });
    } catch (fetchErr: any) {
      console.error('[webhook] Falha de rede ao consultar pagamento no MP:', fetchErr?.message);
      return NextResponse.json({ error: 'internal_error' }, { status: 500 });
    }

    if (!mpRes.ok) {
      console.error(`[webhook] Erro ao buscar pagamento ${dataId} no MP: status ${mpRes.status}`);
      if (mpRes.status === 429 || mpRes.status >= 500) {
        return NextResponse.json({ error: 'internal_error' }, { status: 500 });
      }
      return NextResponse.json({ received: true, ignored: `mp_error_${mpRes.status}` }, { status: 200 });
    }

    const paymentData = await mpRes.json();
    const externalRef = paymentData?.external_reference;

    // Pedido localizado SOMENTE por id (= external_reference, validar formato UUID)
    if (!externalRef || typeof externalRef !== 'string' || !UUID_REGEX.test(externalRef)) {
      console.log(`[webhook] Pagamento ${dataId} possui external_reference inválido ou não-UUID: "${externalRef}"`);
      return NextResponse.json({ received: true, ignored: 'invalid_or_missing_uuid_external_reference' }, { status: 200 });
    }

    const supabase = getSupabaseAdmin();
    if (!supabase) {
      return NextResponse.json({ error: 'Configuração do banco de dados ausente' }, { status: 500 });
    }

    const paymentAmount = Number(paymentData.transaction_amount);
    const mpStatus = String(paymentData.status || '');
    const statusDetail = paymentData.status_detail ? String(paymentData.status_detail) : null;

    // Chamar rpc('apply_payment_result', {...}) com service_role
    const { data: rpcResult, error: rpcError } = await supabase.rpc('apply_payment_result', {
      p_order_id: externalRef,
      p_payment_id: String(paymentData.id),
      p_mp_status: mpStatus,
      p_amount: paymentAmount,
      p_status_detail: statusDetail,
    });

    if (rpcError) {
      console.error('[webhook] Erro retornado pela rpc apply_payment_result:', rpcError.message);
      return NextResponse.json({ error: 'Erro ao aplicar resultado de pagamento no banco' }, { status: 500 });
    }

    const result = (rpcResult || {}) as {
      success?: boolean;
      action?: string;
      needs_review?: boolean;
      review_reason?: string;
      order_number?: number;
    };

    const action = result.action || '';

    // Respostas sem push (NEW-08: se action === 'already_processed' em pagamento aprovado, ainda checa admin_push_sent/bark)
    if (
      !result.success ||
      action === 'ignored_stale_payment_event' ||
      action === 'order_not_found'
    ) {
      return NextResponse.json({ received: true, action }, { status: 200 });
    }

    const needsReview = !!result.needs_review || action.startsWith('flagged_') || action.startsWith('held_');
    const isApproved = action === 'order_approved' || (action === 'already_processed' && mpStatus === 'approved');

    if (isApproved) {
      // Conversions API: registra a compra no Meta mesmo se o cliente fechou a aba (idempotente, nunca lança)
      await sendPurchaseToMeta(supabase, externalRef);
    }

    // Aviso de pedido novo: reserva atômica, no máximo um por pedido (webhook x pix-status x cartão)
    const alert = isApproved ? await alertPaidOrder(supabase, externalRef, adminAlertDeps) : null;

    if (needsReview) {
      try {
        const { data: tokenRows } = await supabase
          .from('admin_push_tokens')
          .select('expo_push_token');

        const uniqueTokens = [
          ...new Set((tokenRows || []).map((t: any) => t.expo_push_token).filter(Boolean)),
        ] as string[];

        if (needsReview && uniqueTokens.length > 0) {
          const orderNumLabel = result.order_number
            ? `#${result.order_number}`
            : `#${externalRef.slice(-4).toUpperCase()}`;
          const reason = result.review_reason || action || 'Pagamento requer atenção';

          const reviewContent = {
            title: `⚠️ Pedido ${orderNumLabel} requer revisão`,
            subtitle: 'Atenção necessária',
            body: `Motivo: ${reason}`,
            data: {
              orderId: externalRef,
              screen: 'admin/pedidos',
              url: '/admin/pedidos',
            },
          };

          const reviewMessages = buildExpoPushMessages(uniqueTokens, reviewContent as any);
          await sendExpoPush(reviewMessages);
        }
      } catch (pushErr: any) {
        console.error('[webhook] Falha não-bloqueante ao disparar push:', pushErr?.message);
      }
    }

    // Falha de envio: responde 500 para o Mercado Pago reenviar (apply_payment_result é idempotente)
    if (alert?.status === 'failed' && alert.reason !== 'no_recipients') {
      return NextResponse.json({ error: 'admin_alert_failed' }, { status: 500 });
    }

    return NextResponse.json({ received: true, action }, { status: 200 });
  } catch (err: any) {
    console.error('[webhook] Exceção não tratada:', err?.message);
    return NextResponse.json({ error: 'Erro interno do servidor' }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ error: 'Method Not Allowed' }, { status: 405 });
}
