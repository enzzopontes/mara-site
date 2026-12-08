"use client"

import { useEffect, useState } from "react"
import { storeStatusManager } from "@/lib/store-status-manager"

const DEFAULT_OPEN = "10:00"
const DEFAULT_CLOSE = "22:30"

/** Horário de funcionamento real da loja (admin), com o horário oficial como fallback. */
export function useStoreHours() {
  const [hours, setHours] = useState({ openTime: DEFAULT_OPEN, closeTime: DEFAULT_CLOSE })

  useEffect(() => {
    let active = true
    const load = async () => {
      try {
        const status = await storeStatusManager.getStatus()
        if (active && status) {
          setHours({ openTime: status.openTime || DEFAULT_OPEN, closeTime: status.closeTime || DEFAULT_CLOSE })
        }
      } catch {
        // mantém o horário oficial
      }
    }
    load()
    window.addEventListener("store-status-changed", load)
    return () => {
      active = false
      window.removeEventListener("store-status-changed", load)
    }
  }, [])

  return hours
}
