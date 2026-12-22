"use client";

import * as React from "react";
import { BackLink } from "@/components/back-link";
import { arroba, ChipsLotes, chipId, Detalhes, kg } from "@/components/negocio-carrossel";
import { CaminhaoEditDialog, CaminhaoForm } from "@/components/pesagem/caminhao-form";
import { ListaCaminhoes } from "@/components/pesagem/lista-caminhoes";
import { ResumoPesagem, type PesagemProps } from "@/components/pesagem/pesagem-cabecas";
import { Button } from "@/components/ui/button";
import { agregarLotesBalancao, pesoDeCarcaca } from "@/lib/balancao";
import { formatCurrency } from "@/lib/format";
import { cadastrarCaminhao } from "@/lib/flows/operacoes-lote";
import type { PesagemBalancao as Caminhao } from "@/lib/api/types";
import { cn } from "@/lib/utils";
import styles from "./pesagem-cabecas.module.css";

/**
 * Pesagem do balanção: no lugar das cabeças, os caminhões do lote (bruto − tara). Mesma
 * estrutura da {@link PesagemCabecas}: formulário em sequência, filtro por lote e lista.
 */
export function PesagemBalancao({
  negocio,
  erro,
  recarregar,
  voltar,
  fazendaNome,
  compradorNome,
  ultimoLoteId,
  onLoteUsado,
  acao,
}: PesagemProps) {
  const [emEdicao, setEmEdicao] = React.useState<Caminhao | null>(null);
  // 0 = "Geral", i = i-ésimo lote.
  const [filtro, setFiltro] = React.useState(0);
  // Muda a cada cadastro: remonta o formulário vazio, pronto para o próximo caminhão.
  const [cadastrados, setCadastrados] = React.useState(0);
  const idLista = `${React.useId()}-caminhoes`;

  const lotes = negocio?.lotes ?? [];
  const indiceFiltro = Math.min(filtro, lotes.length);
  const loteFiltrado = indiceFiltro > 0 ? lotes[indiceFiltro - 1] : null;
  const visiveis = loteFiltrado ? [loteFiltrado] : lotes;
  const totalCaminhoes = lotes.reduce((soma, l) => soma + l.pesagens_balancao.length, 0);

  const pesos = agregarLotesBalancao(visiveis);
  const carcaca = pesoDeCarcaca(pesos.peso_total_arroba);
  const previa = [
    { label: "Caminhões", valor: String(visiveis.reduce((soma, l) => soma + l.pesagens_balancao.length, 0)) },
    { label: "Peso vivo", valor: pesos.peso_total_quilos !== null ? kg(pesos.peso_total_quilos) : "—" },
    { label: "Peso de carcaça", valor: carcaca !== null ? kg(carcaca) : "—" },
    { label: "Arrobas", valor: pesos.peso_total_arroba !== null ? arroba(pesos.peso_total_arroba) : "—" },
    {
      label: loteFiltrado ? "Valor estimado do lote" : "Valor estimado",
      valor: formatCurrency(visiveis.reduce((soma, l) => soma + l.valor_total_lote, 0)),
    },
  ];

  return (
    <div className={cn("page-narrow", styles.page, "pt-safe")}>
      <BackLink href={voltar.href} label={voltar.label} />

      {!negocio && !erro ? <div className="state-box glass-panel">Carregando negócio...</div> : null}
      {erro && !negocio ? <div className="state-box state-error glass-panel">{erro}</div> : null}

      {negocio ? (
        <>
          <ResumoPesagem
            negocio={negocio}
            fazendaNome={fazendaNome}
            compradorNome={compradorNome}
            contagem={{ label: "Caminhões", valor: totalCaminhoes }}
          />

          <h1 className="section-title">Pesagem do balanção</h1>
          {lotes.length > 0 ? (
            <CaminhaoForm
              // Remonta quando a lista de lotes muda (ex.: lote sincronizado ganhou id real).
              key={`${cadastrados}:${lotes.map((l) => l.lote_id).join(",")}`}
              lotes={lotes}
              loteInicial={ultimoLoteId ?? (lotes.length === 1 ? lotes[0].lote_id : null)}
              submitLabel="Cadastrar caminhão"
              submittingLabel="Cadastrando..."
              onSubmit={async (loteId, dados) => {
                // Sem conexão, o caminhão fica na fila e aparece na lista como pendente.
                const lote = lotes.find((l) => l.lote_id === loteId);
                if (!lote) throw new Error("Lote não encontrado. Recarregue a página.");
                const sincronizado = await cadastrarCaminhao(negocio, lote, dados);
                onLoteUsado(loteId);
                if (sincronizado) await recarregar();
                setCadastrados((n) => n + 1);
              }}
            />
          ) : null}

          <div className={styles.sessionList}>
            {totalCaminhoes > 0 ? (
              <>
                <p className="section-title">Caminhões pesados</p>
                <ChipsLotes lotes={lotes} ativo={indiceFiltro} onAtivoChange={setFiltro} controlaId={idLista} />
                <Detalhes itens={previa} />
                <div id={idLista} role="tabpanel" aria-labelledby={chipId(idLista, indiceFiltro)}>
                  <ListaCaminhoes lotes={lotes} loteFiltrado={loteFiltrado} onCaminhaoClick={setEmEdicao} />
                </div>
              </>
            ) : null}
            <Button type="button" variant="ghost" size="xl" className={styles.finishButton} onClick={acao.onClick}>
              {acao.label}
            </Button>
          </div>

          <CaminhaoEditDialog
            caminhao={emEdicao}
            negocio={negocio}
            lotes={lotes}
            onClose={() => setEmEdicao(null)}
            onSaved={recarregar}
          />
        </>
      ) : null}
    </div>
  );
}
