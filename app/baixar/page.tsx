import type { Metadata } from "next"
import { headers } from "next/headers"
import Link from "next/link"
import { ChevronRight, Download, HelpCircle, ShieldCheck, Smartphone, TriangleAlert } from "lucide-react"
import { BAccountHeader } from "@/components/b-account-header"
import { Footer } from "@/components/footer"
import { HeaderWrapper } from "@/components/header-wrapper"
import { OrderSummary } from "@/components/order-summary"

// Único lugar com o endereço do APK: sempre a última versão publicada no GitHub.
const APK_DOWNLOAD_URL = "https://github.com/enzzopontes/batatatop-apk/releases/latest/download/BatataTop.apk"
const APK_SIZE_LABEL = "cerca de 60 MB"

export const metadata: Metadata = {
  title: "Baixar o app - batata top",
  description: "Baixe o app Batata Top para Android e peça sua Batata Recheada em Iacanga - SP.",
}

const INSTALL_STEPS = [
  { title: "Baixe o app", text: "Toque em “Baixar o app para Android” e aguarde o download terminar." },
  { title: "Abra o arquivo", text: "Toque em BatataTop.apk na notificação do download ou na pasta Downloads." },
  {
    title: "Permita a instalação",
    text: "Se o Android pedir, ative “instalar apps desta fonte” somente para o navegador que você usou.",
  },
  { title: "Instale", text: "Volte para o arquivo e toque em “Instalar”." },
  { title: "Desative a permissão", text: "Depois de instalar, desligue “instalar apps desta fonte” do navegador." },
]

const CARD_CLASS = "rounded-[20px] bg-white p-5 shadow-b-card lg:rounded-[24px] lg:p-7"
const PRIMARY_CLASS =
  "b-press flex min-h-[52px] w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-center text-base font-extrabold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red focus-visible:ring-offset-2"

export default async function BaixarPage() {
  const userAgent = (await headers()).get("user-agent") ?? ""
  const isIos = /iPhone|iPad|iPod/i.test(userAgent)

  return (
    <div className="min-h-screen flex flex-col bg-b-cream font-b-body text-b-ink">
      {/* Abaixo de 1024px o topo vermelho substitui o header global; no desktop "contents" mantém o sticky */}
      <div className="max-lg:hidden lg:contents">
        <HeaderWrapper />
      </div>
      <BAccountHeader title="Baixar o app" backHref="/perfil" asHeading={false} />

      <main className="flex-1 px-5 pt-2 pb-24 lg:px-8 lg:pt-12 lg:pb-20">
        <div className="mx-auto max-w-2xl lg:max-w-[1040px]">
          <h1 className="font-b-display text-[28px] leading-9 text-b-ink lg:text-5xl lg:leading-[56px]">
            {isIos ? "Ainda não há app para iPhone" : "App Batata Top para Android"}
          </h1>
          <p className="mt-2 text-sm font-semibold text-b-ink-secondary lg:text-base">
            {isIos
              ? "No iPhone, peça sua Batata Recheada direto por este site."
              : "Peça sua Batata Recheada pelo app. No iPhone ainda não há app: use este site."}
          </p>

          <div className="mt-5 grid gap-4 lg:mt-8 lg:grid-cols-[380px_minmax(0,1fr)] lg:items-start lg:gap-7">
            <div className="space-y-4">
              <section className={CARD_CLASS}>
                <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-b-yellow text-b-ink">
                  <Smartphone className="h-6 w-6" aria-hidden="true" />
                </div>
                {isIos ? (
                  <>
                    <p className="mb-4 text-sm font-semibold text-b-ink-secondary">
                      O app está disponível somente para Android. O pedido pelo site funciona no seu iPhone.
                    </p>
                    <Link href="/cardapio" className={`${PRIMARY_CLASS} bg-b-red text-white`}>
                      Pedir pelo site
                    </Link>
                  </>
                ) : (
                  <>
                    <a href={APK_DOWNLOAD_URL} className={`${PRIMARY_CLASS} bg-b-red text-white`}>
                      <Download className="h-5 w-5 shrink-0" aria-hidden="true" />
                      Baixar o app para Android
                    </a>
                    <p className="mt-3 text-center text-xs font-bold text-b-ink-secondary">
                      Arquivo BatataTop.apk, {APK_SIZE_LABEL}
                    </p>
                  </>
                )}
              </section>

              {!isIos && (
                <div className="flex gap-3 rounded-[20px] bg-[#FFF0C2] p-4">
                  <ShieldCheck className="h-5 w-5 shrink-0 text-b-red" aria-hidden="true" />
                  <p className="text-sm font-semibold">
                    <strong className="font-black">Baixe só por este site.</strong> Não instale arquivos do Batata Top
                    recebidos por mensagem ou encontrados em outras páginas.
                  </p>
                </div>
              )}

              <Link
                href="/ajuda"
                className="b-press flex min-h-16 items-center gap-3.5 rounded-[20px] bg-white px-4 py-2.5 shadow-b-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-b-red"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#FFE7A1] text-b-red">
                  <HelpCircle className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-extrabold">Precisa de ajuda?</span>
                  <span className="block text-[13px] font-semibold text-b-ink-secondary">Central de ajuda e contato</span>
                </span>
                <ChevronRight className="h-4 w-4 shrink-0 text-b-ink-secondary" aria-hidden="true" />
              </Link>
            </div>

            {!isIos && (
              <div className="space-y-4">
                <section aria-labelledby="como-instalar" className={CARD_CLASS}>
                  <h2 id="como-instalar" className="font-b-display text-xl lg:text-2xl">
                    Como instalar
                  </h2>
                  <ol className="mt-4 space-y-4">
                    {INSTALL_STEPS.map((step, index) => (
                      <li key={step.title} className="flex gap-3.5">
                        <span
                          aria-hidden="true"
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-b-yellow text-sm font-black"
                        >
                          {index + 1}
                        </span>
                        <div className="min-w-0">
                          <h3 className="text-[15px] font-extrabold">{step.title}</h3>
                          <p className="text-sm font-semibold text-b-ink-secondary">{step.text}</p>
                        </div>
                      </li>
                    ))}
                  </ol>
                </section>

                <div className="flex gap-3 rounded-[20px] border border-b-border bg-white p-4">
                  <TriangleAlert className="h-5 w-5 shrink-0 text-b-red" aria-hidden="true" />
                  <p className="text-sm font-semibold text-b-ink-secondary">
                    O Android pode mostrar um alerta porque o app não vem da Play Store.
                  </p>
                </div>
              </div>
            )}
          </div>
        </div>
      </main>

      <Footer />
      <OrderSummary />
    </div>
  )
}
