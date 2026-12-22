// Aparelho em Cuiabá (UTC-4), como no uso real.
process.env.TZ = "America/Cuiaba";

import assert from "node:assert/strict";
import { test } from "node:test";
import {
  agregarLotesBalancao,
  calcularLoteBalancao,
  comCabecasDosCaminhoes,
  instanteDaPesagem,
  pesoDeCarcaca,
  pesoLiquido,
} from "./balancao.ts";

// O lote guarda 1 (provisório): as cabeças vêm sempre dos caminhões.
const lote = (extra = {}) => ({
  qtd_animais: 1,
  rendimento_carcaca: 52,
  valor_unidade: 300,
  pesagens_balancao: [
    { peso_liquido: 25000, qtd_animais: 15 },
    { peso_liquido: 18000, qtd_animais: 13 },
  ],
  ...extra,
});

test("exemplo conferido à mão: igual à API", () => {
  const r = calcularLoteBalancao(lote());
  assert.equal(r.qtd_animais, 28);
  assert.equal(r.peso_total_quilos, 43000);
  assert.ok(Math.abs(r.peso_total_arroba - 1490.6667) < 0.0001);
  assert.equal(r.valor_total_lote, 447200);
  assert.ok(Math.abs(r.peso_medio_quilos - 1535.7143) < 0.0001);
  assert.equal(r.valor_medio_cabeca_lote, 15971.43);
  assert.ok(Math.abs(pesoDeCarcaca(r.peso_total_arroba) - 22360) < 1e-6);
});

test("sem caminhões: 0 cabeças, pesos null e valor 0; sem cabeças: médias null", () => {
  const vazio = calcularLoteBalancao(lote({ pesagens_balancao: [] }));
  assert.equal(vazio.qtd_animais, 0);
  assert.equal(vazio.peso_total_quilos, null);
  assert.equal(vazio.valor_total_lote, 0);
  const semCabecas = lote({ pesagens_balancao: [{ peso_liquido: 25000, qtd_animais: null }] });
  assert.equal(calcularLoteBalancao(semCabecas).peso_medio_quilos, null);
  assert.equal(agregarLotesBalancao([]).peso_total_quilos, null);
});

test("negócio: rendimento ponderado pelo peso vivo", () => {
  const r = agregarLotesBalancao([
    lote({ rendimento_carcaca: 50, pesagens_balancao: [{ peso_liquido: 30000, qtd_animais: 10 }] }),
    lote({ rendimento_carcaca: 60, pesagens_balancao: [{ peso_liquido: 10000, qtd_animais: 10 }] }),
  ]);
  assert.ok(Math.abs(r.rendimento_medio - 52.5) < 1e-9);
  assert.equal(r.peso_medio_quilos, 2000);
});

test("peso líquido sem ruído de ponto flutuante", () => {
  assert.equal(pesoLiquido(40000.3, 15000.1), 25000.2);
});

test("exibição: troca a quantidade guardada no lote pela soma dos caminhões", () => {
  const negocio = {
    modalidade: "balancao",
    qtd_animais: 2,
    valor_total_bruto: 447200,
    valor_medio: 223600,
    lotes: [lote(), lote({ pesagens_balancao: [] })],
  };
  const r = comCabecasDosCaminhoes(negocio);
  assert.deepEqual(
    r.lotes.map((l) => l.qtd_animais),
    [28, 0],
  );
  assert.equal(r.qtd_animais, 28);
  assert.equal(r.valor_medio, 15971.43);
  assert.ok(Math.abs(r.peso_medio_quilos - 1535.7143) < 0.0001);
  const kg = { ...negocio, modalidade: "kg" };
  assert.equal(comCabecasDosCaminhoes(kg), kg);
});

test("10:30 em Cuiabá é 14:30 UTC, no mesmo dia; 21h vira o dia só em UTC", () => {
  const dia = new Date("2026-12-19T15:00:00Z");
  assert.equal(instanteDaPesagem("10:30", dia), "2026-12-19T14:30:00.000Z");
  assert.equal(instanteDaPesagem("21:00", dia), "2026-12-20T01:00:00.000Z");
});
