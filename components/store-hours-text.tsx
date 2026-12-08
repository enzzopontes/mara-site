"use client"

import { useStoreHours } from "@/hooks/use-store-hours"

/** Texto "10:00 às 22:30" com o horário real da loja (usável dentro de páginas server). */
export function StoreHoursText() {
  const { openTime, closeTime } = useStoreHours()
  return <>{openTime} às {closeTime}</>
}
