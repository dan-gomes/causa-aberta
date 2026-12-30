import { ehFimDeSemana, somarDias } from './datas.ts';
import { diasDaPascoa, emSuspensao, feriado, type Feriado } from './feriados.ts';

const PRAZO_MAXIMO = 2000;

/** Datas em que muitos tribunais não funcionam, mas que não são feriado nacional. */
function possivelFechamento(iso: string): string | null {
  const distancia = diasDaPascoa(iso);
  if (distancia >= -48 && distancia <= -46) return 'Carnaval ou Cinzas';
  if (distancia === -4 || distancia === -3) return 'Semana Santa';
  if (distancia === 60) return 'Corpus Christi';
  return null;
}

export interface DadosDoPrazo {
  /** O que aconteceu na data-base: disponibilização em diário, publicação ou intimação. */
  forma: 'djen' | 'pub' | 'ciencia';
  base: string;
  dias: number;
  tipo: 'uteis' | 'corridos';
  /** Aplica a suspensão de 20/12 a 20/01. */
  susp: boolean;
  /** Aplica os feriados da Justiça Federal. */
  jf: boolean;
}

type DiaComNome = [dia: string, nome: string];

export interface Prazo {
  pub: string;
  ini: string;
  fim: string;
  prorrogado: boolean;
  /** Feriados descontados da contagem. */
  pulados: DiaComNome[];
  /** Dias de suspensão atravessados. */
  sus: number;
  /** Dias contados como normais em que o tribunal pode não funcionar. */
  avisos: DiaComNome[];
}

/** Calcula o vencimento de um prazo processual (CPC, arts. 219, 220 e 224). */
export function calcularPrazo(
  { forma, base, dias, tipo, susp, jf }: DadosDoPrazo,
  feriadosLocais: Feriado[] = [],
): Prazo | null {
  if (!base || !(dias > 0) || dias > PRAZO_MAXIMO) return null;

  const nomeFeriado = (iso: string) => feriado(iso, feriadosLocais, jf);
  const temExpediente = (iso: string) => !ehFimDeSemana(iso) && !nomeFeriado(iso);
  const suspenso = (iso: string) => susp && emSuspensao(iso);
  const contavel = (iso: string) => temExpediente(iso) && !suspenso(iso);
  const proximo = (iso: string, condicao: (iso: string) => boolean) => {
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
  const pulados: DiaComNome[] = [];
  const avisos: DiaComNome[] = [];
  for (let dia = somarDias(pub, 1); dia <= fim; dia = somarDias(dia, 1)) {
    const nome = nomeFeriado(dia);
    if (suspenso(dia)) sus++;
    else if (nome && !ehFimDeSemana(dia)) pulados.push([dia, nome]);

    const duvida = dia >= ini && !nome && possivelFechamento(dia);
    if (duvida) avisos.push([dia, duvida]);
  }
  return { pub, ini, fim, prorrogado, pulados, sus, avisos };
}
