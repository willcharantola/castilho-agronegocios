/**
 * Shapes returned by the Castilho Agronegócios REST API (NestJS backend,
 * see INTEGRACAO-FRONTEND.md). Field names are snake_case because they come
 * straight from the database columns — do not convert to camelCase.
 */

import type { ModoComissao } from "@/lib/comissao";

/** Externo (ex.: corretor parceiro): só vê, em modo leitura, os pecuaristas direcionados a ele. */
export type NivelAcesso = "Admin" | "Normal" | "Externo";

export type Usuario = {
  usuario_id: number;
  empresa_id: number;
  nome: string;
  sobrenome: string;
  email: string;
  nivel_acesso: NivelAcesso;
};

export type CreateUsuarioInput = Omit<Usuario, "usuario_id" | "empresa_id"> & { senha: string };
/** `senha` só é enviada quando preenchida (redefine a senha). */
export type UpdateUsuarioInput = Partial<CreateUsuarioInput>;

export type Empresa = {
  empresa_id: number;
  cnpj: string;
  creci: string;
  nome: string;
  banco: string;
  chave_pix: string;
  agencia: string;
  conta: string;
};

export type Fazenda = {
  fazenda_id: number;
  nome_fazenda: string;
  municipio: string;
  /** CNPJ próprio da fazenda (00.000.000/0000-00), opcional. */
  cnpj?: string | null;
  inscricao_estadual: string;
  marca_url: string | null;
  marca_escrita: string | null;
  /** Endereço livre (até 200). */
  endereco_fazenda?: string | null;
  /** Link do Google Maps ou coordenadas "lat,lng" (até 500) — ver lib/mapa. */
  localizacao_google?: string | null;
  /** Só vem em GET /fazendas/:id. */
  pecuarista_fazenda?: { fazenda_id: number; pecuarista_id: number; pecuarista: Pecuarista }[];
};

export type Pecuarista = {
  pecuarista_id: number;
  nome_pecuarista: string;
  fisico_juridico: "fisico" | "juridico";
  cpf_cnpj: string;
  /** Dados bancários opcionais: banco, agência e conta vêm juntos ou nenhum; Pix é independente. */
  banco: string | null;
  agencia: string | null;
  conta: string | null;
  chave_pix: string | null;
  /**
   * Usuário Externo a quem o pecuarista está direcionado; null = Interno (só Admin e Normal
   * enxergam). Vem para Admin e Normal; o Externo não recebe.
   */
  responsavel_id?: number | null;
  responsavel?: { usuario_id: number; nome: string; sobrenome: string } | null;
  /** Vínculos N:N com fazendas (tabela vendedor_fazenda). */
  pecuarista_fazenda?: { fazenda_id: number; pecuarista_id: number; fazenda: Fazenda }[];
};

/** Frigorífico (tabela comprador, CRUD em /compradores). */
export type Comprador = {
  comprador_id: number;
  nome_empresa: string;
  cnpj: string;
  /** Obrigatória, com a máscara de MS/GO, MT ou SP (ver lib/inscricao-estadual.ts). */
  inscricao_estadual: string;
  municipio: string;
};

/** Quem compra num negócio: um frigorífico ou um pecuarista. */
export type TipoComprador = "frigorifico" | "pecuarista";

/**
 * Comprador do negócio como a API devolve, igual para frigorífico e pecuarista. Do
 * pecuarista: `documento` é o CPF/CNPJ, `municipio` vem da primeira fazenda dele e
 * `inscricao_estadual` é null.
 */
export type CompradorDoNegocio = {
  tipo: TipoComprador;
  id: number;
  nome: string;
  documento: string;
  municipio: string | null;
  inscricao_estadual: string | null;
};

/** "balancao": gado pesado por caminhão (bruto − tara), sem peso por animal. */
export type Modalidade = "arroba" | "kg" | "cabeca" | "balancao";
export type TipoGado = "Gordo" | "Reposicao";
/** Grafias exatas do CHECK no banco. Define o cálculo de Funrural e Senar. */
export type TipoNegocio = "Desconto em folha" | "Livre" | "Funrural";
export type TipoLote = "Vaca" | "Boi" | "Novilha" | "Garrote" | "Bezerro" | "Variados";
export type Genero = "Macho" | "Femea";

/** Pesos, médias, extremos e rendimento médio — calculados pela API (null sem cabeças). */
export type AgregadosPeso = {
  /** Soma de `gado.peso_total`. */
  peso_total_quilos: number | null;
  /** Soma de `gado.peso_arroba`. */
  peso_total_arroba: number | null;
  peso_medio_quilos: number | null;
  peso_medio_arroba: number | null;
  mais_pesado_quilos: number | null;
  mais_leve_quilos: number | null;
  mais_pesado_arroba: number | null;
  mais_leve_arroba: number | null;
  /** Ponderado pelo peso: soma(peso_calculo) / soma(peso_total) × 100 — use `formatPercent`. */
  rendimento_medio: number | null;
};

/** Visualização do negócio: "Publico" = o responsável (Normal) enxerga e pesa; "Privado" = só Admin. */
export type StatusVisualizacao = "Publico" | "Privado";

/** Usuário responsável pelo negócio, como a API devolve (só para Admin). */
export type ResponsavelNegocio = { usuario_id: number; nome: string };

/** GET /usuarios/responsaveis (só Admin): opções do seletor "Usuário responsável". */
export type OpcaoResponsavel = Pick<Usuario, "usuario_id" | "nome" | "sobrenome" | "nivel_acesso">;

/** GET /usuarios/externos (Admin e Normal): opções do responsável do pecuarista. */
export type UsuarioExterno = Pick<Usuario, "usuario_id" | "nome" | "sobrenome">;

export type Negocio = {
  negocio_id: number;
  empresa_id: number;
  fazenda_id: number;
  pecuarista_id: number;
  /** Exatamente um dos dois: frigorífico ou pecuarista comprador. Prefira `comprador`. */
  comprador_id: number | null;
  comprador_pecuarista_id: number | null;
  /** Comprador unificado (null em respostas antigas guardadas no aparelho). */
  comprador: CompradorDoNegocio | null;
  /**
   * TIME do Postgres, serializado como ISO em 1970-01-01 — use `formatHora`. Registrados
   * pela API (início: 1º gado cadastrado; fim: PATCH /negocios/:id/concluir). NULL na
   * modalidade "cabeca".
   */
  hora_inicio_pesagem: string | null;
  hora_fim_pesagem: string | null;
  modalidade: Modalidade;
  tipo_gado: TipoGado;
  tipo_negocio: TipoNegocio;
  /**
   * Data de calendário: meia-noite UTC do dia ("2026-11-24T00:00:00.000Z" = dia 24). Exibir
   * com `formatarDataNegocio` (lib/datas), nunca convertendo para o fuso do aparelho.
   */
  data_negocio: string;
  /**
   * Valor da comissão informado pelo Admin (0 a 100): R$ por arroba de peso vivo no gado
   * Gordo em "arroba"/"kg"/"balancao", percentual nos demais casos — ver `modo_comissao` e
   * lib/comissao (`formatarCriterioComissao`). null para usuário Normal.
   */
  porcentagem_comissao: number | null;
  /** Comissão em R$, calculada pela API conforme `modo_comissao`. null para usuário Normal. */
  comissao: number | null;
  /** Derivado pela API (não é coluna, não é enviado). null para Normal; ausente em pendentes. */
  modo_comissao?: ModoComissao | null;
  observacao: string | null;
  // Calculados pela API a partir dos lotes e das cabeças de todos os lotes — não enviar.
  /** Soma de `lote.qtd_animais`. */
  qtd_animais: number | null;
  /** Soma de `lote.valor_total_lote`. */
  valor_total_bruto: number | null;
  /** Bruto − Funrural − Senar (a comissão não entra). */
  valor_total_liquido: number | null;
  valor_medio: number | null;
  /**
   * R$, calculados pela API conforme o tipo_negocio: "Funrural" → valor_total_bruto ×
   * aliquota_funrural / 100 (senar 0); "Desconto em folha" → só senar; "Livre" → ambos 0.
   */
  funrural: number | null;
  senar: number | null;
  /**
   * Alíquotas (%) usadas por este negócio, copiadas da empresa na criação — use
   * `formatPercent`. null em negócios ainda só no aparelho.
   */
  aliquota_funrural: number | null;
  aliquota_senar: number | null;
  /** Ausentes em respostas antigas guardadas no aparelho e em negócios só no aparelho. */
  responsavel_id?: number;
  responsavel?: ResponsavelNegocio | null;
  status_visualizacao?: StatusVisualizacao;
} & AgregadosPeso;

/**
 * Lote do negócio: preço por unidade, gênero, rendimento, carimbo e tipo de lote são do
 * lote (lotes do mesmo negócio podem ter preços diferentes). Na modalidade "cabeca" há um
 * único lote ("Lote único"), sem cabeças pesadas.
 */
export type Lote = {
  lote_id: number;
  negocio_id: number;
  nome_lote: string;
  tipo_lote: TipoLote;
  /** R$ por arroba, por kg ou por cabeça, conforme a modalidade do negócio. */
  valor_unidade: number;
  genero: Genero;
  /** % (0 a 100). 100 nas modalidades "kg" e "cabeca". */
  rendimento_carcaca: number;
  /** Texto livre (ex.: "8,9 e 10"), opcional. */
  media_carimbo: string | null;
  /** 4 dígitos, opcional. */
  ano_carimbo: string | null;
  // Calculados pela API. Em "cabeca" e "balancao", qtd_animais é a informada.
  qtd_animais: number;
  valor_total_lote: number;
  valor_medio_cabeca_lote: number | null;
} & AgregadosPeso;

export type Gado = {
  gado_id: number;
  lote_id: number;
  peso_total: number;
  /** Instante da pesagem (UTC): exibir com `formatarDataHoraPesagem`/`formatarDataPesagem` (fuso da empresa). */
  data_pesagem: string;
  /** Registrado pela API no cadastro — use `formatHora`. */
  horario_pesagem: string | null;
  // Calculadas pela API a partir de peso_total e do lote.
  peso_calculo: number;
  peso_arroba: number;
  valor_total: number | null;
};

/** Pesagem de um caminhão (modalidade "balancao"), em kg. */
export type PesagemBalancao = {
  pesagem_balancao_id: number;
  lote_id: number;
  placa: string | null;
  numero_ticket: string | null;
  /** Cabeças neste caminhão (informativo; no cálculo vale a quantidade do lote). */
  qtd_animais: number | null;
  peso_bruto: number;
  peso_tara: number;
  /** bruto − tara, calculado pela API. */
  peso_liquido: number;
  /** Hora local — use `formatHora`. */
  horario_pesagem: string | null;
  /** Instante em UTC, como em `Gado`. */
  data_pesagem: string;
};

/** POST /lotes/:id/pesagens-balancao e PATCH /pesagens-balancao/:id (sem o líquido: 400). */
export type PesagemBalancaoInput = {
  placa: string | null;
  numero_ticket: string | null;
  qtd_animais: number | null;
  peso_bruto: number;
  peso_tara: number;
  /** "HH:mm:ss", hora local. */
  horario_pesagem: string;
  data_pesagem: string;
};

/** `gados` nas modalidades com pesagem individual; `pesagens_balancao` em "balancao". */
export type LoteDetail = Lote & { gados: Gado[]; pesagens_balancao: PesagemBalancao[] };

/** GET /negocios/resumo — métricas da Home e do Dashboard; `null` para usuário Normal. */
export type ResumoNegocios = {
  negocios_realizados: number | null;
  comissao_total: number | null;
  total_cabecas: number | null;
};

export type NegocioDetail = Negocio & {
  /** Em ordem de cadastro; as cabeças de cada lote também. */
  lotes: LoteDetail[];
  pecuarista: Pecuarista;
  fazenda?: Fazenda;
};

// Visão reduzida do usuário Normal (pesagem): sem comprador, valores, comissão nem impostos.

/** Cabeça lançada, sem valores. */
export type GadoPesagem = {
  gado_id: number;
  lote_id: number;
  peso_total: number;
  /** Instante da pesagem (UTC): exibir com `formatarDataHoraPesagem`/`formatarDataPesagem` (fuso da empresa). */
  data_pesagem: string;
  horario_pesagem: string | null;
};

/** Item de GET /negocios/minhas-pesagens. */
export type ItemMinhasPesagens = {
  negocio_id: number;
  data_negocio: string;
  modalidade: Modalidade;
  tipo_gado: TipoGado;
  qtd_animais: number;
  hora_inicio_pesagem: string | null;
  hora_fim_pesagem: string | null;
  nome_fazenda: string;
  nome_pecuarista: string;
  gados_pesados: number;
  /** Modalidade "balancao". Ausente em leituras antigas guardadas no aparelho. */
  caminhoes_pesados?: number;
};

/** GET /negocios/:id/pesagem: lotes sem preço e as cabeças já lançadas. */
export type NegocioPesagem = Omit<ItemMinhasPesagens, "gados_pesados" | "caminhoes_pesados"> & {
  lotes: {
    lote_id: number;
    nome_lote: string;
    tipo_lote: TipoLote;
    genero: Genero;
    rendimento_carcaca: number;
    qtd_animais: number;
    qtd_gados: number;
    gados: GadoPesagem[];
  }[];
};

/** Configurações > Dados da empresa: todos consultam, só Admin altera. */
export type DadosEmpresa = {
  nome: string;
  cnpj: string;
  creci: string;
  banco: string;
  agencia: string;
  conta: string;
  chave_pix: string;
};

/** Configurações > Impostos e taxas: alíquotas em % (1.5 = 1,5%). */
export type Impostos = {
  aliquota_funrural: number;
  aliquota_senar: number;
};

export type LoginResponse = {
  access_token: string;
  usuario: Usuario;
};

// Inputs para POST/PATCH — campos e limites conferidos no Swagger ao vivo
// (localhost:3001/docs-json), não apenas em INTEGRACAO-FRONTEND.md.

/**
 * Aceito só nos POST de criação: identificador gerado no aparelho, para a API não
 * duplicar um cadastro reenviado pela fila offline (ver lib/offline).
 */
export type OrigemOffline = { uuid_origem?: string };

export type CreateFazendaInput = {
  nome_fazenda: string;
  municipio: string;
  /** Opcional; '' ou null limpa. A API valida os dígitos verificadores. */
  cnpj?: string | null;
  inscricao_estadual: string;
  /** finalUrl de POST /uploads/marca-fazenda; `null` remove a imagem (PATCH). */
  marca_url?: string | null;
  marca_escrita?: string;
  endereco_fazenda?: string | null;
  localizacao_google?: string | null;
};
export type UpdateFazendaInput = Partial<CreateFazendaInput>;

export type DadosPecuaristaInput = {
  nome_pecuarista: string;
  fisico_juridico: "fisico" | "juridico";
  cpf_cnpj: string;
  /** Opcionais: "" (campo em branco) é gravado como null pela API. */
  banco: string;
  agencia: string;
  conta: string;
  chave_pix: string;
  /** Só o Admin envia: usuário Externo responsável, ou null = Interno. */
  responsavel_id?: number | null;
};

/**
 * Fazenda no cadastro de pecuarista: uma já cadastrada (`{ fazenda_id }`) ou uma nova,
 * criada junto (com o próprio `uuid_origem`, para o reenvio offline não duplicá-la).
 */
export type FazendaDoPecuaristaInput = { fazenda_id: number } | (CreateFazendaInput & OrigemOffline);

/** POST /pecuaristas: pecuarista e pelo menos uma fazenda, numa única transação. */
export type CreatePecuaristaInput = DadosPecuaristaInput & { fazendas: FazendaDoPecuaristaInput[] };
/** Só os dados: vínculos por POST/DELETE /pecuaristas/:id/fazendas. */
export type UpdatePecuaristaInput = Partial<DadosPecuaristaInput>;

export type CreateCompradorInput = Omit<Comprador, "comprador_id">;
export type UpdateCompradorInput = Partial<CreateCompradorInput>;

/** Comprador na entrada: a API grava o id na coluna do tipo e deixa a outra null. */
export type CompradorDoNegocioInput = { tipo: TipoComprador; id: number };

export type CreateNegocioInput = {
  empresa_id: number;
  fazenda_id: number;
  pecuarista_id: number;
  /** Um pecuarista não pode comprar do próprio negócio (400). */
  comprador: CompradorDoNegocioInput;
  modalidade: Modalidade;
  tipo_gado: TipoGado;
  tipo_negocio: TipoNegocio;
  /** "YYYY-MM-DD" (a data escolhida, ex.: `hojeEmCuiaba()`); a API grava a meia-noite UTC. */
  data_negocio: string;
  /** Percentual (0 a 100); a API calcula `comissao` em R$. */
  porcentagem_comissao?: number;
  observacao?: string;
  /** Sem informar, a API usa o Admin que cadastra. */
  responsavel_id?: number;
  /** Padrão na API: "Privado". */
  status_visualizacao?: StatusVisualizacao;
};
export type UpdateNegocioInput = Partial<CreateNegocioInput>;

/**
 * POST /negocios/:id/lotes e PATCH /lotes/:id. Regras da modalidade: "arroba" exige
 * nome e rendimento; "kg" exige nome (rendimento 100); "cabeca" exige qtd_animais e a API
 * grava "Lote único" e rendimento 100; "balancao" exige nome, rendimento e qtd_animais.
 */
export type CreateLoteInput = {
  nome_lote?: string;
  tipo_lote: TipoLote;
  /** Preço por unidade do lote (2 casas); alterá-lo recalcula as cabeças do lote. */
  valor_unidade: number;
  genero: Genero;
  rendimento_carcaca?: number;
  /** Opcionais: null (ou '') limpa. */
  media_carimbo?: string | null;
  ano_carimbo?: string | null;
  /** Só nas modalidades "cabeca" e "balancao". */
  qtd_animais?: number;
};
export type UpdateLoteInput = Partial<CreateLoteInput>;

export type CreateGadoInput = {
  lote_id: number;
  peso_total: number;
  /** Omitida, a API usa a data atual. */
  data_pesagem?: string;
};

/** Trocar `lote_id` move a cabeça para outro lote do mesmo negócio. */
export type UpdateGadoInput = Partial<CreateGadoInput>;

/** Só para gados vindos da fila offline: hora local da pesagem no aparelho ("HH:mm:ss"). */
export type CreateGadoOfflineInput = CreateGadoInput & OrigemOffline & { horario_pesagem?: string };
