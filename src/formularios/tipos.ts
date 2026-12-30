import type { Andamento } from '../nucleo/andamentos.ts';
import type { Parcela } from '../nucleo/parcelas.ts';
import type { TipoDeCompromisso } from '../tipos.ts';

/** Formulário aberto e o contexto de que ele precisa. */
export type Formulario =
  | { nome: 'processo'; id?: string }
  | { nome: 'numeros' }
  | { nome: 'andamento'; pid: string; original?: Andamento }
  | { nome: 'colarAndamentos'; pid: string }
  | { nome: 'compromisso'; tipo: TipoDeCompromisso; id?: string; pid?: string; base?: string }
  | { nome: 'colarParcelas'; aoAdicionar: (parcelas: Parcela[]) => void }
  | { nome: 'gerarParcelas'; aoAdicionar: (parcelas: Parcela[]) => void };
