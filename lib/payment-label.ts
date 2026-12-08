/** Nome legível da forma de pagamento gravada no pedido (ex.: "cartao_credito_entrega"). */
export function formatPaymentMethodLabel(method?: string | null): string {
  if (!method) return "Não informado"
  const p = method.toLowerCase()
  if (p === "pix") return "Pix"
  if (p === "dinheiro" || p === "cash") return "Dinheiro"
  const onDelivery = p.includes("entrega")
  let label: string | null = null
  if (p.includes("deb")) label = "Cartão de Débito"
  else if (p.includes("cred")) label = "Cartão de Crédito"
  else if (p.includes("cartao") || p.includes("card")) label = "Cartão"
  if (!label) return method
  return onDelivery ? `${label} (na entrega)` : label
}
