import { HeaderWrapper } from "@/components/header-wrapper"
import { StoreHoursText } from "@/components/store-hours-text"
import { Footer } from "@/components/footer"
import { OrderSummary } from "@/components/order-summary"
import { Clock, Truck, Heart, Star, MapPin, Utensils, Trophy } from "lucide-react"
import { productsManager } from "@/lib/products-db"
import Image from "next/image"
import { MeltDrips } from "@/components/melt-drips"
import { createServiceRoleClient } from "@/lib/supabase/service"

// Renderiza a cada abertura para o total de pedidos entregues estar sempre atual
export const dynamic = "force-dynamic"

// Total de pedidos entregues, sem os da conta admin (testes). Visitantes (user_id nulo) contam.
// Roda só no servidor (service role) e expõe apenas o número. Retorna null se a consulta falhar.
async function getDeliveredOrdersCount(): Promise<number | null> {
  try {
    const supabase = createServiceRoleClient()

    const { data: admins, error: adminsError } = await supabase
      .from("profiles")
      .select("id")
      .eq("role", "admin")
    if (adminsError) throw adminsError

    let query = supabase
      .from("orders")
      .select("id", { count: "exact", head: true })
      .eq("status", "delivered")
    if (admins.length > 0) {
      query = query.or(`user_id.is.null,user_id.not.in.(${admins.map((a) => a.id).join(",")})`)
    }

    const { count, error } = await query
    if (error) throw error
    return count
  } catch (error) {
    console.error("Erro ao contar pedidos entregues:", error)
    return null
  }
}

export default async function SobrePage() {
  // Busca o produto Nº1 dinamicamente do ranking do Supabase
  const mostRequestedData = await productsManager.getMostRequestedProduct()
  const topProduct = mostRequestedData.product
  const deliveredCount = await getDeliveredOrdersCount()

  return (
    <div className="min-h-screen flex flex-col bg-white max-lg:bg-b-cream max-lg:font-b-body lg:bg-b-cream lg:font-b-body">
      <HeaderWrapper />
      <main className="flex-1">
        {/* Redesign B desktop (>= 1024px, Figma 67:1678): hero creme + cartões. Dados vêm do banco (ranking e pedidos entregues). */}
        <div className="max-lg:hidden mx-auto w-full max-w-[1344px] px-8 pt-14 pb-20">
          {/* Hero: texto à esquerda, campeã de vendas à direita */}
          <section className="grid grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_520px] items-center gap-12">
            <div>
              <span className="inline-flex h-[26px] items-center rounded-full bg-b-red px-3 text-[12px] font-extrabold text-white">
                Nossa História
              </span>
              <h1 className="mt-5 font-b-display text-[64px] leading-[68px] tracking-[-0.5px] text-b-ink">
                Muito Prazer,
                <br />
                batata top!
              </h1>
              <p className="mt-5 max-w-[680px] text-[18px] leading-[27px] font-semibold text-b-ink-secondary">
                Paixão por batatas recheadas há mais de 4 anos, levando o melhor sabor de Iacanga direto para sua mesa.
              </p>
            </div>
            {topProduct && (
              <div className="rounded-[24px] bg-b-red p-5 shadow-b-card">
                {mostRequestedData.totalOrders > 0 && (
                  <p className="mb-3 text-[11px] font-black uppercase tracking-[2.5px] text-b-yellow">Campeã de Vendas</p>
                )}
                <div className="relative h-[318px] overflow-hidden rounded-[16px] bg-b-cream-dark">
                  <Image
                    src={topProduct.image}
                    alt={`Nossa Batata Recheada Nº1: ${topProduct.name}`}
                    fill
                    sizes="480px"
                    className="object-cover"
                  />
                </div>
                <h2 className="mt-4 font-b-display text-[28px] leading-8 text-white">{topProduct.name}</h2>
              </div>
            )}
          </section>

          {/* O segredo + selos */}
          <section className="mt-7 grid grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_360px] items-start gap-7">
            <div className="rounded-[24px] bg-white p-7 shadow-b-card">
              <h2 className="font-b-display text-[36px] leading-[42px] tracking-[-0.3px] text-b-ink">O Segredo está no Carinho</h2>
              <p className="mt-4 text-[15px] leading-[22px] font-semibold text-b-ink-secondary">
                A batata top nasceu da paixão por criar as melhores batatas recheadas de Iacanga. Trabalhamos com dedicação para oferecer produtos de qualidade, sempre frescos e preparados com muito carinho para nossos clientes.
              </p>
              <p className="mt-4 text-[15px] leading-[22px] font-semibold text-b-ink-secondary">
                Cada batata é cuidadosamente selecionada e preparada na hora. Nossos recheios generosos e saborosos fazem a diferença, e nosso compromisso é garantir que cada pedido chegue quentinho e delicioso até você.
              </p>
              <div className="mt-6 flex items-end gap-12">
                <div>
                  <p className="font-b-display text-[36px] leading-10 text-b-red">4+</p>
                  <p className="mt-1 text-[11px] font-black uppercase tracking-[0.4px] text-b-ink-muted">Anos de Sabor</p>
                </div>
                {deliveredCount !== null && (
                  <div>
                    <p className="font-b-display text-[36px] leading-10 text-b-red">{deliveredCount.toLocaleString("pt-BR")}</p>
                    <p className="mt-1 text-[11px] font-black uppercase tracking-[0.4px] text-b-ink-muted">Pedidos Entregues</p>
                  </div>
                )}
              </div>
            </div>
            <div className="space-y-4">
              {mostRequestedData.totalOrders > 0 && (
                <div className="rounded-[20px] bg-white px-5 py-5 shadow-b-card">
                  <p className="text-[11px] font-black uppercase leading-none text-b-red">Ranking Real</p>
                  <p className="mt-2 text-[16px] font-extrabold text-b-ink">Nº 1 da Casa</p>
                </div>
              )}
              <div className="rounded-[20px] bg-white px-5 py-5 shadow-b-card">
                <p className="text-[16px] font-extrabold text-b-ink">Qualidade 5 Estrelas</p>
                <p className="mt-1 text-[13px] font-semibold text-b-ink-secondary">Avaliação dos clientes</p>
              </div>
            </div>
          </section>

          {/* Diferenciais */}
          <section className="mt-7 grid grid-cols-3 gap-5">
            {[
              { title: "Feito com Amor", text: "Cada batata é preparada como se fosse para nossa própria família. O ingrediente principal é sempre o carinho." },
              { title: "Sempre Fresco", text: "Trabalhamos apenas com ingredientes selecionados e frescos. Nada de congelados genéricos por aqui!" },
              { title: "Entrega Rápida", text: "Nossa logística é focada em garantir que sua batata chegue quentinha e com o queijo derretendo." },
            ].map((card) => (
              <div key={card.title} className="rounded-[24px] bg-white p-7 shadow-b-card">
                <div aria-hidden="true" className="h-1.5 w-10 rounded-full bg-b-yellow" />
                <h3 className="mt-4 font-b-display text-[24px] leading-[30px] text-b-ink">{card.title}</h3>
                <p className="mt-2 text-[14px] leading-[21px] font-semibold text-b-ink-secondary">{card.text}</p>
              </div>
            ))}
          </section>

          {/* Onde estamos */}
          <section className="mt-7 rounded-[24px] bg-b-red px-7 py-7 text-white shadow-b-card">
            <h2 className="font-b-display text-[30px] leading-9">Onde estamos?</h2>
            <p className="mt-2 text-[16px] font-extrabold">Rua Carlos Roberto Crepaldi, 120</p>
            <p className="mt-1.5 text-[15px] font-semibold text-white/90">Centro, Iacanga - SP (Portão de ferro preto)</p>
            <p className="mt-2 text-[15px] font-extrabold text-b-yellow">Horário de Funcionamento: Segunda a Segunda · <StoreHoursText /></p>
          </section>
        </div>

        {/* Redesign B (< 1024px): layout mobile mantido como estava */}
        <div className="lg:hidden">
        {/* HERO DA PÁGINA SOBRE */}
        <section className="relative py-20 lg:py-32 max-lg:pt-10 max-lg:pb-8 overflow-hidden bg-gradient-to-br from-[#F4B400] via-[#E3A008] to-[#D48A00] max-lg:bg-none max-lg:bg-b-red lg:bg-none lg:bg-b-red lg:pt-16 lg:pb-20">
          <div className="absolute inset-0 opacity-10 hidden">
            <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/food.png')] opacity-20" />
          </div>
          <div className="container mx-auto px-4 relative z-10">
            <div className="max-w-3xl mx-auto text-center space-y-6">
              <div className="inline-flex items-center gap-2 bg-[#1F1B16]/12 border border-[#1F1B16]/20 lg:border-b-ink/20 backdrop-blur-sm text-[#1F1B16] lg:bg-white/16 lg:border-0 lg:text-b-yellow lg:font-black lg:uppercase lg:text-xs lg:tracking-[0.4px] px-4 py-2 rounded-full text-sm font-extrabold max-lg:bg-white/16 max-lg:border-0 max-lg:text-b-yellow max-lg:font-black max-lg:uppercase max-lg:text-xs max-lg:tracking-[0.4px]">
                <Heart className="h-4 w-4 fill-[#C1440E] text-[#C1440E] lg:fill-b-yellow lg:text-b-yellow max-lg:fill-b-yellow max-lg:text-b-yellow" />
                Nossa História
              </div>
              <h1 className="text-5xl font-black text-[#1F1B16] lg:font-b-display lg:text-[64px] lg:leading-[72px] lg:text-white tracking-tight max-lg:font-b-display max-lg:text-[38px] max-lg:leading-[44px] max-lg:text-white">
                Muito Prazer, <br /> Somos a{" "}
                <span className="inline-block bg-[#1F1B16] text-[#FEF8EC] lg:bg-b-yellow lg:text-b-ink lg:mt-2 px-4 py-1 rounded-2xl shadow-sm max-lg:bg-b-yellow max-lg:text-b-ink max-lg:shadow-b-tag max-lg:mt-1">
                  batata top!
                </span>
              </h1>
              <p className="text-xl text-[#2C241B] lg:text-white/90 font-semibold max-w-2xl mx-auto leading-relaxed max-lg:text-base max-lg:leading-[23px] max-lg:text-white/90">
                Paixão por batatas recheadas há mais de 4 anos, levando o melhor sabor de Iacanga direto para sua mesa.
              </p>
            </div>
          </div>
          {/* ONDA DECORATIVA */}
          <div className="absolute bottom-0 left-0 w-full overflow-hidden leading-[0] rotate-180 hidden">
            <svg viewBox="0 0 1200 120" preserveAspectRatio="none" className="relative block w-[calc(100%+1.3px)] h-[60px] fill-white">
              <path d="M321.39,56.44c58-10.79,114.16-30.13,172-41.86,82.39-16.72,168.19-17.73,250.45-.39C823.78,31,906.67,72,985.66,92.83c70.05,18.48,146.53,26.09,214.34,3V0H0V27.35A600.21,600.21,0,0,0,321.39,56.44Z"></path>
            </svg>
          </div>
        </section>
        {/* Redesign B (< 1024px): queijo escorrendo sob o topo vermelho */}
        <div aria-hidden="true" className="lg:hidden bg-b-cream">
          <MeltDrips band={8} variant="hero" />
        </div>

        {/* CONTEÚDO PRINCIPAL */}
        <section className="py-20 bg-white lg:bg-b-cream lg:pt-14 overflow-hidden max-lg:bg-b-cream max-lg:pt-4 max-lg:pb-14">
          <div className="container mx-auto px-4 max-w-5xl max-lg:px-5">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-16 items-center mb-24 max-lg:mb-20">
              <div className="space-y-8">
                <div className="space-y-4">
                  <h2 className="text-3xl lg:text-4xl font-black text-gray-900 lg:text-b-ink lg:font-b-display max-lg:font-b-display max-lg:text-[28px] max-lg:leading-[34px] max-lg:text-b-ink">
                    O Segredo está no <span className="text-yellow-500 lg:text-b-red max-lg:text-b-red">Carinho</span>
                  </h2>
                  <div className="w-20 h-2 bg-yellow-500 lg:bg-b-yellow rounded-full max-lg:bg-b-yellow" />
                </div>
                
                <div className="prose prose-lg text-gray-600 lg:text-b-ink-secondary space-y-6 max-lg:text-b-ink-secondary">
                  <p className="text-lg leading-relaxed max-lg:text-base max-lg:leading-[23px] max-lg:font-semibold">
                    A <span className="font-bold text-gray-800 lg:text-b-ink max-lg:font-black max-lg:text-b-ink">batata top</span> nasceu da paixão por criar as melhores batatas recheadas de Iacanga. Trabalhamos com dedicação para oferecer produtos de qualidade, sempre frescos e preparados com muito carinho para nossos clientes.
                  </p>
                  <p className="text-lg leading-relaxed max-lg:text-base max-lg:leading-[23px] max-lg:font-semibold">
                    Cada batata é cuidadosamente selecionada e preparada na hora. Nossos recheios generosos e saborosos fazem a diferença, e nosso compromisso é garantir que cada pedido chegue quentinho e delicioso até você.
                  </p>
                </div>

                <div className="flex items-center gap-6 pt-4">
                  <div className="flex flex-col items-center">
                    <span className="text-4xl font-black text-yellow-500 lg:text-b-red max-lg:font-b-display max-lg:text-b-red">4+</span>
                    <span className="text-xs font-bold text-gray-400 lg:text-b-ink-muted uppercase max-lg:font-black max-lg:text-b-ink-muted">Anos de Sabor</span>
                  </div>
                  {deliveredCount !== null && (
                    <>
                      <div className="w-px h-12 bg-gray-100 lg:bg-b-cream-dark max-lg:bg-b-border" />
                      <div className="flex flex-col items-center">
                        <span className="text-4xl font-black text-yellow-500 lg:text-b-red max-lg:font-b-display max-lg:text-b-red">{deliveredCount.toLocaleString("pt-BR")}</span>
                        <span className="text-xs font-bold text-gray-400 lg:text-b-ink-muted uppercase max-lg:font-black max-lg:text-b-ink-muted">Pedidos Entregues</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              <div className="relative">
                <div className="space-y-6">
                  <div className="aspect-square rounded-3xl overflow-hidden shadow-2xl rotate-3 hover:rotate-0 transition-transform duration-500 border-8 border-white bg-gray-100 lg:bg-b-cream-dark relative">
                    {/* FOTO DINÂMICA DO PRODUTO Nº1 */}
                    <Image 
                      src={topProduct.image} 
                      alt={`Nossa Batata Recheada Nº1: ${topProduct.name}`} 
                      fill
                      className="object-cover"
                    />
                    
                    {/* OVERLAY COM NOME DO PRODUTO */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent flex flex-col justify-end p-8">
                      <p className="text-yellow-400 font-black text-xs uppercase tracking-[0.3em] mb-1 max-lg:text-b-yellow">Campeã de Vendas</p>
                    </div>
                  </div>
                  
                  {/* NOME DO PRODUTO ABAIXO DA FOTO */}
                  <div className="text-center lg:text-left pl-4">
                    <h3 className="text-3xl font-black text-gray-900 lg:text-b-ink uppercase tracking-tighter leading-none mb-2 max-lg:font-b-display max-lg:normal-case max-lg:tracking-[-0.3px] max-lg:text-[26px] max-lg:leading-8 max-lg:text-b-ink">
                      {topProduct.name}
                    </h3>
                    <p className="text-gray-500 lg:text-b-ink-secondary font-medium line-clamp-2 max-lg:font-semibold max-lg:text-b-ink-secondary">
                      {topProduct.description}
                    </p>
                  </div>
                </div>

                {/* FLOATING BADGE Nº1 */}
                <div className="absolute -top-6 right-2 lg:-right-6 bg-white p-4 rounded-2xl shadow-2xl border border-yellow-100 animate-bounce duration-[3000ms]">
                  <div className="flex items-center gap-3">
                    <div className="bg-yellow-400 lg:bg-b-red p-2 rounded-xl text-white max-lg:bg-b-red max-lg:rounded-full">
                      <Trophy className="h-6 w-6 fill-current" />
                    </div>
                    <div>
                      <p className="text-[10px] font-black text-yellow-600 lg:text-b-red uppercase leading-none max-lg:text-b-red">Ranking Real</p>
                      <p className="text-sm font-black text-gray-900 lg:text-b-ink">Nº 1 da Casa</p>
                    </div>
                  </div>
                </div>

                {/* FLOATING BADGE QUALIDADE */}
                <div className="absolute -bottom-6 left-2 lg:-bottom-12 lg:-left-6 bg-white p-5 lg:p-6 rounded-2xl shadow-xl border border-gray-50">
                  <div className="flex items-center gap-3">
                    <div className="bg-yellow-100 lg:bg-b-yellow p-3 rounded-xl text-yellow-600 lg:text-b-ink max-lg:bg-[#FFE7A1] max-lg:text-b-red max-lg:rounded-full">
                      <Star className="h-6 w-6 fill-current" />
                    </div>
                    <div>
                      <p className="text-sm font-black text-gray-800 lg:text-b-ink">Qualidade 5 Estrelas</p>
                      <p className="text-xs text-gray-500 lg:text-b-ink-secondary">Avaliação dos clientes</p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* DIFERENCIAIS EM CARDS PREMIUM */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 max-lg:gap-4">
              <div className="group bg-gray-50 lg:bg-white lg:shadow-b-card lg:rounded-[28px] p-8 rounded-3xl border border-transparent hover:border-yellow-200 hover:bg-white hover:shadow-xl transition-all duration-300 max-lg:bg-white max-lg:p-5 max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card max-lg:hover:shadow-b-card">
                <div className="w-16 h-16 rounded-2xl bg-red-100 text-red-600 lg:bg-b-yellow lg:text-b-ink flex items-center justify-center mb-6 group-hover:scale-110 transition-transform max-lg:w-12 max-lg:h-12 max-lg:mb-3 max-lg:rounded-full max-lg:bg-[#FFE7A1] max-lg:text-b-red">
                  <Heart className="h-8 w-8 fill-current max-lg:h-6 max-lg:w-6" />
                </div>
                <h3 className="font-black text-xl mb-3 text-gray-900 lg:text-b-ink max-lg:font-b-display max-lg:text-lg max-lg:leading-[23px] max-lg:mb-1.5 max-lg:text-b-ink">Feito com Amor</h3>
                <p className="text-gray-500 lg:text-b-ink-secondary leading-relaxed max-lg:text-[14px] max-lg:leading-5 max-lg:font-semibold max-lg:text-b-ink-secondary">
                  Cada batata é preparada como se fosse para nossa própria família. O ingrediente principal é sempre o carinho.
                </p>
              </div>

              <div className="group bg-gray-50 lg:bg-white lg:shadow-b-card lg:rounded-[28px] p-8 rounded-3xl border border-transparent hover:border-yellow-200 hover:bg-white hover:shadow-xl transition-all duration-300 max-lg:bg-white max-lg:p-5 max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card max-lg:hover:shadow-b-card">
                <div className="w-16 h-16 rounded-2xl bg-yellow-100 text-yellow-600 lg:bg-b-yellow lg:text-b-ink flex items-center justify-center mb-6 group-hover:scale-110 transition-transform max-lg:w-12 max-lg:h-12 max-lg:mb-3 max-lg:rounded-full max-lg:bg-[#FFE7A1] max-lg:text-b-red">
                  <Utensils className="h-8 w-8 max-lg:h-6 max-lg:w-6" />
                </div>
                <h3 className="font-black text-xl mb-3 text-gray-900 lg:text-b-ink max-lg:font-b-display max-lg:text-lg max-lg:leading-[23px] max-lg:mb-1.5 max-lg:text-b-ink">Sempre Fresco</h3>
                <p className="text-gray-500 lg:text-b-ink-secondary leading-relaxed max-lg:text-[14px] max-lg:leading-5 max-lg:font-semibold max-lg:text-b-ink-secondary">
                  Trabalhamos apenas com ingredientes selecionados e frescos. Nada de congelados genéricos por aqui!
                </p>
              </div>

              <div className="group bg-gray-50 lg:bg-white lg:shadow-b-card lg:rounded-[28px] p-8 rounded-3xl border border-transparent hover:border-yellow-200 hover:bg-white hover:shadow-xl transition-all duration-300 max-lg:bg-white max-lg:p-5 max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card max-lg:hover:shadow-b-card">
                <div className="w-16 h-16 rounded-2xl bg-green-100 text-green-600 lg:bg-b-yellow lg:text-b-ink flex items-center justify-center mb-6 group-hover:scale-110 transition-transform max-lg:w-12 max-lg:h-12 max-lg:mb-3 max-lg:rounded-full max-lg:bg-[#FFE7A1] max-lg:text-b-red">
                  <Truck className="h-8 w-8 max-lg:h-6 max-lg:w-6" />
                </div>
                <h3 className="font-black text-xl mb-3 text-gray-900 lg:text-b-ink max-lg:font-b-display max-lg:text-lg max-lg:leading-[23px] max-lg:mb-1.5 max-lg:text-b-ink">Entrega Rápida</h3>
                <p className="text-gray-500 lg:text-b-ink-secondary leading-relaxed max-lg:text-[14px] max-lg:leading-5 max-lg:font-semibold max-lg:text-b-ink-secondary">
                  Nossa logística é focada em garantir que sua batata chegue quentinha e com o queijo derretendo.
                </p>
              </div>
            </div>

            {/* ONDE ESTAMOS - CORES AJUSTADAS */}
            <div className="mt-24 p-8 lg:p-12 bg-gray-900 lg:bg-b-red lg:border-0 lg:rounded-[32px] lg:shadow-b-card rounded-[40px] text-white relative overflow-hidden border-4 border-yellow-500/20 max-lg:mt-14 max-lg:bg-b-red max-lg:rounded-[20px] max-lg:border-0 max-lg:shadow-b-card">
              <div className="absolute top-0 right-0 w-64 h-64 bg-yellow-500/10 rounded-full blur-3xl max-lg:bg-b-yellow/15" />
              <div className="relative z-10 flex flex-col lg:flex-row items-center justify-between gap-8">
                <div className="space-y-4 text-center lg:text-left">
                  <h2 className="text-3xl lg:text-4xl font-black lg:font-b-display max-lg:font-b-display max-lg:text-[28px] max-lg:leading-[34px]">Onde estamos?</h2>
                  <div className="space-y-2">
                    <p className="text-yellow-500 lg:text-b-yellow font-bold flex items-center justify-center lg:justify-start gap-2 max-lg:text-b-yellow max-lg:font-extrabold">
                      <MapPin className="h-5 w-5" />
                      Rua Carlos Roberto Crepaldi, 120
                    </p>
                    <p className="text-gray-400 lg:text-white/85 font-medium ml-7 max-lg:text-white/85 max-lg:font-semibold">
                      Centro, Iacanga - SP (Portão de ferro preto)
                    </p>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row gap-4">
                  <div className="bg-white/5 lg:bg-white/12 lg:border-0 backdrop-blur-md p-6 rounded-2xl border border-white/10 text-center max-lg:bg-white/12 max-lg:border-0 max-lg:rounded-[14px]">
                    <p className="text-xs font-bold text-yellow-500 lg:text-b-yellow uppercase mb-2 tracking-widest max-lg:text-b-yellow max-lg:font-black">Horário de Funcionamento</p>
                    <p className="font-black text-xl">Segunda a Segunda</p>
                    <p className="text-gray-400 lg:text-white/85 max-lg:text-white/85 max-lg:font-semibold"><StoreHoursText /></p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        </div>
      </main>
      <Footer />
      <OrderSummary />
    </div>
  )
}
