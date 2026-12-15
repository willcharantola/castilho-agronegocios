"use client";

import * as React from "react";
import Link from "next/link";
import { Building2, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Fab } from "@/components/fab";
import { cn } from "@/lib/utils";
import { fetchCompradores } from "@/lib/api/compradores";
import type { Comprador } from "@/lib/api/types";
import { ApiError } from "@/lib/api-client";
import { PendenteBadge } from "@/components/offline/pendente-badge";
import { useVersaoSincronizacao } from "@/lib/offline/fila";
import { mesclarPendentes, useCompradoresPendentes } from "@/lib/offline/pendentes";
import { useUsuario } from "@/lib/permissoes";
import styles from "./page.module.css";
import { semPontuacaoIE } from "@/lib/inscricao-estadual";

export default function CompradoresPage() {
  const usuario = useUsuario();
  const [compradoresServidor, setCompradores] = React.useState<Comprador[] | null>(null);
  // Cadastros feitos offline aparecem no topo, marcados como pendentes de sincronização.
  const compradoresPendentes = useCompradoresPendentes();
  const compradores = React.useMemo(
    () => mesclarPendentes(compradoresServidor, compradoresPendentes),
    [compradoresServidor, compradoresPendentes],
  );
  const versaoSincronizacao = useVersaoSincronizacao();
  const [error, setError] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [busca, setBusca] = React.useState("");

  React.useEffect(() => {
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCompradores(null);
    setError(null);

    fetchCompradores()
      .then((data) => {
        if (!cancelled) setCompradores(data);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(err instanceof ApiError || err instanceof Error ? err.message : "Erro ao carregar.");
      });

    return () => {
      cancelled = true;
    };
  }, [reloadKey, versaoSincronizacao]);

  const buscaLower = busca.trim().toLowerCase();
  // Inscrição estadual: com ou sem pontuação ("110042" acha "110.042.490.114").
  const buscaIE = /\d/.test(busca) ? semPontuacaoIE(busca) : "";
  const filtrados = compradores?.filter(
    (c) =>
      buscaLower === "" ||
      c.nome_empresa.toLowerCase().includes(buscaLower) ||
      c.municipio.toLowerCase().includes(buscaLower) ||
      (c.inscricao_estadual ?? "").toLowerCase().includes(buscaLower) ||
      (buscaIE !== "" && semPontuacaoIE(c.inscricao_estadual).includes(buscaIE)),
  );

  return (
    <div className={cn("page-container page-wide", styles.page, "pt-safe")}>
      <h1 className="page-title">Frigoríficos Cadastrados</h1>

      <div className="search-box">
        <Search className="search-icon" size={18} />
        <input
          className="search-input glass-panel"
          placeholder="Buscar comprador..."
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      {compradores === null && !error ? <div className="state-box glass-panel">Carregando compradores...</div> : null}

      {error && !compradores ? (
        <div className="state-box state-error glass-panel">
          {error}
          <div>
            <Button className="retry-button" variant="brand" onClick={() => setReloadKey((k) => k + 1)}>
              Tentar novamente
            </Button>
          </div>
        </div>
      ) : null}

      {filtrados && filtrados.length === 0 ? (
        <div className="state-box glass-panel">
          {compradores && compradores.length > 0
            ? "Nenhum comprador encontrado para essa busca."
            : "Nenhum comprador cadastrado ainda."}
        </div>
      ) : null}

      {filtrados && filtrados.length > 0 ? (
        <div className="card-list">
          {filtrados.map((comprador) => (
            <Link
              key={comprador.comprador_id}
              href={`/compradores/${comprador.comprador_id}`}
              // Pendente: ainda não existe no servidor, então não há tela de edição para abrir.
              aria-disabled={comprador.pendente ? true : undefined}
              onClick={comprador.pendente ? (e) => e.preventDefault() : undefined}
              className="list-card glass-panel"
            >
              <span className="card-icon">
                <Building2 size={18} />
              </span>
              <div className="card-info">
                <p className="card-name">{comprador.nome_empresa}</p>
                <p className="card-meta">CNPJ: {comprador.cnpj}</p>
                <p className="card-meta">Cidade: {comprador.municipio}</p>
                <p className="card-meta">I.E.: {comprador.inscricao_estadual}</p>
                {comprador.pendente ? <PendenteBadge pendente={comprador.pendente} /> : null}
              </div>
            </Link>
          ))}
        </div>
      ) : null}

      {/* O Externo só consulta os frigoríficos (a API recusa o cadastro com 403). */}
      {usuario && usuario.nivel_acesso !== "Externo" ? (
        <Fab icon={Plus} label="Cadastrar comprador" href="/compradores/novo" />
      ) : null}
    </div>
  );
}
