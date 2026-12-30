import type { Programa, Resposta } from '../../programa/contrato.ts';
import { criarBanco, type Banco } from '../banco.ts';
import { deTexto, paraTexto } from '../dados.ts';

declare global {
  interface Window {
    /** Presente só no programa instalado; na versão em HTML, os dados ficam em uma pasta. */
    programa?: Programa;
  }
}

/** Devolve o valor ou lança a explicação que veio do programa. */
export async function exigir<T>(resposta: Promise<Resposta<T>>): Promise<T> {
  const recebida = await resposta;
  if (!recebida.ok) throw new Error(recebida.erro);
  return recebida.valor;
}

/** Banco cujos dados o programa cifra e grava. */
export const bancoProtegido = (programa: Programa, texto: string): Banco =>
  criarBanco(deTexto(texto), {
    // Só uma janela do programa abre por vez, então nada muda por fora.
    recentes: async (atuais) => atuais,
    gravar: (novos) => exigir(programa.gravar(paraTexto(novos))),
  });
