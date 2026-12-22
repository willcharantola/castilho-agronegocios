"use client";

import * as React from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Field } from "@/components/form/field";
import { MaskedNumberInput } from "@/components/form/masked-number-input";
import { OpcoesBotoes } from "@/components/form/opcoes-botoes";
import { TintedInput } from "@/components/form/tinted-input";
import { resumoLote } from "@/components/gado-form";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { horaMinutoAtual, instanteDaPesagem, pesoLiquido } from "@/lib/balancao";
import { editarCaminhao, excluirCaminhao, type NegocioRef } from "@/lib/flows/operacoes-lote";
import { formatCurrency, formatHora, formatNumber } from "@/lib/format";
import { mensagemDeErro } from "@/lib/offline/rede";
import type { PesagemBalancao, PesagemBalancaoInput } from "@/lib/api/types";
import type { LoteComPendencia } from "@/lib/offline/pendentes";
import { cn } from "@/lib/utils";
import formStyles from "@/components/gado-form.module.css";
import styles from "./lista-caminhoes.module.css";

const vazioParaUndefined = (v: unknown) => (v === "" || v === null || Number.isNaN(v) ? undefined : v);
/** Enviado no lugar do nº do tíquete, que saiu do formulário. */
const SEM_TICKET = "-";
const MENSAGEM_TARA = "A tara deve ser menor que o peso bruto.";

const schema = z
  .object({
    lote: z.string({ error: "Escolha o lote." }).min(1, "Escolha o lote."),
    placa: z.string().trim().max(10, "Máximo de 10 caracteres."),
    qtd_animais: z.preprocess(
      vazioParaUndefined,
      z.coerce
        .number({ error: "Informe as cabeças do caminhão." })
        .int("Deve ser um número inteiro.")
        .min(1, "Deve ser pelo menos 1."),
    ),
    peso_bruto: z.preprocess(
      vazioParaUndefined,
      z.number({ error: "Informe o peso bruto." }).positive("Deve ser maior que zero."),
    ),
    peso_tara: z.preprocess(vazioParaUndefined, z.number({ error: "Informe o peso da tara." }).min(0)),
    horario: z.string().regex(/^\d{2}:\d{2}$/, "Informe o horário."),
  })
  .refine((v) => v.peso_tara < v.peso_bruto, { path: ["peso_tara"], message: MENSAGEM_TARA });

type FormInput = z.input<typeof schema>;
type FormOutput = z.output<typeof schema>;

/**
 * Formulário de um caminhão do balanção: bruto, tara e o líquido calculado na hora (a API
 * recalcula ao salvar). O horário acompanha o relógio até o usuário alterá-lo. Para limpar após
 * um cadastro, quem usa troca a `key` (um `reset` dentro do submit deixaria erros na tela).
 */
export function CaminhaoForm({
  lotes,
  caminhao,
  loteInicial,
  submitLabel,
  submittingLabel,
  idPrefix = "caminhao-",
  onSubmit,
}: {
  lotes: LoteComPendencia[];
  /** Caminhão em edição (o lote não muda); omitido para cadastro novo. */
  caminhao?: PesagemBalancao;
  /** Lote pré-selecionado no cadastro. */
  loteInicial?: number | null;
  submitLabel: string;
  submittingLabel: string;
  idPrefix?: string;
  /** Lança erro para exibi-lo no formulário. */
  onSubmit: (loteId: number, dados: PesagemBalancaoInput) => Promise<void>;
}) {
  const [erro, setErro] = React.useState<string | null>(null);
  const {
    register,
    handleSubmit,
    control,
    setValue,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm<FormInput, unknown, FormOutput>({
    resolver: zodResolver(schema),
    defaultValues: caminhao
      ? {
          lote: String(caminhao.lote_id),
          placa: caminhao.placa ?? "",
          qtd_animais: caminhao.qtd_animais ?? "",
          peso_bruto: caminhao.peso_bruto,
          peso_tara: caminhao.peso_tara,
          horario: formatHora(caminhao.horario_pesagem),
        }
      : {
          // Pré-seleção só se o lote ainda existir.
          lote: lotes.some((l) => l.lote_id === loteInicial) ? String(loteInicial) : "",
          placa: "",
          qtd_animais: "",
          peso_bruto: null,
          peso_tara: null,
          horario: horaMinutoAtual(),
        },
  });

  // A tela fica aberta entre um caminhão e outro: o horário não pode ficar parado.
  const acompanharRelogio = !caminhao && !dirtyFields.horario;
  React.useEffect(() => {
    if (!acompanharRelogio) return;
    const relogio = setInterval(() => setValue("horario", horaMinutoAtual()), 10_000);
    return () => clearInterval(relogio);
  }, [acompanharRelogio, setValue]);

  const bruto = useWatch({ control, name: "peso_bruto" });
  const tara = useWatch({ control, name: "peso_tara" });
  const pesosInformados = typeof bruto === "number" && typeof tara === "number";
  const liquido = pesosInformados ? pesoLiquido(bruto, tara) : null;
  const taraInvalida = liquido !== null && liquido <= 0;

  const id = (nome: string) => `${idPrefix}${nome}`;

  async function submit(v: FormOutput) {
    setErro(null);
    try {
      await onSubmit(Number(v.lote), {
        placa: v.placa.replace(/\s+/g, "").toUpperCase() || null,
        // Campo fora da tela por enquanto; a API ainda o recebe.
        numero_ticket: SEM_TICKET,
        qtd_animais: v.qtd_animais,
        peso_bruto: v.peso_bruto,
        peso_tara: v.peso_tara,
        horario_pesagem: `${v.horario}:00`,
        // Na edição, o dia gravado é mantido.
        data_pesagem: instanteDaPesagem(v.horario, caminhao ? new Date(caminhao.data_pesagem) : undefined),
      });
    } catch (err) {
      setErro(mensagemDeErro(err));
      return;
    }
  }

  const campoPeso = (nome: "peso_bruto" | "peso_tara", label: string, mensagem?: string) => (
    <Field label={label} htmlFor={id(nome)} error={mensagem}>
      <Controller
        control={control}
        name={nome}
        render={({ field }) => (
          <MaskedNumberInput
            id={id(nome)}
            formato="kg"
            name={field.name}
            value={field.value as number | null | undefined}
            onValueChange={field.onChange}
            onBlur={field.onBlur}
          />
        )}
      />
    </Field>
  );

  return (
    <form onSubmit={handleSubmit(submit)} className="form-fields">
      {caminhao ? null : (
        <Field label="Lote" htmlFor={id("lote")} error={errors.lote?.message}>
          <Controller
            control={control}
            name="lote"
            render={({ field }) => (
              <OpcoesBotoes
                id={id("lote")}
                ariaLabel="Lote"
                opcoes={lotes.map((lote) => ({
                  value: String(lote.lote_id),
                  label: lote.nome_lote,
                  detalhe: `${resumoLote(lote, "balancao")} · ${formatCurrency(lote.valor_unidade)}/@`,
                }))}
                value={field.value}
                onChange={field.onChange}
                grade
              />
            )}
          />
        </Field>
      )}

      <Field label="Placa (opcional)" htmlFor={id("placa")} error={errors.placa?.message}>
        <TintedInput
          id={id("placa")}
          tint="pink"
          maxLength={10}
          autoCapitalize="characters"
          autoComplete="off"
          placeholder="Ex: ABC1D23"
          {...register("placa")}
        />
      </Field>

      <div className={formStyles.row}>
        {campoPeso("peso_bruto", "Peso bruto (kg)", errors.peso_bruto?.message)}
        {campoPeso("peso_tara", "Peso da tara (kg)", taraInvalida ? MENSAGEM_TARA : errors.peso_tara?.message)}
      </div>

      <Field label="Peso líquido (kg)" htmlFor={id("liquido")}>
        <TintedInput
          id={id("liquido")}
          tint="none"
          value={liquido !== null && liquido > 0 ? `${formatNumber(liquido)} kg` : ""}
          placeholder="—"
          disabled
          readOnly
          className={formStyles.readOnlyField}
        />
      </Field>

      <div className={formStyles.row}>
        <Field label="Cabeças" htmlFor={id("qtd")} error={errors.qtd_animais?.message}>
          <TintedInput
            id={id("qtd")}
            tint="pink"
            type="number"
            inputMode="numeric"
            step="1"
            min="1"
            placeholder="Ex: 15"
            {...register("qtd_animais")}
          />
        </Field>
        <Field label="Horário" htmlFor={id("horario")} error={errors.horario?.message}>
          <TintedInput id={id("horario")} tint="pink" type="time" {...register("horario")} />
        </Field>
      </div>

      {erro ? <p className="form-error">{erro}</p> : null}

      <Button type="submit" variant="brand" size="xl" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? submittingLabel : submitLabel}
      </Button>
    </form>
  );
}

/** Edição ou exclusão de um caminhão em modal (pesagem, revisão e detalhe do negócio). */
export function CaminhaoEditDialog({
  caminhao,
  negocio,
  lotes,
  onClose,
  onSaved,
}: {
  /** Caminhão em edição; `null` fecha o modal. */
  caminhao: PesagemBalancao | null;
  negocio: NegocioRef;
  lotes: LoteComPendencia[];
  onClose: () => void;
  onSaved: () => Promise<void> | void;
}) {
  const [excluindo, setExcluindo] = React.useState(false);
  // O lote do caminhão, com os demais caminhões dele: a soma das cabeças vai para o lote.
  const loteDoCaminhao = (c: PesagemBalancao) => {
    const lote = lotes.find((l) => l.lote_id === c.lote_id);
    if (!lote) throw new Error("Lote do caminhão não encontrado. Recarregue a página.");
    return lote;
  };
  const [erro, setErro] = React.useState<string | null>(null);

  function fechar() {
    setErro(null);
    onClose();
  }

  async function excluir() {
    if (!caminhao || !window.confirm("Excluir a pesagem deste caminhão?")) return;
    setErro(null);
    setExcluindo(true);
    try {
      await excluirCaminhao(negocio, loteDoCaminhao(caminhao), caminhao);
      await onSaved();
      fechar();
    } catch (err) {
      setErro(mensagemDeErro(err, "Erro ao excluir a pesagem."));
    } finally {
      setExcluindo(false);
    }
  }

  return (
    <Dialog open={caminhao !== null} onOpenChange={(open) => !open && fechar()} title="Editar caminhão">
      {caminhao ? (
        <div className={cn("form-stack", styles.dialogo)}>
          <CaminhaoForm
            key={caminhao.pesagem_balancao_id}
            idPrefix="editar-caminhao-"
            lotes={lotes}
            caminhao={caminhao}
            submitLabel="Salvar Alterações"
            submittingLabel="Salvando..."
            onSubmit={async (_loteId, dados) => {
              await editarCaminhao(negocio, loteDoCaminhao(caminhao), caminhao, dados);
              await onSaved();
              fechar();
            }}
          />
          {erro ? <p className="form-error">{erro}</p> : null}
          <Button type="button" variant="ghost" size="xl" className="w-full" onClick={excluir} disabled={excluindo}>
            {excluindo ? "Excluindo..." : "Excluir pesagem"}
          </Button>
        </div>
      ) : null}
    </Dialog>
  );
}
