"use client";

import * as React from "react";
import { NumericFormat } from "react-number-format";
import { TintedInput } from "@/components/form/tinted-input";

type MaskedNumberInputProps = {
  id: string;
  /** "moeda" → R$ 1.234,56 · "percentual" → 12,5% (limitado a 0–100) · "kg" → 40.000 kg. */
  formato: "moeda" | "percentual" | "kg";
  value: number | string | null | undefined;
  /**
   * Recebe o número puro (sem máscara), ou `null` quando o campo é apagado. Não é
   * `undefined` de propósito: num Controller do react-hook-form, `undefined` faz o campo
   * voltar ao valor inicial (defaultValues) e o valor apagado reaparece.
   */
  onValueChange: (value: number | null) => void;
  onBlur?: () => void;
  name?: string;
  tint?: "green" | "pink" | "none";
  placeholder?: string;
  className?: string;
  disabled?: boolean;
};

/**
 * Input numérico com máscara em tempo real (pt-BR). A máscara é só visual: o valor
 * repassado ao formulário/API continua sendo um `number`.
 */
export const MaskedNumberInput = React.forwardRef<HTMLInputElement, MaskedNumberInputProps>(
  ({ formato, value, onValueChange, tint = "pink", placeholder, ...props }, ref) => {
    const moeda = formato === "moeda";
    const percentual = formato === "percentual";
    return (
      <NumericFormat
        {...props}
        getInputRef={ref}
        customInput={TintedInput}
        tint={tint}
        inputMode="decimal"
        // "" limpa o campo; NaN/strings vazias vindas do formulário também.
        value={value === null || value === undefined || value === "" || Number.isNaN(value) ? "" : value}
        onValueChange={(values) => onValueChange(values.floatValue ?? null)}
        thousandSeparator="."
        decimalSeparator=","
        decimalScale={2}
        fixedDecimalScale={moeda}
        allowNegative={false}
        prefix={moeda ? "R$ " : undefined}
        suffix={percentual ? "%" : formato === "kg" ? " kg" : undefined}
        isAllowed={percentual ? ({ floatValue }) => floatValue === undefined || floatValue <= 100 : undefined}
        placeholder={placeholder ?? (moeda ? "R$ 0,00" : percentual ? "0%" : "0 kg")}
      />
    );
  },
);
MaskedNumberInput.displayName = "MaskedNumberInput";
