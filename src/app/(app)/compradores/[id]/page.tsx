"use client";

import * as React from "react";
import { useParams, useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BackLink } from "@/components/back-link";
import { BotaoExcluir } from "@/components/botao-excluir";
import { CompradorFields, criarCompradorSchema, type CompradorFormValues } from "@/components/comprador-fields";
import { Button } from "@/components/ui/button";
import { deleteComprador, fetchComprador, updateComprador } from "@/lib/api/compradores";
import { ApiError } from "@/lib/api-client";
import { useIsAdmin } from "@/lib/permissoes";

export default function EditarCompradorPage() {
  const params = useParams<{ id: string }>();
  // Normal: ficha só leitura (campos bloqueados, sem salvar nem excluir; a API recusa).
  const admin = useIsAdmin();
  const router = useRouter();
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [submitError, setSubmitError] = React.useState<string | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [nome, setNome] = React.useState("");
  // IE gravada: se for antiga e fora do padrão (ex.: em branco) e não mudar, não bloqueia salvar.
  const [ieOriginal, setIeOriginal] = React.useState<string | null>(null);
  const schema = React.useMemo(() => criarCompradorSchema(() => ieOriginal), [ieOriginal]);
  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<CompradorFormValues>({ resolver: zodResolver(schema), mode: "onTouched" });

  React.useEffect(() => {
    let cancelled = false;
    fetchComprador(params.id)
      .then((comprador) => {
        if (cancelled) return;
        setIeOriginal(comprador.inscricao_estadual ?? "");
        reset({
          nome_empresa: comprador.nome_empresa,
          cnpj: comprador.cnpj,
          inscricao_estadual: comprador.inscricao_estadual ?? "",
          municipio: comprador.municipio,
        });
        setNome(comprador.nome_empresa);
        setLoaded(true);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLoadError(err instanceof ApiError || err instanceof Error ? err.message : "Erro ao carregar.");
      });
    return () => {
      cancelled = true;
    };
  }, [params.id, reset]);

  async function onSubmit(values: CompradorFormValues) {
    setSubmitError(null);
    try {
      await updateComprador(params.id, values);
      router.push("/compradores");
    } catch (err) {
      setSubmitError(err instanceof ApiError || err instanceof Error ? err.message : "Erro ao salvar.");
    }
  }

  return (
    <div className="page-container page-narrow pt-safe">
      <div className="page-header-acoes">
        {/* Admin com alterações não salvas: avisa antes de sair. */}
        <BackLink href="/compradores" alteracoesNaoSalvas={admin && isDirty && !isSubmitting} botaoSalvar="Salvar" />
        {loaded && admin ? (
          <BotaoExcluir
            descricao={`o comprador "${nome}"`}
            excluir={() => deleteComprador(params.id)}
            destino="/compradores"
          />
        ) : null}
      </div>
      <h1 className="page-title">{admin ? "Editar Comprador" : "Comprador"}</h1>

      {!loaded && !loadError ? <div className="state-box glass-panel">Carregando comprador...</div> : null}
      {loadError ? <div className="state-box state-error glass-panel">{loadError}</div> : null}

      {loaded ? (
        <form onSubmit={handleSubmit(onSubmit)} className="form-stack">
          <fieldset className="form-fields ficha-campos" disabled={!admin}>
            {submitError ? <p className="form-error">{submitError}</p> : null}
            <CompradorFields register={register} control={control} errors={errors} copiavel />
          </fieldset>

          {admin ? (
            <Button type="submit" variant="brand" size="xl" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Salvando..." : "Salvar"}
            </Button>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
