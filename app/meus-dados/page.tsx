"use client"

import { appToast } from "@/lib/app-toast"

import { HeaderWrapper } from "@/components/header-wrapper"
import { Footer } from "@/components/footer"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useAuth } from "@/lib/auth-context"
import { User, Mail, Phone, Calendar, ArrowLeft, Save, Download, Trash2, ShieldCheck, FileText } from "lucide-react"
import { useRouter } from "next/navigation"
import { MeusDadosSkeleton } from "@/components/skeletons/meus-dados-skeleton"
import { BAccountHeader } from "@/components/b-account-header"
import { useEffect, useState } from "react"
import { OrderSummary } from "@/components/order-summary"
import { getSupabaseBrowserClient } from "@/lib/supabase/client"
import { pickName } from "@/lib/display-name"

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

export default function MeusDadosPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const supabase = getSupabaseBrowserClient()
  const [saving, setSaving] = useState(false)
  const [cpfTouched, setCpfTouched] = useState(false)
  const [formData, setFormData] = useState({
    full_name: "",
    phone: "",
    cpf: "",
    birth_date: "",
  })

  useEffect(() => {
    if (!loading && !user) {
      router.push("/login")
    }
  }, [user, loading, router])

  useEffect(() => {
    if (!user) return
    let mounted = true

    setFormData({
      full_name: pickName(user.user_metadata?.full_name, user.user_metadata?.name),
      phone: formatPhone(user.user_metadata?.phone || ""),
      cpf: formatCPF(user.user_metadata?.cpf || ""),
      birth_date: user.user_metadata?.birth_date || "",
    })

    supabase
      .from("profiles")
      .select("full_name, phone, cpf")
      .eq("id", user.id)
      .maybeSingle()
      .then(({ data }: any) => {
        if (!mounted || !data) return
        setFormData((prev) => ({
          full_name: pickName(data.full_name) || prev.full_name,
          phone: formatPhone(data.phone || prev.phone),
          cpf: formatCPF(data.cpf || prev.cpf),
          birth_date: prev.birth_date,
        }))
      })
      .catch(() => {})

    return () => {
      mounted = false
    }
  }, [user, supabase])

  const cpfDigitsValue = formData.cpf.replace(/\D/g, "")
  const cpfError =
    cpfTouched && cpfDigitsValue.length > 0 && !isValidCPF(cpfDigitsValue)

  const handleSave = async () => {
    if (!user) return

    const trimmedName = formData.full_name.trim()
    if (trimmedName.length < 3) {
      appToast.warning("Nome incompleto", "Por favor, insira seu nome completo.")
      return
    }
    if (!pickName(trimmedName)) {
      appToast.warning("Nome inválido", "Informe seu nome, não o e-mail. O campo nome não pode conter @.")
      return
    }

    const phoneDigits = formData.phone.replace(/\D/g, "")
    if (phoneDigits.length > 0 && phoneDigits.length < 10) {
      appToast.warning("Telefone inválido", "Por favor, insira um telefone válido com DDD.")
      return
    }

    const cpfDigits = formData.cpf.replace(/\D/g, "")
    if (cpfDigits.length > 0 && !isValidCPF(cpfDigits)) {
      setCpfTouched(true)
      appToast.warning("CPF inválido", "Insira um número de CPF válido ou deixe o campo em branco.")
      return
    }
    
    setSaving(true)
    try {
      const { error: profileErr } = await supabase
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
      if (profileErr) throw profileErr

      const { error } = await supabase.auth.updateUser({
        data: {
          full_name: trimmedName,
          phone: phoneDigits || null,
          cpf: cpfDigits || null,
          birth_date: formData.birth_date,
        }
      })

      if (error) throw error
      
      appToast.success("Dados atualizados!", "Suas informações foram salvas com sucesso.")
    } catch (error) {
      console.error("Erro ao atualizar dados:", error)
      appToast.error("Erro ao atualizar", "Não foi possível salvar os dados. Tente novamente.")
    } finally {
      setSaving(false)
    }
  }

  const handlePhoneChange = (value: string) => {
    setFormData({ ...formData, phone: formatPhone(value) })
  }

  const handleCpfChange = (value: string) => {
    setFormData({ ...formData, cpf: formatCPF(value) })
  }

  if (loading) {
    return <MeusDadosSkeleton />
  }

  if (!user) {
    return <MeusDadosSkeleton />
  }

  return (
    <div className="min-h-screen flex flex-col max-lg:bg-b-cream max-lg:font-b-body lg:bg-b-cream">
      <HeaderWrapper />
      {/* Redesign B (< 1024px): topo vermelho com queijo (port de Batatop-app/components/profile/ProfileBKit.js) */}
      <BAccountHeader title="Meus Dados" subtitle="Gerencie suas informações pessoais" onBack={() => router.back()} />
      <main className="flex-1 max-lg:pt-2 lg:pt-10 pb-24 lg:pb-20">
        <div className="container mx-auto px-4 max-w-2xl lg:max-w-[1440px] lg:px-8 xl:px-16 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:grid-rows-[auto_auto_1fr] lg:items-start lg:gap-x-6">
          {/* Cabeçalho */}
          <div className="max-lg:hidden lg:col-span-2 flex flex-col items-start gap-5 mb-7">
            {/* Redesign B desktop: voltar em texto vermelho acima do título */}
            <button
              type="button"
              onClick={() => router.back()}
              className="inline-flex items-center gap-1 text-[13px] font-extrabold text-b-red hover:underline cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar
            </button>
            <div>
              <h1 className="font-b-display text-5xl leading-[56px] tracking-[-0.5px] text-b-ink">Meus Dados</h1>
              <p className="mt-1 text-sm font-semibold text-b-ink-secondary">Gerencie suas informações pessoais</p>
            </div>
          </div>

          {/* Formulário */}
          <div className="bg-white max-lg:rounded-[20px] max-lg:shadow-b-card max-lg:p-4 max-lg:space-y-5 lg:col-start-1 lg:row-start-2 lg:row-span-2 lg:rounded-[28px] lg:shadow-b-card lg:p-7 p-6 space-y-6">
            {/* Nome Completo */}
            <div className="space-y-2">
              <Label className="text-sm max-lg:font-extrabold max-lg:text-b-ink lg:font-extrabold lg:text-b-ink flex items-center gap-2">
                <User className="h-4 w-4 max-lg:text-b-red lg:text-b-red" />
                Nome Completo
              </Label>
              <Input
                type="text"
                value={formData.full_name}
                onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                placeholder="Digite seu nome completo"
                className="h-12 rounded-xl border-gray-200 lg:border-(--b-border) focus:border-yellow-300 max-lg:rounded-[14px] max-lg:border-(--b-border) max-lg:bg-white max-lg:focus:border-b-red"
              />
            </div>

            {/* Email (Somente leitura) */}
            <div className="space-y-2">
              <Label className="text-sm max-lg:font-extrabold max-lg:text-b-ink lg:font-extrabold lg:text-b-ink flex items-center gap-2">
                <Mail className="h-4 w-4 max-lg:text-b-red lg:text-b-red" />
                Email
              </Label>
              <Input
                type="email"
                value={user.email || ""}
                disabled
                className="h-12 rounded-xl border-gray-200 lg:border-(--b-border) bg-gray-50 lg:bg-b-cream text-gray-500 lg:text-b-ink-secondary max-lg:rounded-[14px] max-lg:border-(--b-border) max-lg:bg-b-cream max-lg:text-b-ink-muted"
              />
              <p className="text-xs max-lg:font-semibold max-lg:text-b-ink-muted lg:text-b-ink-muted">O email não pode ser alterado</p>
            </div>

            <div className="max-lg:contents lg:grid lg:grid-cols-2 lg:gap-4">
            {/* Telefone */}
            <div className="space-y-2 max-lg:mb-5">
              <Label className="text-sm max-lg:font-extrabold max-lg:text-b-ink lg:font-extrabold lg:text-b-ink flex items-center gap-2">
                <Phone className="h-4 w-4 max-lg:text-b-red lg:text-b-red" />
                Telefone
              </Label>
              <Input
                type="tel"
                value={formData.phone}
                onChange={(e) => handlePhoneChange(e.target.value)}
                placeholder="(00) 00000-0000"
                maxLength={15}
                className="h-12 rounded-xl border-gray-200 lg:border-(--b-border) focus:border-yellow-300 max-lg:rounded-[14px] max-lg:border-(--b-border) max-lg:bg-white max-lg:focus:border-b-red"
              />
            </div>

            {/* CPF */}
            <div className="space-y-2 max-lg:mb-5">
              <Label className="text-sm max-lg:font-extrabold max-lg:text-b-ink lg:font-extrabold lg:text-b-ink flex items-center gap-2">
                <FileText className="h-4 w-4 max-lg:text-b-red lg:text-b-red" />
                CPF (opcional)
              </Label>
              <Input
                type="text"
                inputMode="numeric"
                value={formData.cpf}
                onChange={(e) => handleCpfChange(e.target.value)}
                onBlur={() => setCpfTouched(true)}
                placeholder="000.000.000-00"
                maxLength={14}
                className={`h-12 rounded-xl max-lg:rounded-[14px] max-lg:bg-white ${
                  cpfError
                    ? "border-red-500 focus:border-red-500 max-lg:border-b-red"
                    : "border-gray-200 lg:border-(--b-border) focus:border-yellow-300 max-lg:border-(--b-border) max-lg:focus:border-b-red"
                }`}
              />
              {cpfError && (
                <p className="text-xs font-semibold max-lg:text-b-red lg:text-b-red">
                  Insira um número de CPF válido.
                </p>
              )}
            </div>
            </div>

            {/* Data de Nascimento */}
            <div className="space-y-2">
              <Label className="text-sm max-lg:font-extrabold max-lg:text-b-ink lg:font-extrabold lg:text-b-ink flex items-center gap-2">
                <Calendar className="h-4 w-4 max-lg:text-b-red lg:text-b-red" />
                Data de Nascimento
              </Label>
              <Input
                type="date"
                value={formData.birth_date}
                onChange={(e) => setFormData({ ...formData, birth_date: e.target.value })}
                className="h-12 rounded-xl border-gray-200 lg:border-(--b-border) focus:border-yellow-300 max-lg:rounded-[14px] max-lg:border-(--b-border) max-lg:bg-white max-lg:focus:border-b-red"
              />
            </div>

            {/* Botão Salvar */}
            <Button 
              onClick={handleSave}
              disabled={saving}
              className="w-full h-12 max-lg:min-h-[52px] max-lg:bg-b-red max-lg:rounded-b-pill max-lg:shadow-b-card max-lg:font-extrabold max-lg:focus-visible:ring-b-red lg:bg-b-red lg:hover:bg-b-red-dark lg:w-auto lg:px-7 text-white lg:font-extrabold lg:rounded-full text-base lg:shadow-b-card transition-all active:scale-95 focus-visible:outline-none focus-visible:ring-2 lg:focus-visible:ring-b-red"
            >
              {saving ? (
                <div className="flex items-center gap-2">
                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                  Salvando...
                </div>
              ) : (
                <div className="flex items-center gap-2">
                  <Save className="h-5 w-5" aria-hidden="true" />
                  Salvar Alterações
                </div>
              )}
            </Button>
          </div>

          {/* Seção LGPD & Direitos do Titular */}
          <div className="max-lg:mt-4 lg:mt-0 lg:col-start-2 lg:row-start-2 bg-white border max-lg:border-(--b-border) lg:border-0 max-lg:rounded-[20px] max-lg:p-4 max-lg:shadow-b-card lg:rounded-[28px] p-6 lg:shadow-b-card space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 max-lg:text-b-red lg:hidden" aria-hidden="true" />
              <h2 className="max-lg:font-b-display max-lg:text-[17px] max-lg:leading-[22px] max-lg:font-black max-lg:text-b-ink text-base lg:font-b-display lg:text-[22px] lg:leading-7 lg:text-b-ink">
                Seus Direitos de Privacidade (LGPD)
              </h2>
            </div>
            <p className="max-lg:text-[13px] max-lg:font-semibold max-lg:text-b-ink-secondary text-xs lg:text-sm lg:text-b-ink-secondary leading-relaxed">
              Em conformidade com o Artigo 18 da Lei Federal nº 13.709/2018, você pode fazer o download dos seus dados pessoais em formato portável ou solicitar a eliminação definitiva de sua conta.
            </p>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 pt-2">
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await fetch("/api/user/export-data", { credentials: "same-origin" })
                    if (!res.ok) {
                      const errData = await res.json().catch(() => null)
                      throw new Error(errData?.error || "Não foi possível exportar seus dados agora.")
                    }
                    const blob = await res.blob()
                    const url = URL.createObjectURL(blob)
                    const link = document.createElement("a")
                    link.href = url
                    link.download = `batata-top-meus-dados-${new Date().toISOString().slice(0, 10)}.json`
                    document.body.appendChild(link)
                    link.click()
                    link.remove()
                    URL.revokeObjectURL(url)
                  } catch (err: any) {
                    appToast.error("Erro ao exportar", err?.message || "Tente novamente em instantes.")
                  }
                }}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 max-lg:min-h-12 max-lg:rounded-b-pill max-lg:bg-b-ink max-lg:text-b-yellow max-lg:border-transparent max-lg:font-extrabold lg:bg-b-yellow lg:hover:brightness-95 lg:text-b-ink lg:font-extrabold lg:rounded-full lg:min-h-12 lg:text-sm text-xs sm:text-sm transition-colors border lg:border-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#E3A008] lg:focus-visible:ring-b-yellow"
              >
                <Download className="h-4 w-4 max-lg:text-b-yellow lg:text-b-ink" aria-hidden="true" />
                Exportar Meus Dados (JSON)
              </button>

              <Button
                variant="outline"
                onClick={() => router.push("/excluir-conta")}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 max-lg:min-h-12 max-lg:h-auto max-lg:rounded-b-pill max-lg:bg-white max-lg:border-[1.5px] max-lg:border-b-red/40 max-lg:text-b-red max-lg:font-extrabold border lg:border-[1.5px] lg:border-b-red lg:text-b-red lg:bg-white lg:hover:bg-red-50 lg:hover:text-b-red-dark lg:font-extrabold lg:rounded-full lg:min-h-12 lg:h-auto lg:text-sm text-xs sm:text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Solicitar Exclusão de Conta
              </Button>
            </div>
          </div>

          {/* Informações Adicionais */}
          <div className="max-lg:mt-4 lg:mt-5 lg:col-start-2 lg:row-start-3 max-lg:bg-[#FFF0C2] lg:bg-b-yellow border max-lg:border-transparent lg:border-0 max-lg:rounded-[20px] lg:rounded-[24px] p-4 lg:p-5">
            <p className="text-sm max-lg:text-b-ink max-lg:font-extrabold lg:text-b-ink lg:font-extrabold"><span className="lg:hidden">💡 </span>Informação</p>
            <p className="max-lg:text-[13px] max-lg:font-semibold max-lg:text-b-ink-secondary lg:text-[13px] lg:font-semibold lg:text-b-ink mt-1">
              Seus dados de entrega e telefone são utilizados exclusivamente para o preparo e despacho dos seus pedidos em Iacanga-SP.
            </p>
          </div>
        </div>
      </main>
      <Footer />
      <OrderSummary />
    </div>
  )
}
