import { formatarData, hoje } from './nucleo/datas.js';

/**
 * Séries mensais do SGS (Banco Central), guardadas em memória e no navegador.
 * A única informação enviada é o número da série e o período; nenhum dado do usuário sai daqui.
 */

const LIMITE_DE_ESPERA = 20_000;
const memoria = new Map();

export const emMemoria = (serie) => memoria.has(serie);

function lerDoNavegador(serie) {
  try {
    return JSON.parse(localStorage.getItem(`indice-${serie}`));
  } catch {
    return null;
  }
}

function guardar(serie, registro) {
  memoria.set(serie, registro);
  try {
    localStorage.setItem(`indice-${serie}`, JSON.stringify(registro));
  } catch {
    // Sem espaço ou bloqueado: a memória basta para esta sessão.
  }
  return registro;
}

/** Converte a resposta do SGS em { 'AAAA-MM': variação }, recusando formatos inesperados. */
export function interpretarSerie(linhas) {
  if (!Array.isArray(linhas) || !linhas.length) throw new Error('Série vazia');
  const variacoes = {};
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
 * @returns {Promise<{em: string, v: Record<string, number>, velho?: boolean}>}
 */
export async function buscarIndice(serie, forcar = false) {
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
