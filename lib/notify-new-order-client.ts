// Pede o aviso ao admin com retry. keepalive mantém a requisição se a aba fechar.
// Repetir é seguro: o servidor reserva o envio e avisa no máximo uma vez.
export async function requestAdminOrderAlert(
  orderId: string,
  token?: string,
  { fetchImpl = fetch, delaysMs = [1500, 5000] }: { fetchImpl?: typeof fetch; delaysMs?: number[] } = {},
): Promise<boolean> {
  for (let attempt = 0; attempt <= delaysMs.length; attempt++) {
    try {
      const res = await fetchImpl("/api/notify-new-order", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
        body: JSON.stringify({ orderId }),
        keepalive: true,
      })
      if (res.ok) return true
      if (res.status < 500 && res.status !== 429) {
        console.warn("[notify] aviso recusado:", res.status)
        return false
      }
    } catch (err) {
      console.warn("[notify] falha de rede:", err)
    }
    if (attempt < delaysMs.length) await new Promise((r) => setTimeout(r, delaysMs[attempt]))
  }
  return false
}
