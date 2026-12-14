"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import styles from "./back-link.module.css";

/**
 * Link "Voltar". Com `alteracoesNaoSalvas` (ex.: `formState.isDirty` de uma ficha), em vez de
 * sair, avisa que as alterações não serão salvas: o usuário escolhe sair mesmo assim ou
 * continuar editando.
 */
export function BackLink({
  href,
  label = "Voltar",
  alteracoesNaoSalvas = false,
  botaoSalvar = "Salvar",
}: {
  href: string;
  label?: string;
  alteracoesNaoSalvas?: boolean;
  /** Rótulo do botão de salvar da tela, citado no aviso. */
  botaoSalvar?: string;
}) {
  const router = useRouter();
  const [avisoAberto, setAvisoAberto] = React.useState(false);

  return (
    <>
      <Link
        href={href}
        className={styles.link}
        onClick={(e) => {
          if (!alteracoesNaoSalvas) return;
          e.preventDefault();
          setAvisoAberto(true);
        }}
      >
        <ChevronLeft size={16} strokeWidth={2.5} />
        {label}
      </Link>

      {alteracoesNaoSalvas ? (
        <Dialog open={avisoAberto} onOpenChange={setAvisoAberto} title="Alterações não salvas">
          <div className={styles.aviso}>
            <p className={styles.avisoTexto}>As informações alteradas não serão salvas, clique em {botaoSalvar}.</p>
            <Button type="button" variant="brand" size="xl" onClick={() => setAvisoAberto(false)}>
              Continuar editando
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="xl"
              className={styles.avisoSair}
              onClick={() => {
                setAvisoAberto(false);
                router.push(href);
              }}
            >
              Sair sem salvar
            </Button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
