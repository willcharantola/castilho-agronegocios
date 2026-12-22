"use client";

import { Truck } from "lucide-react";
import { PendenteBadge } from "@/components/offline/pendente-badge";
import { formatHora, formatNumber } from "@/lib/format";
import type { PesagemBalancao } from "@/lib/api/types";
import type { ComPendencia, LoteComPendencia } from "@/lib/offline/pendentes";
import { cn } from "@/lib/utils";
import listaStyles from "@/components/lista-gados.module.css";
import styles from "./lista-caminhoes.module.css";

/**
 * Caminhões pesados (modalidade "balancao") do filtro ativo (`loteFiltrado` null = todos), com
 * o total de peso vivo no rodapé. Tocar em um caminhão chama `onCaminhaoClick` (edição).
 */
export function ListaCaminhoes({
  lotes,
  loteFiltrado,
  onCaminhaoClick,
}: {
  lotes: LoteComPendencia[];
  loteFiltrado: LoteComPendencia | null;
  onCaminhaoClick: (caminhao: ComPendencia<PesagemBalancao>) => void;
}) {
  const visiveis = loteFiltrado ? [loteFiltrado] : lotes;
  const caminhoes = visiveis.flatMap((lote) => lote.pesagens_balancao.map((caminhao) => ({ caminhao, lote })));

  if (caminhoes.length === 0) {
    return (
      <div className="state-box glass-panel">
        {loteFiltrado ? "Nenhum caminhão pesado neste lote." : "Nenhum caminhão pesado neste negócio."}
      </div>
    );
  }

  const total = caminhoes.reduce((soma, { caminhao }) => soma + caminhao.peso_liquido, 0);

  return (
    <>
      <div className={listaStyles.gadoList}>
        {caminhoes.map(({ caminhao, lote }, i) => {
          const nome = caminhao.placa ?? `Caminhão ${i + 1}`;
          return (
            <button
              key={caminhao.pesagem_balancao_id}
              type="button"
              className={cn(listaStyles.gadoRow, listaStyles.gadoRowLink, listaStyles.gadoRowBotao, styles.linha)}
              aria-label={`Editar ${nome}, ${formatNumber(caminhao.peso_liquido)} kg, ${lote.nome_lote}`}
              onClick={() => onCaminhaoClick(caminhao)}
            >
              <span className={listaStyles.gadoIcon}>
                <Truck size={18} />
              </span>
              <span className={cn(listaStyles.gadoInfo, styles.info)}>
                <span className={listaStyles.gadoName}>{nome}</span>
                <span className={listaStyles.gadoMeta}>Lote: {lote.nome_lote}</span>
                {caminhao.numero_ticket && caminhao.numero_ticket !== "-" ? (
                  <span className={listaStyles.gadoMeta}>Nº da pesagem: {caminhao.numero_ticket}</span>
                ) : null}
                <span className={listaStyles.gadoMeta}>Cabeças: {caminhao.qtd_animais ?? "—"}</span>
                <span className={listaStyles.gadoMeta}>Bruto: {formatNumber(caminhao.peso_bruto)} kg</span>
                <span className={listaStyles.gadoMeta}>Tara: {formatNumber(caminhao.peso_tara)} kg</span>
                {caminhao.horario_pesagem ? (
                  <span className={listaStyles.gadoMeta}>Pesado às {formatHora(caminhao.horario_pesagem)}</span>
                ) : null}
                {caminhao.pendente ? <PendenteBadge pendente={caminhao.pendente} /> : null}
              </span>
              <span className={cn(listaStyles.gadoAmount, styles.info)}>
                <span className={listaStyles.gadoAmountValue}>{formatNumber(caminhao.peso_liquido)} kg</span>
                <span className={listaStyles.gadoMeta}>Peso líquido</span>
              </span>
            </button>
          );
        })}
        <p className={styles.total}>
          <span>Peso vivo total</span>
          <b>{formatNumber(total)} kg</b>
        </p>
      </div>
    </>
  );
}
