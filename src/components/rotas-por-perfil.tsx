"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useUsuario } from "@/lib/permissoes";

/**
 * Telas que o usuário Normal não abre: em Negócios ele vê a lista dos negócios liberados
 * para ele, a pesagem de cada um e o cadastro de negócio; de pecuaristas, fazendas e
 * frigoríficos, só as telas de cadastro. Acesso direto pela URL volta para a Home.
 */
const SOMENTE_ADMIN = [
  "/dashboard",
  "/negocios",
  "/pecuaristas",
  "/compradores",
  "/fazendas",
  "/configuracoes/dados-da-empresa",
  "/configuracoes/usuarios",
];

/**
 * Rotas de /negocios abertas ao Normal: a lista, o negócio (a mesma tela do Admin, com
 * relatórios), adicionar e editar cabeça, e o fluxo de cadastro (/negocios/novo/...).
 */
const NEGOCIOS_DO_NORMAL = /^\/negocios(\/\d+(\/gado\/(novo|\d+\/editar))?|\/detalhe|\/novo(\/.*)?)?\/?$/;

/**
 * Pecuaristas, fazendas e frigoríficos: o Normal abre as listas, as fichas (só leitura) e as
 * telas de cadastro (pecuarista com fazendas, fazenda nova de um pecuarista e frigorífico).
 */
const CADASTROS_DO_NORMAL =
  /^\/(fazendas|pecuaristas|compradores)(\/\d+|\/novo|\/novo\/fazendas|\/\d+\/fazendas\/nova)?\/?$/;

/**
 * Usuário Externo: só as listas e fichas de pecuaristas, fazendas e frigoríficos (só leitura) e a tela de
 * Configurações (dados da conta e "Sair"). Qualquer outra rota volta para /pecuaristas.
 */
const ROTAS_DO_EXTERNO = /^\/((pecuaristas|fazendas|compradores)(\/\d+)?|configuracoes)\/?$/;
export const INICIO_DO_EXTERNO = "/pecuaristas";

export function rotaPermitidaAoExterno(pathname: string) {
  return ROTAS_DO_EXTERNO.test(pathname);
}

export function rotaSomenteAdmin(pathname: string) {
  if (NEGOCIOS_DO_NORMAL.test(pathname) || CADASTROS_DO_NORMAL.test(pathname)) return false;
  return SOMENTE_ADMIN.some((rota) => pathname === rota || pathname.startsWith(`${rota}/`));
}

/**
 * Esconder aqui é só usabilidade: a API recusa (403/404) tudo o que o Normal não pode ver.
 * Enquanto o perfil não foi lido (primeira renderização), a tela restrita não aparece.
 */
export function RotasPorPerfil({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const usuario = useUsuario();
  const nivel = usuario?.nivel_acesso;
  // Checagem explícita de cada perfil: o Externo não cai nas regras do Normal.
  const foraDoExterno = nivel === "Externo" && !rotaPermitidaAoExterno(pathname);
  const restrita = rotaSomenteAdmin(pathname);
  const bloquear = foraDoExterno || (restrita && nivel !== "Admin");

  React.useEffect(() => {
    if (!nivel) return;
    if (nivel === "Externo") {
      if (!rotaPermitidaAoExterno(pathname)) router.replace(INICIO_DO_EXTERNO);
    } else if (restrita && nivel !== "Admin") {
      router.replace("/");
    }
  }, [nivel, pathname, restrita, router]);

  return bloquear ? null : <>{children}</>;
}
