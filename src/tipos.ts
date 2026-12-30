import type { Andamento } from './nucleo/andamentos.ts';
import type { Calculo } from './nucleo/correcao.ts';
import type { Feriado } from './nucleo/feriados.ts';
import type { DadosDoPrazo } from './nucleo/prazos.ts';

export const FASES = [
  'Conhecimento',
  'Recursal',
  'Cumprimento ou execução',
  'Suspenso',
  'Arquivado',
] as const;

export interface Processo {
  num: string;
  tribunal: string;
  fase: string;
  criado: string;
  cliente?: string;
  contraria?: string;
  papel?: string;
  acao?: string;
  vara?: string;
  valor?: string;
  /** Endereço https dos autos ou de uma pasta do usuário. */
  link?: string;
  obs?: string;
  /** Última conferência no tribunal. */
  conferido?: string;
}

export const TIPOS = { prazo: 'Prazo', audiencia: 'Audiência', tarefa: 'Tarefa' } as const;
export type TipoDeCompromisso = keyof typeof TIPOS;

export interface Compromisso {
  tipo: TipoDeCompromisso;
  titulo: string;
  feito: boolean;
  feitoEm?: string;
  /** Processo vinculado, se houver. */
  pid?: string;
  data?: string;
  hora?: string;
  /** Meta interna de um prazo. */
  interna?: string;
  local?: string;
  resp?: string;
  obs?: string;
  criado?: string;
  /** Dados que deram origem ao vencimento de um prazo. */
  calc?: DadosDoPrazo;
}

export interface CalculoSalvo extends Calculo {
  titulo: string;
  pid: string;
  /** Total na última gravação, para a lista; null se não foi possível calcular. */
  total: number | null;
  alterado: string;
}

/** Conteúdo do arquivo de dados, por coleção e identificador. */
export interface Dados {
  processos: Record<string, Processo>;
  andamentos: Record<string, { itens: Andamento[] }>;
  agenda: Record<string, Compromisso>;
  calculos: Record<string, CalculoSalvo>;
  config: { feriados: Feriado[] };
}

export type ComId<T> = T & { id: string };
