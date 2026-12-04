"use client";

import { Building2 } from "lucide-react";
import type { Control, FieldErrors } from "react-hook-form";
import { z } from "zod";
import { ComCopiar } from "@/components/form/botao-copiar";
import { IconField } from "@/components/form/icon-field";
import { MaskedTextField } from "@/components/form/masked-text-field";
import { InscricaoEstadualInput, inscricaoEstadualSchema } from "@/components/form/inscricao-estadual-input";
import { cnpjValido, mascaraCnpj } from "@/lib/documentos";

/**
 * Campos de documento da fazenda: inscrição estadual obrigatória (MS/GO, MT, SP ou produtor
 * rural SP) e CNPJ opcional. `ieOriginal` (edição): a inscrição gravada; se estiver fora do
 * padrão (dados antigos) e não for alterada, não bloqueia salvar os outros campos.
 */
export const criarDocumentosFazendaSchema = (ieOriginal?: () => string | null | undefined) => ({
  inscricao_estadual: inscricaoEstadualSchema("fazenda", ieOriginal),
  cnpj: z
    .string()
    .trim()
    .refine((v) => v === "" || cnpjValido(v), "CNPJ inválido. Confira os números.")
    .optional(),
});
export const documentosFazendaSchema = criarDocumentosFazendaSchema();

type ComDocumentos = { inscricao_estadual: string; cnpj?: string };

/** Inscrição estadual e CNPJ opcional, com máscara, no cadastro e na edição da fazenda. */
export function DocumentosFazendaFields<T extends ComDocumentos>({
  control,
  errors,
  icone,
  copiavel,
}: {
  control: Control<T>;
  errors: FieldErrors<T>;
  /** Ícone do campo da inscrição estadual. */
  icone: React.ComponentProps<typeof IconField>["icon"];
  /** Botão de copiar ao lado de cada campo (detalhe da fazenda). */
  copiavel?: boolean;
}) {
  // Os campos são iguais em todos os formulários de fazenda que usam este componente.
  const ctrl = control as unknown as Control<ComDocumentos>;
  const erros = errors as FieldErrors<ComDocumentos>;
  return (
    <>
      <IconField
        icon={icone}
        label="Inscrição Estadual"
        htmlFor="inscricao_estadual"
        error={erros.inscricao_estadual?.message}
      >
        <InscricaoEstadualInput
          control={ctrl}
          name="inscricao_estadual"
          tipo="fazenda"
          id="inscricao_estadual"
          copiavel={copiavel}
        />
      </IconField>

      <IconField icon={Building2} label="CNPJ (opcional)" htmlFor="cnpj" error={erros.cnpj?.message}>
        <ComCopiar alvo={copiavel ? "cnpj" : undefined} rotulo="CNPJ">
          <MaskedTextField
            control={ctrl}
            name="cnpj"
            mascara={mascaraCnpj}
            id="cnpj"
            placeholder="00.000.000/0000-00"
          />
        </ComCopiar>
      </IconField>
    </>
  );
}
