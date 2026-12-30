/** Numeração única de processos: NNNNNNN-DD.AAAA.J.TR.OOOO (Resolução CNJ 65/2008). */

const ESTADOS =
  'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SE SP TO'.split(' ');

function siglaDoTribunal(segmento: string, codigo: number): string {
  const uf = ESTADOS[codigo - 1];
  switch (segmento) {
    case '1':
      return 'STF';
    case '2':
      return 'CNJ';
    case '3':
      return 'STJ';
    case '4':
      return codigo ? `TRF${codigo}` : '';
    case '5':
      return codigo ? `TRT${codigo}` : 'TST';
    case '6':
      return uf ? `TRE-${uf}` : 'TSE';
    case '7':
      return 'STM';
    case '8':
      return uf === 'DF' ? 'TJDFT' : uf ? `TJ${uf}` : '';
    case '9':
      return uf ? `TJM${uf}` : '';
    default:
      return '';
  }
}

export interface NumeroCnj {
  /** Número com a pontuação oficial. */
  num: string;
  /** O dígito verificador confere. */
  ok: boolean;
  ano: string;
  sigla: string;
  site: string;
}

/** Interpreta um número CNJ, com ou sem pontuação; null se não houver 20 dígitos. */
export function lerNumeroCnj(texto: string): NumeroCnj | null {
  const n = String(texto).replace(/\D/g, '');
  if (n.length !== 20) return null;

  const [sequencial, digito, ano] = [n.slice(0, 7), n.slice(7, 9), n.slice(9, 13)];
  const [segmento, tribunal, origem] = [n[13], n.slice(14, 16), n.slice(16)];
  const sigla = siglaDoTribunal(segmento, +tribunal);

  let site = sigla ? `https://www.${sigla.toLowerCase()}.jus.br/` : '';
  if (sigla === 'STF') site = 'https://portal.stf.jus.br/';

  return {
    num: `${sequencial}-${digito}.${ano}.${segmento}.${tribunal}.${origem}`,
    // Módulo 97 base 10 (ISO 7064), com o dígito verificador no fim.
    ok: BigInt(sequencial + ano + segmento + tribunal + origem + digito) % 97n === 1n,
    ano,
    sigla,
    site,
  };
}
