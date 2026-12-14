"use client";

import { ApiError } from "@/lib/api-client";
import { createComprador } from "@/lib/api/compradores";
import { createFazenda } from "@/lib/api/fazendas";
import { createGado } from "@/lib/api/gados";
import { createLote, deleteLote, updateLote } from "@/lib/api/lotes";
import { compradorParaApi, concluirNegocio, createNegocio, updateNegocio } from "@/lib/api/negocios";
import { createPecuarista } from "@/lib/api/pecuaristas";
import type {
  CreateCompradorInput,
  CreateFazendaInput,
  CreateGadoOfflineInput,
  CreateLoteInput,
  CreateNegocioInput,
  DadosPecuaristaInput,
  Fazenda,
  FazendaDoPecuaristaInput,
  UpdateLoteInput,
  UpdateNegocioInput,
} from "@/lib/api/types";
import { offlineDb, ORDEM_SINCRONIZACAO, type EntidadeOffline, type RegistroPendente } from "./db";
import {
  DependenciaPendenteError,
  EVENTO_SINCRONIZADO,
  idTemporarioFazendaAninhada,
  resolverReferencias,
  uuidsReferenciados,
  type RegistroSalvo,
} from "./fila";
import { ehErroDeRede, semConexao } from "./rede";
import { formatarInscricaoEstadual, type TipoIE } from "@/lib/inscricao-estadual";

type Payload = Record<string, unknown>;

/**
 * Inscrição estadual com a máscara atual antes do envio: cadastros que ficaram na fila antes da
 * máscara multiestado podem ter só os dígitos (a API também normaliza; aqui fica explícito).
 */
function comIEFormatada<T extends object>(p: T, tipo: TipoIE): T {
  const ie = (p as { inscricao_estadual?: unknown }).inscricao_estadual;
  return typeof ie === "string" ? { ...p, inscricao_estadual: formatarInscricaoEstadual(ie, tipo) } : p;
}

/**
 * Pecuarista + fazendas num único POST (a API grava tudo numa transação). As fazendas
 * novas guardam o próprio uuid_origem: depois do envio, mapeia o id local de cada uma
 * para o id real, para quem as referencia (ex.: um negócio criado offline).
 */
async function enviarPecuarista(p: Payload, uuid: string, registroId: number) {
  const { fazendas: originais, ...dados } = p as DadosPecuaristaInput & { fazendas: FazendaDoPecuaristaInput[] };
  const fazendas = originais.map((f) => comIEFormatada(f, "fazenda"));
  const pecuarista = await createPecuarista({ ...dados, fazendas, uuid_origem: uuid });
  const criadas = (pecuarista.pecuarista_fazenda ?? []).map((v) => v.fazenda as Fazenda & { uuid_origem?: string });
  await Promise.all(
    fazendas.map(async (item, indice) => {
      const uuidFazenda = "uuid_origem" in item ? item.uuid_origem : undefined;
      const fazenda = uuidFazenda ? criadas.find((f) => f.uuid_origem === uuidFazenda) : undefined;
      if (!uuidFazenda || !fazenda) return;
      await offlineDb.mapeamentos.put({
        uuid: uuidFazenda,
        idLocal: -idTemporarioFazendaAninhada(registroId, indice),
        entidade: "fazenda",
        idReal: fazenda.fazenda_id,
      });
    }),
  );
  return pecuarista.pecuarista_id;
}

/** Envia um registro já com as referências resolvidas; devolve o id real criado (se houver). */
const ENVIAR: Record<EntidadeOffline, (payload: Payload, uuid: string, registroId: number) => Promise<number | null>> =
  {
    fazenda: async (p, uuid) =>
      (await createFazenda({ ...comIEFormatada(p as CreateFazendaInput, "fazenda"), uuid_origem: uuid })).fazenda_id,
    pecuarista: enviarPecuarista,
    comprador: async (p, uuid) =>
      (await createComprador({ ...comIEFormatada(p as CreateCompradorInput, "frigorifico"), uuid_origem: uuid }))
        .comprador_id,
    negocio: async (p, uuid) =>
      (await createNegocio({ ...(compradorParaApi(p) as CreateNegocioInput), uuid_origem: uuid })).negocio_id,
    // PATCH e conclusão regravam os mesmos valores — reenviar é inofensivo.
    negocio_atualizacao: async (p) => {
      const { negocio_id, ...campos } = p;
      await updateNegocio(negocio_id as number, compradorParaApi(campos) as UpdateNegocioInput);
      return null;
    },
    lote: async (p, uuid) => {
      const { negocio_id, ...campos } = p;
      return (await createLote(negocio_id as number, { ...(campos as CreateLoteInput), uuid_origem: uuid })).lote_id;
    },
    lote_atualizacao: async (p) => {
      const { lote_id, ...campos } = p;
      await updateLote(lote_id as number, campos as UpdateLoteInput);
      return null;
    },
    // Excluir de novo um lote que já não existe (resposta perdida) não é erro.
    lote_exclusao: async (p) => {
      try {
        await deleteLote(p.lote_id as number);
      } catch (err) {
        if (!(err instanceof ApiError && err.status === 404)) throw err;
      }
      return null;
    },
    gado: async (p, uuid) => (await createGado({ ...(p as CreateGadoOfflineInput), uuid_origem: uuid })).gado_id,
    conclusao: async (p) => {
      await concluirNegocio(p.negocio_id as number, p.hora_fim_pesagem as string);
      return null;
    },
  };

type ResultadoRegistro = "enviado" | "aguardando" | "erro" | "parar";

export const MENSAGEM_PECUARISTA_SEM_PERMISSAO =
  "Sem permissão: o pecuarista ou a fazenda deste cadastro não está mais disponível para você. " +
  "O dado continua salvo no aparelho; fale com o administrador ou descarte.";

export const MENSAGEM_SEM_PERMISSAO =
  "Sem permissão: este negócio não está mais liberado para você. O dado continua salvo no " +
  "aparelho; fale com o administrador ou descarte.";

/**
 * Pesagem (ou conclusão) recusada com 403/404: o Admin trocou o responsável ou passou o
 * negócio para "Privado" depois que ela foi feita no aparelho.
 */
function mensagemDeRecusa(registro: RegistroSalvo, err: unknown) {
  const semPermissao =
    (registro.entidade === "gado" || registro.entidade === "conclusao") &&
    err instanceof ApiError &&
    (err.status === 403 || err.status === 404);
  if (semPermissao) return MENSAGEM_SEM_PERMISSAO;
  // Negócio (ou pecuarista com fazenda já cadastrada) cujo pecuarista/fazenda deixou de ser
  // visível para o usuário: o Admin direcionou o pecuarista a outro usuário. Fica como erro
  // (não é reenviado sozinho) até o usuário descartar ou o Admin liberar.
  const pecuaristaOculto =
    (registro.entidade === "negocio" || registro.entidade === "pecuarista") &&
    err instanceof ApiError &&
    (err.status === 403 || err.status === 404);
  if (pecuaristaOculto) return MENSAGEM_PECUARISTA_SEM_PERMISSAO;
  return err instanceof Error ? err.message : "Erro desconhecido";
}

async function enviarRegistro(registro: RegistroSalvo): Promise<ResultadoRegistro> {
  await offlineDb.pendentes.update(registro.id, { status: "sincronizando" });

  let payload: Payload;
  try {
    payload = await resolverReferencias(registro.payload);
  } catch (err) {
    // A fazenda/negócio de que este registro depende ainda não subiu (ex.: falhou).
    // Fica pendente e é tentado de novo quando a dependência sincronizar.
    if (err instanceof DependenciaPendenteError) {
      await offlineDb.pendentes.update(registro.id, { status: "pendente" });
      return "aguardando";
    }
    throw err;
  }

  try {
    const idReal = await ENVIAR[registro.entidade](payload, registro.uuid, registro.id);
    await offlineDb.transaction("rw", offlineDb.pendentes, offlineDb.mapeamentos, async () => {
      if (idReal != null) {
        await offlineDb.mapeamentos.put({
          uuid: registro.uuid,
          idLocal: registro.id,
          entidade: registro.entidade,
          idReal,
        });
      }
      await offlineDb.pendentes.delete(registro.id);
    });
    return "enviado";
  } catch (err) {
    // Sem rede ou sessão expirada (apiFetch já redireciona): o registro volta
    // para a fila intacto e a rodada para — tentar o resto agora só falharia igual.
    if (ehErroDeRede(err) || (err instanceof ApiError && err.status === 401)) {
      await offlineDb.pendentes.update(registro.id, { status: "pendente" });
      return "parar";
    }
    // Rejeitado pelo servidor (ex.: dado inválido): fica com o motivo para o usuário
    // corrigir ou descartar; não bloqueia os demais itens nem é reenviado sozinho.
    await offlineDb.pendentes.update(registro.id, {
      status: "erro",
      erroMensagem: mensagemDeRecusa(registro, err),
    });
    return "erro";
  }
}

export type ResumoSincronizacao = { enviados: number; erros: number; interrompida: boolean };

async function executar(): Promise<ResumoSincronizacao> {
  const resumo: ResumoSincronizacao = { enviados: 0, erros: 0, interrompida: false };
  if (semConexao()) return { ...resumo, interrompida: true };

  // Uma rodada anterior pode ter sido cortada no meio (app fechado): como a API é
  // idempotente via uuid_origem, é seguro reenviar o que ficou "sincronizando".
  await offlineDb.pendentes.where("status").equals("sincronizando").modify({ status: "pendente" });

  try {
    for (const entidade of ORDEM_SINCRONIZACAO) {
      const registros = (await offlineDb.pendentes
        .where("[entidade+status]")
        .equals([entidade, "pendente"])
        .sortBy("id")) as RegistroSalvo[];
      for (const registro of registros) {
        const resultado = await enviarRegistro(registro);
        if (resultado === "enviado") resumo.enviados++;
        if (resultado === "erro") resumo.erros++;
        if (resultado === "parar") return { ...resumo, interrompida: true };
      }
    }
    return resumo;
  } finally {
    if (resumo.enviados > 0) window.dispatchEvent(new CustomEvent(EVENTO_SINCRONIZADO));
  }
}

let emAndamento: Promise<ResumoSincronizacao> | null = null;

/** Envia a fila à API, na ordem de dependência. Chamadas simultâneas compartilham a mesma rodada. */
export function sincronizar(): Promise<ResumoSincronizacao> {
  if (!emAndamento) {
    emAndamento = executar().finally(() => {
      emAndamento = null;
    });
  }
  return emAndamento;
}

export async function tentarNovamente(id: number) {
  await offlineDb.pendentes.update(id, { status: "pendente", erroMensagem: undefined });
  return sincronizar();
}

/** Registros pendentes que dependem (direta ou indiretamente) de `registro`. */
async function dependentes(registro: RegistroPendente): Promise<RegistroSalvo[]> {
  const todos = (await offlineDb.pendentes.toArray()) as RegistroSalvo[];
  const encontrados: RegistroSalvo[] = [];
  const fila = [registro.uuid];
  while (fila.length > 0) {
    const uuid = fila.shift()!;
    for (const r of todos) {
      if (encontrados.includes(r)) continue;
      if (uuidsReferenciados(r.payload).includes(uuid)) {
        encontrados.push(r);
        fila.push(r.uuid);
      }
    }
  }
  return encontrados;
}

export async function contarDependentes(id: number) {
  const registro = await offlineDb.pendentes.get(id);
  return registro ? (await dependentes(registro)).length : 0;
}

/** Remove o registro da fila, junto com o que depende dele (ex.: gados de um negócio descartado). */
export async function descartar(id: number) {
  const registro = await offlineDb.pendentes.get(id);
  if (!registro) return;
  const ids = [id, ...(await dependentes(registro)).map((r) => r.id)];
  await offlineDb.pendentes.bulkDelete(ids);
}
