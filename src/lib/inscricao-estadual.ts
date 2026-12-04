// Inscrição estadual de frigorífico e fazenda nos formatos de MS, GO, MT e SP. O estado não é
// informado nem guardado: o formato sai da quantidade de dígitos. O valor é gravado com a
// máscara. Só formato: dígito verificador não é conferido.
//
// Mesma implementação de api-castilho-agronegocios/src/common/inscricao-estadual.util.ts, com
// os mesmos testes: alterar os dois juntos.
//
//   9 dígitos      XX.XXX.XXX-X       MS e GO
//   11 dígitos     XXXXXXXXXX-X       MT
//   12 dígitos     XXX.XXX.XXX.XXX    SP
//   P + 12 dígitos P-XXXXXXXX.X/XXX   SP, produtor rural (só fazenda)

export type TipoIE = "frigorifico" | "fazenda";

/** Máscara mais longa (16) com folga; é o tamanho da coluna no banco (VARCHAR(20)). */
export const TAMANHO_MAXIMO_IE = 20;

/** Formata progressivamente enquanto o usuário digita. Aceita valor com ou sem pontuação. */
export function formatarInscricaoEstadual(entrada: string, tipo: TipoIE): string {
  const bruto = (entrada ?? "").toUpperCase();
  const rural = tipo === "fazenda" && /^\s*P/.test(bruto);
  const n = bruto.replace(/\D/g, "").slice(0, 12);

  if (rural) {
    // P-XXXXXXXX.X/XXX
    let out = "P";
    if (n.length > 0) out += "-" + n.slice(0, 8);
    if (n.length > 8) out += "." + n.slice(8, 9);
    if (n.length > 9) out += "/" + n.slice(9, 12);
    return out;
  }
  if (n.length <= 9) {
    // MS/GO: XX.XXX.XXX-X
    let out = n.slice(0, 2);
    if (n.length > 2) out += "." + n.slice(2, 5);
    if (n.length > 5) out += "." + n.slice(5, 8);
    if (n.length > 8) out += "-" + n.slice(8, 9);
    return out;
  }
  if (n.length <= 11) {
    // MT: XXXXXXXXXX-X
    return n.slice(0, 10) + (n.length > 10 ? "-" + n.slice(10) : "");
  }
  // SP: XXX.XXX.XXX.XXX
  return `${n.slice(0, 3)}.${n.slice(3, 6)}.${n.slice(6, 9)}.${n.slice(9, 12)}`;
}

/** Valor COMPLETO e no formato de algum dos estados. */
export function validarInscricaoEstadual(valor: string, tipo: TipoIE): boolean {
  const v = (valor ?? "").trim();
  if (tipo === "fazenda" && /^P-\d{8}\.\d\/\d{3}$/.test(v)) return true;
  return /^(\d{2}\.\d{3}\.\d{3}-\d|\d{10}-\d|\d{3}\.\d{3}\.\d{3}\.\d{3})$/.test(v);
}

export function mensagemInscricaoEstadual(tipo: TipoIE): string {
  return (
    "Inscrição estadual incompleta ou em formato inválido (MS/GO: 9 dígitos; MT: 11; SP: 12" +
    (tipo === "fazenda" ? "; produtor rural SP: P + 12)." : ").")
  );
}

/** Exemplos mostrados sob o campo. */
export function ajudaInscricaoEstadual(tipo: TipoIE): string {
  return (
    "MS/GO: 28.123.456-8 · MT: 0013000001-9 · SP: 110.042.490.114" +
    (tipo === "fazenda" ? " · produtor rural SP: P-00000000.0/000" : "")
  );
}

/** Só os dígitos (e o P), para a busca comparar com ou sem pontuação. */
export function semPontuacaoIE(valor: string | null | undefined): string {
  return (valor ?? "").toUpperCase().replace(/[^0-9P]/g, "");
}
