import { test } from "node:test"
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").split(String.fromCharCode(13)).join("")
const cards = read("app/api/mercadopago/cards/route.ts")
const notify = read("app/api/notify-new-order/route.ts")
const handler = (src, name) => src.split(`export async function ${name}(`)[1].split("export async function")[0]

test("cards: rate limit por usuário em POST e DELETE, falhando fechado; PATCH livre", () => {
  assert.match(cards, /checkRateLimitDistributed\(`cards:\$\{userId\}`, 5, 60 \* 60 \* 1000, \{ failClosed: true \}\)/)
  assert.match(cards, /status: 429/)
  for (const name of ["POST", "DELETE"]) {
    assert.match(handler(cards, name), /enforceCardRateLimit\(user\.id\)/, name)
  }
  assert.doesNotMatch(handler(cards, "PATCH"), /enforceCardRateLimit/)
})

test("notify-new-order: reserva atômica antes do envio e resposta mínima para cliente", () => {
  const claim = notify.indexOf("rpc('claim_admin_push'")
  assert.ok(claim > 0 && claim < notify.indexOf("deliverAdminAlert(supabase, order"))
  const minimal = notify.indexOf("if (!isAdmin) {\n      return NextResponse.json({ success: true }")
  assert.ok(minimal > 0 && minimal < notify.indexOf("push: alert.pushResult"))
})
