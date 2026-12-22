import { createGado, updateGado } from "@/lib/api/gados";
import { createLote, deleteLote, updateLote } from "@/lib/api/lotes";
import { createPesagemBalancao, deletePesagemBalancao, updatePesagemBalancao } from "@/lib/api/pesagens-balancao";
import type {
  CreateGadoInput,
  CreateLoteInput,
  Modalidade,
  PesagemBalancao,
  PesagemBalancaoInput,
  TipoGado,
  UpdateLoteInput,
} from "@/lib/api/types";
import { estimarGado } from "@/lib/calculo-gado";
import { atualizarPendente, ehIdTemporario, enviarOuEnfileirar, idTemporario, referencia } from "@/lib/offline/fila";
import type {
  ExibicaoGado,
  ExibicaoLote,
  ExibicaoLoteAlteracao,
  ExibicaoPesagemBalancao,
  LoteComPendencia,
} from "@/lib/offline/pendentes";
import { descartar } from "@/lib/offline/sync";
import { horaLocalAtual } from "@/lib/offline/rede";

// Operações de lote e de cabeça usadas pelas telas do negócio. Online vão direto à API;
// sem conexão (ou com o negócio/lote ainda só no aparelho) entram na fila offline, que
// sincroniza na ordem negócio → lotes → gados.

export type NegocioRef = { negocio_id: number; modalidade: Modalidade; tipo_gado: TipoGado };

export function mensagemLoteComCabecas(qtd: number) {
  return (
    `Este lote tem ${qtd} ${qtd === 1 ? "cabeça pesada" : "cabeças pesadas"}. ` +
    "Remova ou mova as cabeças antes de excluir"
  );
}

/** Cria o lote; devolve o id (negativo se ficou na fila). */
export async function criarLote(negocio: NegocioRef, input: CreateLoteInput): Promise<number> {
  const exibicao: ExibicaoLote = { negocio_id: negocio.negocio_id, modalidade: negocio.modalidade };
  const envio = await enviarOuEnfileirar(
    "lote",
    { ...(await referencia("negocio", negocio.negocio_id)), ...input },
    ({ negocio_id, ...campos }, uuid) =>
      createLote(negocio_id as number, { ...(campos as CreateLoteInput), uuid_origem: uuid }),
    { exibicao },
  );
  return envio.sincronizado ? envio.resultado.lote_id : idTemporario(envio.registro);
}

/**
 * Edita o lote. Ainda na fila: altera o próprio cadastro pendente. Já no servidor: PATCH
 * (a API recalcula as cabeças, o lote e o negócio), ou fila de atualização offline.
 */
export async function editarLote(negocio: NegocioRef, loteId: number, input: UpdateLoteInput) {
  if (ehIdTemporario(loteId)) {
    await atualizarPendente(-loteId, input);
    return;
  }
  const exibicao: ExibicaoLoteAlteracao = { negocio_id: negocio.negocio_id, lote_id: loteId };
  await enviarOuEnfileirar(
    "lote_atualizacao",
    { lote_id: loteId, ...input },
    ({ lote_id, ...campos }) => updateLote(lote_id as number, campos),
    { exibicao },
  );
}

/** Exclui o lote — bloqueado se tiver cabeças (a API também responde 409). */
export async function excluirLote(negocio: NegocioRef, lote: LoteComPendencia) {
  if (lote.gados.length > 0) throw new Error(mensagemLoteComCabecas(lote.gados.length));
  if (lote.pesagens_balancao.length > 0) {
    throw new Error("Este lote tem caminhões pesados. Remova as pesagens antes de excluir");
  }
  if (ehIdTemporario(lote.lote_id)) {
    await descartar(-lote.lote_id);
    return;
  }
  const exibicao: ExibicaoLoteAlteracao = { negocio_id: negocio.negocio_id, lote_id: lote.lote_id };
  await enviarOuEnfileirar(
    "lote_exclusao",
    { lote_id: lote.lote_id },
    (payload) => deleteLote(payload.lote_id as number),
    { exibicao },
  );
}

/**
 * Registra uma cabeça no lote. A data e o horário da pesagem são automáticos; sem
 * conexão, a cabeça vai para a fila com a hora capturada agora no aparelho.
 * Devolve `true` se já foi gravada no servidor.
 */
export async function cadastrarGado(negocio: NegocioRef, lote: LoteComPendencia, pesoTotal: number) {
  const exibicao: ExibicaoGado = {
    negocio_id: negocio.negocio_id,
    lote_id: lote.lote_id,
    ...estimarGado(negocio, lote, pesoTotal),
  };
  const envio = await enviarOuEnfileirar(
    "gado",
    {
      ...(await referencia("lote", lote.lote_id)),
      peso_total: pesoTotal,
      data_pesagem: new Date().toISOString(),
    },
    (payload, uuid) => createGado({ ...(payload as CreateGadoInput), uuid_origem: uuid }),
    { exibicao, extrasFila: { horario_pesagem: horaLocalAtual() } },
  );
  return envio.sincronizado;
}

/**
 * Edita uma cabeça (peso e/ou lote). Na fila: altera o cadastro pendente. No servidor:
 * PATCH — trocar de lote recalcula os dois lotes envolvidos.
 */
export async function editarGado(negocio: NegocioRef, gadoId: number, lote: LoteComPendencia, pesoTotal: number) {
  if (ehIdTemporario(gadoId)) {
    const exibicao: ExibicaoGado = {
      negocio_id: negocio.negocio_id,
      lote_id: lote.lote_id,
      ...estimarGado(negocio, lote, pesoTotal),
    };
    await atualizarPendente(-gadoId, { ...(await referencia("lote", lote.lote_id)), peso_total: pesoTotal }, exibicao);
    return;
  }
  if (ehIdTemporario(lote.lote_id)) {
    throw new Error("O lote escolhido ainda não foi sincronizado. Sincronize antes de mover esta cabeça.");
  }
  await updateGado(gadoId, { lote_id: lote.lote_id, peso_total: pesoTotal });
}

/** Cabeças dos caminhões do lote, sem o caminhão `ignorar` (o que está sendo editado/excluído). */
function cabecasDosCaminhoes(lote: LoteComPendencia, ignorar?: number) {
  return lote.pesagens_balancao
    .filter((c) => c.pesagem_balancao_id !== ignorar)
    .reduce((soma, c) => soma + (c.qtd_animais ?? 0), 0);
}

/**
 * Grava no lote a soma das cabeças dos caminhões: a API ainda usa a quantidade do lote no
 * cálculo das médias. Ela exige ao menos 1 (lote sem caminhões fica com 1, que não é exibido;
 * a tela sempre soma os caminhões). Uma falha aqui não desfaz a pesagem já gravada, e a
 * próxima pesagem do lote acerta o total.
 */
async function gravarCabecasNoLote(negocio: NegocioRef, lote: LoteComPendencia, cabecas: number) {
  try {
    await editarLote(negocio, lote.lote_id, { qtd_animais: Math.max(1, cabecas) });
  } catch (err) {
    console.warn("Não foi possível atualizar a quantidade de animais do lote.", err);
  }
}

/**
 * Registra um caminhão no lote (modalidade "balancao"). Sem conexão, vai para a fila.
 * Devolve `true` se já foi gravado no servidor.
 */
export async function cadastrarCaminhao(negocio: NegocioRef, lote: LoteComPendencia, dados: PesagemBalancaoInput) {
  const exibicao: ExibicaoPesagemBalancao = { negocio_id: negocio.negocio_id, lote_id: lote.lote_id };
  const envio = await enviarOuEnfileirar(
    "pesagem_balancao",
    { ...(await referencia("lote", lote.lote_id)), ...dados },
    ({ lote_id, ...campos }, uuid) =>
      createPesagemBalancao(lote_id as number, { ...(campos as PesagemBalancaoInput), uuid_origem: uuid }),
    { exibicao },
  );
  await gravarCabecasNoLote(negocio, lote, cabecasDosCaminhoes(lote) + (dados.qtd_animais ?? 0));
  return envio.sincronizado;
}

/** Edita um caminhão: na fila, altera o cadastro pendente; no servidor, PATCH (exige conexão). */
export async function editarCaminhao(
  negocio: NegocioRef,
  lote: LoteComPendencia,
  caminhao: PesagemBalancao,
  dados: PesagemBalancaoInput,
) {
  if (ehIdTemporario(caminhao.pesagem_balancao_id)) {
    await atualizarPendente(-caminhao.pesagem_balancao_id, dados);
  } else {
    await updatePesagemBalancao(caminhao.pesagem_balancao_id, dados);
  }
  const outros = cabecasDosCaminhoes(lote, caminhao.pesagem_balancao_id);
  await gravarCabecasNoLote(negocio, lote, outros + (dados.qtd_animais ?? 0));
}

/** Exclui um caminhão: na fila, só descarta; no servidor, DELETE (exige conexão). */
export async function excluirCaminhao(negocio: NegocioRef, lote: LoteComPendencia, caminhao: PesagemBalancao) {
  if (ehIdTemporario(caminhao.pesagem_balancao_id)) await descartar(-caminhao.pesagem_balancao_id);
  else await deletePesagemBalancao(caminhao.pesagem_balancao_id);
  await gravarCabecasNoLote(negocio, lote, cabecasDosCaminhoes(lote, caminhao.pesagem_balancao_id));
}
