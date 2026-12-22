"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import { FileText, Plus } from "lucide-react";
import { AcessoNegocioForm } from "@/components/acesso-negocio-form";
import { useAviso } from "@/components/aviso";
import { BackLink } from "@/components/back-link";
import { BotaoExcluir } from "@/components/botao-excluir";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Fab } from "@/components/fab";
import { ComissaoForm } from "@/components/comissao-form";
import { ListaGados } from "@/components/lista-gados";
import { NegocioCarrossel } from "@/components/negocio-carrossel";
import { CaminhaoEditDialog } from "@/components/pesagem/caminhao-form";
import { ListaCaminhoes } from "@/components/pesagem/lista-caminhoes";
import { TipoNegocioForm } from "@/components/tipo-negocio-form";
import { cn } from "@/lib/utils";
import { modoDoNegocio } from "@/lib/comissao";
import { deleteNegocio } from "@/lib/api/negocios";
import type { PesagemBalancao } from "@/lib/api/types";
import { gerarRomaneios, type TipoRelatorio } from "@/lib/relatorio-romaneio";
import { useEntregarRelatorio } from "@/components/previa-relatorio";
import { negocioParaRomaneio } from "@/lib/flows/romaneio-local";
import { useNegocioComPendencias } from "@/lib/flows/use-negocio-com-pendencias";
import { useCompradoresPendentes, useFazendasPendentes, usePecuaristasPendentes } from "@/lib/offline/pendentes";
import { mensagemDeErro } from "@/lib/offline/rede";
import { BotaoOlhoComissao, useExibicaoComissao, useUsuario } from "@/lib/permissoes";
import styles from "./page.module.css";

/**
 * Detalhe do negócio, a mesma tela para Admin e Normal (ambos geram relatórios). O Normal
 * não vê nem altera a comissão, não exclui e não muda responsável/visualização; a API só lhe
 * devolve os negócios liberados para ele (os demais, 404).
 * Usado por /negocios/[id] e por /negocios/detalhe?id=… (negócio criado offline).
 */
export function NegocioDetalhe({ negocioId }: { negocioId: number }) {
  // Perfil ainda não lido: nada, para não mostrar ao Normal, por um instante, o que é do Admin.
  const usuario = useUsuario();
  if (!usuario) return null;
  return <NegocioDetalheCompleto negocioId={negocioId} />;
}

function NegocioDetalheCompleto({ negocioId }: { negocioId: number }) {
  const router = useRouter();
  const { negocio, erro, recarregar, idReal } = useNegocioComPendencias(negocioId);

  // Negócio criado offline que acabou de sincronizar: passa para o endereço definitivo.
  React.useEffect(() => {
    if (idReal) router.replace(`/negocios/${idReal}`);
  }, [idReal, router]);

  const [gerandoRelatorio, setGerandoRelatorio] = React.useState(false);
  const avisar = useAviso();
  const entregarRelatorio = useEntregarRelatorio();
  // Cadastros ainda na fila: completam o romaneio de um negócio criado offline.
  const fazendasPendentes = useFazendasPendentes();
  const pecuaristasPendentes = usePecuaristasPendentes();
  const compradoresPendentes = useCompradoresPendentes();

  // Comissão: "-" para Normal; para Admin começa escondida e o olho revela.
  const comissao = useExibicaoComissao();
  const porCabeca = negocio?.modalidade === "cabeca";
  const porCaminhao = negocio?.modalidade === "balancao";
  // Caminhão aberto no modal de edição (modalidade "balancao").
  const [caminhaoEmEdicao, setCaminhaoEmEdicao] = React.useState<PesagemBalancao | null>(null);
  const sincronizado = (negocio?.negocio_id ?? 0) > 0;

  // Filtro dos chips do carrossel: 0 = "Geral", i = i-ésimo lote.
  const [filtro, setFiltro] = React.useState(0);
  const lotes = negocio?.lotes ?? [];
  const loteFiltrado = filtro > 0 ? (lotes[Math.min(filtro, lotes.length) - 1] ?? null) : null;
  // Lotes ou cabeças ainda na fila offline seriam enviados a um negócio que não existe mais.
  const temPendencias = lotes.some(
    (lote) => lote.pendente || [...lote.gados, ...lote.pesagens_balancao].some((pesagem) => pesagem.pendente),
  );

  // Na aba "Geral" o botão pergunta qual documento gerar; num lote, gera direto o romaneio dele.
  const [escolhaRelatorioAberta, setEscolhaRelatorioAberta] = React.useState(false);

  function handleBotaoRelatorio() {
    if (loteFiltrado) void handleGerarRelatorio("romaneio");
    else setEscolhaRelatorioAberta(true);
  }

  async function handleGerarRelatorio(tipo: TipoRelatorio) {
    if (!negocio) return;
    setEscolhaRelatorioAberta(false);
    setGerandoRelatorio(true);
    try {
      // O que está na tela, inclusive o que ainda está na fila offline (valores estimados).
      // Com um lote selecionado nos chips, o romaneio sai só com ele.
      const loteId = loteFiltrado?.lote_id;
      const dados = await negocioParaRomaneio(negocio, {
        fazendas: fazendasPendentes,
        pecuaristas: pecuaristasPendentes,
        compradores: compradoresPendentes,
      });
      const { avisos, ...relatorio } = await gerarRomaneios(
        [dados],
        dados.fazenda ? { [dados.fazenda_id]: dados.fazenda } : {},
        { loteId, tipo },
      );
      entregarRelatorio(relatorio);
      for (const aviso of avisos) avisar(aviso, "aviso");
    } catch (err) {
      avisar(mensagemDeErro(err, "Erro ao gerar relatório."), "aviso");
    } finally {
      setGerandoRelatorio(false);
    }
  }

  return (
    <div className={cn("page-wide", styles.page, "pt-safe")}>
      <div className="page-header-acoes">
        <BackLink href="/negocios" />
        {/* Olho e exclusão só para Admin (a API também recusa a exclusão com 403). */}
        {comissao.admin ? (
          <div className="page-header-botoes">
            <BotaoOlhoComissao visivel={comissao.visivel} onAlternar={comissao.alternar} />
            {negocio ? (
              <BotaoExcluir
                descricao={`este negócio, com todos os lotes e ${porCaminhao ? "caminhões" : "cabeças"}`}
                excluir={() => deleteNegocio(negocio.negocio_id)}
                destino="/negocios"
                bloqueio={!sincronizado || temPendencias ? "Disponível após a sincronização" : null}
              />
            ) : null}
          </div>
        ) : null}
      </div>

      {!negocio && !erro ? <div className="state-box glass-panel">Carregando negócio...</div> : null}

      {erro && !negocio ? (
        <div className="state-box state-error glass-panel">
          {erro}
          <div>
            <Button className="retry-button" variant="brand" onClick={() => recarregar()}>
              Tentar novamente
            </Button>
          </div>
        </div>
      ) : null}

      {negocio ? (
        <>
          <NegocioCarrossel
            negocio={negocio}
            fazenda={negocio.fazenda ?? null}
            comissao={comissao.exibicao}
            ativo={filtro}
            onAtivoChange={setFiltro}
            cabecasNoQuadro={false}
          />

          {sincronizado ? (
            <TipoNegocioForm
              key={negocio.tipo_negocio}
              negocioId={negocio.negocio_id}
              tipoNegocio={negocio.tipo_negocio}
              onUpdated={() => recarregar()}
            />
          ) : null}

          {/* Responsável e visualização (Público/Privado): só Admin, negócio já no servidor. */}
          {sincronizado && comissao.admin ? (
            <AcessoNegocioForm
              key={`${negocio.responsavel_id}-${negocio.status_visualizacao}`}
              negocio={negocio}
              onUpdated={() => recarregar()}
            />
          ) : null}

          {/* Normal não vê nem altera a comissão (a API também ignora o que ele enviar). */}
          {comissao.admin ? (
            <ComissaoForm
              negocioId={negocio.negocio_id}
              porcentagem={negocio.porcentagem_comissao}
              comissao={negocio.comissao}
              modo={modoDoNegocio(negocio)}
              tipoGado={negocio.tipo_gado}
              modalidade={negocio.modalidade}
              valorTotal={negocio.valor_total_bruto}
              pesoTotalQuilos={negocio.peso_total_quilos}
              // Na fila desde a versão anterior: o valor foi digitado como percentual.
              revisar={
                !sincronizado && negocio.porcentagem_comissao !== null && modoDoNegocio(negocio) === "por_arroba"
              }
              visivel={comissao.visivel}
              onUpdated={() => recarregar()}
            />
          ) : null}

          {/* Cabeças do filtro ativo ("Geral" = todas). Negócios "cabeca" não têm pesagem. */}
          {porCabeca ? null : porCaminhao ? (
            <ListaCaminhoes lotes={lotes} loteFiltrado={loteFiltrado} onCaminhaoClick={setCaminhaoEmEdicao} />
          ) : (
            <ListaGados negocioId={negocio.negocio_id} lotes={lotes} loteFiltrado={loteFiltrado} editavel />
          )}
          <CaminhaoEditDialog
            caminhao={caminhaoEmEdicao}
            negocio={negocio}
            lotes={lotes}
            onClose={() => setCaminhaoEmEdicao(null)}
            onSaved={recarregar}
          />
        </>
      ) : null}

      <Fab
        icon={FileText}
        label="Gerar relatório"
        onClick={handleBotaoRelatorio}
        disabled={gerandoRelatorio || !negocio}
        disabledTitle={gerandoRelatorio ? "Gerando relatório..." : "Carregando negócio..."}
      />

      <Dialog open={escolhaRelatorioAberta} onOpenChange={setEscolhaRelatorioAberta} title="Gerar relatório">
        <div className={styles.escolhaRelatorio}>
          <Button type="button" variant="brand" size="xl" onClick={() => handleGerarRelatorio("romaneio")}>
            Gerar Romaneio Geral
          </Button>
          <Button type="button" variant="brand" size="xl" onClick={() => handleGerarRelatorio("fechamento")}>
            Gerar Fechamento de Negociação
          </Button>
        </div>
      </Dialog>

      {/* Segundo botão: sem lote (cadastro interrompido antes dos lotes, por quem quer que o
          tenha começado), leva aos lotes do negócio; com lote, à pesagem ("cabeca" não tem).
          Ainda não sincronizado: essas telas são rotas por id, que não abrem offline. */}
      {negocio && sincronizado && negocio.lotes.length === 0 ? (
        <Fab
          icon={Plus}
          label={porCabeca ? "Informar lote único" : "Adicionar lote"}
          href={`/negocios/${negocio.negocio_id}/lotes`}
          stacked
        />
      ) : null}
      {negocio && sincronizado && !porCabeca && negocio.lotes.length > 0 ? (
        <Fab
          icon={Plus}
          label={porCaminhao ? "Adicionar caminhão" : "Adicionar gado"}
          href={`/negocios/${negocio.negocio_id}/gado/novo`}
          stacked
        />
      ) : null}
    </div>
  );
}
