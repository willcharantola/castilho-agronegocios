"use client";

import * as React from "react";
import { Bell, CloudOff, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import type { EntidadeOffline } from "@/lib/offline/db";
import { usePendentes, type RegistroSalvo } from "@/lib/offline/fila";
import { contarDependentes, descartar, sincronizar, tentarNovamente } from "@/lib/offline/sync";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import { formatFazenda } from "@/lib/format";
import { cn } from "@/lib/utils";
import styles from "./notificacoes.module.css";
import { formatarDataNegocio } from "@/lib/datas";

const NOME_ENTIDADE: Record<EntidadeOffline, string> = {
  fazenda: "Fazenda",
  pecuarista: "Pecuarista",
  comprador: "Comprador",
  negocio: "Negócio",
  negocio_atualizacao: "Alteração de negócio",
  lote: "Lote",
  lote_atualizacao: "Alteração de lote",
  gado: "Gado",
  pesagem_balancao: "Caminhão",
  lote_exclusao: "Exclusão de lote",
  conclusao: "Conclusão de negócio",
};

function descrever(r: RegistroSalvo): string {
  const p = r.payload;
  const e = r.exibicao ?? {};
  const detalhe =
    (typeof p.nome_fazenda === "string" ? formatFazenda(p.nome_fazenda) : undefined) ??
    (p.nome_pecuarista as string | undefined) ??
    (p.nome_empresa as string | undefined) ??
    (p.nome_lote as string | undefined) ??
    (r.entidade === "gado" && typeof p.peso_total === "number" ? `${p.peso_total} kg` : undefined) ??
    (r.entidade === "pesagem_balancao"
      ? `${p.placa ?? "sem placa"} · ${Number(p.peso_bruto) - Number(p.peso_tara)} kg`
      : undefined) ??
    (r.entidade === "negocio"
      ? `${formatFazenda(e.fazendaNome as string)} · ${formatarDataNegocio(p.data_negocio as string)}`
      : undefined);
  return detalhe ? `${NOME_ENTIDADE[r.entidade]}: ${detalhe}` : NOME_ENTIDADE[r.entidade];
}

async function confirmarDescarte(r: RegistroSalvo) {
  const dependentes = await contarDependentes(r.id);
  const aviso = dependentes
    ? `\n\n${dependentes} outro(s) cadastro(s) que dependem dele (ex.: gados do negócio) também serão descartados.`
    : "";
  if (window.confirm(`Descartar "${descrever(r)}"? Ele não será enviado ao servidor.${aviso}`)) {
    await descartar(r.id);
  }
}

/**
 * Sino de notificações (ao lado do logo na home), o único lugar com avisos da fila offline:
 * - cadastros salvos no aparelho aguardando envio, com "Sincronizar agora" (a sincronização
 *   também roda sozinha: ver SyncStatus);
 * - cadastros que a API recusou ou que ficaram incompletos ("revisao"), com o motivo,
 *   "Tentar de novo" e "Descartar".
 * O número no sino soma os dois.
 */
export function Notificacoes({ className }: { className?: string }) {
  const online = useOnlineStatus();
  const registros = usePendentes();
  const [aberto, setAberto] = React.useState(false);

  // "revisao": item antigo que ficou incompleto após a mudança do modelo de dados.
  const comErro = registros.filter((r) => r.status === "erro" || r.status === "revisao");
  const aguardando = registros.length - comErro.length;
  const total = registros.length;
  const rotulo = total > 0 ? `Notificações (${total})` : "Notificações";
  const [sincronizando, setSincronizando] = React.useState(false);

  async function sincronizarAgora() {
    setSincronizando(true);
    try {
      await sincronizar();
    } finally {
      setSincronizando(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className={cn(styles.sino, className)}
        aria-label={rotulo}
        title={rotulo}
        onClick={() => setAberto(true)}
      >
        <Bell size={22} aria-hidden />
        {total > 0 ? (
          <span className={styles.contador} aria-hidden>
            {total > 9 ? "9+" : total}
          </span>
        ) : null}
      </button>

      <Dialog open={aberto} onOpenChange={setAberto} title="Notificações">
        {total === 0 ? <p className={styles.vazio}>Nenhuma notificação.</p> : null}
        {aguardando > 0 ? (
          <div className={styles.aguardando} role="status">
            <p className={styles.aguardandoTexto}>
              <CloudOff size={16} aria-hidden />
              {aguardando} cadastro(s) salvo(s) no aparelho aguardando sincronização.
            </p>
            <Button
              type="button"
              variant="brand"
              className={styles.botao}
              onClick={sincronizarAgora}
              disabled={!online || sincronizando}
              title={online ? undefined : "Disponível apenas com internet"}
            >
              <RefreshCw size={14} aria-hidden className={sincronizando ? styles.girando : undefined} />
              {sincronizando ? "Sincronizando..." : online ? "Sincronizar agora" : "Sem internet"}
            </Button>
          </div>
        ) : null}
        {comErro.length === 0 ? null : (
          <>
            <p className={styles.resumo}>
              {comErro.length} cadastro(s) não puderam ser sincronizados. Veja o motivo e tente de novo ou descarte.
            </p>
            <ul className={styles.lista}>
              {comErro.map((r) => (
                <li key={r.id} className={styles.item}>
                  <p className={styles.titulo}>{descrever(r)}</p>
                  <p className={styles.motivo}>{r.erroMensagem}</p>
                  <div className={styles.acoes}>
                    {/* Incompleto: reenviar daria o mesmo erro — só corrigir ou descartar. */}
                    {r.status === "erro" ? (
                      <Button
                        type="button"
                        variant="brand"
                        className={styles.botao}
                        disabled={!online}
                        title={online ? undefined : "Disponível apenas com internet"}
                        onClick={() => void tentarNovamente(r.id)}
                      >
                        Tentar de novo
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      className={cn(styles.botao, styles.botaoDescartar)}
                      onClick={() => void confirmarDescarte(r)}
                    >
                      Descartar
                    </Button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </Dialog>
    </>
  );
}
