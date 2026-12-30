import type { Andamento } from './nucleo/andamentos.ts';
import { lerNumeroCnj } from './nucleo/cnj.ts';
import { enderecoSeguro } from './texto.ts';
import type { ComId, Compromisso, Dados, Processo } from './tipos.ts';

/** Perguntas que várias telas fazem aos dados. */

export const comIds = <T>(colecao: Record<string, T>): ComId<T>[] =>
  Object.entries(colecao).map(([id, registro]) => ({ ...registro, id }));

export const nomeDoProcesso = (processo: Processo) => processo.cliente || processo.num;
export const estaAtivo = (processo: Processo) => processo.fase !== 'Arquivado';

export const porNome = (a: Processo, b: Processo) =>
  nomeDoProcesso(a).localeCompare(nomeDoProcesso(b), 'pt-BR');

const SEM_DATA = '9';
/** Ordem cronológica, com os sem data no fim. */
export const porData = (a: Compromisso, b: Compromisso) =>
  (a.data || SEM_DATA).localeCompare(b.data || SEM_DATA) ||
  (a.hora || '').localeCompare(b.hora || '');

export const compromissosDo = (dados: Dados, pid: string) =>
  comIds(dados.agenda).filter((c) => c.pid === pid);

export const proximoCompromisso = (dados: Dados, pid: string) =>
  compromissosDo(dados, pid)
    .filter((c) => !c.feito && c.data)
    .sort(porData)[0];

export const andamentosDo = (dados: Dados, pid: string): Andamento[] =>
  dados.andamentos[pid]?.itens ?? [];

export const ultimoAndamento = (dados: Dados, pid: string) =>
  andamentosDo(dados, pid).reduce<Andamento | null>(
    (ultimo, a) => (!ultimo || a.data > ultimo.data ? a : ultimo),
    null,
  );

export const siteDoProcesso = (processo: Processo) =>
  enderecoSeguro(processo.link) ?? lerNumeroCnj(processo.num)?.site ?? '';

export const ehJusticaFederal = (processo?: Processo) =>
  ['4', '5'].includes(processo?.num.replace(/\D/g, '')[13] ?? '');
