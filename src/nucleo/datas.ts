/**
 * Datas como texto ISO (AAAA-MM-DD) e meses como AAAA-MM.
 * O horário fixo de meio-dia evita que fuso e horário de verão troquem o dia.
 */

const DIA_EM_MS = 864e5;
export const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function paraData(iso: string): Date {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia, 12);
}

export function paraIso(data: Date): string {
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mes}-${dia}`;
}

export const hoje = () => paraIso(new Date());

export function somarDias(iso: string, quantidade: number): string {
  const data = paraData(iso);
  data.setDate(data.getDate() + quantidade);
  return paraIso(data);
}

/** Dias corridos de `inicio` até `fim`; negativo se `fim` vier antes. */
export const diferencaEmDias = (fim: string, inicio: string): number =>
  Math.round((paraData(fim).getTime() - paraData(inicio).getTime()) / DIA_EM_MS);

export const ehFimDeSemana = (iso: string): boolean => [0, 6].includes(paraData(iso).getDay());

export function somarMeses(mes: string, quantidade: number): string {
  const [ano, numero] = mes.split('-').map(Number);
  return paraIso(new Date(ano, numero - 1 + quantidade, 1, 12)).slice(0, 7);
}

export function diasNoMes(mes: string): number {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(ano, numero, 0).getDate();
}

/** Monta uma data limitando o dia ao fim do mês: 2026-02 com dia 31 vira 2026-02-28. */
export const diaNoMes = (mes: string, dia: number): string =>
  `${mes}-${String(Math.min(dia, diasNoMes(mes))).padStart(2, '0')}`;

/** Devolve a data ISO se ela existir no calendário; senão, null. */
export function validarData(
  ano: string | number,
  mes: string | number,
  dia: string | number,
): string | null {
  const iso = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  const valida = +mes >= 1 && +mes <= 12 && +dia >= 1 && +ano > 1900;
  return valida && paraIso(paraData(iso)) === iso ? iso : null;
}

export const formatarData = (iso?: string): string =>
  iso ? iso.split('-').reverse().join('/') : '';
export const formatarDataComDia = (iso?: string): string =>
  iso ? `${DIAS_DA_SEMANA[paraData(iso).getDay()]} ${formatarData(iso)}` : '';
export const formatarMes = (mes?: string): string =>
  mes ? `${mes.slice(5)}/${mes.slice(0, 4)}` : '';
