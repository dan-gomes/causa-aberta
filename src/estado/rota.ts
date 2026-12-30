import { useEffect, useState } from 'react';
import { hoje } from '../nucleo/datas.ts';

/** Telas endereçadas pelo hash, como #agenda ou #proc-abc123. */
export type Rota =
  | { tela: 'agenda' | 'processos' | 'conferencia' | 'calculos' | 'ajustes' }
  | { tela: 'processo'; id: string }
  | { tela: 'calculo'; id: string }
  | { tela: 'calculo'; id: null; pid: string };

const SIMPLES = ['agenda', 'processos', 'conferencia', 'calculos', 'ajustes'] as const;

export function lerRota(hash: string): Rota {
  const nome = hash.replace(/^#/, '');
  const novo = nome.match(/^calc-novo(?:-(.+))?$/);
  if (novo) return { tela: 'calculo', id: null, pid: novo[1] ?? '' };
  if (nome.startsWith('calc-')) return { tela: 'calculo', id: nome.slice(5) };
  if (nome.startsWith('proc-')) return { tela: 'processo', id: nome.slice(5) };
  return { tela: SIMPLES.find((tela) => tela === nome) ?? 'agenda' };
}

/**
 * Hash da última navegação. Trocas feitas com history.replaceState não contam: o editor de
 * cálculos usa isso para dar endereço a um cálculo novo sem ser recriado.
 */
export function useHash() {
  const [hash, setHash] = useState(location.hash);
  useEffect(() => {
    const atualizar = () => {
      setHash(location.hash);
      scrollTo(0, 0);
    };
    addEventListener('hashchange', atualizar);
    return () => removeEventListener('hashchange', atualizar);
  }, []);
  return hash;
}

export const ir = (nome: string) => {
  location.hash = nome;
};

/** Dia de hoje, atualizado se a página ficar aberta de um dia para o outro. */
export function useHoje() {
  const [dia, setDia] = useState(hoje);
  useEffect(() => {
    const relogio = setInterval(() => setDia(hoje()), 60_000);
    return () => clearInterval(relogio);
  }, []);
  return dia;
}
