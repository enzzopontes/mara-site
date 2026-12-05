"use client"

import React, { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { PerfilSkeleton } from "@/components/skeletons/perfil-skeleton"
import { Skeleton } from "@/components/ui/skeleton"
import { AddressCardSkeleton } from "@/components/skeletons/address-skeleton"
import Link from "next/link"
import { HeaderWrapper } from "@/components/header-wrapper"
import { MeltDrips } from "@/components/melt-drips"
import { ScrollReveal } from "@/components/ui/scroll-reveal"
import { Footer } from "@/components/footer"
import { OrderSummary } from "@/components/order-summary"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth-context"
import { secureRandomBetween } from "@/lib/secure-random"
import { useUnreadNotifications } from "@/hooks/use-unread-notifications"
import { addressesManager, type Address } from "@/lib/addresses-manager"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { appToast } from "@/lib/app-toast"
import {
  User,
  Mail,
  Phone,
  MapPin,
  Plus,
  Trash2,
  ShieldAlert,
  LogOut,
  ChevronRight,
  ChevronDown,
  Settings,
  HelpCircle,
  Lock,
  Gift,
  Ticket,
  Sparkles,
  Copy,
  Check,
  Bell,
  FileText,
  MessageCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  X,
  WifiOff,
  Award,
  CreditCard,
  Download,
} from "lucide-react"

import { pickName } from "@/lib/display-name"

function getInitials(nameOrEmail?: string | null): string {
  if (!nameOrEmail) return "BT"
  const cleaned = nameOrEmail.trim()
  if (!cleaned) return "BT"
  const parts = cleaned.split(/\s+/)
  if (parts.length >= 2) {
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  }
  return cleaned.slice(0, 2).toUpperCase()
}

function formatCPF(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11)
  if (d.length <= 3) return d
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`
}

function isValidCPF(raw: string): boolean {
  const cpf = raw.replace(/\D/g, "")
  if (cpf.length !== 11) return false
  if (/^(\d)\1{10}$/.test(cpf)) return false

  let sum = 0
  for (let i = 0; i < 9; i++) sum += parseInt(cpf[i], 10) * (10 - i)
  let check1 = 11 - (sum % 11)
  if (check1 >= 10) check1 = 0
  if (check1 !== parseInt(cpf[9], 10)) return false

  sum = 0
  for (let i = 0; i < 10; i++) sum += parseInt(cpf[i], 10) * (11 - i)
  let check2 = 11 - (sum % 11)
  if (check2 >= 10) check2 = 0
  if (check2 !== parseInt(cpf[10], 10)) return false

  return true
}

function formatPhone(value: string): string {
  const d = value.replace(/\D/g, "").slice(0, 11)
  if (d.length === 0) return ""
  if (d.length <= 2) return `(${d}`
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

function isWithinIacangaDeliveryArea(
  city?: string | null,
  state?: string | null
): boolean {
  const normalizedCity = (city || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
  const normalizedState = (state || "").trim().toUpperCase()
  return normalizedCity === "iacanga" && normalizedState === "SP"
}

function getProfileSaveErrorMessage(err?: { code?: string; message?: string } | null): string {
  const code = String(err?.code || "").toLowerCase()
  const raw = String(err?.message || "").toLowerCase()

  if (
    code === "23505" ||
    code === "email_exists" ||
    code === "phone_exists" ||
    raw.includes("duplicate key") ||
    raw.includes("already registered") ||
    raw.includes("already exists")
  ) {
    if (raw.includes("cpf")) return "Este CPF já está vinculado a outra conta."
    if (raw.includes("phone") || raw.includes("telefone") || code === "phone_exists") {
      return "Este telefone já está vinculado a outra conta."
    }
    if (raw.includes("email") || code === "email_exists") {
      return "Este e-mail já está vinculado a outra conta."
    }
    return "Alguns dos dados informados já estão em uso por outra conta."
  }

  if (
    code === "22p02" ||
    code === "23514" ||
    code === "validation_failed" ||
    raw.includes("invalid input") ||
    raw.includes("invalid format") ||
    raw.includes("violates check constraint")
  ) {
    return "Alguns dados informados são inválidos. Verifique os campos e tente novamente."
  }

  if (
    code === "42501" ||
    code === "pgrst301" ||
    code === "session_expired" ||
    code === "refresh_token_not_found" ||
    raw.includes("jwt") ||
    raw.includes("session") ||
    raw.includes("not authenticated") ||
    raw.includes("unauthorized") ||
    raw.includes("auth session missing")
  ) {
    return "Sua sessão expirou. Faça login novamente para salvar suas alterações."
  }

  if (
    raw.includes("failed to fetch") ||
    raw.includes("network") ||
    raw.includes("timeout")
  ) {
    return "Erro de conexão. Verifique sua internet e tente novamente."
  }

  return "Não foi possível salvar suas alterações. Tente novamente."
}

interface NotificationPrefs {
  notify_orders_push: boolean
  notify_promo_push: boolean
  notify_promo_email: boolean
  notify_promo_whatsapp: boolean
  notify_promo_sms: boolean
}

const DEFAULT_NOTIF_PREFS: NotificationPrefs = {
  notify_orders_push: true,
  notify_promo_push: false,
  notify_promo_email: false,
  notify_promo_whatsapp: false,
  notify_promo_sms: false,
}

export interface AccordionSubItem {
  label: string
  badge?: string | number
  onPress?: () => void
  danger?: boolean
  disabled?: boolean
  customContent?: React.ReactNode
  isExpandedContent?: boolean
}

interface ProfileAccordionItemProps {
  icon: React.ReactNode
  title: string
  subtitle?: string
  /** Redesign B (< 1024px): textos do app (Batatop-app/app/profile/index.js); desktop usa title/subtitle. */
  mobileTitle?: string
  mobileSubtitle?: string
  items: AccordionSubItem[]
  expanded?: boolean
  onToggle?: () => void
}

function ProfileAccordionItem({
  icon,
  title,
  subtitle,
  mobileTitle,
  mobileSubtitle,
  items,
  expanded: controlledExpanded,
  onToggle,
}: ProfileAccordionItemProps) {
  const [internalExpanded, setInternalExpanded] = useState(false)
  const isExpanded =
    controlledExpanded !== undefined ? controlledExpanded : internalExpanded

  const handleToggle = () => {
    if (onToggle) {
      onToggle()
    } else {
      setInternalExpanded((prev) => !prev)
    }
  }

  return (
    <div className="border-b max-lg:border-(--b-border) lg:border-(--b-border) last:border-b-0">
      <button
        type="button"
        onClick={handleToggle}
        className="w-full flex items-center justify-between max-lg:min-h-16 max-lg:py-2.5 lg:py-4 lg:min-h-[88px] max-lg:px-0 px-1 text-left cursor-pointer active:scale-[0.98] transition-transform group"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1 pr-3">
          <div className="max-lg:w-10 max-lg:h-10 max-lg:rounded-full max-lg:bg-[#FFE7A1] max-lg:text-b-red lg:w-11 lg:h-11 lg:rounded-[14px] lg:bg-b-yellow flex items-center justify-center lg:text-b-ink shrink-0">
            {icon}
          </div>
          <div className="min-w-0 flex-1">
            <p
              className={`max-lg:text-[15.5px] lg:text-[15px] max-lg:text-b-ink lg:text-b-ink truncate transition-all ${
                isExpanded ? "font-bold max-lg:font-black lg:font-black" : "font-medium max-lg:font-extrabold lg:font-extrabold"
              }`}
            >
              {mobileTitle ? (
                <>
                  <span className="lg:hidden">{mobileTitle}</span>
                  <span className="max-lg:hidden">{title}</span>
                </>
              ) : (
                title
              )}
            </p>
            {!isExpanded && subtitle && (
              <p className="max-lg:text-[13px] max-lg:font-semibold max-lg:text-b-ink-secondary lg:text-xs lg:text-b-ink-secondary truncate mt-0.5">
                {mobileSubtitle ? (
                  <>
                    <span className="lg:hidden">{mobileSubtitle}</span>
                    <span className="max-lg:hidden">{subtitle}</span>
                  </>
                ) : (
                  subtitle
                )}
              </p>
            )}
          </div>
        </div>
        <ChevronDown
          className={`h-4 w-4 max-lg:text-b-ink-secondary lg:text-b-ink-secondary shrink-0 transition-transform duration-200 ${
            isExpanded ? "rotate-180 max-lg:text-b-ink lg:text-b-ink" : ""
          }`}
        />
      </button>

      {isExpanded && (
        <div className="max-lg:pl-[52px] lg:pl-9 pr-1 pb-3 space-y-1 animate-in fade-in slide-in-from-top-1 duration-150">
          {items.map((item, idx) => (
            <div key={item.label + idx}>
              <button
                type="button"
                disabled={item.disabled}
                onClick={item.disabled ? undefined : item.onPress}
                className={`w-full flex items-center justify-between py-3 px-2 rounded-xl text-left transition-all ${
                  item.disabled
                    ? "opacity-50 cursor-not-allowed"
                    : "cursor-pointer hover:bg-[#F7F5F0] lg:hover:bg-b-cream active:scale-[0.98]"
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={`max-lg:text-[14.5px] lg:text-sm truncate ${
                      item.danger
                        ? "max-lg:text-b-red lg:text-b-red font-semibold"
                        : "max-lg:text-b-ink lg:text-b-ink font-medium"
                    }`}
                  >
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="inline-flex items-center justify-center px-2 py-0.5 text-[11px] font-bold rounded-full max-lg:bg-[#FFF0C2] lg:bg-b-cream max-lg:text-b-ink lg:text-b-red border border-[#E3A008]/40 lg:border-b-yellow/40">
                      {item.badge}
                    </span>
                  )}
                </div>
                {!item.disabled && (
                  <ChevronRight
                    className={`h-4 w-4 shrink-0 transition-transform ${
                      item.isExpandedContent ? "rotate-90" : ""
                    } ${item.danger ? "max-lg:text-b-red lg:text-b-red" : "max-lg:text-b-ink-secondary lg:text-b-ink-secondary"}`}
                  />
                )}
              </button>

              {item.isExpandedContent && item.customContent && (
                <div className="mt-1 mb-3 pl-2 pr-1 animate-in fade-in duration-150">
                  {item.customContent}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

// Atalho para /baixar, com o mesmo visual do cabeçalho dos acordeões.
function DownloadAppItem() {
  return (
    <div>
      <Link
        href="/baixar"
        className="w-full flex items-center justify-between max-lg:min-h-16 max-lg:py-2.5 lg:py-4 lg:min-h-[88px] max-lg:px-0 px-1 text-left active:scale-[0.98] transition-transform group"
      >
        <div className="flex items-center gap-3.5 min-w-0 flex-1 pr-3">
          <div className="max-lg:w-10 max-lg:h-10 max-lg:rounded-full max-lg:bg-[#FFE7A1] max-lg:text-b-red lg:w-11 lg:h-11 lg:rounded-[14px] lg:bg-b-yellow flex items-center justify-center lg:text-b-ink shrink-0">
            <Download className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="max-lg:text-[15.5px] lg:text-[15px] text-b-ink font-extrabold truncate">Baixar o app</p>
            <p className="max-lg:text-[13px] max-lg:font-semibold lg:text-xs text-b-ink-secondary truncate mt-0.5">
              Disponível para Android
            </p>
          </div>
        </div>
        <ChevronRight className="h-4 w-4 text-b-ink-secondary shrink-0" />
      </Link>
    </div>
  )
}

function ProfileSkeleton() {
  return <PerfilSkeleton />
}

export default function PerfilPage() {
  const { user, loading, signOut } = useAuth()
  const { unreadCount } = useUnreadNotifications(user?.id)
  const router = useRouter()

  // Offline state
  const [isOffline, setIsOffline] = useState(false)

  // Admin & Profile Metadata
  const [isAdmin, setIsAdmin] = useState(false)
  const [profilePhone, setProfilePhone] = useState("")
  const [profileCpf, setProfileCpf] = useState("")
  const [profileName, setProfileName] = useState("")
  const [cpfTouched, setCpfTouched] = useState(false)
  const [ordersCount, setOrdersCount] = useState<number>(0)

  // Addresses state
  const [addresses, setAddresses] = useState<Address[]>([])
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(true)
  const [addressError, setAddressError] = useState<string | null>(null)
  const [showAddressForm, setShowAddressForm] = useState(false)
  const [newAddress, setNewAddress] = useState({
    street: "",
    number: "",
    complement: "",
    neighborhood: "",
    city: "Iacanga",
    state: "SP",
    cep: "",
  })

  // Accordion & Inline Panels control
  const [openAccordion, setOpenAccordion] = useState<string | null>(null)
  const [activeSubPanel, setActiveSubPanel] = useState<string | null>(null)

  // Personal Data Inline Edit
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [profileFeedback, setProfileFeedback] = useState<{
    type: "success" | "error"
    message: string
  } | null>(null)

  // Notification Preferences (synced with profiles table)
  const [notifPrefs, setNotifPrefs] =
    useState<NotificationPrefs>(DEFAULT_NOTIF_PREFS)
  const [savingNotifKey, setSavingNotifKey] = useState<
    keyof NotificationPrefs | null
  >(null)

  // Modals: Logout & LGPD Delete
  const [logoutModalOpen, setLogoutModalOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [confirmDeleteWord, setConfirmDeleteWord] = useState("")
  const [deleteReason, setDeleteReason] = useState("")
  const [isDeletingAccount, setIsDeletingAccount] = useState(false)
  const [deleteProtocol, setDeleteProtocol] = useState<string | null>(null)
  const [deleteModalError, setDeleteModalError] = useState<string | null>(null)

  useEffect(() => {
    if (typeof window !== "undefined") {
      setIsOffline(!navigator.onLine)
      const handleOnline = () => setIsOffline(false)
      const handleOffline = () => setIsOffline(true)
      window.addEventListener("online", handleOnline)
      window.addEventListener("offline", handleOffline)

      return () => {
        window.removeEventListener("online", handleOnline)
        window.removeEventListener("offline", handleOffline)
      }
    }
  }, [])

  // Load user profile, admin status, addresses & order count
  useEffect(() => {
    if (!user) {
      setIsAdmin(false)
      setAddresses([])
      setIsLoadingAddresses(false)
      setNotifPrefs(DEFAULT_NOTIF_PREFS)
      // Saiu da sessão: não deixa dados pessoais da conta anterior na tela
      setProfileName("")
      setProfilePhone("")
      setProfileCpf("")
      setCpfTouched(false)
      setOrdersCount(0)
      setProfileFeedback(null)
      return
    }

    setProfileName(pickName(user.user_metadata?.full_name, user.user_metadata?.name))
    setProfilePhone(formatPhone(user.user_metadata?.phone || ""))
    setProfileCpf(formatCPF(user.user_metadata?.cpf || ""))

    const supabase = getSupabaseBrowserClient()
    supabase
      .from("profiles")
      .select(
        "role, full_name, phone, cpf, notify_orders_push, notify_promo_push, notify_promo_email, notify_promo_whatsapp, notify_promo_sms"
      )
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }: any) => {
        if (!data) {
          setIsAdmin(false)
          return
        }
        setIsAdmin(data.role === "admin")
        if (pickName(data.full_name)) setProfileName(pickName(data.full_name))
        if (data.phone) setProfilePhone(formatPhone(data.phone))
        if (data.cpf) setProfileCpf(formatCPF(data.cpf))
        setNotifPrefs({
          notify_orders_push: data.notify_orders_push ?? true,
          notify_promo_push: data.notify_promo_push ?? false,
          notify_promo_email: data.notify_promo_email ?? false,
          notify_promo_whatsapp: data.notify_promo_whatsapp ?? false,
          notify_promo_sms: data.notify_promo_sms ?? false,
        })
      })
      .catch(() => {})

    supabase
      .from("orders")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .neq("status", "cancelled")
      .then(({ count }: any) => {
        if (typeof count === "number") setOrdersCount(count)
      })
      .catch(() => {})

    loadAddresses()
  }, [user])

  const loadAddresses = async () => {
    if (!user) return
    setIsLoadingAddresses(true)
    setAddressError(null)
    try {
      const userAddresses = await addressesManager.getUserAddresses(user.id)
      setAddresses(userAddresses)
    } catch {
      setAddressError("Não foi possível carregar seus endereços.")
    } finally {
      setIsLoadingAddresses(false)
    }
  }

  const handleAddAddress = async () => {
    setAddressError(null)
    if (
      !newAddress.street ||
      !newAddress.number ||
      !newAddress.neighborhood ||
      !newAddress.cep
    ) {
      setAddressError("Preencha CEP, rua, número e bairro para salvar o endereço.")
      return
    }
    if (!isWithinIacangaDeliveryArea(newAddress.city, newAddress.state)) {
      const areaMsg =
        "Entregamos apenas em Iacanga/SP. Informe um endereço dentro da nossa área de entrega."
      setAddressError(areaMsg)
      appToast.error("Fora da área de entrega", areaMsg)
      return
    }
    if (!user) return
    const address = {
      user_id: user.id,
      ...newAddress,
      city: "Iacanga",
      state: "SP",
      is_default: addresses.length === 0,
    }
    const result = await addressesManager.addAddress(address)
    if (result) {
      await loadAddresses()
      setNewAddress({
        street: "",
        number: "",
        complement: "",
        neighborhood: "",
        city: "Iacanga",
        state: "SP",
        cep: "",
      })
      setShowAddressForm(false)
      appToast.success("Endereço salvo com sucesso")
    } else {
      setAddressError("Erro ao adicionar endereço. Tente novamente.")
    }
  }

  const handleDeleteAddress = async (id: string) => {
    setAddressError(null)
    const success = await addressesManager.deleteAddress(id)
    if (success) {
      await loadAddresses()
      appToast.success("Endereço removido")
    } else {
      setAddressError("Erro ao remover endereço. Tente novamente.")
    }
  }

  const handleSetDefault = async (id: string) => {
    if (!user) return
    setAddressError(null)
    const success = await addressesManager.setDefaultAddress(user.id, id)
    if (success) {
      await loadAddresses()
      appToast.success("Endereço padrão atualizado")
    } else {
      setAddressError("Erro ao definir endereço padrão.")
    }
  }

  const handleCepChange = async (value: string) => {
    const formatted = value
      .replace(/\D/g, "")
      .replace(/(\d{5})(\d)/, "$1-$2")
      .substring(0, 9)
    setNewAddress((prev) => ({ ...prev, cep: formatted }))
    if (formatted.replace(/\D/g, "").length === 8) {
      try {
        const response = await fetch(
          `https://viacep.com.br/ws/${formatted.replace(/\D/g, "")}/json/`
        )
        const data = await response.json()
        if (!data.erro) {
          const resolvedCity = data.localidade || ""
          const resolvedState = data.uf || ""
          setNewAddress((prev) => ({
            ...prev,
            cep: formatted,
            street: data.logradouro || prev.street,
            neighborhood: data.bairro || prev.neighborhood,
            city: resolvedCity,
            state: resolvedState,
          }))
          if (!isWithinIacangaDeliveryArea(resolvedCity, resolvedState)) {
            const areaMsg =
              "Entregamos apenas em Iacanga/SP. Este CEP está fora da nossa área de entrega."
            setAddressError(areaMsg)
            appToast.error("Fora da área de entrega", areaMsg)
          } else {
            setAddressError(null)
          }
        }
      } catch (error) {
        console.error("Erro ao buscar CEP:", error)
      }
    }
  }

  const handleSavePersonalData = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!user) return
    setProfileFeedback(null)

    const trimmedName = profileName.trim()
    const phoneDigits = profilePhone.replace(/\D/g, "")
    const cpfDigits = profileCpf.replace(/\D/g, "")

    if (trimmedName.length < 2) {
      const msg = "Por favor, informe seu nome completo."
      setProfileFeedback({ type: "error", message: msg })
      appToast.warning("Nome incompleto", msg)
      return
    }

    if (!pickName(trimmedName)) {
      const msg = "Informe seu nome, não o e-mail. O campo nome não pode conter @."
      setProfileFeedback({ type: "error", message: msg })
      appToast.warning("Nome inválido", msg)
      return
    }

    if (phoneDigits.length > 0 && phoneDigits.length < 10) {
      const msg = "Por favor, insira um telefone válido com DDD."
      setProfileFeedback({ type: "error", message: msg })
      appToast.warning("Telefone inválido", msg)
      return
    }

    if (cpfDigits.length > 0 && !isValidCPF(cpfDigits)) {
      setCpfTouched(true)
      const msg = "Insira um número de CPF válido ou deixe o campo em branco."
      setProfileFeedback({ type: "error", message: msg })
      appToast.error("CPF inválido", msg)
      return
    }

    setIsSavingProfile(true)
    try {
      const supabase = getSupabaseBrowserClient()
      const { error: profileError } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            ...(user.email && { email: user.email }),
            full_name: trimmedName,
            phone: phoneDigits || null,
            cpf: cpfDigits || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        )

      const { error: authError } = await supabase.auth.updateUser({
        data: {
          full_name: trimmedName,
          phone: phoneDigits || null,
          cpf: cpfDigits || null,
        },
      })

      const saveError = profileError || authError
      if (saveError) {
        console.error("Erro ao salvar dados do perfil:", saveError)
        const msg = getProfileSaveErrorMessage(saveError)
        setProfileFeedback({
          type: "error",
          message: msg,
        })
        appToast.error("Erro ao salvar dados", msg)
      } else {
        setProfileFeedback({
          type: "success",
          message: "Dados pessoais atualizados com sucesso!",
        })
        appToast.success("Dados atualizados com sucesso")
      }
    } catch {
      setProfileFeedback({
        type: "error",
        message: "Erro ao atualizar seus dados. Tente novamente.",
      })
    } finally {
      setIsSavingProfile(false)
    }
  }

  const handleClearSearchHistory = () => {
    try {
      if (typeof window !== "undefined") {
        const keysToRemove = [
          "batata_top_search_history",
          "search_history",
          "recent_searches",
          "bt_search_history",
        ]
        keysToRemove.forEach((k) => localStorage.removeItem(k))
      }
    } catch {}
    appToast.success("Histórico de busca limpo com sucesso")
  }

  const handleToggleNotification = async (key: keyof NotificationPrefs) => {
    if (!user || savingNotifKey === key) return
    const previous = notifPrefs[key]
    const nextValue = !previous
    setNotifPrefs((prev) => ({ ...prev, [key]: nextValue }))
    setSavingNotifKey(key)

    try {
      const supabase = getSupabaseBrowserClient()
      const { error } = await supabase
        .from("profiles")
        .upsert(
          {
            id: user.id,
            ...(user.email && { email: user.email }),
            [key]: nextValue,
            updated_at: new Date().toISOString(),
          },
          { onConflict: "id" }
        )

      if (error) throw error
    } catch (err) {
      console.error("Erro ao salvar preferência de notificação:", err)
      setNotifPrefs((prev) => ({ ...prev, [key]: previous }))
      appToast.error(
        "Erro ao salvar preferência",
        "Não foi possível salvar essa preferência. Tente novamente."
      )
    } finally {
      setSavingNotifKey(null)
    }
  }

  const handleConfirmSignOut = async (forgetAccount = false) => {
    setIsLoggingOut(true)
    try {
      await signOut({ forgetAccount })
      setLogoutModalOpen(false)
      router.push("/")
    } finally {
      setIsLoggingOut(false)
    }
  }

  const handleDeleteAccountSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (confirmDeleteWord.trim().toUpperCase() !== "EXCLUIR") return
    setDeleteModalError(null)
    setIsDeletingAccount(true)
    try {
      const res = await fetch("/api/user/delete-data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          identifier: user?.email || profilePhone || "usuario-autenticado",
          reason: deleteReason || "requested_via_profile_modal",
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data?.error || "Não foi possível processar a solicitação.")
      }
      setDeleteProtocol(
        data.protocol || `BT-${secureRandomBetween(100000, 999999)}`
      )
      try {
        await signOut({ forgetAccount: true })
      } catch {}
    } catch (err: any) {
      setDeleteModalError(
        err?.message || "Erro ao solicitar exclusão. Tente novamente."
      )
    } finally {
      setIsDeletingAccount(false)
    }
  }

  const toggleSubPanel = (accordionKey: string, panelKey: string) => {
    setOpenAccordion(accordionKey)
    setActiveSubPanel((prev) => (prev === panelKey ? null : panelKey))
  }

  const customAvatarUrl =
    typeof user?.user_metadata?.avatar_url === "string" &&
    user.user_metadata.avatar_url.trim().length > 0 &&
    !user.user_metadata.avatar_url.toLowerCase().includes("dicebear.com")
      ? user.user_metadata.avatar_url.trim()
      : null

  const profileCpfDigits = profileCpf.replace(/\D/g, "")
  const profileCpfError =
    cpfTouched && profileCpfDigits.length > 0 && !isValidCPF(profileCpfDigits)

  if (loading) {
    return <ProfileSkeleton />
  }

  return (
    <div className="min-h-screen flex flex-col max-lg:bg-b-cream max-lg:font-b-body max-lg:text-b-ink lg:bg-b-cream lg:text-b-ink lg:font-b-body antialiased">
      <HeaderWrapper />

      <main className="flex-1 pb-24 lg:pb-20">
        {/* Redesign B desktop (>= 1024px): mesma largura do header/rodapé, sem o card branco antigo */}
        <div className="max-w-2xl mx-auto lg:max-w-[1440px] lg:pt-12 lg:px-8 xl:px-16 max-lg:max-w-none">
          <div className="px-5 max-lg:pt-0 max-lg:pb-6 lg:px-0">
            {/* Offline Banner */}
            {isOffline && (
              <div className="mb-5 max-lg:mt-4 p-3.5 max-lg:rounded-[14px] lg:rounded-xl max-lg:bg-white lg:bg-amber-50 border max-lg:border-(--b-border) lg:border-amber-200 text-xs max-lg:font-semibold max-lg:text-b-ink-secondary lg:text-amber-900 flex items-center gap-2.5">
                <WifiOff className="h-4 w-4 max-lg:text-b-red lg:text-b-red shrink-0" />
                <span>
                  Você está offline. Alguns dados podem estar desatualizados até a reconexão.
                </span>
              </div>
            )}

            {/* =========================================================
                ESTADO DESLOGADO (!user) — Visitante estilo iFood
               ========================================================= */}
            {!user ? (
              <div className="lg:max-w-[720px] lg:mx-auto">
                {/* Top Card Visitante */}
                <ScrollReveal className="max-lg:-mx-5 max-lg:px-5 max-lg:pt-4 max-lg:pb-6 max-lg:bg-b-red lg:p-7 lg:rounded-[28px] lg:bg-b-red lg:mb-6">
                  <div className="flex items-center gap-4 mb-4 lg:mb-5">
                    <div className="h-14 w-14 rounded-full max-lg:bg-b-yellow max-lg:text-b-red lg:bg-b-yellow lg:text-b-red lg:h-[72px] lg:w-[72px] flex items-center justify-center shrink-0">
                      <User className="h-7 w-7" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h1 className="max-lg:font-b-display max-lg:text-[26px] max-lg:leading-8 max-lg:font-black max-lg:text-white lg:font-b-display lg:text-[32px] lg:leading-10 lg:font-black lg:text-white truncate">
                        Olá, visitante
                      </h1>
                      <p className="text-sm max-lg:text-white/86 max-lg:font-bold lg:text-white/86 lg:font-bold mt-0.5">
                        Falta pouco para matar sua fome!
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => router.push("/login")}
                    className="w-full max-lg:min-h-[52px] py-3 px-5 max-lg:rounded-b-pill lg:rounded-full lg:min-h-[52px] max-lg:bg-b-yellow max-lg:text-b-ink max-lg:text-base max-lg:font-extrabold lg:bg-b-yellow lg:hover:brightness-95 lg:text-b-ink lg:font-extrabold lg:text-base shadow-xs active:scale-[0.98] transition-all cursor-pointer"
                  >
                    Entrar ou cadastrar
                  </button>
                </ScrollReveal>
                {/* Redesign B (< 1024px): queijo escorrendo sob o topo vermelho */}
                <MeltDrips band={10} variant="hero" className="lg:hidden -mx-5 mb-3" style={{ width: "calc(100% + 2.5rem)" }} />

                {/* Acordeões acessíveis no modo visitante */}
                <div className="max-lg:bg-white max-lg:rounded-[20px] max-lg:shadow-b-card max-lg:px-4 max-lg:py-1 divide-y max-lg:divide-b-border lg:divide-(--b-border) lg:bg-white lg:rounded-[24px] lg:shadow-b-card lg:px-5 lg:py-1">
                  <ScrollReveal>
                  <ProfileAccordionItem
                    icon={<Settings className="h-5 w-5" />}
                    title="Configurações"
                    subtitle="Notificações e limpar histórico de busca"
                    expanded={openAccordion === "guest-config"}
                    onToggle={() =>
                      setOpenAccordion(
                        openAccordion === "guest-config" ? null : "guest-config"
                      )
                    }
                    items={[
                      {
                        label: "Notificações",
                        isExpandedContent: activeSubPanel === "guest-notif",
                        onPress: () => toggleSubPanel("guest-config", "guest-notif"),
                        customContent: (
                          <div className="p-3.5 rounded-xl max-lg:bg-b-cream lg:bg-b-cream border max-lg:border-(--b-border) lg:border-(--b-border) space-y-2.5 text-xs">
                            <p className="max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                              Entre na sua conta para gerenciar suas preferências de notificações de pedidos e promoções.
                            </p>
                            <button
                              type="button"
                              onClick={() => router.push("/login")}
                              className="px-3.5 py-2 max-lg:rounded-b-pill lg:rounded-lg max-lg:bg-b-red lg:bg-b-yellow lg:hover:bg-b-yellow/85 max-lg:text-white lg:text-b-ink font-semibold text-xs active:scale-[0.98] transition-all cursor-pointer"
                            >
                              Entrar na conta
                            </button>
                          </div>
                        ),
                      },
                      {
                        label: "Limpar histórico de busca",
                        onPress: handleClearSearchHistory,
                      },
                    ]}
                  />
                  </ScrollReveal>

                  <ScrollReveal>
                  <ProfileAccordionItem
                    icon={<HelpCircle className="h-5 w-5" />}
                    title="Ajuda e Termos"
                    subtitle="Dúvidas frequentes, termos de uso e políticas"
                    mobileSubtitle="Central de ajuda, termos de uso e políticas"
                    expanded={openAccordion === "guest-help"}
                    onToggle={() =>
                      setOpenAccordion(
                        openAccordion === "guest-help" ? null : "guest-help"
                      )
                    }
                    items={[
                      {
                        label: "Dúvidas Frequentes",
                        onPress: () => router.push("/ajuda"),
                      },
                      {
                        label: "Termos de Uso",
                        onPress: () => router.push("/termos"),
                      },
                      {
                        label: "Política de Privacidade",
                        onPress: () => router.push("/privacidade"),
                      },
                      {
                        label: "Política de Reembolso (CDC)",
                        onPress: () => router.push("/reembolso"),
                      },
                      {
                        label: "Fale Conosco via WhatsApp",
                        onPress: () =>
                          window.open("https://wa.me/5514997361015", "_blank"),
                      },
                    ]}
                  />
                  </ScrollReveal>

                  <ScrollReveal>
                    <DownloadAppItem />
                  </ScrollReveal>
                </div>

                {/* Rodapé institucional do Perfil */}
                <div className="text-center pt-8 pb-2 space-y-1">
                  <p className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    Batata Top Delivery • Iacanga - SP
                  </p>
                  <p className="text-[11px] max-lg:text-b-ink-muted lg:text-b-ink-secondary/80">
                    66.599.795 QUEILA LAIS MARQUES DA SILVA • CNPJ: 66.599.795/0001-04
                  </p>
                </div>
              </div>
            ) : (
              /* =========================================================
                  ESTADO LOGADO (user) — Perfil Completo estilo App Mobile
                 ========================================================= */
              <div className="lg:grid lg:grid-cols-[307px_minmax(0,1fr)] lg:grid-rows-[auto_auto_auto_auto_auto_auto_1fr] lg:gap-x-7">
                {/* 1. Cabeçalho de Perfil */}
                <ScrollReveal className="flex max-lg:items-center items-start lg:items-center gap-4 max-lg:-mx-5 max-lg:px-5 max-lg:pt-4 max-lg:pb-6 max-lg:bg-b-red lg:col-start-1 lg:row-start-1 lg:row-span-2 lg:self-start lg:flex-col lg:text-center lg:p-7 lg:rounded-[28px] lg:bg-b-red lg:mb-4">
                  <div className="max-lg:h-[72px] max-lg:w-[72px] lg:h-[88px] lg:w-[88px] rounded-full max-lg:bg-b-yellow lg:bg-b-yellow flex items-center justify-center max-lg:text-b-red lg:text-b-red max-lg:font-b-display max-lg:text-[28px] max-lg:font-black lg:font-b-display lg:font-black lg:text-[40px] overflow-hidden shrink-0 shadow-xs">
                    {customAvatarUrl ? (
                      <img
                        src={customAvatarUrl}
                        alt={profileName || "Foto do perfil"}
                        className="h-full w-full object-cover"
                        onError={(e) => {
                          e.currentTarget.style.display = "none"
                        }}
                      />
                    ) : (
                      <span>{getInitials(profileName)}</span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1 lg:w-full lg:space-y-2">
                    <div className="flex items-center flex-wrap gap-2 lg:flex-col lg:justify-center">
                      <h1 className="max-lg:font-b-display max-lg:text-[26px] max-lg:leading-8 max-lg:font-black max-lg:text-white lg:font-b-display lg:text-[26px] lg:leading-8 lg:font-black lg:text-white lg:max-w-full truncate">
                        {profileName || "Cliente Batata Top"}
                      </h1>
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] max-lg:font-bold lg:font-semibold max-lg:bg-white/16 max-lg:text-white lg:bg-white/16 lg:text-white lg:font-bold">
                        <Sparkles className="h-3 w-3 max-lg:text-b-yellow lg:text-b-yellow" />
                        {ordersCount > 0
                          ? `Fidelidade Ativa • ${ordersCount} ${
                              ordersCount === 1 ? "pedido" : "pedidos"
                            }`
                          : profileName
                            ? "Cliente Batata Top"
                            : "Complete seu nome em Dados pessoais"}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 text-xs max-lg:font-semibold max-lg:text-white/86 lg:flex-col lg:items-center lg:gap-1 lg:text-[13px] lg:font-semibold lg:text-white/86">
                      <span className="inline-flex items-center gap-1 truncate">
                        <Mail className="h-3.5 w-3.5 shrink-0 max-lg:text-white/70 lg:text-white/70" />
                        {user.email}
                      </span>
                      <span className="hidden sm:inline max-lg:text-white/40 lg:hidden">•</span>
                      <span className="inline-flex items-center gap-1 truncate">
                        <Phone className="h-3.5 w-3.5 shrink-0 max-lg:text-white/70 lg:text-white/70" />
                        {profilePhone || "Telefone não informado"}
                      </span>
                    </div>
                  </div>
                </ScrollReveal>
                {/* Redesign B (< 1024px): queijo escorrendo sob o topo vermelho */}
                <MeltDrips band={10} variant="hero" className="lg:hidden -mx-5 mb-3" style={{ width: "calc(100% + 2.5rem)" }} />

                {/* Redesign B desktop (>= 1024px): título da página na coluna principal */}
                <p
                  aria-hidden="true"
                  className="max-lg:hidden lg:col-start-2 lg:row-start-1 font-b-display text-5xl leading-[56px] font-black tracking-[-0.5px] text-b-ink mb-5"
                >
                  Perfil
                </p>

                {/* 2. Card de Pagamento (Fiel ao App Mobile) */}
                <ScrollReveal className="max-lg:mb-4 lg:mb-6 lg:col-start-2 lg:row-start-2">
                  <button
                    type="button"
                    onClick={() => router.push("/perfil/pagamentos")}
                    className="w-full text-left group cursor-pointer active:scale-[0.98] transition-transform max-lg:bg-[#FFE7A1] max-lg:rounded-[20px] max-lg:shadow-b-card max-lg:overflow-hidden lg:grid lg:grid-cols-[72px_minmax(0,1fr)_auto] lg:items-center lg:gap-x-5 lg:rounded-[28px] lg:bg-b-yellow lg:px-7 lg:py-6 lg:shadow-b-card lg:active:scale-[0.99]"
                  >
                    <div className="relative z-10 px-4 pt-0 max-lg:pb-1 lg:contents">
                      {/* Redesign B desktop (>= 1024px): logo redonda num círculo branco */}
                      <span className="max-lg:hidden lg:col-start-1 lg:row-start-1 lg:row-span-2 flex h-[72px] w-[72px] items-center justify-center rounded-full bg-white shadow-b-card">
                        <img src="/brand/logo.png" alt="" aria-hidden="true" className="h-14 w-14 rounded-full object-contain" />
                      </span>
                      <img
                        src="/assets/batatatopestendida.png"
                        alt="Batata Top"
                        className="w-[100px] h-[50px] -mt-2.5 object-contain object-left hidden"
                      />
                      {/* Redesign B (< 1024px): logo redonda (a mesma do app) no lugar da estendida */}
                      <span className="lg:hidden flex items-center gap-2 pt-3 pb-2">
                        <img
                          src="/brand/logo.png"
                          alt=""
                          aria-hidden="true"
                          className="w-8 h-8 object-contain shrink-0"
                        />
                        <span className="font-b-body text-[13px] leading-4 font-extrabold text-b-ink">
                          Batata Top · Iacanga
                        </span>
                      </span>
                      <div className="flex items-center lg:contents">
                        <div className="max-lg:w-10 max-lg:h-10 max-lg:rounded-full lg:hidden bg-white flex items-center justify-center mr-3 shrink-0">
                          <CreditCard className="w-[18px] h-[18px] max-lg:text-b-red" />
                        </div>
                        <span className="flex-1 max-lg:font-b-display max-lg:text-[19px] max-lg:leading-6 max-lg:font-black max-lg:text-b-ink lg:col-start-2 lg:row-start-1 lg:self-end lg:font-b-display lg:text-[30px] lg:leading-9 lg:font-black lg:text-b-ink">
                          Pagamentos
                        </span>
                        <ChevronRight className="w-4 h-4 max-lg:text-b-ink-secondary lg:col-start-3 lg:row-start-1 lg:row-span-2 lg:w-5 lg:h-5 lg:text-b-ink group-hover:translate-x-0.5 transition-transform shrink-0" />
                      </div>
                    </div>
                    <div className="relative z-0 max-lg:pb-4 px-4 max-lg:pl-[68px] max-lg:text-[13px] max-lg:leading-[18px] max-lg:font-semibold max-lg:text-b-ink-secondary lg:col-start-2 lg:row-start-2 lg:self-start lg:px-0 lg:mt-1 lg:text-sm lg:font-semibold lg:text-b-ink">
                      Gerencie suas formas de pagamento
                    </div>
                  </button>
                </ScrollReveal>

                {/* Atalho Notificações (Fiel ao App Mobile) */}
                <ScrollReveal className={isAdmin ? "mb-4 lg:mb-3 max-lg:bg-white max-lg:rounded-[20px] max-lg:shadow-b-card max-lg:px-4 max-lg:py-1 lg:col-start-1 lg:row-start-3 lg:mb-3 lg:bg-white lg:rounded-[20px] lg:shadow-b-card lg:px-4" : "max-lg:mb-4 max-lg:bg-white max-lg:rounded-[20px] max-lg:shadow-b-card max-lg:px-4 max-lg:py-1 lg:col-start-1 lg:row-start-3 lg:mb-3 lg:bg-white lg:rounded-[20px] lg:shadow-b-card lg:px-4"}>
                  <Link
                    href="/notificacoes"
                    className="w-full flex items-center justify-between max-lg:min-h-16 max-lg:py-2.5 lg:py-4 max-lg:px-0 px-1 text-left active:scale-[0.98] transition-transform group"
                  >
                    <div className="flex items-center gap-3.5 min-w-0 flex-1 pr-3">
                      <div className="max-lg:w-10 max-lg:h-10 max-lg:rounded-full max-lg:bg-[#FFE7A1] max-lg:text-b-red lg:w-10 lg:h-10 lg:rounded-[12px] lg:bg-b-cream flex items-center justify-center lg:text-b-red shrink-0">
                        <Bell className="h-5 w-5" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="max-lg:text-[15.5px] max-lg:font-extrabold max-lg:text-b-ink lg:text-[15px] lg:font-medium lg:text-b-ink truncate">
                          Notificações
                        </p>
                        <p className="max-lg:text-[13px] max-lg:font-semibold max-lg:text-b-ink-secondary lg:text-xs lg:text-b-ink-secondary truncate mt-0.5">
                          Avisos, promoções e atualizações
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {unreadCount > 0 && (
                        <span className="max-lg:min-w-6 max-lg:h-6 min-w-[20px] h-5 px-1.5 rounded-full max-lg:bg-b-red lg:bg-b-red text-white text-[11px] font-bold inline-flex items-center justify-center leading-none">
                          {unreadCount > 9 ? "9+" : unreadCount}
                        </span>
                      )}
                      <ChevronRight className="h-4 w-4 max-lg:text-b-ink-secondary lg:text-b-ink-secondary group-hover:translate-x-0.5 transition-transform shrink-0" />
                    </div>
                  </Link>
                </ScrollReveal>

                {/* Atalho Painel Admin (Apenas Administradores) */}
                {isAdmin && (
                  <ScrollReveal className="mb-4 lg:mb-3 lg:col-start-1 lg:row-start-4">
                    <button
                      type="button"
                      onClick={() => router.push("/admin")}
                      className="w-full flex items-center justify-between p-3.5 max-lg:px-4 max-lg:min-h-16 max-lg:rounded-[20px] max-lg:bg-white max-lg:shadow-b-card lg:rounded-xl lg:bg-b-cream lg:border lg:border-b-yellow/40 lg:hover:bg-b-cream/80 active:scale-[0.98] transition-all cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-3">
                        <div className="max-lg:h-10 max-lg:w-10 max-lg:rounded-full max-lg:bg-[#FFE7A1] max-lg:text-b-red lg:h-8 lg:w-8 lg:rounded-lg lg:bg-b-yellow/20 flex items-center justify-center lg:text-b-red">
                          <ShieldAlert className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-sm font-bold max-lg:text-b-ink lg:text-b-ink">
                            Painel Administrativo
                          </p>
                          <p className="text-xs max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                            Gerenciar pedidos, cardápio e cupons da loja
                          </p>
                        </div>
                      </div>
                      <ChevronRight className="h-4 w-4 max-lg:text-b-ink lg:text-b-red" />
                    </button>
                  </ScrollReveal>
                )}

                {/* 3. Lista de Acordeões Expansíveis (Idêntico ao App Mobile) */}
                {/* Redesign B desktop (>= 1024px): cada acordeão vira um card branco numa grade de 2 colunas */}
                <div className="max-lg:bg-white max-lg:rounded-[20px] max-lg:shadow-b-card max-lg:px-4 max-lg:py-1 divide-y max-lg:divide-b-border lg:col-start-2 lg:row-start-3 lg:row-span-5 lg:self-start lg:grid lg:grid-cols-2 lg:items-start lg:gap-4 lg:divide-y-0 lg:[&>*]:rounded-[22px] lg:[&>*]:bg-white lg:[&>*]:px-5 lg:[&>*]:shadow-b-card">
                  {/* ACORDEÃO 1: Recompensas */}
                  <ScrollReveal>
                  <ProfileAccordionItem
                    icon={<Gift className="h-5 w-5" />}
                    title="Recompensas"
                    subtitle="Cupons de desconto e fidelidade"
                    mobileTitle="Recompensas e Benefícios"
                    mobileSubtitle="Cupons de desconto"
                    expanded={openAccordion === "recompensas"}
                    onToggle={() =>
                      setOpenAccordion(
                        openAccordion === "recompensas" ? null : "recompensas"
                      )
                    }
                    items={[
                      {
                        label: "Cupons",
                        onPress: () => router.push("/cupons"),
                      },
                      {
                        label: "Histórico de Fidelidade e Pedidos",
                        onPress: () => router.push("/pedidos"),
                      },
                    ]}
                  />
                  </ScrollReveal>

                  {/* ACORDEÃO 2: Minha Conta */}
                  <ScrollReveal>
                  <ProfileAccordionItem
                    icon={<User className="h-5 w-5" />}
                    title="Minha Conta"
                    subtitle="Meus endereços e dados pessoais"
                    mobileTitle="Conta"
                    mobileSubtitle="Endereços e dados da conta"
                    expanded={openAccordion === "conta"}
                    onToggle={() =>
                      setOpenAccordion(openAccordion === "conta" ? null : "conta")
                    }
                    items={[
                      {
                        label: "Meus Endereços cadastrados",
                        badge: `${addresses.length}`,
                        isExpandedContent: activeSubPanel === "enderecos",
                        onPress: () => toggleSubPanel("conta", "enderecos"),
                        customContent: (
                          <div className="p-3.5 rounded-xl max-lg:bg-b-cream lg:bg-b-cream border max-lg:border-(--b-border) lg:border-(--b-border) space-y-3">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-bold max-lg:text-b-ink lg:text-b-ink">
                                Endereços de Entrega
                              </span>
                              {!showAddressForm && (
                                <button
                                  type="button"
                                  onClick={() => setShowAddressForm(true)}
                                  className="inline-flex items-center gap-1 text-xs font-semibold max-lg:text-b-red lg:text-b-red hover:underline cursor-pointer"
                                >
                                  <Plus className="h-3.5 w-3.5" />
                                  <span>Adicionar novo</span>
                                </button>
                              )}
                            </div>

                            {addressError && (
                              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs max-lg:text-b-red lg:text-b-red flex items-center gap-2">
                                <AlertTriangle className="h-4 w-4 shrink-0" />
                                <span>{addressError}</span>
                              </div>
                            )}

                            {isLoadingAddresses ? (
                              <div className="space-y-2">
                                <AddressCardSkeleton />
                              </div>
                            ) : addresses.length === 0 && !showAddressForm ? (
                              <p className="text-xs max-lg:text-b-ink-secondary lg:text-b-ink-secondary text-center py-3">
                                Nenhum endereço cadastrado ainda.
                              </p>
                            ) : (
                              <div className="space-y-2">
                                {addresses.map((addr) => (
                                  <div
                                    key={addr.id}
                                    className={`p-3 rounded-xl border relative bg-white ${
                                      addr.is_default
                                        ? "max-lg:border-b-red lg:border-b-yellow ring-1 max-lg:ring-b-red/25 lg:ring-b-yellow/30"
                                        : "max-lg:border-(--b-border) lg:border-(--b-border)"
                                    }`}
                                  >
                                    <div className="pr-16">
                                      <p className="font-semibold max-lg:text-b-ink lg:text-b-ink text-xs sm:text-sm">
                                        {addr.street}, {addr.number}
                                      </p>
                                      <p className="text-xs max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                                        {addr.neighborhood} • {addr.city}/{addr.state}
                                      </p>
                                      {addr.is_default && (
                                        <span className="inline-block mt-1 text-[10px] font-bold max-lg:text-b-ink lg:text-b-red max-lg:bg-[#FFF0C2] lg:bg-b-cream px-2 py-0.5 rounded-full uppercase">
                                          Padrão
                                        </span>
                                      )}
                                    </div>
                                    <div className="absolute right-2 top-2 flex gap-1">
                                      {!addr.is_default && (
                                        <Button
                                          variant="ghost"
                                          size="icon"
                                          onClick={() => handleSetDefault(addr.id)}
                                          className="cursor-pointer h-7 w-7 max-lg:text-b-ink-secondary lg:text-b-ink-secondary hover:text-[#E3A008] lg:hover:text-b-red"
                                          title="Definir como padrão"
                                        >
                                          <Check className="h-4 w-4" />
                                        </Button>
                                      )}
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        onClick={() => handleDeleteAddress(addr.id)}
                                        className="cursor-pointer h-7 w-7 max-lg:text-b-ink-secondary lg:text-b-ink-secondary hover:text-[#E63535] lg:hover:text-b-red"
                                        title="Excluir endereço"
                                      >
                                        <Trash2 className="h-4 w-4" />
                                      </Button>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            )}

                            {showAddressForm && (
                              <div className="p-3.5 bg-white border max-lg:border-(--b-border) lg:border-(--b-border) rounded-xl space-y-3">
                                <div className="grid grid-cols-2 gap-2.5">
                                  <div className="col-span-2">
                                    <Label className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                                      CEP
                                    </Label>
                                    <Input
                                      placeholder="00000-000"
                                      value={newAddress.cep}
                                      onChange={(e) => handleCepChange(e.target.value)}
                                      maxLength={9}
                                      className="h-9 rounded-lg max-lg:border-(--b-border) lg:border-(--b-border) text-xs"
                                    />
                                  </div>
                                  <div className="col-span-2">
                                    <Label className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                                      Rua / Logradouro
                                    </Label>
                                    <Input
                                      placeholder="Nome da rua"
                                      value={newAddress.street}
                                      onChange={(e) =>
                                        setNewAddress({
                                          ...newAddress,
                                          street: e.target.value,
                                        })
                                      }
                                      className="h-9 rounded-lg max-lg:border-(--b-border) lg:border-(--b-border) text-xs"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                                      Número
                                    </Label>
                                    <Input
                                      placeholder="123"
                                      value={newAddress.number}
                                      onChange={(e) =>
                                        setNewAddress({
                                          ...newAddress,
                                          number: e.target.value,
                                        })
                                      }
                                      className="h-9 rounded-lg max-lg:border-(--b-border) lg:border-(--b-border) text-xs"
                                    />
                                  </div>
                                  <div>
                                    <Label className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                                      Bairro
                                    </Label>
                                    <Input
                                      placeholder="Bairro"
                                      value={newAddress.neighborhood}
                                      onChange={(e) =>
                                        setNewAddress({
                                          ...newAddress,
                                          neighborhood: e.target.value,
                                        })
                                      }
                                      className="h-9 rounded-lg max-lg:border-(--b-border) lg:border-(--b-border) text-xs"
                                    />
                                  </div>
                                  <div className="col-span-2">
                                    <Label className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                                      Cidade / UF (área de entrega: Iacanga/SP)
                                    </Label>
                                    <Input
                                      value={`${newAddress.city || "Iacanga"} / ${newAddress.state || "SP"}`}
                                      disabled
                                      className="h-9 rounded-lg max-lg:border-(--b-border) lg:border-(--b-border) max-lg:bg-b-cream lg:bg-b-cream text-xs max-lg:text-b-ink-secondary lg:text-b-ink-secondary"
                                    />
                                  </div>
                                </div>
                                <div className="flex gap-2 pt-1">
                                  <button
                                    type="button"
                                    onClick={handleAddAddress}
                                    className="flex-1 py-2 px-3 max-lg:rounded-b-pill lg:rounded-lg max-lg:bg-b-red lg:bg-b-yellow lg:hover:bg-b-yellow/85 max-lg:text-white lg:text-b-ink text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer"
                                  >
                                    Salvar Endereço
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setShowAddressForm(false)}
                                    className="py-2 px-3 rounded-lg border max-lg:border-(--b-border) lg:border-(--b-border) text-xs font-medium max-lg:text-b-ink-secondary lg:text-b-ink-secondary hover:text-[#1A1A1A] lg:hover:text-b-ink cursor-pointer"
                                  >
                                    Cancelar
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        ),
                      },
                      {
                        label: "Dados Pessoais (Nome, CPF, Telefone)",
                        isExpandedContent: activeSubPanel === "dados",
                        onPress: () => toggleSubPanel("conta", "dados"),
                        customContent: (
                          <form
                            onSubmit={handleSavePersonalData}
                            className="p-4 rounded-xl max-lg:bg-b-cream lg:bg-b-cream border max-lg:border-(--b-border) lg:border-(--b-border) space-y-3"
                          >
                            <div className="space-y-2.5">
                              <div>
                                <label className="block text-xs font-semibold max-lg:text-b-ink lg:text-b-ink mb-1">
                                  Nome completo
                                </label>
                                <input
                                  type="text"
                                  value={profileName}
                                  onChange={(e) => setProfileName(e.target.value)}
                                  className="w-full px-3 py-2 rounded-lg border max-lg:border-(--b-border) lg:border-(--b-border) bg-white text-xs sm:text-sm max-lg:text-b-ink lg:text-b-ink focus:outline-none focus:ring-2 focus:ring-[#E3A008] lg:focus:ring-b-yellow"
                                />
                              </div>
                              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                <div>
                                  <label className="block text-xs font-semibold max-lg:text-b-ink lg:text-b-ink mb-1">
                                    Telefone / WhatsApp
                                  </label>
                                  <input
                                    type="tel"
                                    inputMode="tel"
                                    maxLength={15}
                                    value={profilePhone}
                                    onChange={(e) =>
                                      setProfilePhone(formatPhone(e.target.value))
                                    }
                                    placeholder="(14) 99999-9999"
                                    className="w-full px-3 py-2 rounded-lg border max-lg:border-(--b-border) lg:border-(--b-border) bg-white text-xs sm:text-sm max-lg:text-b-ink lg:text-b-ink focus:outline-none focus:ring-2 focus:ring-[#E3A008] lg:focus:ring-b-yellow"
                                  />
                                </div>
                                <div>
                                  <label className="block text-xs font-semibold max-lg:text-b-ink lg:text-b-ink mb-1">
                                    CPF (opcional)
                                  </label>
                                  <input
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={14}
                                    value={profileCpf}
                                    onChange={(e) =>
                                      setProfileCpf(formatCPF(e.target.value))
                                    }
                                    onBlur={() => setCpfTouched(true)}
                                    placeholder="000.000.000-00"
                                    className={`w-full px-3 py-2 rounded-lg border bg-white text-xs sm:text-sm max-lg:text-b-ink lg:text-b-ink focus:outline-none focus:ring-2 ${
                                      profileCpfError
                                        ? "border-[#E63535] focus:ring-[#E63535] lg:focus:ring-b-red"
                                        : "max-lg:border-(--b-border) lg:border-(--b-border) focus:ring-[#E3A008] lg:focus:ring-b-yellow"
                                    }`}
                                  />
                                  {profileCpfError && (
                                    <p className="mt-1 text-[11px] font-semibold max-lg:text-b-red lg:text-b-red">
                                      Insira um número de CPF válido.
                                    </p>
                                  )}
                                </div>
                              </div>
                            </div>

                            {profileFeedback && (
                              <p
                                className={`text-xs font-medium ${
                                  profileFeedback.type === "success"
                                    ? "max-lg:text-b-green lg:text-[#22C55E]"
                                    : "max-lg:text-b-red lg:text-b-red"
                                }`}
                              >
                                {profileFeedback.message}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                              <button
                                type="submit"
                                disabled={isSavingProfile}
                                className="px-4 py-2 max-lg:rounded-b-pill lg:rounded-lg max-lg:bg-b-red lg:bg-b-yellow lg:hover:bg-b-yellow/85 max-lg:text-white lg:text-b-ink text-xs font-semibold active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
                              >
                                {isSavingProfile
                                  ? "Salvando..."
                                  : "Salvar Dados Pessoais"}
                              </button>
                              <Link
                                href="/meus-dados"
                                className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary hover:text-[#1A1A1A] lg:hover:text-b-ink underline"
                              >
                                Abrir página completa de dados
                              </Link>
                            </div>
                          </form>
                        ),
                      },
                    ]}
                  />
                  </ScrollReveal>

                  {/* ACORDEÃO 3: Configurações & Segurança */}
                  <ScrollReveal>
                  <ProfileAccordionItem
                    icon={<Settings className="h-5 w-5" />}
                    title="Configurações & Segurança"
                    subtitle="Notificações e segurança da conta"
                    mobileTitle="Configurações"
                    mobileSubtitle="Segurança, notificações e mais"
                    expanded={openAccordion === "seguranca"}
                    onToggle={() =>
                      setOpenAccordion(
                        openAccordion === "seguranca" ? null : "seguranca"
                      )
                    }
                    items={[
                      {
                        label: "Notificações",
                        isExpandedContent: activeSubPanel === "notificacoes",
                        onPress: () => toggleSubPanel("seguranca", "notificacoes"),
                        customContent: (
                          <div className="p-4 rounded-xl max-lg:bg-b-cream lg:bg-b-cream border max-lg:border-(--b-border) lg:border-(--b-border) space-y-4 text-xs">
                            {/* Bloco 1: Comunicações de pedidos */}
                            <div className="space-y-2.5">
                              <div>
                                <p className="text-sm font-bold max-lg:text-b-ink lg:text-b-ink">
                                  Comunicações de pedidos
                                </p>
                                <p className="max-lg:text-b-ink-secondary lg:text-b-ink-secondary mt-0.5 leading-relaxed">
                                  Notificações sobre os pedidos são importantes para acompanhar as etapas do seu pedido
                                </p>
                              </div>
                              <div className="flex items-center justify-between pt-1">
                                <span className="font-medium text-sm max-lg:text-b-ink lg:text-b-ink">
                                  Notificações
                                </span>
                                <button
                                  type="button"
                                  role="switch"
                                  aria-checked={notifPrefs.notify_orders_push}
                                  disabled={savingNotifKey === "notify_orders_push"}
                                  onClick={() =>
                                    handleToggleNotification("notify_orders_push")
                                  }
                                  className={`h-6 w-11 rounded-full transition-colors p-0.5 cursor-pointer disabled:opacity-60 ${
                                    notifPrefs.notify_orders_push
                                      ? "max-lg:bg-b-red lg:bg-b-yellow"
                                      : "max-lg:bg-[#E9DFCC] lg:bg-[#E5E7EB]"
                                  }`}
                                >
                                  <span
                                    className={`block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                                      notifPrefs.notify_orders_push
                                        ? "translate-x-5"
                                        : "translate-x-0"
                                    }`}
                                  />
                                </button>
                              </div>
                            </div>

                            {/* Bloco 2: Comunicação de promoções */}
                            <div className="border-t max-lg:border-(--b-border) lg:border-(--b-border) pt-3.5 space-y-3">
                              <div>
                                <p className="text-sm font-bold max-lg:text-b-ink lg:text-b-ink">
                                  Comunicação de promoções
                                </p>
                                <p className="max-lg:text-b-ink-secondary lg:text-b-ink-secondary mt-0.5 leading-relaxed">
                                  Mantenha ativado para receber novidades e promoções do Batata Top. Caso desative, em até 24 horas você deixará de recebê-las
                                </p>
                              </div>

                              {(
                                [
                                  {
                                    key: "notify_promo_push",
                                    label: "Notificações",
                                  },
                                  {
                                    key: "notify_promo_email",
                                    label: "E-mail",
                                  },
                                  {
                                    key: "notify_promo_whatsapp",
                                    label: "WhatsApp",
                                  },
                                  {
                                    key: "notify_promo_sms",
                                    label: "SMS",
                                  },
                                ] as const
                              ).map(({ key, label }) => (
                                <div
                                  key={key}
                                  className="flex items-center justify-between py-0.5"
                                >
                                  <span className="font-medium text-sm max-lg:text-b-ink lg:text-b-ink">
                                    {label}
                                  </span>
                                  <button
                                    type="button"
                                    role="switch"
                                    aria-checked={notifPrefs[key]}
                                    disabled={savingNotifKey === key}
                                    onClick={() => handleToggleNotification(key)}
                                    className={`h-6 w-11 rounded-full transition-colors p-0.5 cursor-pointer disabled:opacity-60 ${
                                      notifPrefs[key]
                                        ? "max-lg:bg-b-red lg:bg-b-yellow"
                                        : "max-lg:bg-[#E9DFCC] lg:bg-[#E5E7EB]"
                                    }`}
                                  >
                                    <span
                                      className={`block h-5 w-5 rounded-full bg-white shadow-xs transition-transform ${
                                        notifPrefs[key]
                                          ? "translate-x-5"
                                          : "translate-x-0"
                                      }`}
                                    />
                                  </button>
                                </div>
                              ))}
                            </div>
                          </div>
                        ),
                      },
                      {
                        label: "Segurança da Conta (Senha, Sessão e LGPD)",
                        onPress: () => router.push("/perfil/seguranca"),
                      },
                      {
                        label: "Limpar histórico de busca",
                        onPress: handleClearSearchHistory,
                      },
                      {
                        label: "Excluir minha conta (LGPD)",
                        danger: true,
                        onPress: () => {
                          setConfirmDeleteWord("")
                          setDeleteProtocol(null)
                          setDeleteModalError(null)
                          setDeleteModalOpen(true)
                        },
                      },
                    ]}
                  />
                  </ScrollReveal>

                  {/* ACORDEÃO 4: Ajuda e Termos */}
                  <ScrollReveal>
                  <ProfileAccordionItem
                    icon={<HelpCircle className="h-5 w-5" />}
                    title="Ajuda e Termos"
                    subtitle="Dúvidas frequentes, termos e suporte"
                    mobileSubtitle="Central de ajuda, termos de uso e políticas"
                    expanded={openAccordion === "ajuda"}
                    onToggle={() =>
                      setOpenAccordion(openAccordion === "ajuda" ? null : "ajuda")
                    }
                    items={[
                      {
                        label: "Dúvidas Frequentes",
                        onPress: () => router.push("/ajuda"),
                      },
                      {
                        label: "Termos de Uso",
                        onPress: () => router.push("/termos"),
                      },
                      {
                        label: "Política de Privacidade",
                        onPress: () => router.push("/privacidade"),
                      },
                      {
                        label: "Política de Reembolso (CDC)",
                        onPress: () => router.push("/reembolso"),
                      },
                      {
                        label: "Fale Conosco via WhatsApp",
                        onPress: () =>
                          window.open("https://wa.me/5514997361015", "_blank"),
                      },
                    ]}
                  />
                  </ScrollReveal>

                  <ScrollReveal>
                    <DownloadAppItem />
                  </ScrollReveal>
                </div>

                {/* 4. Botão Sair da Conta com Modal de Confirmação */}
                <div className="mt-6 lg:mt-0 lg:col-start-1 lg:row-start-5">
                  <button
                    type="button"
                    onClick={() => setLogoutModalOpen(true)}
                    className="w-full max-lg:min-h-[52px] py-3.5 px-4 max-lg:rounded-b-pill lg:rounded-full lg:min-h-[52px] max-lg:bg-white max-lg:border-[1.5px] max-lg:border-(--b-border) max-lg:shadow-b-card max-lg:text-b-red max-lg:font-extrabold max-lg:text-[15px] border lg:border-[1.5px] lg:border-b-red/30 lg:bg-white lg:hover:bg-red-50 lg:text-b-red lg:font-extrabold lg:text-[15px] lg:justify-start lg:px-5 flex items-center justify-center gap-2 active:scale-[0.98] transition-all cursor-pointer"
                  >
                    <LogOut className="h-4 w-4" />
                    <span>Sair da conta</span>
                  </button>
                </div>

                {/* Rodapé Institucional */}
                <div className="text-center pt-6 pb-1 space-y-1 lg:col-start-1 lg:row-start-6 lg:text-left lg:pt-5 lg:px-1">
                  <p className="text-xs font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    Batata Top Delivery • Versão 2.2
                  </p>
                  <p className="text-[11px] max-lg:text-b-ink-muted lg:text-b-ink-secondary/80">
                    66.599.795 QUEILA LAIS MARQUES DA SILVA • CNPJ: 66.599.795/0001-04
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* =========================================================
          MODAL DE CONFIRMAÇÃO DE LOGOUT
         ========================================================= */}
      {logoutModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white max-lg:rounded-[20px] max-lg:font-b-body lg:rounded-2xl border max-lg:border-(--b-border) lg:border-(--b-border) max-w-sm w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="h-10 w-10 rounded-full max-lg:bg-[#FFF0C2] lg:bg-b-cream max-lg:text-b-red lg:text-b-red flex items-center justify-center">
                <LogOut className="h-5 w-5" />
              </div>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => setLogoutModalOpen(false)}
                className="h-8 w-8 rounded-full hover:bg-[#F7F5F0] lg:hover:bg-b-cream flex items-center justify-center max-lg:text-b-ink-secondary lg:text-b-ink-secondary cursor-pointer disabled:opacity-50"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="text-center space-y-1.5">
              <h2 className="max-lg:font-b-display max-lg:font-black max-lg:text-b-ink text-lg lg:font-extrabold lg:text-b-ink leading-snug">
                Quer que sua conta seja lembrada no próximo acesso?
              </h2>
              <p className="text-xs sm:text-sm max-lg:text-b-ink-secondary lg:text-b-ink-secondary leading-relaxed">
                Quando você entrar novamente por este aparelho, a conta (junto com informações sobre pedidos e pagamentos) será lembrada.
              </p>
            </div>

            <div className="flex flex-col gap-2.5 pt-2">
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => handleConfirmSignOut(false)}
                className="w-full max-lg:min-h-12 py-3 px-4 max-lg:rounded-b-pill lg:rounded-xl max-lg:bg-b-red max-lg:text-white lg:bg-b-yellow lg:hover:bg-b-yellow/85 lg:text-b-ink text-sm font-extrabold active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                {isLoggingOut ? "Saindo..." : "Sim, lembrar minha conta"}
              </button>
              <button
                type="button"
                disabled={isLoggingOut}
                onClick={() => handleConfirmSignOut(true)}
                className="w-full max-lg:min-h-12 py-3 px-4 max-lg:rounded-b-pill lg:rounded-xl bg-white border-[1.5px] max-lg:border-(--b-border) lg:border-b-yellow lg:hover:bg-b-cream max-lg:text-b-ink-secondary lg:text-b-ink text-sm max-lg:font-extrabold lg:font-bold active:scale-[0.98] transition-all cursor-pointer disabled:opacity-50"
              >
                Não, esquecer minha conta
              </button>
            </div>
          </div>
        </div>
      )}

      {/* =========================================================
          MODAL DE EXCLUSÃO DE CONTA (CONFORMIDADE LGPD)
         ========================================================= */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150">
          <div className="bg-white max-lg:rounded-[20px] max-lg:font-b-body lg:rounded-2xl border max-lg:border-(--b-border) lg:border-(--b-border) max-w-md w-full p-6 shadow-xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="h-9 w-9 max-lg:rounded-full lg:rounded-xl max-lg:bg-[#FDE3E1] max-lg:text-b-red lg:bg-red-50 lg:text-b-red flex items-center justify-center">
                  <Trash2 className="h-5 w-5" />
                </div>
                <div>
                  <h2 className="max-lg:font-b-display max-lg:text-[17px] max-lg:font-black max-lg:text-b-ink lg:text-base lg:font-bold lg:text-b-ink">
                    Exclusão de Conta (LGPD)
                  </h2>
                  <p className="text-[11px] max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
                    Ação permanente e irreversível
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDeleteModalOpen(false)}
                className="h-8 w-8 rounded-full hover:bg-[#F7F5F0] lg:hover:bg-b-cream flex items-center justify-center max-lg:text-b-ink-secondary lg:text-b-ink-secondary cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-3.5 rounded-xl max-lg:bg-b-cream lg:bg-b-cream border max-lg:border-(--b-border) lg:border-(--b-border) text-xs space-y-2 max-lg:text-b-ink-secondary lg:text-b-ink-secondary">
              <p>
                <strong className="max-lg:text-b-ink lg:text-b-ink">Dados excluídos:</strong> Perfil, nome, CPF, e-mail, telefone e endereços cadastrados.
              </p>
              <p>
                <strong className="max-lg:text-b-ink lg:text-b-ink">Histórico fiscal:</strong> Pedidos faturados são anonimizados e retidos por 5 anos conforme obrigação legal.
              </p>
              <p className="max-lg:text-b-red lg:text-b-red font-semibold">
                Atenção: Esta ação é irreversível e não poderá ser desfeita.
              </p>
            </div>

            {!deleteProtocol ? (
              <form onSubmit={handleDeleteAccountSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold max-lg:text-b-ink lg:text-b-ink mb-1">
                    Motivo da exclusão (opcional)
                  </label>
                  <input
                    type="text"
                    value={deleteReason}
                    onChange={(e) => setDeleteReason(e.target.value)}
                    placeholder="Conte-nos brevemente o motivo..."
                    className="w-full px-3.5 py-2.5 rounded-xl border max-lg:border-(--b-border) lg:border-(--b-border) text-xs sm:text-sm max-lg:text-b-ink lg:text-b-ink focus:outline-none focus:ring-2 focus:ring-[#E3A008] lg:focus:ring-b-yellow"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold max-lg:text-b-ink lg:text-b-ink mb-1">
                    Digite <span className="font-mono font-bold max-lg:text-b-red lg:text-b-red">EXCLUIR</span> para confirmar:
                  </label>
                  <input
                    type="text"
                    value={confirmDeleteWord}
                    onChange={(e) => setConfirmDeleteWord(e.target.value)}
                    placeholder='Digite "EXCLUIR"'
                    className="w-full px-3.5 py-2.5 rounded-xl border border-red-200 text-xs sm:text-sm font-bold uppercase max-lg:text-b-ink lg:text-b-ink placeholder:normal-case placeholder:font-normal focus:outline-none focus:ring-2 focus:ring-[#E63535] lg:focus:ring-b-red"
                  />
                </div>

                {deleteModalError && (
                  <p className="text-xs max-lg:text-b-red lg:text-b-red font-medium">
                    {deleteModalError}
                  </p>
                )}

                <div className="flex gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setDeleteModalOpen(false)}
                    className="flex-1 max-lg:min-h-11 py-2.5 px-4 max-lg:rounded-b-pill lg:rounded-xl border max-lg:border-[1.5px] max-lg:border-(--b-border) lg:border-(--b-border) text-xs max-lg:font-extrabold lg:font-semibold max-lg:text-b-ink-secondary lg:text-b-ink lg:hover:bg-b-cream cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={
                      confirmDeleteWord.trim().toUpperCase() !== "EXCLUIR" ||
                      isDeletingAccount
                    }
                    className="flex-1 max-lg:min-h-11 py-2.5 px-4 max-lg:rounded-b-pill lg:rounded-xl max-lg:bg-b-red lg:bg-[#E63535] lg:hover:bg-b-red text-white text-xs max-lg:font-extrabold lg:font-semibold active:scale-[0.98] transition-all cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  >
                    {isDeletingAccount
                      ? "Processando..."
                      : "Confirmar Exclusão"}
                  </button>
                </div>

                <div className="text-center pt-1">
                  <Link
                    href="/perfil/seguranca#excluir-conta"
                    onClick={() => setDeleteModalOpen(false)}
                    className="text-[11px] font-semibold max-lg:text-b-ink-secondary lg:text-b-ink-secondary hover:text-[#1A1A1A] lg:hover:text-b-ink underline"
                  >
                    Abrir Central de Segurança e Portabilidade completa
                  </Link>
                </div>
              </form>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="p-3.5 rounded-xl bg-green-50 border border-green-200 text-green-900 space-y-1.5">
                  <p className="font-bold text-green-800 flex items-center gap-1.5">
                    <CheckCircle2 className="h-4 w-4 max-lg:text-b-green lg:text-[#22C55E]" />
                    Solicitação registrada!
                  </p>
                  <p>
                    Protocolo: <strong className="font-mono">{deleteProtocol}</strong>
                  </p>
                  <p>
                    Seus dados serão anonimizados em até 15 dias úteis conforme a LGPD.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleConfirmSignOut(true)}
                  className="w-full max-lg:min-h-11 py-2.5 px-4 max-lg:rounded-b-pill lg:rounded-xl max-lg:bg-b-ink max-lg:text-b-yellow max-lg:font-extrabold lg:bg-[#1A1A1A] lg:text-white lg:font-semibold text-xs cursor-pointer"
                >
                  Encerrar sessão e voltar ao início
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <Footer />
      <OrderSummary />
    </div>
  )
}
