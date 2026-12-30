import { diaNoMes, somarMeses, validarData } from './datas.js';
import { centavos } from './correcao.js';

const VALOR_COM_CENTAVOS = new RegExp(
  [
    String.raw`(?:R\$\s*)?\d{1,3}(?:\.\d{3})+,\d{1,2}(?!\d)`, // 1.500,00
    String.raw`(?:R\$\s*)?\d{1,3}(?:,\d{3})+\.\d{2}(?!\d)`, // 1,500.00
    String.raw`(?:R\$\s*)?\d+[.,]\d{1,2}(?!\d)`, // 1500,00 ou 1500.00
    String.raw`R\$\s*[\d.]+`, // R$ 1.500
  ].join('|'),
);
const VALOR_COM_MILHAR = /\d{1,3}(?:\.\d{3})+(?!\d)/;
const VALOR_INTEIRO = /(?<!\S)\d+(?!\S)/g;

/** Converte "1.500,00", "1,500.00", "R$ 1.500" ou "1500.5" em número; NaN se não houver. */
export function lerNumero(texto) {
  let s = String(texto).replace(/[^\d.,-]/g, '');
  if (!/\d/.test(s)) return NaN;
  const [virgula, ponto] = [s.lastIndexOf(','), s.lastIndexOf('.')];
  if (virgula > ponto) s = s.replace(/\./g, '').replace(',', '.');
  else if (virgula >= 0) s = s.replace(/,/g, '');
  else if (/^-?\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  return Number(s);
}

function acharData(linha) {
  const ano4 = (ano) => (ano.length === 2 ? `20${ano}` : ano);
  let m = linha.match(/(?<!\d)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?!\d)/);
  if (m) return [m[0], validarData(ano4(m[3]), m[2], m[1])];
  m = linha.match(/(?<!\d)(\d{4})-(\d{2})-(\d{2})(?!\d)/);
  if (m) return [m[0], validarData(m[1], m[2], m[3])];
  m = linha.match(/(?<![\d/])(\d{1,2})\/(\d{4})(?!\d)/);
  if (m) return [m[0], validarData(m[2], m[1], 1)];
  return ['', null];
}

/**
 * Lê parcelas coladas de planilha, extrato ou petição: uma por linha, com data e valor.
 * @returns {{ok: {data: string, valor: number, desc: string}[], ruins: string[]}}
 */
export function lerParcelas(texto) {
  const ok = [];
  const ruins = [];
  for (const bruta of String(texto).split(/\r?\n/)) {
    const linha = bruta.replace(/[\t\u00a0|;]+/g, '  ').trim();
    if (!linha) continue;

    const [trecho, data] = acharData(linha);
    const resto = data ? linha.replace(trecho, '   ') : '';
    const achado =
      resto.match(VALOR_COM_CENTAVOS) ||
      resto.match(VALOR_COM_MILHAR) ||
      [...resto.matchAll(VALOR_INTEIRO)].at(-1);
    const valor = achado ? lerNumero(achado[0]) : NaN;
    if (!data || !(valor > 0)) {
      ruins.push(linha.replace(/\s+/g, ' ').slice(0, 36));
      continue;
    }

    const desc = resto
      .replace(achado[0], ' ')
      .replace(/R\$/g, '')
      .replace(/\s+/g, ' ')
      .replace(/^\s*\d{1,4}\s*(?=\s|$)/, '') // número da linha na planilha
      .replace(/^[\s,;:–-]+|[\s,;:–-]+$/g, '')
      .slice(0, 120);
    ok.push({ data, valor: centavos(valor), desc });
  }
  return { ok, ruins };
}

/** Gera parcelas iguais, mantendo o dia do vencimento ou o fim do mês. */
export function gerarParcelas({ inicio, valor, quantidade, intervalo = 1, descricao = 'Parcela' }) {
  return Array.from({ length: quantidade }, (_, i) => ({
    data: diaNoMes(somarMeses(inicio.slice(0, 7), i * intervalo), +inicio.slice(8)),
    valor: centavos(valor),
    desc: `${descricao} ${i + 1}/${quantidade}`,
  }));
}
