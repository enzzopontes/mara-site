"use client"

import { StoreHoursText } from "@/components/store-hours-text"
import { HeaderWrapper } from "@/components/header-wrapper"
import { Footer } from "@/components/footer"
import { Button } from "@/components/ui/button"
import { MessageCircle, Phone, Clock, ArrowLeft, ChevronRight, Package, AlertCircle, Headset } from "lucide-react"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { OrderSummary } from "@/components/order-summary"
import Link from "next/link"
import { HelpHeaderB, HelpHeaderIconButton } from "@/components/help-header-b"
import { useAuth } from "@/lib/auth-context"
import Image from "next/image"

// Mesmo canal de suporte do app (WhatsApp oficial), com a mensagem pronta do app.
const SUPPORT_WHATSAPP_URL = `https://wa.me/5514997361015?text=${encodeURIComponent(
  "Oi! Preciso de ajuda com o site Batata Top, pode me auxiliar?",
)}`

export default function AjudaPage() {
  const router = useRouter()
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null)
  const { user, loading: authLoading, openAuthModal } = useAuth()

  const faqItems: Array<{
    question: string
    answer: string
    link?: { href: string; label: string }
    showWhatsApp?: boolean
  }> = [
    {
      question: "Como faço um pedido e quais formas de pagamento aceitam?",
      answer:
        "Navegue pelo cardápio, escolha suas batatas, adicione à sacola e finalize no checkout. Aceitamos PIX online, Cartão de Crédito ou Débito online (via Mercado Pago) e pagamento na entrega (Dinheiro com opção de troco ou Cartão).",
    },
    {
      question: "Qual o tempo de entrega?",
      answer:
        "O tempo médio de entrega em Iacanga - SP é de 30 a 45 minutos, variando conforme a demanda. Se preferir, a retirada no local é mais rápida no Portão de Ferro Preto — Rua Carlos Roberto Crepaldi, 120 - Centro.",
    },
    {
      question: "Como adiciono ou altero meu endereço?",
      answer:
        "Você pode gerenciar seus endereços em Perfil > Endereços ou diretamente pelo seletor de endereço no topo do site. Realizamos entregas em Iacanga - SP.",
    },
    {
      question: "Posso cancelar meu pedido ou relatar um pedido errado?",
      answer:
        "Você pode cancelar o pedido antes do início do preparo diretamente no detalhe do pedido. Em caso de pedido errado, incompleto ou com avaria, entre em contato em até 2 horas após o recebimento, conforme nossa Política de Reembolso.",
      link: { href: "/reembolso", label: "Ver Política de Reembolso" },
    },
    {
      question: "Como uso um cupom de desconto?",
      answer:
        "Os cupons podem ser aplicados na página de Cupons ou diretamente no checkout antes de finalizar o pedido. Os cupons não são acumuláveis com promoções ativas.",
      link: { href: "/cupons", label: "Ver Cupons disponíveis" },
    },
    {
      question: "Não estou achando meu endereço",
      answer:
        "Se o seu endereço não aparece ou o CEP não é reconhecido, verifique se ele está dentro de Iacanga - SP. Caso esteja tudo correto e ainda assim não consiga cadastrar, entre em contato conosco pelo nosso WhatsApp oficial para que possamos te ajudar e realizar seu pedido manualmente.",
      showWhatsApp: true,
    },
  ]

  const contactOptions = [
    {
      icon: MessageCircle,
      title: "WhatsApp",
      value: "(14) 99736-1015",
      action: () => window.open("https://wa.me/5514997361015", "_blank"),
      bgClass: "bg-[#22C55E]/10",
      iconClass: "text-[#22C55E]",
    },
    {
      icon: Phone,
      title: "Telefone",
      value: "(14) 99736-1015",
      action: () => { window.location.href = "tel:+5514997361015" },
      bgClass: "bg-[#E3A008]/10 lg:bg-b-yellow/10",
      iconClass: "text-[#E3A008] lg:text-b-red",
    },
  ]

  const quickLinks = [
    {
      icon: Package,
      title: "Meus Pedidos",
      href: "/pedidos",
      bgClass: "bg-[#E3A008]/10 lg:bg-b-yellow/10",
      iconClass: "text-[#E3A008] lg:text-b-red",
    },
    {
      icon: AlertCircle,
      title: "Problemas",
      href: "/contato",
      bgClass: "bg-[#C1440E]/10 lg:bg-b-red/10",
      iconClass: "text-[#C1440E] lg:text-b-red",
    },
  ]

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5F0] lg:bg-b-cream max-lg:bg-b-cream max-lg:font-b-body">
      {/* Redesign B (< 1024px): o topo vermelho substitui o header global; no desktop "contents" mantém o sticky */}
      <div className="max-lg:hidden lg:contents">
        <HeaderWrapper />
      </div>
      <HelpHeaderB
        title="Ajuda"
        eyebrow="Central de Ajuda"
        onBack={() => router.back()}
        right={
          <HelpHeaderIconButton href={SUPPORT_WHATSAPP_URL} label="Falar com o suporte no WhatsApp">
            <Headset className="h-5 w-5" aria-hidden="true" />
          </HelpHeaderIconButton>
        }
      />
      <main className="flex-1 py-8 pb-24 lg:pt-10 lg:pb-20 max-lg:pt-1.5 max-lg:pb-28">
        <div className="container mx-auto px-4 max-w-2xl max-lg:px-5 lg:max-w-[1440px] lg:px-8 xl:px-16 lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:grid-rows-[auto_auto_auto_1fr] lg:items-start lg:gap-x-7 lg:font-b-body">
          {/* Redesign B desktop (>= 1024px): voltar, título grande e subtítulo */}
          <div className="flex flex-col items-start gap-5 mb-7 max-lg:hidden lg:col-span-2">
            <button type="button" onClick={() => router.back()} className="inline-flex items-center gap-1 text-[13px] font-extrabold text-b-red hover:underline cursor-pointer">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Voltar
            </button>
            <div>
              <h1 className="font-b-display text-5xl leading-[56px] tracking-[-0.5px] text-b-ink">Central de Ajuda</h1>
              <p className="mt-1 text-sm font-semibold text-b-ink-secondary">Tire suas dúvidas ou entre em contato com nossa equipe.</p>
            </div>
          </div>

          {/* Redesign B (< 1024px): banner do app + entrar para quem está deslogado */}
          <div className="lg:hidden mb-5 flex items-center justify-between rounded-[20px] bg-[#FFF0C2] py-2 pl-[18px] pr-2">
            <div className="min-w-0 flex-1 pr-2">
              <p className="mb-1.5 font-b-display text-[19px] leading-6 text-b-ink">Falta pouco pra matar sua fome!</p>
              <p className="text-[13px] leading-[18px] font-semibold text-b-ink-secondary">
                Tire suas dúvidas ou entre em contato com nossa equipe.
              </p>
            </div>
            <Image
              src="/images/imageajuda.png"
              alt=""
              width={120}
              height={120}
              className="h-[120px] w-[120px] shrink-0 object-contain"
            />
          </div>
          {!authLoading && !user && (
            <button
              type="button"
              onClick={openAuthModal}
              aria-haspopup="dialog"
              className="lg:hidden b-press mb-6 flex min-h-[50px] w-full items-center justify-center rounded-full bg-b-yellow px-5 text-[15px] font-black text-b-ink shadow-b-card cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red focus-visible:ring-offset-2"
            >
              Entrar ou cadastrar-se
            </button>
          )}

          <div className="grid grid-cols-2 gap-3 mb-6 max-lg:mb-5 lg:col-start-1 lg:row-start-2 lg:gap-4">
            {quickLinks.map((link, index) => (
              <Link key={index} href={link.href} className="block active:scale-[0.98] max-lg:active:scale-[0.96] transition-transform">
                <div className="bg-white rounded-xl p-4 border border-[#ECE7E0] lg:border-0 lg:rounded-[22px] lg:shadow-b-card lg:p-5 lg:min-h-[84px] flex items-center gap-3 max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card max-lg:min-h-16 max-lg:px-3.5 max-lg:py-3">
                  <div className={`h-10 w-10 rounded-full ${link.bgClass} max-lg:bg-[#FFE7A1] lg:h-11 lg:w-11 lg:rounded-[14px] lg:bg-b-yellow flex items-center justify-center shrink-0`}>
                    <link.icon className={`h-5 w-5 ${link.iconClass} max-lg:text-b-red lg:text-b-ink`} />
                  </div>
                  <p className="text-sm font-bold text-gray-800 lg:text-b-ink lg:text-[15px] lg:font-extrabold max-lg:font-extrabold max-lg:text-b-ink">{link.title}</p>
                </div>
              </Link>
            ))}
          </div>

          <div className="space-y-3 mb-6 max-lg:mb-5 lg:col-start-2 lg:row-start-2 lg:row-span-2 lg:mb-5">
            {contactOptions.map((option, index) => (
              <button key={index} onClick={option.action} className={`w-full bg-white rounded-xl p-4 border border-[#ECE7E0] lg:border-0 lg:rounded-[22px] lg:shadow-b-card lg:p-5 flex items-center justify-between active:scale-[0.98] transition-transform max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card max-lg:px-4 max-lg:py-3 max-lg:active:scale-[0.96] cursor-pointer${index === 0 ? " lg:bg-b-red lg:py-6" : ""}`}>
                <div className="flex items-center gap-4 max-lg:gap-3">
                  <div className={`h-12 w-12 rounded-full ${option.bgClass} lg:h-11 lg:w-11 lg:rounded-[14px] lg:bg-b-yellow max-lg:h-10 max-lg:w-10 max-lg:bg-[#FFE7A1] flex items-center justify-center`}>
                    <option.icon className={`h-6 w-6 ${option.iconClass} lg:h-5 lg:w-5 lg:text-b-ink max-lg:h-5 max-lg:w-5 max-lg:text-b-red`} />
                  </div>
                  <div className="text-left">
                    <p className={`font-bold text-gray-800 lg:text-b-ink lg:font-extrabold max-lg:text-[15px] max-lg:font-extrabold max-lg:text-b-ink${index === 0 ? " lg:text-white lg:font-b-display lg:font-black lg:text-[22px]" : ""}`}>{option.title}</p>
                    <p className={`text-sm font-bold text-[#E3A008] lg:text-b-red max-lg:text-[13px] max-lg:font-semibold max-lg:text-b-ink-secondary${index === 0 ? " lg:text-b-yellow" : ""}`}>{option.value}</p>
                  </div>
                </div>
                <ChevronRight className={`h-5 w-5 text-gray-300 max-lg:text-b-ink-muted${index === 0 ? " lg:text-white" : ""}`} />
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl p-6 mb-6 border border-[#ECE7E0] lg:border-0 lg:col-start-1 lg:row-start-3 lg:row-span-2 lg:rounded-[28px] lg:shadow-b-card lg:p-7 lg:mb-0 max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card max-lg:p-4 max-lg:mb-5">
            <h3 className="font-black text-gray-800 lg:text-b-ink lg:font-b-display lg:font-normal lg:text-[26px] lg:leading-8 mb-4 max-lg:mb-2 max-lg:font-b-display max-lg:text-lg max-lg:leading-[23px] max-lg:text-b-ink">Dúvidas Frequentes</h3>
            <div className="space-y-3">
              {faqItems.map((item, index) => (
                <div key={index} className="border-b border-[#ECE7E0] lg:border-(--b-border) max-lg:border-(--b-border) last:border-0 pb-3 last:pb-0">
                  <button onClick={() => setExpandedFaq(expandedFaq === index ? null : index)} className="w-full text-left flex items-center justify-between gap-3 py-2 active:scale-[0.98] transition-transform max-lg:min-h-11 max-lg:active:scale-100 cursor-pointer">
                    <span className={`font-bold text-sm transition-colors max-lg:font-extrabold max-lg:text-[14px] max-lg:leading-5 ${expandedFaq === index ? 'text-[#C1440E] lg:text-b-red max-lg:text-b-red' : 'text-gray-800 lg:text-b-ink max-lg:text-b-ink'}`}>{item.question}</span>
                    <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${expandedFaq === index ? 'rotate-90 text-[#E3A008] lg:text-b-red max-lg:text-b-red' : 'text-gray-400 lg:text-b-ink-muted max-lg:text-b-ink-muted'}`} />
                  </button>
                  {expandedFaq === index && (
                    <div className="animate-in fade-in slide-in-from-top-1">
                      <p className="text-sm text-gray-600 lg:text-b-ink-secondary leading-relaxed mt-2 max-lg:mt-1 max-lg:text-[13.5px] max-lg:leading-5 max-lg:font-semibold max-lg:text-b-ink-secondary">{item.answer}</p>
                      {item.link && (
                        <Link
                          href={item.link.href}
                          className="inline-flex items-center gap-1 mt-3 text-sm font-bold text-[#C1440E] lg:text-b-red hover:text-[#E3A008] lg:hover:text-b-red transition-colors max-lg:min-h-11 max-lg:mt-1 max-lg:font-extrabold max-lg:text-b-red max-lg:hover:text-b-red-dark"
                        >
                          {item.link.label}
                          <ChevronRight className="h-4 w-4" />
                        </Link>
                      )}
                      {item.showWhatsApp && (
                        <Button 
                          onClick={() => window.open("https://wa.me/5514997361015", "_blank")}
                          className="mt-4 w-full bg-[#22C55E] hover:bg-[#16A34A] text-white font-bold gap-2 active:scale-[0.98] transition-transform max-lg:h-12 max-lg:rounded-full max-lg:font-extrabold max-lg:active:scale-[0.96]"
                        >
                          <MessageCircle className="h-4 w-4" />
                          Falar com a Batata Top
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl p-6 border border-[#ECE7E0] lg:border-0 lg:col-start-2 lg:row-start-4 lg:rounded-[28px] lg:shadow-b-card max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card max-lg:p-4">
            <div className="flex items-center gap-3 mb-4 max-lg:mb-2">
              <Clock className="h-5 w-5 text-[#E3A008] lg:text-b-red max-lg:text-b-red" />
              <p className="font-bold text-gray-800 lg:text-b-ink lg:font-b-display lg:font-normal lg:text-[22px] max-lg:font-extrabold max-lg:text-b-ink">Horário</p>
            </div>
            <p className="text-sm text-gray-600 lg:text-b-ink-secondary max-lg:font-semibold max-lg:text-b-ink-secondary">Segunda a Segunda: <StoreHoursText /></p>
          </div>
        </div>
      </main>
      <Footer />
      <OrderSummary />
    </div>
  )
}
