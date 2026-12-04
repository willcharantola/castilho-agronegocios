"use client";

import * as React from "react";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { z } from "zod";
import { BotaoCopiar } from "@/components/form/botao-copiar";
import { TintedInput } from "@/components/form/tinted-input";
import {
  ajudaInscricaoEstadual,
  formatarInscricaoEstadual,
  mensagemInscricaoEstadual,
  TAMANHO_MAXIMO_IE,
  validarInscricaoEstadual,
  type TipoIE,
} from "@/lib/inscricao-estadual";

/**
 * Regra do zod para a inscrição estadual. `original` (edição) devolve o valor gravado: se ele
 * estiver fora do padrão (dados antigos, ex.: em branco) e não for alterado, não bloqueia o
 * envio — a API também o aceita sem mudar nada.
 */
export function inscricaoEstadualSchema(tipo: TipoIE, original?: () => string | null | undefined) {
  return z.string({ error: "Informe a inscrição estadual." }).superRefine((valor, ctx) => {
    if (original && valor === original()) return;
    if (valor.trim() === "") ctx.addIssue({ code: "custom", message: "Informe a inscrição estadual." });
    else if (!validarInscricaoEstadual(valor, tipo))
      ctx.addIssue({ code: "custom", message: mensagemInscricaoEstadual(tipo) });
  });
}

/** Caracteres que contam para a posição do cursor (a pontuação é recolocada pela máscara). */
const SIGNIFICATIVO = /[0-9P]/;

/** Posição no texto formatado logo após o `n`-ésimo caractere significativo. */
function posicaoAposSignificativos(formatado: string, n: number): number {
  if (n === 0) return 0;
  let vistos = 0;
  for (let i = 0; i < formatado.length; i++) {
    if (SIGNIFICATIVO.test(formatado[i])) vistos++;
    if (vistos === n) return i + 1;
  }
  return formatado.length;
}

/**
 * Inscrição estadual com a máscara de MS/GO, MT ou SP aplicada enquanto digita (o estado sai
 * da quantidade de dígitos). Na fazenda aceita também o produtor rural de SP (P + 12 dígitos),
 * com o botão "Produtor rural SP (P)" para quem está no teclado numérico do celular. O valor
 * guardado no formulário já sai mascarado.
 *
 * Use dentro de um IconField com `htmlFor` igual ao `id` (o erro do IconField tem o id
 * `${id}-erro`, ligado ao campo por aria-describedby).
 */
export function InscricaoEstadualInput<T extends FieldValues>({
  control,
  name,
  tipo,
  id,
  copiavel,
}: {
  control: Control<T>;
  name: Path<T>;
  tipo: TipoIE;
  id: string;
  /** Botão de copiar ao lado do campo (fichas). */
  copiavel?: boolean;
}) {
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const idAjuda = `${id}-ajuda`;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => {
        const valor = (field.value as string | undefined) ?? "";
        const rural = tipo === "fazenda" && valor.startsWith("P");

        function aplicar(bruto: string, cursor: number | null) {
          const formatado = formatarInscricaoEstadual(bruto, tipo);
          field.onChange(formatado);
          // No fim (o caso comum) o navegador já deixa o cursor no fim. Ao editar no meio,
          // mantém o cursor depois do mesmo dígito em que estava.
          if (cursor === null || cursor >= bruto.length) return;
          const antes = [...bruto.slice(0, cursor).toUpperCase()].filter((c) => SIGNIFICATIVO.test(c)).length;
          const pos = posicaoAposSignificativos(formatado, antes);
          requestAnimationFrame(() => inputRef.current?.setSelectionRange(pos, pos));
        }

        function alternarProdutorRural() {
          const digitos = valor.replace(/\D/g, "");
          field.onChange(formatarInscricaoEstadual(rural ? digitos : `P${digitos}`, tipo));
          inputRef.current?.focus();
        }

        return (
          <div className="ie-campo">
            <div className="ie-linha">
              <TintedInput
                tint="pink"
                id={id}
                name={field.name}
                ref={(el) => {
                  inputRef.current = el;
                  field.ref(el);
                }}
                value={valor}
                onChange={(e) => aplicar(e.target.value, e.target.selectionStart)}
                onBlur={field.onBlur}
                placeholder={rural ? "P-00000000.0/000" : "00.000.000-0"}
                maxLength={TAMANHO_MAXIMO_IE}
                autoComplete="off"
                // Fazenda: o P vem do botão ao lado, então o teclado numérico basta; num teclado
                // físico o P também pode ser digitado.
                inputMode="numeric"
                autoCapitalize={tipo === "fazenda" ? "characters" : "off"}
                spellCheck={false}
                aria-invalid={fieldState.error ? true : undefined}
                aria-describedby={fieldState.error ? `${idAjuda} ${id}-erro` : idAjuda}
              />
              {tipo === "fazenda" ? (
                <button
                  type="button"
                  className="ie-chip"
                  aria-pressed={rural}
                  onClick={alternarProdutorRural}
                  title="Inscrição de produtor rural de SP (começa com P)"
                >
                  Produtor rural SP (P)
                </button>
              ) : null}
              {copiavel ? <BotaoCopiar alvo={id} rotulo="inscrição estadual" /> : null}
            </div>
            <p id={idAjuda} className="field-hint">
              {ajudaInscricaoEstadual(tipo)}
            </p>
          </div>
        );
      }}
    />
  );
}
