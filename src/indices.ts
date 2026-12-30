import type { Variacoes } from './nucleo/correcao.ts';
import { formatarData, hoje } from './nucleo/datas.ts';

/**
 * Séries mensais do SGS (Banco Central), guardadas em memória e no navegador.
 * A única informação enviada é o número da série e o período; nenhum dado do usuário sai daqui.
 */

const LIMITE_DE_ESPERA = 20_000;
export interface Indice {
  /** Dia em que a série foi baixada. */
  em: string;
  v: Variacoes;
  /** Cópia antiga, usada por falta de conexão. */
  velho?: boolean;
}

const memoria = new Map<number, Indice>();

function lerDoNavegador(serie: number): Indice | null {
  try {
    return JSON.parse(localStorage.getItem(`indice-${serie}`) ?? 'null');
  } catch {
    return null;
  }
}

function guardar(serie: number, registro: Indice): Indice {
  memoria.set(serie, registro);
  try {
    localStorage.setItem(`indice-${serie}`, JSON.stringify(registro));
  } catch {
    // Sem espaço ou bloqueado: a memória basta para esta sessão.
  }
  return registro;
}

/** Converte a resposta do SGS em { 'AAAA-MM': variação }, recusando formatos inesperados. */
export function interpretarSerie(linhas: { data: string; valor: string }[]): Variacoes {
  if (!Array.isArray(linhas) || !linhas.length) throw new Error('Série vazia');
  const variacoes: Variacoes = {};
  for (const { data, valor } of linhas) {
    const numero = Number(valor);
    if (!/^\d\d\/\d\d\/\d{4}$/.test(data) || valor === '' || !Number.isFinite(numero)) {
      throw new Error('Formato inesperado da série');
    }
    variacoes[`${data.slice(6)}-${data.slice(3, 5)}`] = numero;
  }
  return variacoes;
}

/**
 * Busca uma série, no máximo uma vez por dia.
 * Sem conexão, devolve a última cópia com `velho: true`; sem cópia, lança o erro.
 */
export async function buscarIndice(serie: number, forcar = false): Promise<Indice> {
  const copia = memoria.get(serie) ?? lerDoNavegador(serie);
  if (copia?.em === hoje() && !forcar) {
    memoria.set(serie, copia);
    return copia;
  }

  const periodo = `dataInicial=01/07/1994&dataFinal=${formatarData(hoje())}`;
  const url = `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${serie}/dados?formato=json&${periodo}`;
  try {
    const resposta = await fetch(url, { signal: AbortSignal.timeout(LIMITE_DE_ESPERA) });
    if (!resposta.ok) throw new Error(`Banco Central respondeu ${resposta.status}`);
    return guardar(serie, { em: hoje(), v: interpretarSerie(await resposta.json()) });
  } catch (erro) {
    if (!copia) throw erro;
    const antiga = { ...copia, velho: true };
    memoria.set(serie, antiga);
    return antiga;
  }
}
