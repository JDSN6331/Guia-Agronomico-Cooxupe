import { useSyncExternalStore } from "react";
import { obterProgramaAtual, obterProgramaOficial } from "./programa-store";

function assinar(atualizar: () => void) {
  window.addEventListener("storage_programa_atualizado", atualizar);
  window.addEventListener("storage", atualizar);
  return () => {
    window.removeEventListener("storage_programa_atualizado", atualizar);
    window.removeEventListener("storage", atualizar);
  };
}
export function usePrograma() {
  return useSyncExternalStore(assinar, obterProgramaAtual, obterProgramaOficial);
}
