"use client";

import { formatFazenda } from "@/lib/format";
import * as React from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { FileText, MapPin, Type, User, Warehouse } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { BackLink } from "@/components/back-link";
import { BotaoExcluir } from "@/components/botao-excluir";
import { DocumentosFazendaFields, criarDocumentosFazendaSchema } from "@/components/cnpj-fazenda-field";
import { LocalizacaoFields, localizacaoSchema } from "@/components/localizacao-fields";
import { AvatarUpload } from "@/components/form/avatar-upload";
import { IconField } from "@/components/form/icon-field";
import { TintedInput } from "@/components/form/tinted-input";
import { Button } from "@/components/ui/button";
import { expandirLinkMapa, fetchFazenda, updateFazenda, deleteFazenda } from "@/lib/api/fazendas";
import type { Pecuarista } from "@/lib/api/types";
import { ApiError } from "@/lib/api-client";
import { ehLinkCurto, resolverLinkMapa, urlMapaEmbutido } from "@/lib/mapa";
import { useOnlineStatus } from "@/lib/offline/use-online-status";
import { cn } from "@/lib/utils";
import styles from "./page.module.css";
import { useIsAdmin } from "@/lib/permissoes";

/** `ieOriginal`: a IE gravada; antiga e fora do padrão (ex.: em branco), sem mudar, não bloqueia. */
const criarSchema = (ieOriginal: () => string | null) =>
  z.object({
    nome_fazenda: z.string().min(2, "Informe o nome da fazenda.").max(50),
    municipio: z.string().min(2, "Informe o município.").max(20),
    ...criarDocumentosFazendaSchema(ieOriginal),
    // URL pública no S3, preenchida pelo AvatarUpload (opcional; null = sem imagem).
    marca_url: z.string().nullable().optional(),
    marca_escrita: z.string().max(10, "Máximo de 10 caracteres.").optional(),
    ...localizacaoSchema,
  });
type FormValues = z.infer<ReturnType<typeof criarSchema>>;

export default function EditarFazendaPage() {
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
  const schema = React.useMemo(() => criarSchema(() => ieOriginal), [ieOriginal]);
  const [pecuaristas, setPecuaristas] = React.useState<Pecuarista[]>([]);
  const [enviandoMarca, setEnviandoMarca] = React.useState(false);
  // marca_url como veio da API: só é reenviada se mudar (trocada ou removida).
  const [marcaOriginal, setMarcaOriginal] = React.useState<string | null>(null);
  const online = useOnlineStatus();
  // Localização como está salva: o mapa e o botão refletem o gravado, não o digitado.
  const [salvo, setSalvo] = React.useState<{ localizacao: string | null; endereco: string | null }>({
    localizacao: null,
    endereco: null,
  });
  // Link curto do app (maps.app.goo.gl) não traz o lugar: a API devolve o link completo.
  const [linkExpandido, setLinkExpandido] = React.useState<{ curto: string; completo: string | null } | null>(null);
  React.useEffect(() => {
    const curto = salvo.localizacao;
    if (!online || !curto || !ehLinkCurto(curto) || linkExpandido?.curto === curto) return;
    let cancelado = false;
    expandirLinkMapa(curto)
      .catch(() => null)
      .then((completo) => !cancelado && setLinkExpandido({ curto, completo }));
    return () => {
      cancelado = true;
    };
  }, [online, salvo.localizacao, linkExpandido?.curto]);
  const mapaEmbutido = urlMapaEmbutido(
    linkExpandido && linkExpandido.curto === salvo.localizacao ? linkExpandido.completo : salvo.localizacao,
  );

  const {
    register,
    handleSubmit,
    control,
    reset,
    setValue,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<FormValues>({ resolver: zodResolver(schema), mode: "onTouched" });

  React.useEffect(() => {
    let cancelled = false;
    fetchFazenda(params.id)
      .then((fazenda) => {
        if (cancelled) return;
        setIeOriginal(fazenda.inscricao_estadual);
        reset({
          nome_fazenda: fazenda.nome_fazenda,
          municipio: fazenda.municipio,
          inscricao_estadual: fazenda.inscricao_estadual,
          cnpj: fazenda.cnpj ?? "",
          marca_url: fazenda.marca_url ?? null,
          marca_escrita: fazenda.marca_escrita ?? "",
          endereco_fazenda: fazenda.endereco_fazenda ?? "",
          localizacao_google: fazenda.localizacao_google ?? "",
        });
        setMarcaOriginal(fazenda.marca_url ?? null);
        setSalvo({ localizacao: fazenda.localizacao_google ?? null, endereco: fazenda.endereco_fazenda ?? null });
        setPecuaristas((fazenda.pecuarista_fazenda ?? []).map((a) => a.pecuarista));
        setNome(fazenda.nome_fazenda);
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

  async function onSubmit(values: FormValues) {
    setSubmitError(null);
    try {
      const { marca_url: marcaUrl, ...demais } = values;
      const marca = marcaUrl ?? null;
      await updateFazenda(params.id, {
        ...demais,
        // Removida → null (limpa no banco); inalterada → omitida.
        ...(marca !== marcaOriginal ? { marca_url: marca } : {}),
        marca_escrita: values.marca_escrita || undefined,
        // Apagados → null (limpa no banco).
        cnpj: values.cnpj || null,
        endereco_fazenda: values.endereco_fazenda || null,
        localizacao_google: values.localizacao_google || null,
      });
      router.push("/fazendas");
    } catch (err) {
      setSubmitError(err instanceof ApiError || err instanceof Error ? err.message : "Erro ao salvar.");
    }
  }

  return (
    <div className="page-container page-narrow pt-safe">
      <div className="page-header-acoes">
        {/* Admin com alterações não salvas: avisa antes de sair. */}
        <BackLink href="/fazendas" alteracoesNaoSalvas={admin && isDirty && !isSubmitting} botaoSalvar="Salvar" />
        {loaded && admin ? (
          <BotaoExcluir
            descricao={`a ${formatFazenda(nome)}`}
            excluir={() => deleteFazenda(params.id)}
            destino="/fazendas"
          />
        ) : null}
      </div>
      <h1 className="page-title">{admin ? "Editar Fazenda" : "Fazenda"}</h1>

      {!loaded && !loadError ? <div className="state-box glass-panel">Carregando fazenda...</div> : null}
      {loadError ? <div className="state-box state-error glass-panel">{loadError}</div> : null}

      {loaded ? (
        <form onSubmit={handleSubmit(onSubmit)} className="form-stack">
          <fieldset className="form-fields ficha-campos" disabled={!admin}>
            {submitError ? <p className="form-error">{submitError}</p> : null}

            <Controller
              control={control}
              name="marca_url"
              render={({ field }) => (
                <AvatarUpload
                  id="marca_url"
                  value={field.value ?? null}
                  onChange={field.onChange}
                  onUploadingChange={setEnviandoMarca}
                  disabled={isSubmitting}
                />
              )}
            />

            <IconField
              icon={Warehouse}
              label="Nome Fazenda"
              htmlFor="nome_fazenda"
              error={errors.nome_fazenda?.message}
            >
              <TintedInput id="nome_fazenda" tint="pink" {...register("nome_fazenda")} />
            </IconField>

            <IconField icon={MapPin} label="Município" htmlFor="municipio" error={errors.municipio?.message}>
              <TintedInput id="municipio" tint="pink" {...register("municipio")} />
            </IconField>

            <DocumentosFazendaFields control={control} errors={errors} icone={FileText} copiavel />

            <IconField icon={Type} label="Marca escrita" htmlFor="marca_escrita" error={errors.marca_escrita?.message}>
              <TintedInput id="marca_escrita" tint="pink" maxLength={10} {...register("marca_escrita")} />
            </IconField>

            <LocalizacaoFields register={register} setValue={setValue} errors={errors} copiavel />

            {/* Pré-visualização (coordenadas ou link do Maps) só com internet; clicar abre o Google Maps. */}
            {mapaEmbutido && online ? (
              <a
                href={resolverLinkMapa(salvo.localizacao, salvo.endereco) ?? undefined}
                target="_blank"
                rel="noopener noreferrer"
                className={styles.mapaLink}
                aria-label="Abrir a localização no Google Maps"
              >
                <iframe
                  title="Mapa da fazenda"
                  src={mapaEmbutido}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  tabIndex={-1}
                  className={styles.mapa}
                />
              </a>
            ) : null}
          </fieldset>

          <section className={styles.pecuaristas}>
            <p className="section-title">Pecuaristas associados</p>
            {pecuaristas.length === 0 ? (
              <div className="state-box glass-panel">Nenhum pecuarista associado a esta fazenda.</div>
            ) : (
              <div className="card-list">
                {pecuaristas.map((pecuarista) => (
                  // O card inteiro abre a edição do pecuarista (o link cobre o card).
                  <div key={pecuarista.pecuarista_id} className={cn("list-card", "glass-panel", styles.cardPecuarista)}>
                    <span className="card-icon">
                      <User size={18} />
                    </span>
                    <div className="card-info">
                      <Link href={`/pecuaristas/${pecuarista.pecuarista_id}`} className={styles.linkPecuarista}>
                        <p className="card-name">{pecuarista.nome_pecuarista}</p>
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {admin ? (
            <Button type="submit" variant="brand" size="xl" className="w-full" disabled={isSubmitting || enviandoMarca}>
              {isSubmitting ? "Salvando..." : enviandoMarca ? "Enviando imagem..." : "Salvar"}
            </Button>
          ) : null}
        </form>
      ) : null}
    </div>
  );
}
