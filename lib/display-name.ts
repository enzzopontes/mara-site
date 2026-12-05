// Primeiro nome válido entre as fontes. E-mail nunca conta como nome (o gatilho do banco grava o
// e-mail em profiles.full_name quando a conta nasce pelo código de login).
export function pickName(...candidates: unknown[]): string {
  for (const candidate of candidates) {
    if (typeof candidate !== "string") continue
    const name = candidate.trim()
    if (name.length >= 2 && !name.includes("@")) return name
  }
  return ""
}
