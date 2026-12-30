import { ehFimDeSemana, somarDias } from './datas.js';
import { diasDaPascoa, emSuspensao, feriado } from './feriados.js';

const PRAZO_MAXIMO = 2000;

/** Datas em que muitos tribunais não funcionam, mas que não são feriado nacional. */
function possivelFechamento(iso) {
  const distancia = diasDaPascoa(iso);
  if (distancia >= -48 && distancia <= -46) return 'Carnaval ou Cinzas';
  if (distancia === -4 || distancia === -3) return 'Semana Santa';
  if (distancia === 60) return 'Corpus Christi';
  return null;
}

/**
 * Calcula o vencimento de um prazo processual (CPC, arts. 219, 220 e 224).
 *
 * @param {object} dados
 * @param {'djen'|'pub'|'ciencia'} dados.forma o que aconteceu na data-base:
 *   disponibilização em diário eletrônico, publicação ou intimação
 * @param {string} dados.base data-base, em ISO
 * @param {number} dados.dias tamanho do prazo
 * @param {'uteis'|'corridos'} dados.tipo
 * @param {boolean} dados.susp aplica a suspensão de 20/12 a 20/01
 * @param {boolean} dados.jf aplica os feriados da Justiça Federal
 * @param {{data: string, nome: string}[]} feriadosLocais
 * @returns {null | {pub: string, ini: string, fim: string, prorrogado: boolean,
 *   pulados: [string, string][], sus: number, avisos: [string, string][]}}
 */
export function calcularPrazo({ forma, base, dias, tipo, susp, jf }, feriadosLocais = []) {
  if (!base || !(dias > 0) || dias > PRAZO_MAXIMO) return null;

  const nomeFeriado = (iso) => feriado(iso, feriadosLocais, jf);
  const temExpediente = (iso) => !ehFimDeSemana(iso) && !nomeFeriado(iso);
  const suspenso = (iso) => susp && emSuspensao(iso);
  const contavel = (iso) => temExpediente(iso) && !suspenso(iso);
  const proximo = (iso, condicao) => {
    do iso = somarDias(iso, 1);
    while (!condicao(iso));
    return iso;
  };

  // Disponibilizado no diário, considera-se publicado no dia útil seguinte.
  const pub = forma === 'djen' ? proximo(base, temExpediente) : base;
  const ini = proximo(pub, contavel);

  let fim = ini;
  for (let contados = 1; contados < dias;) {
    fim = somarDias(fim, 1);
    if (tipo === 'uteis' ? contavel(fim) : !suspenso(fim)) contados++;
  }
  const prorrogado = !contavel(fim);
  if (prorrogado) fim = proximo(fim, contavel);

  let sus = 0;
  const pulados = [];
  const avisos = [];
  for (let dia = somarDias(pub, 1); dia <= fim; dia = somarDias(dia, 1)) {
    const nome = nomeFeriado(dia);
    if (suspenso(dia)) sus++;
    else if (nome && !ehFimDeSemana(dia)) pulados.push([dia, nome]);

    const duvida = dia >= ini && !nome && possivelFechamento(dia);
    if (duvida) avisos.push([dia, duvida]);
  }
  return { pub, ini, fim, prorrogado, pulados, sus, avisos };
}
