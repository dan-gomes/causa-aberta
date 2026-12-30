/**
 * Datas como texto ISO (AAAA-MM-DD) e meses como AAAA-MM.
 * O horário fixo de meio-dia evita que fuso e horário de verão troquem o dia.
 */

const DIA_EM_MS = 864e5;
export const DIAS_DA_SEMANA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export function paraData(iso) {
  const [ano, mes, dia] = iso.split('-').map(Number);
  return new Date(ano, mes - 1, dia, 12);
}

export function paraIso(data) {
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const dia = String(data.getDate()).padStart(2, '0');
  return `${data.getFullYear()}-${mes}-${dia}`;
}

export const hoje = () => paraIso(new Date());

export function somarDias(iso, quantidade) {
  const data = paraData(iso);
  data.setDate(data.getDate() + quantidade);
  return paraIso(data);
}

/** Dias corridos de `inicio` até `fim`; negativo se `fim` vier antes. */
export const diferencaEmDias = (fim, inicio) =>
  Math.round((paraData(fim) - paraData(inicio)) / DIA_EM_MS);

export const ehFimDeSemana = (iso) => [0, 6].includes(paraData(iso).getDay());

export function somarMeses(mes, quantidade) {
  const [ano, numero] = mes.split('-').map(Number);
  return paraIso(new Date(ano, numero - 1 + quantidade, 1, 12)).slice(0, 7);
}

export function diasNoMes(mes) {
  const [ano, numero] = mes.split('-').map(Number);
  return new Date(ano, numero, 0).getDate();
}

/** Monta uma data limitando o dia ao fim do mês: 2026-02 com dia 31 vira 2026-02-28. */
export const diaNoMes = (mes, dia) =>
  `${mes}-${String(Math.min(dia, diasNoMes(mes))).padStart(2, '0')}`;

/** Devolve a data ISO se ela existir no calendário; senão, null. */
export function validarData(ano, mes, dia) {
  const iso = `${ano}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
  const valida = +mes >= 1 && +mes <= 12 && +dia >= 1 && +ano > 1900;
  return valida && paraIso(paraData(iso)) === iso ? iso : null;
}

export const formatarData = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
export const formatarDataComDia = (iso) =>
  iso ? `${DIAS_DA_SEMANA[paraData(iso).getDay()]} ${formatarData(iso)}` : '';
export const formatarMes = (mes) => (mes ? `${mes.slice(5)}/${mes.slice(0, 4)}` : '');
