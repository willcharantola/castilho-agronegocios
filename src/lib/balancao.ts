/**
 * Cálculo da modalidade "balancao" (gado pesado por caminhão), espelho da API
 * (api-castilho-agronegocios/src/negocios/balancao.ts). No front serve só para a prévia e para
 * o que ainda está na fila offline: o valor oficial é o da API.
 * Sem imports, para os testes rodarem direto no Node (balancao.test.mjs).
 */
const KG_POR_ARROBA = 15;

/** R$ com 2 casas, meio centavo para cima (toPrecision tira o ruído do ponto flutuante). */
const centavos = (valor: number) => Math.round(Number((valor * 100).toPrecision(14))) / 100;

/** Peso vivo do caminhão (kg): bruto − tara, com até 2 casas. */
export const pesoLiquido = (bruto: number, tara: number) => Math.round((bruto - tara) * 100) / 100;

type LoteDoCalculo = {
  /** % */
  rendimento_carcaca: number;
  /** R$ por arroba de carcaça. */
  valor_unidade: number;
  pesagens_balancao: { peso_liquido: number; qtd_animais: number | null }[];
};

/**
 * Cabeças do lote: a soma das informadas nos caminhões. A API ainda guarda a quantidade no
 * lote (o front grava lá essa soma a cada caminhão; ver operacoes-lote), e ela é exigida na
 * criação: o lote nasce com 1 provisório, que nunca é exibido.
 */
export const cabecasDoLote = (lote: Pick<LoteDoCalculo, "pesagens_balancao">) =>
  lote.pesagens_balancao.reduce((soma, p) => soma + (p.qtd_animais ?? 0), 0);

/** Agregados do lote. Sem caminhões: pesos e médias null, valor 0. */
export function calcularLoteBalancao(lote: LoteDoCalculo) {
  const qtd = cabecasDoLote(lote);
  const pesado = lote.pesagens_balancao.length > 0;
  const pesoVivo = lote.pesagens_balancao.reduce((soma, p) => soma + p.peso_liquido, 0);
  const pesoCarcaca = (pesoVivo * lote.rendimento_carcaca) / 100;
  const arrobas = pesoCarcaca / KG_POR_ARROBA;
  // TODO: confirmar com o cliente a unidade do preço (ver a mesma função na API). Se for R$/kg
  // de carcaça: pesoCarcaca * lote.valor_unidade.
  const valorTotal = centavos(arrobas * lote.valor_unidade);
  return {
    qtd_animais: qtd,
    peso_total_quilos: pesado ? pesoVivo : null,
    peso_total_arroba: pesado ? arrobas : null,
    peso_medio_quilos: pesado && qtd > 0 ? pesoVivo / qtd : null,
    peso_medio_arroba: pesado && qtd > 0 ? arrobas / qtd : null,
    rendimento_medio: pesado ? lote.rendimento_carcaca : null,
    valor_total_lote: valorTotal,
    valor_medio_cabeca_lote: pesado && qtd > 0 ? centavos(valorTotal / qtd) : null,
  };
}

/** Pesos do negócio (ou de vários lotes): somas e rendimento ponderado pelo peso vivo. */
export function agregarLotesBalancao(lotes: LoteDoCalculo[]) {
  const calculados = lotes.map(calcularLoteBalancao);
  const pesado = calculados.some((c) => c.peso_total_quilos !== null);
  const soma = (valores: (number | null)[]) => valores.reduce<number>((a, b) => a + (b ?? 0), 0);
  const quilos = soma(calculados.map((c) => c.peso_total_quilos));
  const arrobas = soma(calculados.map((c) => c.peso_total_arroba));
  const qtd = soma(calculados.map((c) => c.qtd_animais));
  return {
    peso_total_quilos: pesado ? quilos : null,
    peso_total_arroba: pesado ? arrobas : null,
    peso_medio_quilos: pesado && qtd > 0 ? quilos / qtd : null,
    peso_medio_arroba: pesado && qtd > 0 ? arrobas / qtd : null,
    rendimento_medio: quilos > 0 ? ((arrobas * KG_POR_ARROBA) / quilos) * 100 : null,
  };
}

/**
 * Negócio "balancao" como é exibido: cabeças, médias e valores por lote vindos dos caminhões
 * (inclusive os ainda na fila), no lugar da quantidade guardada no lote. Outras modalidades
 * passam sem mudança.
 */
export function comCabecasDosCaminhoes<
  N extends { modalidade: string; lotes: LoteDoCalculo[]; valor_total_bruto: number | null },
>(negocio: N): N {
  if (negocio.modalidade !== "balancao") return negocio;
  const lotes = negocio.lotes.map((lote) => ({ ...lote, ...calcularLoteBalancao(lote) }));
  const qtd = lotes.reduce((soma, l) => soma + l.qtd_animais, 0);
  const bruto = negocio.valor_total_bruto;
  return {
    ...negocio,
    ...agregarLotesBalancao(lotes),
    lotes,
    qtd_animais: qtd,
    valor_medio: bruto !== null && qtd > 0 ? centavos(bruto / qtd) : null,
  };
}

/** Peso de carcaça (kg) a partir das arrobas, que no balanção são sempre de carcaça. */
export const pesoDeCarcaca = (arrobas: number | null) => (arrobas === null ? null : arrobas * KG_POR_ARROBA);

/** "HH:mm" atual do aparelho. */
export function horaMinutoAtual(agora: Date = new Date()): string {
  return `${String(agora.getHours()).padStart(2, "0")}:${String(agora.getMinutes()).padStart(2, "0")}`;
}

/**
 * Instante (ISO, UTC) da pesagem: o dia local de `dia` (hoje no cadastro; o dia já gravado na
 * edição) com a hora informada.
 */
export function instanteDaPesagem(hora: string, dia: Date = new Date()): string {
  const [h, m] = hora.split(":").map(Number);
  return new Date(dia.getFullYear(), dia.getMonth(), dia.getDate(), h, m).toISOString();
}
