"use client"

import { useAuth } from "@/lib/auth-context"
import { StoreHoursText } from "@/components/store-hours-text"
import type { ReactNode } from "react"
import Link from "next/link"
import Image from "next/image"
import {
  BookOpen,
  Clock,
  Heart,
  Home,
  Instagram,
  LogIn,
  Mail,
  MapPin,
  MessageCircle,
  Phone,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  User,
} from "lucide-react"
import { openCookiePreferences } from "@/components/cookie-consent"

// Mesmos dados e links do rodapé anterior (components/footer.tsx) e do rodapé mobile B.
const WHATSAPP_URL = "https://wa.me/5514997361015"
const INSTAGRAM_URL = "https://www.instagram.com/batatatop_1/"

const RING = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-yellow focus-visible:ring-offset-2 focus-visible:ring-offset-b-red"

// Atalho em botão: cartão translúcido sobre o vermelho, ícone numa gota amarela.
const SHORTCUT_CLASS = `flex min-h-[56px] items-center gap-2.5 rounded-[18px] border border-white/20 bg-white/10 px-3 py-2.5 text-left text-white transition-colors hover:bg-white/16 ${RING}`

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
      <span className="block text-[13.5px] leading-[18px] font-black">{title}</span>
      <span className="block truncate text-[11.5px] leading-4 font-bold text-white/85">{hint}</span>
    </span>
  )
}

// Atalho de conta: pílula branca com ícone vermelho.
const ACCOUNT_CLASS = `flex min-h-10 w-full items-center gap-1.5 rounded-full bg-white px-3.5 py-[11px] text-[13px] leading-[18px] font-extrabold text-b-ink shadow-[0_6px_9px_rgb(36_18_10/0.09)] transition-transform hover:-translate-y-px motion-reduce:transition-none ${RING}`

const LEGAL_LINK_CLASS = `rounded text-xs leading-4 font-black uppercase tracking-[0.3px] text-white underline-offset-4 hover:underline ${RING}`

/**
 * Rodapé desktop do redesign B (>= 1024px), fiel ao Figma "rodapé · queijo derretido":
 * queijo escorrendo no topo, marca, atalhos, conta, atendimento, dados legais/LGPD e links jurídicos.
 */
export function FooterDesktopB() {
  const { user } = useAuth()
  const year = new Intl.DateTimeFormat("en-US", { year: "numeric", timeZone: "America/Sao_Paulo" }).format(new Date())

  return (
    <div data-b-footer className="max-lg:hidden relative bg-b-red font-b-body text-white">
      {/* Queijo derretido (sombra laranja + frente amarela), repetido em telas mais largas que 1440px */}
      <div
        aria-hidden="true"
        className="h-[58px] w-full bg-repeat-x"
        style={{
          backgroundImage: "url(/images/b-desktop/queijo-rodape.svg)",
          backgroundSize: "1440px 58px",
          backgroundPosition: "center top",
        }}
      />

      <div className="mx-auto flex w-full max-w-[1440px] flex-col gap-8 px-8 py-9 min-[1440px]:px-20">
        <div className="grid grid-cols-2 gap-8 xl:flex xl:justify-between xl:gap-6">
          {/* Marca */}
          <div className="flex flex-col gap-3.5 xl:w-[300px] xl:min-w-0 xl:shrink">
            <Link
              href="/"
              aria-label="Batata Top - Página Inicial"
              className={`relative block h-[113px] w-[300px] max-w-full rounded-[20px] ${RING}`}
            >
              <Image
                src="/images/batata-top-estendida.png"
                alt="Batata Top Delivery"
                fill
                sizes="300px"
                className="pointer-events-none object-contain object-left"
              />
            </Link>
            <p className="max-w-[300px] text-[15px] leading-[22px] font-bold text-white">
              As melhores batatas recheadas de Iacanga. Qualidade, sabor e entrega rápida na sua porta.
            </p>
          </div>

          {/* Atalhos */}
          <nav aria-label="Atalhos do rodapé" className="flex flex-col gap-3 xl:w-[400px] xl:min-w-0 xl:shrink">
            <h2 className="text-[13px] leading-[18px] font-black uppercase tracking-[0.8px]">Atalhos</h2>
            <Link
              href="/cardapio"
              className={`flex min-h-[54px] items-center justify-between gap-3 rounded-[20px] bg-b-yellow px-[18px] py-4 text-b-ink transition-transform hover:-translate-y-px motion-reduce:transition-none ${RING}`}
            >
              <span className="flex items-center gap-2.5">
                <BookOpen className="h-5 w-5" aria-hidden="true" />
                <span className="text-base leading-[22px] font-black">Ver cardápio</span>
              </span>
              <span className="text-xs leading-4 font-extrabold text-b-ink/75">Batata Recheada</span>
            </Link>
            <ul className="grid grid-cols-2 gap-2.5">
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
          <nav aria-label="Sua Conta" className="flex flex-col gap-2.5 xl:w-[220px] xl:shrink-0">
            <h2 className="text-[13px] leading-[18px] font-black uppercase tracking-[0.8px]">Sua Conta</h2>
            {user ? (
              <Link href="/perfil" prefetch={false} className={ACCOUNT_CLASS}>
                <User className="h-4 w-4 shrink-0 text-b-red" aria-hidden="true" />
                Meu Perfil
              </Link>
            ) : (
              <>
                <Link href="/cadastro" prefetch={false} className={ACCOUNT_CLASS}>
                  <User className="h-4 w-4 shrink-0 text-b-red" aria-hidden="true" />
                  Criar Conta
                </Link>
                <Link href="/login" prefetch={false} className={ACCOUNT_CLASS}>
                  <LogIn className="h-4 w-4 shrink-0 text-b-red" aria-hidden="true" />
                  Fazer Login
                </Link>
              </>
            )}
            <Link href="/meus-dados" prefetch={false} className={ACCOUNT_CLASS}>
              <ShieldCheck className="h-4 w-4 shrink-0 text-b-red" aria-hidden="true" />
              Meus Dados &amp; Privacidade
            </Link>
            <Link href="/checkout" prefetch={false} className={ACCOUNT_CLASS}>
              <ShoppingBag className="h-4 w-4 shrink-0 text-b-red" aria-hidden="true" />
              Sacola / Checkout
            </Link>
          </nav>

          {/* Atendimento */}
          <section aria-label="Atendimento" className="flex flex-col gap-3.5 self-start rounded-[22px] bg-b-red-dark/70 p-5 xl:w-[264px] xl:shrink-0">
            <h2 className="text-[13px] leading-[18px] font-black uppercase tracking-[0.8px]">Atendimento</h2>
            <ul className="flex flex-col gap-3.5 text-sm leading-[19px]">
              <li className="flex items-start gap-3">
                <Clock className="h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
                <span>
                  <span className="block font-black">Segunda a Segunda</span>
                  <span className="block font-bold text-white/90"><StoreHoursText /></span>
                </span>
              </li>
              <li className="flex items-start gap-3">
                <MapPin className="h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
                <span className="font-bold">Iacanga - SP e Região</span>
              </li>
              <li className="flex items-start gap-3">
                <Phone className="h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
                <span className="font-bold">(14) 99736-1015</span>
              </li>
              <li className="flex items-start gap-3">
                <Mail className="h-5 w-5 shrink-0 text-b-yellow" aria-hidden="true" />
                <span className="min-w-0 break-words font-bold">DPO: maraysis9010@gmail.com</span>
              </li>
            </ul>
          </section>
        </div>

        {/* Dados legais e LGPD (Decreto 7.962/2013 e Art. 41 LGPD) */}
        <section
          aria-label="Dados da empresa e privacidade"
          className="flex flex-col gap-3.5 rounded-[22px] bg-white px-6 py-5 text-b-ink shadow-[0_6px_9px_rgb(36_18_10/0.09)]"
        >
          <h2 className="flex items-center gap-3 text-[15px] leading-5 font-black">
            <ShieldCheck className="h-5 w-5 shrink-0 text-b-red" aria-hidden="true" />
            Dados da empresa e privacidade
          </h2>
          <div className="grid grid-cols-2 gap-10 text-[12.5px]">
            <div className="flex flex-col gap-1">
              <p className="font-black leading-[17px]">Dados da Empresa Controladora (Art. 2º do Decreto 7.962/2013):</p>
              <p className="leading-[19px] font-bold text-b-ink-secondary">
                Nome Fantasia: BatataTop Delivery · Razão Social: 66.599.795 QUEILA LAIS MARQUES DA SILVA · CNPJ:
                66.599.795/0001-04 · Endereço: Rua Carlos Roberto Crepaldi, 120, Sala, Jardim Alvorada, Iacanga - SP, CEP
                17187-074
              </p>
            </div>
            <div className="flex flex-col gap-1">
              <p className="font-black leading-[17px]">Privacidade e Proteção de Dados (Art. 41 LGPD):</p>
              <p className="leading-[19px] font-bold text-b-ink-secondary">
                Encarregada pelo Tratamento de Dados (DPO): Maraysis Pontes Baraldo · Canal Oficial do DPO:{" "}
                <a
                  href="mailto:maraysis9010@gmail.com"
                  className="rounded text-b-red underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red"
                >
                  maraysis9010@gmail.com
                </a>{" "}
                · Prazo para resposta a solicitações do titular: até 15 dias úteis (Art. 19, II LGPD).
              </p>
            </div>
          </div>
        </section>

        {/* Links jurídicos e copyright */}
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
          <nav aria-label="Links jurídicos" className="flex flex-wrap items-center gap-x-5 gap-y-2">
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
              className={`${LEGAL_LINK_CLASS} cursor-pointer`}
            >
              Preferências de Cookies
            </button>
            <Link href="/reembolso" className={LEGAL_LINK_CLASS}>
              Reembolso &amp; CDC
            </Link>
            <Link href="/excluir-conta" className={LEGAL_LINK_CLASS}>
              Excluir Conta
            </Link>
          </nav>
          <p className="text-[11px] leading-4 font-bold tracking-[0.2px] text-white/90">
            © {year} BATATA TOP DELIVERY. TODOS OS DIREITOS RESERVADOS.
          </p>
        </div>
      </div>
    </div>
  )
}
