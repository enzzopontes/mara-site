import test from "node:test"
import assert from "node:assert/strict"
import { alertPaidOrder } from "../lib/admin-order-alert.ts"
import { requestAdminOrderAlert } from "../lib/notify-new-order-client.ts"

// Supabase em memória com o mesmo compare-and-swap em updated_at.
function fakeDb(order) {
  const db = { order, tokens: [{ expo_push_token: "ExponentPushToken[x]" }] }
  db.from = (table) => {
    const filters = {}
    let patch = null
    const q = {
      select: () => q,
      update: (p) => ((patch = p), q),
      eq: (col, val) => ((filters[col] = val), q),
      maybeSingle: async () => ({ data: structuredClone(db.order), error: null }),
      then: (resolve) => {
        if (table === "admin_push_tokens") return resolve({ data: db.tokensError ? null : db.tokens, error: db.tokensError ?? null })
        if (filters.updated_at !== db.order.updated_at) return resolve({ data: [], error: null })
        Object.assign(db.order, patch, { updated_at: db.order.updated_at + 1 })
        resolve({ data: [{ id: db.order.id }], error: null })
      },
    }
    return q
  }
  db.rpc = async (_name, { patch }) => {
    db.order.metadata = { ...db.order.metadata, ...patch }
    return { error: null }
  }
  return db
}

function fakeDeps(ticket = "ok") {
  const deps = {
    pushes: 0,
    buildContent: () => ({}),
    buildMessages: (tokens) => tokens.map((to) => ({ to })),
    sendPush: async () => (deps.pushes++, { ok: true, result: { data: [{ status: ticket }] } }),
    sendBark: async () => ({ success: false }),
  }
  return deps
}

const paid = () => ({ id: "o1", status: "preparing", metadata: { paid_at: "x" }, updated_at: 1 })

test("webhook e pix-status concorrentes avisam o admin uma única vez", async () => {
  const db = fakeDb(paid())
  const deps = fakeDeps()
  const results = await Promise.all([alertPaidOrder(db, "o1", deps), alertPaidOrder(db, "o1", deps)])
  assert.equal(deps.pushes, 1)
  assert.deepEqual(results.map((r) => r.status).sort(), ["sent", "skipped"])
  assert.equal(db.order.metadata.paid_at, "x")
})

test("ticket de erro do Expo libera a reserva e permite nova tentativa", async () => {
  const db = fakeDb(paid())
  assert.equal((await alertPaidOrder(db, "o1", fakeDeps("error"))).status, "failed")
  assert.equal(db.order.metadata.admin_push_sent, false)
  assert.equal((await alertPaidOrder(db, "o1", fakeDeps())).status, "sent")
})

test("pedido aguardando pagamento não avisa", async () => {
  const deps = fakeDeps()
  await alertPaidOrder(fakeDb({ ...paid(), status: "awaiting_payment" }), "o1", deps)
  assert.equal(deps.pushes, 0)
})

test("cliente repete em 5xx com keepalive e para em 4xx", async () => {
  const calls = []
  const statuses = [502, 200]
  const fetchImpl = async (_url, init) => {
    calls.push(init)
    const status = statuses.shift() ?? 409
    return { ok: status === 200, status }
  }
  assert.equal(await requestAdminOrderAlert("o1", "t", { fetchImpl, delaysMs: [0, 0] }), true)
  assert.equal(calls.length, 2)
  assert.equal(calls[0].keepalive, true)
  assert.equal(await requestAdminOrderAlert("o1", "t", { fetchImpl, delaysMs: [0, 0] }), false)
  assert.equal(calls.length, 3)
})

test("cliente sem token não manda Authorization (a rota autentica pelo cookie)", async () => {
  let headers
  const fetchImpl = async (_url, init) => {
    headers = init.headers
    return { ok: true, status: 200 }
  }
  await requestAdminOrderAlert("o1", undefined, { fetchImpl })
  assert.equal("Authorization" in headers, false)
})

test("erro ao ler tokens é delivery_failed, não no_recipients", async () => {
  const db = fakeDb(paid())
  db.tokensError = { message: "boom" }
  const result = await alertPaidOrder(db, "o1", fakeDeps())
  assert.equal(result.reason, "delivery_failed")
  assert.equal(db.order.metadata.admin_push_sent, false)
})

test("erro no merge é repetido até liberar a reserva", async () => {
  const db = fakeDb(paid())
  const merge = db.rpc
  let calls = 0
  db.rpc = async (...args) => (++calls === 1 ? { error: { message: "boom" } } : merge(...args))
  await alertPaidOrder(db, "o1", fakeDeps("error"))
  assert.equal(calls, 2)
  assert.equal(db.order.metadata.admin_push_sent, false)
})

test("reserva presa há mais de 2 min é reenviada; recente ou confirmada não", async () => {
  const ago = (ms) => new Date(Date.now() - ms).toISOString()
  const run = async (extra) => {
    const deps = fakeDeps()
    const db = fakeDb({ ...paid(), metadata: { admin_push_sent: true, ...extra } })
    await alertPaidOrder(db, "o1", deps)
    return deps.pushes
  }
  assert.equal(await run({ admin_push_claimed_at: ago(3 * 60_000) }), 1)
  assert.equal(await run({ admin_push_claimed_at: ago(10_000) }), 0)
  assert.equal(await run({ admin_push_claimed_at: ago(3 * 60_000), admin_push_sent_at: ago(60_000) }), 0)
  assert.equal(await run({}), 0)
})

test("só pending e preparing avisam", async () => {
  for (const status of ["pending", "preparing", "ready", "out_for_delivery", "delivered", "cancelled", "awaiting_payment"]) {
    const deps = fakeDeps()
    await alertPaidOrder(fakeDb({ ...paid(), status }), "o1", deps)
    assert.equal(deps.pushes, ["pending", "preparing"].includes(status) ? 1 : 0, status)
  }
})
