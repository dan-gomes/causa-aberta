import { diferencaEmDias, paraIso } from './datas.ts';

export interface Feriado {
  data: string;
  nome: string;
}

const NACIONAIS: Record<string, string> = {
  '01-01': 'Confraternização Universal',
  '04-21': 'Tiradentes',
  '05-01': 'Dia do Trabalho',
  '09-07': 'Independência',
  '10-12': 'Nossa Senhora Aparecida',
  '11-02': 'Finados',
  '11-15': 'Proclamação da República',
  '11-20': 'Consciência Negra',
  '12-25': 'Natal',
};

/** Feriados próprios da Justiça Federal (Lei 5.010/1966, art. 62). */
const JUSTICA_FEDERAL: Record<string, string> = {
  '08-11': 'Criação dos cursos jurídicos',
  '11-01': 'Todos os Santos',
  '12-08': 'Dia da Justiça',
};

/** Domingo de Páscoa no calendário gregoriano (algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): string {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const n = h + l - 7 * m + 114;
  return paraIso(new Date(ano, Math.floor(n / 31) - 1, (n % 31) + 1, 12));
}

/** Distância em dias até a Páscoa do mesmo ano: -47 é a terça de Carnaval. */
export const diasDaPascoa = (iso: string): number => diferencaEmDias(iso, pascoa(+iso.slice(0, 4)));

/** Suspensão dos prazos de 20/12 a 20/01, inclusive (CPC, art. 220). */
export function emSuspensao(iso: string): boolean {
  const mesDia = iso.slice(5);
  return mesDia >= '12-20' || mesDia <= '01-20';
}

/**
 * Nome do feriado na data, ou null.
 * @param locais feriados cadastrados pelo usuário
 * @param justicaFederal aplica também a Lei 5.010/1966
 */
export function feriado(
  iso: string,
  locais: Feriado[] = [],
  justicaFederal = false,
): string | null {
  const local = locais.find((f) => f.data === iso);
  if (local) return local.nome;

  const mesDia = iso.slice(5);
  if (NACIONAIS[mesDia]) return NACIONAIS[mesDia];

  const distancia = diasDaPascoa(iso);
  if (distancia === -2) return 'Sexta-feira Santa';
  if (!justicaFederal) return null;

  if (JUSTICA_FEDERAL[mesDia]) return JUSTICA_FEDERAL[mesDia];
  if (distancia === -48 || distancia === -47) return 'Carnaval';
  if (distancia === -4 || distancia === -3) return 'Semana Santa';
  if (mesDia >= '12-20' || mesDia <= '01-06') return 'Recesso da Justiça Federal';
  return null;
}
