import { diferencaEmDias, hoje } from './nucleo/datas.ts';

export const plural = (quantidade: number, um: string, varios: string) =>
  `${quantidade} ${quantidade === 1 ? um : varios}`;

/** "hoje", "amanhã", "em 5 dias", "há 2 dias". */
export function quando(iso: string): string {
  const dias = diferencaEmDias(iso, hoje());
  if (dias === 0) return 'hoje';
  if (dias === 1) return 'amanhã';
  if (dias === -1) return 'ontem';
  return dias < 0 ? `há ${-dias} dias` : `em ${dias} dias`;
}

export const reais = (valor: number) =>
  valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const comCentavos = (valor: number) =>
  valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Percentual como a pessoa digita: 1.5 vira "1,5" e zero vira vazio. */
export const percentual = (valor: number) => (valor ? String(valor).replace('.', ',') : '');

export const enderecoSeguro = (endereco?: string) =>
  endereco && /^https:\/\//.test(endereco) ? endereco : null;

export const novoId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2, 8).padEnd(6, '0');
