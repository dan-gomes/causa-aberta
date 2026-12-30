import { validarData } from './datas.ts';

export interface Andamento {
  data: string;
  hora: string;
  texto: string;
}

const MESES = 'jan fev mar abr mai jun jul ago set out nov dez'.split(' ');

/** "10/12/2026 14:33 Conclusos", com número de evento opcional no começo (e-SAJ, eproc). */
const LINHA_COM_DATA =
  /^(?:(?:evento\s*)?\d{1,5}\s+)?(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s*(?:às|-|,)?\s*(\d{2}:\d{2})(?::\d{2})?)?\s*[-–—|:]?\s*(.*)$/i;

/** "10 dez 2026", cabeçalho da linha do tempo do PJe. */
const CABECALHO = /^(\d{1,2})\s+(?:de\s+)?([a-zç]{3})[a-zç]*\.?\s+(?:de\s+)?(\d{4})$/i;
const SO_HORA = /^(\d{2}:\d{2})(?::\d{2})?$/;

/** Separa em andamentos o texto copiado do site de um tribunal. */
export function lerAndamentos(texto: string): Andamento[] {
  const andamentos: Andamento[] = [];
  let atual: Andamento | null = null; // andamento que recebe as linhas de detalhe seguintes
  let dataDoCabecalho: string | null = null;
  let acumuladas: string[] = [];

  const fecharGrupo = (hora = '') => {
    if (dataDoCabecalho && acumuladas.length) {
      andamentos.push({ data: dataDoCabecalho, hora, texto: acumuladas.join('\n') });
    }
    acumuladas = [];
  };

  for (const bruta of String(texto).split(/\r?\n/)) {
    const linha = bruta.replace(/[\t\u00a0]+/g, ' ').trim();
    if (!linha) continue;

    const numerica = linha.match(LINHA_COM_DATA);
    const dataNumerica = numerica && validarData(numerica[3], numerica[2], numerica[1]);
    if (dataNumerica) {
      fecharGrupo();
      dataDoCabecalho = null;
      atual = { data: dataNumerica, hora: numerica[4] || '', texto: numerica[5] };
      andamentos.push(atual);
      continue;
    }

    const extenso = linha.match(CABECALHO);
    const dataExtenso =
      extenso && validarData(extenso[3], MESES.indexOf(extenso[2].toLowerCase()) + 1, extenso[1]);
    if (dataExtenso) {
      fecharGrupo();
      dataDoCabecalho = dataExtenso;
      atual = null;
      continue;
    }

    if (dataDoCabecalho) {
      const hora = linha.match(SO_HORA);
      if (hora) fecharGrupo(hora[1]);
      else acumuladas.push(linha);
    } else if (atual) {
      atual.texto += (atual.texto ? '\n' : '') + linha;
    }
  }
  fecharGrupo();
  return andamentos.filter((a) => a.texto.trim());
}

/** Identidade de um andamento, usada para ignorar repetidos. */
export const chaveDoAndamento = (a: Andamento): string =>
  `${a.data}|${a.texto.toLowerCase().replace(/\s+/g, ' ').trim()}`;
