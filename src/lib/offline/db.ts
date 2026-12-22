import Dexie, { type Table } from "dexie";

/**
 * Tipos de registro da fila offline, na ordem em que precisam ser sincronizados
 * (cada um pode referenciar os anteriores):
 * - `fazenda`: só cadastros antigos — hoje a fazenda nasce dentro do `pecuarista`
 *   (payload.fazendas), num único item da fila, para sincronizar na mesma transação.
 * - `negocio_atualizacao`: PATCH /negocios/:id feito offline (ex.: informações do negócio
 *   corrigidas ao voltar no fluxo).
 * - `lote` / `lote_atualizacao` / `lote_exclusao`: POST /negocios/:id/lotes, PATCH e DELETE
 *   /lotes/:id. Negócio → lotes → gados: o lote referencia o negócio e o gado, o lote. A
 *   exclusão vai depois dos gados (só é permitida em lote sem cabeças).
 * - `pesagem_balancao`: POST /lotes/:id/pesagens-balancao (caminhão do balanção), depois do lote.
 * - `conclusao`: PATCH /negocios/:id/concluir feito offline (hora_fim_pesagem do aparelho).
 */
export const ORDEM_SINCRONIZACAO = [
  "fazenda",
  "pecuarista",
  "comprador",
  "negocio",
  "negocio_atualizacao",
  "lote",
  "lote_atualizacao",
  "gado",
  "pesagem_balancao",
  "lote_exclusao",
  "conclusao",
] as const;

export type EntidadeOffline = (typeof ORDEM_SINCRONIZACAO)[number];

/**
 * `revisao`: item gravado antes de uma mudança no modelo de dados que ficou incompleto
 * (ver migração v3). Não é enviado; o usuário corrige (gado, no modal de edição) ou descarta.
 */
export type StatusPendente = "pendente" | "sincronizando" | "erro" | "revisao";

export interface RegistroPendente {
  /** Chave local autoincrementada (nunca reutilizada). Exposta nas telas como id negativo. */
  id?: number;
  /** Identificador da entidade; vai para a API como `uuid_origem` (idempotência). */
  uuid: string;
  entidade: EntidadeOffline;
  /**
   * Dados do formulário. Referências a registros ainda pendentes ficam em campos
   * `<x>_uuid_local` (ou `<x>_uuids_locais` para listas), resolvidos na sincronização.
   */
  payload: Record<string, unknown>;
  /**
   * Dados só para exibir o registro nas telas enquanto pendente (nomes, valores
   * estimados, ids como aparecem na tela). Nunca enviado à API.
   */
  exibicao?: Record<string, unknown>;
  status: StatusPendente;
  criadoEm: number;
  erroMensagem?: string;
}

export interface CacheLeitura {
  /** Ex.: "fazendas", "pecuaristas", "negocio:12". */
  chave: string;
  dados: unknown;
  atualizadoEm: number;
}

/** uuid local → id real no banco, gravado quando o registro é sincronizado. */
export interface Mapeamento {
  uuid: string;
  /**
   * `id` do RegistroPendente de origem (para quem ainda guarda o id negativo). Fazendas
   * novas cadastradas dentro de um pecuarista usam o id local delas (ver fila.ts,
   * `idTemporarioFazendaAninhada`).
   */
  idLocal: number;
  entidade: EntidadeOffline;
  idReal: number;
}

class OfflineDB extends Dexie {
  pendentes!: Table<RegistroPendente, number>;
  cache!: Table<CacheLeitura, string>;
  mapeamentos!: Table<Mapeamento, string>;

  constructor() {
    super("castilho-offline-db");
    this.version(1).stores({
      pendentes: "++id, uuid, entidade, status, [entidade+status]",
      cache: "chave",
      mapeamentos: "uuid, idLocal",
    });
    // v2: o cadastro passou a se chamar "pecuarista". O schema dos índices não muda;
    // a versão nova existe para converter, uma única vez, o que já está no aparelho.
    this.version(2)
      .stores({
        pendentes: "++id, uuid, entidade, status, [entidade+status]",
        cache: "chave",
        mapeamentos: "uuid, idLocal",
      })
      .upgrade(async (tx) => {
        await tx
          .table<RegistroPendente, number>("pendentes")
          .toCollection()
          .modify((registro) => {
            registro.entidade = renomearTermoAntigo(registro.entidade) as EntidadeOffline;
            registro.payload = renomearChaves(registro.payload) as Record<string, unknown>;
            if (registro.exibicao) {
              registro.exibicao = renomearChaves(registro.exibicao) as Record<string, unknown>;
            }
          });
        await tx
          .table<Mapeamento, string>("mapeamentos")
          .toCollection()
          .modify((mapeamento) => {
            mapeamento.entidade = renomearTermoAntigo(mapeamento.entidade) as EntidadeOffline;
          });
        // `chave` é a chave primária (ex.: a lista de pecuaristas): regrava os itens em vez de alterá-los.
        const cache = tx.table<CacheLeitura, string>("cache");
        const itens = await cache.toArray();
        await cache.clear();
        await cache.bulkPut(
          itens.map((item) => ({
            ...item,
            chave: renomearTermoAntigo(item.chave),
            dados: renomearChaves(item.dados),
          }))
        );
      });
    // v3: novo modelo de dados (atualizacoes-novoBD.md). Converte a fila gravada no formato
    // antigo; o que não dá para completar sozinho fica como "revisao" em vez de ir incompleto.
    this.version(3)
      .stores({
        pendentes: "++id, uuid, entidade, status, [entidade+status]",
        cache: "chave",
        mapeamentos: "uuid, idLocal",
      })
      .upgrade(async (tx) => {
        await tx.table<RegistroPendente, number>("pendentes").toCollection().modify(migrarParaNovoModelo);
      });
    // v4: lotes (instrucoes-atualizacoesbd11.md). Gênero, rendimento, valor da unidade, carimbo
    // e tipo de lote passaram do negócio/gado para o lote: gados no formato antigo não são
    // enviados (ficam em "revisao"); negócios perdem os campos que agora são do lote.
    this.version(4)
      .stores({
        pendentes: "++id, uuid, entidade, status, [entidade+status]",
        cache: "chave",
        mapeamentos: "uuid, idLocal",
      })
      .upgrade(async (tx) => {
        await tx.table<RegistroPendente, number>("pendentes").toCollection().modify(migrarParaLotes);
      });
    // v5: bd-12 (atualizacao-bd12.md). O preço volta do lote para o negócio, o comprador
    // pode ser um pecuarista e o frigorífico perde o telefone. Converte a fila; as leituras
    // guardadas (cache) estão no formato antigo e são descartadas — a próxima busca online
    // as regrava.
    this.version(5)
      .stores({
        pendentes: "++id, uuid, entidade, status, [entidade+status]",
        cache: "chave",
        mapeamentos: "uuid, idLocal",
      })
      .upgrade(async (tx) => {
        const pendentes = tx.table<RegistroPendente, number>("pendentes");
        // Precisa ver a fila inteira (o preço do negócio vem dos lotes dele).
        await pendentes.bulkPut(migrarParaBd12(await pendentes.toArray()));
        await tx.table<CacheLeitura, string>("cache").clear();
      });
    // v6: bd-13 (instrucoes-atualizacaobd13.md). O preço volta do negócio para cada lote,
    // valor_total vira valor_total_bruto (mais o novo valor_total_liquido) e o frigorífico
    // troca a pessoa de contato pela inscrição estadual. O preço dos negócios já
    // sincronizados vem das leituras guardadas (formato bd-12), descartadas em seguida.
    this.version(6)
      .stores({
        pendentes: "++id, uuid, entidade, status, [entidade+status]",
        cache: "chave",
        mapeamentos: "uuid, idLocal",
      })
      .upgrade(async (tx) => {
        const pendentes = tx.table<RegistroPendente, number>("pendentes");
        const cache = tx.table<CacheLeitura, string>("cache");
        const precosNoCache = new Map<number, number>();
        for (const item of await cache.toArray()) {
          const negocio = item.chave.startsWith("negocio:")
            ? (item.dados as { negocio_id?: number; valor_unidade?: unknown } | null)
            : null;
          if (negocio?.negocio_id != null && negocio.valor_unidade != null) {
            precosNoCache.set(negocio.negocio_id, Number(negocio.valor_unidade));
          }
        }
        await pendentes.bulkPut(migrarParaBd13(await pendentes.toArray(), precosNoCache));
        await cache.clear();
      });
  }
}

/**
 * Migração v6 da fila (bd-13):
 * - lote pendente sem preço recebe o `valor_unidade` do negócio: do negócio pendente na
 *   fila ou, se o negócio já foi sincronizado, da leitura guardada dele (`precosNoCache`,
 *   negocio_id → preço). Sem nenhum dos dois, fica em "revisao" (editar o lote e informar o
 *   valor o devolve à fila);
 * - o negócio pendente perde o `valor_unidade`; a alteração de negócio com preço perde o
 *   campo e, se não sobrar mais nada, fica em "revisao" (o preço agora se altera em cada lote);
 * - o frigorífico pendente perde a `pessoa_contato` e fica em "revisao" sem a inscrição estadual.
 */
export function migrarParaBd13(registros: RegistroPendente[], precosNoCache: Map<number, number>): RegistroPendente[] {
  const precoDoNegocioPendente = new Map<string, number>();
  for (const r of registros) {
    if (r.entidade === "negocio" && r.payload.valor_unidade != null) {
      precoDoNegocioPendente.set(r.uuid, Number(r.payload.valor_unidade));
    }
  }
  for (const r of registros) {
    const p = r.payload;
    switch (r.entidade) {
      case "negocio":
        delete p.valor_unidade;
        break;
      case "negocio_atualizacao": {
        if (!("valor_unidade" in p)) break;
        delete p.valor_unidade;
        if (Object.keys(p).every((campo) => campo === "negocio_id")) {
          r.status = "revisao";
          r.erroMensagem =
            "Alteração do valor feita antes da atualização do sistema: agora cada lote tem o seu valor. " +
            "Descarte e altere o valor em cada lote do negócio.";
        }
        break;
      }
      case "lote": {
        if (p.valor_unidade != null) break;
        const preco =
          typeof p.negocio_uuid_local === "string"
            ? precoDoNegocioPendente.get(p.negocio_uuid_local)
            : precosNoCache.get(p.negocio_id as number);
        if (preco !== undefined) {
          p.valor_unidade = preco;
        } else {
          r.status = "revisao";
          r.erroMensagem =
            "Lote cadastrado antes da atualização do sistema: agora cada lote tem o seu valor. " +
            "Edite o lote e informe o valor.";
        }
        break;
      }
      case "comprador":
        delete p.pessoa_contato;
        if (!p.inscricao_estadual) {
          r.status = "revisao";
          r.erroMensagem =
            "Frigorífico cadastrado antes da atualização do sistema: agora a inscrição estadual é " +
            "obrigatória. Descarte e cadastre de novo, informando a inscrição estadual.";
        }
        break;
    }
  }
  return registros;
}

/**
 * Migração v5 da fila (bd-12):
 * - negócio pendente recebe o `valor_unidade` dos seus lotes pendentes; sem lote, ou com
 *   lotes de preços diferentes (agora o valor é único), fica em "revisao";
 * - lotes (cadastro e alteração) perdem o `valor_unidade`; o comprador perde o `telefone`;
 * - o comprador_id antigo continua valendo como frigorífico (é o formato plano da fila).
 */
export function migrarParaBd12(registros: RegistroPendente[]): RegistroPendente[] {
  const precosDoNegocio = new Map<string, number[]>();
  for (const r of registros) {
    if (r.entidade !== "lote" || r.payload.valor_unidade == null) continue;
    const uuidNegocio = r.payload.negocio_uuid_local as string | undefined;
    if (!uuidNegocio) continue;
    precosDoNegocio.set(uuidNegocio, [...(precosDoNegocio.get(uuidNegocio) ?? []), Number(r.payload.valor_unidade)]);
  }
  for (const r of registros) {
    const p = r.payload;
    switch (r.entidade) {
      case "negocio": {
        if (p.valor_unidade != null) break;
        const precos = precosDoNegocio.get(r.uuid) ?? [];
        if (precos.length > 0) p.valor_unidade = precos[0];
        if (precos.length === 0 || new Set(precos).size > 1) {
          r.status = "revisao";
          r.erroMensagem =
            precos.length === 0
              ? "Negócio cadastrado antes da atualização do sistema: agora o valor da unidade é do negócio. " +
                "Descarte e cadastre de novo, informando o valor."
              : "Negócio cadastrado antes da atualização do sistema com valores diferentes por lote: agora o " +
                "valor da unidade é um só para o negócio. Descarte e cadastre de novo.";
        }
        break;
      }
      case "lote":
      case "lote_atualizacao":
        delete p.valor_unidade;
        break;
      case "comprador":
        delete p.telefone;
        break;
    }
  }
  return registros;
}

/** Campos que passaram para o lote (v4). */
const CAMPOS_DO_LOTE = [
  "tipo_lote",
  "valor_unidade",
  "media_carimbo",
  "porcentagem_rendimento_nelore",
  "porcentagem_rendimento_anelorado",
  "porcentagem_rendimento_angus",
  "porcentagem_rendimento_composto",
];
const CAMPOS_ANTIGOS_GADO = ["negocio_id", "negocio_uuid_local", "genero", "denominacao", "ano_carimbo"];

/** Migração v4 de um item da fila. */
export function migrarParaLotes(registro: RegistroPendente) {
  const p = registro.payload;
  switch (registro.entidade) {
    case "gado": {
      if (CAMPOS_ANTIGOS_GADO.some((campo) => campo in p) || !("lote_id" in p || "lote_uuid_local" in p)) {
        registro.status = "revisao";
        registro.erroMensagem =
          "Cabeça cadastrada antes da atualização do sistema (agora cada cabeça pertence a um lote). " +
          "Descarte e cadastre de novo, escolhendo o lote.";
      }
      break;
    }
    case "negocio": {
      if (p.tipo_gado === "Magro") p.tipo_gado = "Reposicao";
      for (const campo of CAMPOS_DO_LOTE) delete p[campo];
      // Itens da v3 em revisão só por falta de carimbo/rendimentos (agora do lote) voltam à fila.
      if (registro.status === "revisao") {
        if (p.tipo_negocio) {
          registro.status = "pendente";
          registro.erroMensagem = undefined;
        } else {
          marcarRevisao(registro, ["tipo de negócio"]);
        }
      }
      break;
    }
    case "negocio_atualizacao": {
      const antigos = [...CAMPOS_DO_LOTE, "qtd_animais", "valor_total"].filter((campo) => campo in p);
      if (antigos.length > 0) {
        for (const campo of antigos) delete p[campo];
        registro.status = "revisao";
        registro.erroMensagem =
          "Alteração feita antes da atualização do sistema: quantidade, valor e rendimento agora " +
          "ficam no lote. Descarte e informe os dados no lote do negócio.";
      }
      break;
    }
  }
}

const RACAS = ["Nelore", "Anelorado", "Angus", "Composto"];
const CAMPOS_RENDIMENTO = [
  "porcentagem_rendimento_nelore",
  "porcentagem_rendimento_anelorado",
  "porcentagem_rendimento_angus",
  "porcentagem_rendimento_composto",
];

function marcarRevisao(registro: RegistroPendente, faltando: string[]) {
  registro.status = "revisao";
  registro.erroMensagem =
    `Cadastro feito antes da atualização do sistema — falta: ${faltando.join(", ")}. ` +
    (registro.entidade === "gado" ? "Edite a cabeça para corrigir ou descarte." : "Descarte e cadastre de novo.");
}

/** Migração v3 de um item da fila. */
export function migrarParaNovoModelo(registro: RegistroPendente) {
  const p = registro.payload;
  switch (registro.entidade) {
    case "gado": {
      // Rendimento agora é por negócio (pela categoria do animal); carimbo por animal deixou de existir.
      delete p.rendimento_carcaca;
      delete p.carimbo;
      if (!RACAS.includes(p.denominacao as string)) {
        marcarRevisao(registro, ["categoria de rendimento (Nelore, Anelorado, Angus ou Composto)"]);
      }
      break;
    }
    case "negocio": {
      if (p.tipo_gado === "Magro") p.tipo_gado = "Reposicao";
      const faltando: string[] = [];
      if (!p.tipo_negocio) faltando.push("tipo de negócio");
      if (!p.media_carimbo) faltando.push("média do carimbo");
      if (p.modalidade === "arroba" && CAMPOS_RENDIMENTO.some((campo) => p[campo] == null)) {
        faltando.push("rendimentos por raça");
      }
      if (faltando.length > 0) marcarRevisao(registro, faltando);
      break;
    }
    case "pecuarista": {
      // fazenda_ids / fazenda_uuids_locais → fazendas: [{ fazenda_id }] (POST aninhado).
      if (Array.isArray(p.fazendas)) break;
      const ids = (p.fazenda_ids as number[] | undefined) ?? [];
      const uuids = (p.fazenda_uuids_locais as string[] | undefined) ?? [];
      p.fazendas = [
        ...ids.map((fazenda_id) => ({ fazenda_id })),
        ...uuids.map((uuid) => ({ fazenda_id: null, fazenda_uuid_local: uuid })),
      ];
      delete p.fazenda_ids;
      delete p.fazenda_uuids_locais;
      if (ids.length + uuids.length === 0) marcarRevisao(registro, ["ao menos uma fazenda"]);
      break;
    }
  }
}

/** Migração v2: troca o termo antigo pelo novo (singular/plural, minúscula/maiúscula). */
const TERMO_ANTIGO = /(v|V)endedor(es)?/g;

function renomearTermoAntigo(texto: string): string {
  return texto.replace(TERMO_ANTIGO, (_, inicial: string, plural?: string) =>
    `${inicial === "V" ? "P" : "p"}ecuarista${plural ? "s" : ""}`
  );
}

/** Renomeia as chaves de objetos (em qualquer nível); os valores não são alterados. */
function renomearChaves(valor: unknown): unknown {
  if (Array.isArray(valor)) return valor.map(renomearChaves);
  if (valor !== null && typeof valor === "object" && Object.getPrototypeOf(valor) === Object.prototype) {
    return Object.fromEntries(
      Object.entries(valor).map(([chave, v]) => [renomearTermoAntigo(chave), renomearChaves(v)])
    );
  }
  return valor;
}

export const offlineDb = new OfflineDB();
