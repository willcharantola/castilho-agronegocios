import { apiFetch } from "@/lib/api-client";
import type { OrigemOffline, PesagemBalancao, PesagemBalancaoInput } from "@/lib/api/types";

/** Ver `gados.ts#normalizeGado` — mesma questão de Decimal-como-string. */
export function normalizePesagemBalancao(raw: PesagemBalancao): PesagemBalancao {
  return {
    ...raw,
    peso_bruto: Number(raw.peso_bruto),
    peso_tara: Number(raw.peso_tara),
    peso_liquido: Number(raw.peso_liquido),
  };
}

/** A API calcula o peso líquido e recalcula o lote e o negócio. */
export async function createPesagemBalancao(loteId: number, input: PesagemBalancaoInput & OrigemOffline) {
  const pesagem = await apiFetch<PesagemBalancao>(`/lotes/${loteId}/pesagens-balancao`, {
    method: "POST",
    body: JSON.stringify(input),
  });
  return normalizePesagemBalancao(pesagem);
}

export async function updatePesagemBalancao(id: number, input: PesagemBalancaoInput) {
  const pesagem = await apiFetch<PesagemBalancao>(`/pesagens-balancao/${id}`, {
    method: "PATCH",
    body: JSON.stringify(input),
  });
  return normalizePesagemBalancao(pesagem);
}

export async function deletePesagemBalancao(id: number) {
  await apiFetch<PesagemBalancao>(`/pesagens-balancao/${id}`, { method: "DELETE" });
}
