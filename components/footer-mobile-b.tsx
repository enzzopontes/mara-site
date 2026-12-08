"use client"

import { useAuth } from "@/lib/auth-context"
import { StoreHoursText } from "@/components/store-hours-text"
import type { ReactNode } from "react"
import Link from "next/link"
import Image from "next/image"
import {
  BookOpen,
  ChevronDown,
  Clock,
  Cookie,
  Heart,
  Home,
  Instagram,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
  LogIn,
  UserCog,
} from "lucide-react"
import { MeltDrips } from "@/components/melt-drips"
import { openCookiePreferences } from "@/components/cookie-consent"

// Mesmo texto do rodapé desktop (components/footer.tsx): os dados não mudam, só a apresentação.
const WHATSAPP_URL = "https://wa.me/5514997361015"
const INSTAGRAM_URL = "https://www.instagram.com/batatatop_1/"

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-b-red"

// Atalho em botão: cartão translúcido sobre o vermelho, ícone numa gota amarela.
const SHORTCUT_CLASS = `b-press flex min-h-[56px] items-center gap-2 rounded-[18px] border border-white/20 bg-white/10 px-2.5 py-2.5 text-left text-white ${RING}`

function ShortcutIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[13px_13px_13px_5px] bg-b-yellow text-b-ink"
    >
      {children}
    </span>
  )
}

function ShortcutLabel({ title, hint }: { title: string; hint: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[13.5px] leading-[17px] font-black">{title}</span>
      <span className="block truncate text-[11.5px] leading-[15px] font-bold text-white/85">{hint}</span>
    </span>
  )
}

// Atalho de conta: cartão branco (mesma grade 2x2 dos atalhos acima), ícone em gota vermelha clara.
const ACCOUNT_CARD_CLASS = `b-press flex h-full min-h-[56px] items-center gap-2 rounded-[18px] bg-white px-2.5 py-2.5 text-left text-b-ink shadow-b-card ${RING}`

function AccountIcon({ children }: { children: ReactNode }) {
  return (
    <span
      aria-hidden="true"
      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[13px_13px_13px_5px] bg-b-red/10 text-b-red"
    >
      {children}
    </span>
  )
}

function AccountLabel({ title, hint }: { title: string; hint: string }) {
  return (
    <span className="min-w-0 flex-1">
      <span className="block text-[13.5px] leading-[17px] font-black">{title}</span>
      <span className="block truncate text-[11.5px] leading-[15px] font-bold text-b-ink/70">{hint}</span>
    </span>
  )
}

const LEGAL_LINK_CLASS = `inline-flex min-h-[36px] items-center rounded-full px-2 text-[12px] leading-4 font-black uppercase tracking-[0.3px] text-white underline-offset-4 hover:underline ${RING}`

interface FooterMobileBProps {
  /** true quando a navbar flutuante aparece na rota: reserva espaço para ela, a sacola e o aviso de convidado. */
  withTabBar: boolean
}

/**
 * Rodapé mobile do redesign B (< 1024px): faixa vermelha com queijo escorrendo no topo,
 * logo grande, atalhos em botões e os dados legais/LGPD recolhidos em "toque para ver".
 * Todos os links e dados do rodapé desktop continuam aqui (o <details> mantém o texto no DOM).
 * Não tem ids, então conviver com o rodapé desktop (oculto por CSS) não duplica nada.
 */
export function FooterMobileB({ withTabBar }: FooterMobileBProps) {
  const { user } = useAuth()
  const year = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date())

  return (
    <div
      className="lg:hidden relative bg-b-red font-b-body text-white"
      style={{
        paddingBottom: withTabBar
          ? "calc(230px + env(safe-area-inset-bottom, 0px))"
          : "calc(110px + env(safe-area-inset-bottom, 0px))",
      }}
    >
      {/* Queijo derretido: camada de fundo mais escura dá volume à camada da frente */}
      <div className="relative">
        <MeltDrips band={18} variant="compact" color="var(--b-cardboard)" className="absolute inset-x-0 top-0" />
        <MeltDrips band={12} variant="hero" color="var(--b-yellow)" className="relative" />
      </div>

      <div className="relative mx-auto w-full max-w-[560px] px-5 pt-6">
        {/* Marca */}
        <div className="flex flex-col items-center text-center">
          <Link href="/" aria-label="Batata Top - Página Inicial" className={`b-press inline-block rounded-[20px] p-1 ${RING}`}>
            <span className="relative block h-[104px] w-[276px] max-w-[78vw]">
              <Image
                src="/images/batata-top-estendida.png"
                alt="Batata Top Delivery"
                fill
                sizes="276px"
                className="pointer-events-none object-contain drop-shadow-[0_6px_10px_rgb(36_18_10/0.28)]"
              />
            </span>
          </Link>
          <p className="mt-3 max-w-[300px] text-[14px] leading-5 font-bold text-white">
            As melhores batatas recheadas de Iacanga. Qualidade, sabor e entrega rápida na sua porta.
          </p>
        </div>

        {/* Atalhos principais */}
        <nav aria-label="Atalhos do rodapé" className="mt-6">
          <Link
            href="/cardapio"
            className={`b-press flex min-h-[58px] items-center justify-between gap-3 rounded-[20px] bg-b-yellow px-4 text-b-ink shadow-b-tag ${RING}`}
          >
            <span className="flex items-center gap-2.5">
              <BookOpen className="h-5 w-5" aria-hidden="true" />
              <span className="text-[16px] leading-5 font-black">Ver cardápio</span>
            </span>
            <span className="text-[12px] leading-4 font-extrabold text-b-ink/75">Batata Recheada</span>
          </Link>

          <ul className="mt-2.5 grid grid-cols-2 gap-2.5">
            <li>
              <Link href="/pedidos" className={SHORTCUT_CLASS}>
                <ShortcutIcon><Receipt className="h-[18px] w-[18px]" /></ShortcutIcon>
                <ShortcutLabel title="Meus Pedidos" hint="Acompanhe" />
              </Link>
            </li>
            <li>
              <a
                href={WHATSAPP_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Conversar com o atendimento do Batata Top via WhatsApp (abre em nova aba)"
                className={SHORTCUT_CLASS}
              >
                <ShortcutIcon><MessageCircle className="h-[18px] w-[18px]" /></ShortcutIcon>
                <ShortcutLabel title="WhatsApp" hint="Atendimento" />
              </a>
            </li>
            <li>
              <Link href="/sobre" className={SHORTCUT_CLASS}>
                <ShortcutIcon><Heart className="h-[18px] w-[18px]" /></ShortcutIcon>
                <ShortcutLabel title="Nossa História" hint="Quem faz" />
              </Link>
            </li>
            <li>
              <Link href="/contato" className={SHORTCUT_CLASS}>
                <ShortcutIcon><Phone className="h-[18px] w-[18px]" /></ShortcutIcon>
                <ShortcutLabel title="Fale Conosco" hint="Contato" />
              </Link>
            </li>
            <li>
              <a
                href={INSTAGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Acessar o perfil oficial do Batata Top no Instagram (abre em nova aba)"
                className={SHORTCUT_CLASS}
              >
                <ShortcutIcon><Instagram className="h-[18px] w-[18px]" /></ShortcutIcon>
                <ShortcutLabel title="Instagram" hint="@batatatop_1" />
              </a>
            </li>
            <li>
              <Link href="/" className={SHORTCUT_CLASS}>
                <ShortcutIcon><Home className="h-[18px] w-[18px]" /></ShortcutIcon>
                <ShortcutLabel title="Início" hint="Página inicial" />
              </Link>
            </li>
          </ul>
        </nav>

        {/* Sua conta */}
        <section aria-label="Sua Conta" className="mt-6">
          <h2 className="text-[13px] leading-4 font-black uppercase tracking-[0.6px] text-white">
            Sua Conta
          </h2>
          <p className="mt-1 text-[12.5px] leading-[17px] font-bold text-white/95">
            {user ? "Acesse seu perfil ou finalize seu pedido." : "Entre, cadastre-se ou finalize seu pedido."}
          </p>
          <ul className="mt-2.5 grid grid-cols-2 gap-2.5">
            {user ? (
              <li>
                <Link href="/perfil" prefetch={false} className={ACCOUNT_CARD_CLASS}>
                  <AccountIcon><UserPlus className="h-[18px] w-[18px]" /></AccountIcon>
                  <AccountLabel title="Meu Perfil" hint="Minha conta" />
                </Link>
              </li>
            ) : (
              <>
                <li>
                  <Link href="/cadastro" prefetch={false} className={ACCOUNT_CARD_CLASS}>
                    <AccountIcon><UserPlus className="h-[18px] w-[18px]" /></AccountIcon>
                    <AccountLabel title="Criar Conta" hint="Novo por aqui" />
                  </Link>
                </li>
                <li>
                  <Link href="/login" prefetch={false} className={ACCOUNT_CARD_CLASS}>
                    <AccountIcon><LogIn className="h-[18px] w-[18px]" /></AccountIcon>
                    <AccountLabel title="Fazer Login" hint="Já sou cliente" />
                  </Link>
                </li>
              </>
            )}
            <li>
              <Link href="/meus-dados" prefetch={false} className={ACCOUNT_CARD_CLASS}>
                <AccountIcon><UserCog className="h-[18px] w-[18px]" /></AccountIcon>
                <AccountLabel title="Meus Dados" hint="Privacidade" />
              </Link>
            </li>
            <li>
              <Link href="/checkout" prefetch={false} className={ACCOUNT_CARD_CLASS}>
                <AccountIcon><ShoppingBag className="h-[18px] w-[18px]" /></AccountIcon>
                <AccountLabel title="Sacola" hint="Finalizar pedido" />
              </Link>
            </li>
          </ul>
        </section>

        {/* Atendimento */}
        <section aria-label="Atendimento" className="mt-6 rounded-[22px] bg-b-red-dark/70 p-4">
          <h2 className="text-[13px] leading-4 font-black uppercase tracking-[0.6px] text-white">
            Atendimento
          </h2>
          <ul className="mt-3 space-y-3 text-[14px] leading-5">
            <li className="flex items-start gap-3">
              <Clock className="mt-0.5 h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
              <span>
                <span className="block font-black">Segunda a Segunda</span>
                <span className="block font-bold text-white/90"><StoreHoursText /></span>
              </span>
            </li>
            <li className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
              <span className="font-bold">Iacanga - SP e Região</span>
            </li>
            <li className="flex items-center gap-3">
              <Phone className="h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
              <span className="font-bold">(14) 99736-1015</span>
            </li>
            <li className="flex items-start gap-3">
              <Mail className="mt-0.5 h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
              <span className="min-w-0 break-words font-bold">DPO: maraysis9010@gmail.com</span>
            </li>
          </ul>
        </section>

        {/* Dados legais e LGPD recolhidos (Decreto 7.962/2013 e Art. 41 LGPD): continuam no DOM */}
        <details className="group mt-3 rounded-[22px] bg-white text-b-ink shadow-b-card">
          <summary
            className={`b-press flex min-h-[56px] cursor-pointer list-none items-center gap-3 rounded-[22px] px-4 py-3 [&::-webkit-details-marker]:hidden ${RING}`}
          >
            <ShieldCheck className="h-5 w-5 shrink-0 text-b-red" aria-hidden="true" />
            <span className="min-w-0 flex-1">
              <span className="block text-[14px] leading-[18px] font-black">Dados da empresa e privacidade</span>
              <span className="block text-[12px] leading-4 font-bold text-b-ink-secondary">
                <span className="group-open:hidden">Toque para ver</span>
                <span className="hidden group-open:inline">Toque para recolher</span>
              </span>
            </span>
            <ChevronDown
              className="h-5 w-5 shrink-0 text-b-ink-secondary transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
              aria-hidden="true"
            />
          </summary>
          <div className="space-y-4 border-t border-(--b-border) px-4 pt-3.5 pb-4 text-[12.5px] leading-[19px] text-b-ink-secondary">
            <div>
              <p className="mb-1 font-black text-b-ink">Dados da Empresa Controladora (Art. 2º do Decreto 7.962/2013):</p>
              <p>
                Nome Fantasia: <span className="font-bold text-b-ink">BatataTop Delivery</span><br />
                Razão Social: <span className="font-bold text-b-ink">66.599.795 QUEILA LAIS MARQUES DA SILVA</span><br />
                CNPJ: <span className="font-bold text-b-ink">66.599.795/0001-04</span><br />
                Endereço: <span className="font-bold text-b-ink">Rua Carlos Roberto Crepaldi, 120, Sala, Jardim Alvorada, Iacanga - SP, CEP 17187-074</span>
              </p>
            </div>
            <div>
              <p className="mb-1 font-black text-b-ink">Privacidade e Proteção de Dados (Art. 41 LGPD):</p>
              <p>
                Encarregada pelo Tratamento de Dados (DPO): <span className="font-bold text-b-ink">Maraysis Pontes Baraldo</span><br />
                Canal Oficial do DPO:{" "}
                <a
                  href="mailto:maraysis9010@gmail.com"
                  className="rounded font-bold text-b-red underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red"
                >
                  maraysis9010@gmail.com
                </a>
                <br />
                Prazo para resposta a solicitações do titular: até 15 dias úteis (Art. 19, II LGPD).
              </p>
            </div>
          </div>
        </details>

        {/* Links jurídicos sempre visíveis */}
        <nav aria-label="Links jurídicos" className="mt-5 flex flex-wrap items-center justify-center gap-x-1 gap-y-1">
          <Link href="/termos" className={LEGAL_LINK_CLASS}>
            Termos de Uso
          </Link>
          <Link href="/privacidade" className={LEGAL_LINK_CLASS}>
            Privacidade
          </Link>
          <button
            type="button"
            onClick={openCookiePreferences}
            aria-haspopup="dialog"
            className={`${LEGAL_LINK_CLASS} cursor-pointer gap-1`}
          >
            <Cookie className="h-3.5 w-3.5" aria-hidden="true" />
            Preferências de Cookies
          </button>
          <Link href="/reembolso" className={LEGAL_LINK_CLASS}>
            Reembolso &amp; CDC
          </Link>
          <Link href="/excluir-conta" className={LEGAL_LINK_CLASS}>
            Excluir Conta
          </Link>
        </nav>

        <p className="mt-4 text-center text-[11px] leading-4 font-bold tracking-[0.2px] text-white/90">
          © {year} BATATA TOP DELIVERY. TODOS OS DIREITOS RESERVADOS.
        </p>
      </div>
    </div>
  )
}
