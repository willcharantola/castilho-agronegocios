"use client";

import * as React from "react";
import { sincronizar } from "@/lib/offline/sync";

/**
 * Dispara a sincronização ao abrir o app, ao voltar a conexão e ao voltar o app para
 * o primeiro plano. No iOS (Safari não tem Background Sync) é isso que garante o envio:
 * nada sincroniza com o app fechado — só ao reabri-lo com internet, ou pelo botão.
 */
function useSincronizacaoAutomatica() {
  React.useEffect(() => {
    const tentar = () => {
      if (navigator.onLine) void sincronizar();
    };
    const aoVoltarAoApp = () => {
      if (document.visibilityState === "visible") tentar();
    };
    tentar();
    window.addEventListener("online", tentar);
    document.addEventListener("visibilitychange", aoVoltarAoApp);
    return () => {
      window.removeEventListener("online", tentar);
      document.removeEventListener("visibilitychange", aoVoltarAoApp);
    };
  }, []);
}

/**
 * Sincronização automática da fila offline (montado no layout, sem nada na tela). O aviso de
 * cadastros aguardando, com "Sincronizar agora", e os recusados pela API ficam só no sino de
 * notificações da home (ver Notificacoes).
 */
export function SyncStatus() {
  useSincronizacaoAutomatica();
  return null;
}
