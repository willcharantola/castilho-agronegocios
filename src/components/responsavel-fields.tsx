"use client";

import * as React from "react";
import { Field } from "@/components/form/field";
import { OpcoesBotoes, type OpcaoBotao } from "@/components/form/opcoes-botoes";
import { fetchExternos, fetchResponsaveis } from "@/lib/api/usuarios";
import type { OpcaoResponsavel, StatusVisualizacao, UsuarioExterno } from "@/lib/api/types";
import { mensagemDeErro } from "@/lib/offline/rede";

export const VISUALIZACAO_LABELS: Record<StatusVisualizacao, string> = {
  Publico: "Público",
  Privado: "Privado",
};

export const AJUDA_VISUALIZACAO: Record<StatusVisualizacao, string> = {
  Publico: "O usuário responsável enxerga o negócio e registra a pesagem.",
  Privado: "Só os administradores enxergam o negócio.",
};

const OPCOES_VISUALIZACAO: OpcaoBotao<StatusVisualizacao>[] = (["Privado", "Publico"] as const).map((v) => ({
  value: v,
  label: VISUALIZACAO_LABELS[v],
  detalhe: AJUDA_VISUALIZACAO[v],
}));

const NIVEL_DETALHE: Record<OpcaoResponsavel["nivel_acesso"], string> = {
  Admin: "Administrador",
  Normal: "Normal",
  Externo: "Externo",
};

/** Usuários que podem ser responsáveis por negócio (GET /usuarios/responsaveis, só Admin). */
export function useResponsaveis() {
  const [responsaveis, setResponsaveis] = React.useState<OpcaoResponsavel[] | null>(null);
  const [erro, setErro] = React.useState<string | null>(null);
  React.useEffect(() => {
    let cancelado = false;
    fetchResponsaveis()
      .then((dados) => {
        if (!cancelado) setResponsaveis(dados);
      })
      .catch((err: unknown) => {
        if (!cancelado) setErro(mensagemDeErro(err, "Não foi possível carregar os usuários."));
      });
    return () => {
      cancelado = true;
    };
  }, []);
  return { responsaveis, erro };
}

export function nomeDoUsuario(u: Pick<OpcaoResponsavel, "nome" | "sobrenome">) {
  return `${u.nome} ${u.sobrenome}`.trim();
}

/** Seletor "Usuário responsável" (um botão por usuário da empresa). */
export function CampoResponsavel({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: number | null | undefined;
  onChange: (usuarioId: number) => void;
  error?: string;
}) {
  const { responsaveis, erro } = useResponsaveis();
  const opcoes: OpcaoBotao<string>[] = (responsaveis ?? []).map((u) => ({
    value: String(u.usuario_id),
    label: nomeDoUsuario(u),
    detalhe: NIVEL_DETALHE[u.nivel_acesso],
  }));
  return (
    <Field label="Usuário responsável" htmlFor={id} error={error ?? erro ?? undefined}>
      {responsaveis === null && !erro ? <p className="form-hint">Carregando usuários...</p> : null}
      {responsaveis ? (
        <OpcoesBotoes
          id={id}
          ariaLabel="Usuário responsável"
          opcoes={opcoes}
          value={value != null ? String(value) : null}
          onChange={(v) => onChange(Number(v))}
          grade
        />
      ) : null}
      <p className="form-hint">Usuário Normal só enxerga os negócios em que é responsável.</p>
    </Field>
  );
}

/** Seletor "Visualização" (Público / Privado), com a explicação de cada opção. */
export function CampoVisualizacao({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: StatusVisualizacao | null | undefined;
  onChange: (status: StatusVisualizacao) => void;
  error?: string;
}) {
  return (
    <Field label="Visualização" htmlFor={id} error={error}>
      <OpcoesBotoes id={id} ariaLabel="Visualização" opcoes={OPCOES_VISUALIZACAO} value={value} onChange={onChange} />
    </Field>
  );
}

const INTERNO = "interno";

export const AJUDA_RESPONSAVEL_PECUARISTA =
  "Interno: visível apenas para Admin e Normal. Escolhendo um Externo, ele também passa a ver este pecuarista.";

/** Usuários Externos da empresa (GET /usuarios/externos, Admin e Normal). */
export function useExternos() {
  const [externos, setExternos] = React.useState<UsuarioExterno[] | null>(null);
  const [erro, setErro] = React.useState<string | null>(null);
  React.useEffect(() => {
    let cancelado = false;
    fetchExternos()
      .then((dados) => {
        if (!cancelado) setExternos(dados);
      })
      .catch((err: unknown) => {
        if (!cancelado) setErro(mensagemDeErro(err, "Não foi possível carregar os usuários Externos."));
      });
    return () => {
      cancelado = true;
    };
  }, []);
  return { externos, erro };
}

/** "Interno" ou o nome do Externo responsável pelo pecuarista (resposta de Admin e Normal). */
export function nomeResponsavelPecuarista(p: { responsavel?: { nome: string; sobrenome: string } | null }) {
  return p.responsavel ? nomeDoUsuario(p.responsavel) : "Interno";
}

/**
 * Seletor "Usuário responsável" do pecuarista (só Admin): "Interno" (`null`, padrão) e os
 * usuários Externos (não é o seletor de responsável do negócio).
 */
export function CampoResponsavelPecuarista({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: number | null | undefined;
  onChange: (usuarioId: number | null) => void;
  error?: string;
}) {
  const { externos, erro } = useExternos();
  const opcoes: OpcaoBotao<string>[] = [
    { value: INTERNO, label: "Interno", detalhe: "Admin e Normal" },
    ...(externos ?? []).map((u) => ({
      value: String(u.usuario_id),
      label: nomeDoUsuario(u),
      detalhe: "Externo",
    })),
  ];

  function escolher(v: string) {
    const novo = v === INTERNO ? null : Number(v);
    if (novo !== (value ?? null)) onChange(novo);
  }

  return (
    <Field label="Usuário responsável" htmlFor={id} error={error ?? erro ?? undefined}>
      {externos === null && !erro ? <p className="form-hint">Carregando usuários...</p> : null}
      {externos ? (
        <OpcoesBotoes
          id={id}
          ariaLabel="Usuário responsável"
          opcoes={opcoes}
          value={value != null ? String(value) : INTERNO}
          onChange={escolher}
          grade
        />
      ) : null}
      {externos && externos.length === 0 ? <p className="form-hint">Nenhum usuário Externo cadastrado.</p> : null}
      <p className="form-hint">{AJUDA_RESPONSAVEL_PECUARISTA}</p>
    </Field>
  );
}
