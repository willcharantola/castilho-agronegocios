// Testes da inscrição estadual (lib/inscricao-estadual.ts). Mesma tabela da API
// (src/common/inscricao-estadual.util.spec.ts). Rodar com `npm test`.
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { formatarInscricaoEstadual, semPontuacaoIE, validarInscricaoEstadual } from "./inscricao-estadual.ts";

describe("formatarInscricaoEstadual", () => {
  const casos = [
    ["281234568", "frigorifico", "28.123.456-8"],
    ["28.123.456-8", "frigorifico", "28.123.456-8"],
    ["00130000019", "frigorifico", "0013000001-9"],
    ["109876547", "frigorifico", "10.987.654-7"],
    ["110042490114", "frigorifico", "110.042.490.114"],
    ["110042490114999", "frigorifico", "110.042.490.114"],
    ["P012345678123", "fazenda", "P-01234567.8/123"],
    ["p-01234567.8/123", "fazenda", "P-01234567.8/123"],
    ["P", "fazenda", "P"],
    ["P0", "fazenda", "P-0"],
    ["P-", "fazenda", "P"],
    ["P012345678123", "frigorifico", "012.345.678.123"],
    ["abc", "frigorifico", ""],
    ["abc", "fazenda", ""],
  ];
  for (const [entrada, tipo, esperado] of casos) {
    it(`${entrada} (${tipo}) → ${JSON.stringify(esperado)}`, () => {
      assert.equal(formatarInscricaoEstadual(entrada, tipo), esperado);
    });
  }

  it("é idempotente", () => {
    for (const v of ["28.123.456-8", "0013000001-9", "110.042.490.114", "2812", "2812345678"]) {
      const uma = formatarInscricaoEstadual(v, "frigorifico");
      assert.equal(formatarInscricaoEstadual(uma, "frigorifico"), uma);
    }
    assert.equal(formatarInscricaoEstadual("P-01234567.8/123", "fazenda"), "P-01234567.8/123");
  });

  it("muda de máscara conforme a quantidade de dígitos (MS/GO → MT → SP)", () => {
    assert.equal(formatarInscricaoEstadual("2812345", "frigorifico"), "28.123.45");
    assert.equal(formatarInscricaoEstadual("2812345678", "frigorifico"), "2812345678");
    assert.equal(formatarInscricaoEstadual("28123456789", "frigorifico"), "2812345678-9");
    assert.equal(formatarInscricaoEstadual("281234567890", "frigorifico"), "281.234.567.890");
  });
});

describe("validarInscricaoEstadual", () => {
  it("aceita os formatos completos de MS/GO, MT e SP", () => {
    for (const v of ["28.123.456-8", "0013000001-9", "110.042.490.114"]) {
      assert.equal(validarInscricaoEstadual(v, "frigorifico"), true, v);
      assert.equal(validarInscricaoEstadual(v, "fazenda"), true, v);
    }
  });

  it("produtor rural SP (P) só vale na fazenda", () => {
    assert.equal(validarInscricaoEstadual("P-01234567.8/123", "fazenda"), true);
    assert.equal(validarInscricaoEstadual("P-01234567.8/123", "frigorifico"), false);
  });

  it("recusa incompletos, vazio e texto", () => {
    for (const v of ["2812345678", "28.123.456", "", " ", "281234568", "ISENTO"]) {
      assert.equal(validarInscricaoEstadual(v, "frigorifico"), false, JSON.stringify(v));
      assert.equal(validarInscricaoEstadual(v, "fazenda"), false, JSON.stringify(v));
    }
  });
});

describe("semPontuacaoIE (busca)", () => {
  it("compara com ou sem pontuação", () => {
    assert.equal(semPontuacaoIE("110.042.490.114"), "110042490114");
    assert.equal(semPontuacaoIE("p-01234567.8/123"), "P012345678123");
  });
});
