import {
  createCipheriv,
  createDecipheriv,
  hkdfSync,
  randomBytes,
  scrypt as scryptComRetorno,
} from 'node:crypto';
import { promisify } from 'node:util';

/**
 * Formato criptografado dos dados.
 *
 * Uma chave aleatória de 256 bits cifra o conteúdo (AES-256-GCM). Essa chave é guardada duas
 * vezes no arquivo, também cifrada: uma com a senha (scrypt) e outra com a chave de recuperação
 * (HKDF). Trocar a senha não exige cifrar tudo de novo, e nenhuma das duas fica gravada.
 */

const scrypt = promisify<string, Buffer, number, object, Buffer>(scryptComRetorno);

const FORMATO = 'causa-aberta';
const VERSAO = 1;
const TAMANHO_DA_CHAVE = 32;
export const TAMANHO_MINIMO_DA_SENHA = 10;

/** Custo recomendado pela OWASP para scrypt: 128 MB de memória por tentativa. */
const CUSTO = { N: 2 ** 17, r: 8, p: 1 };
/** Limites aceitos na leitura, para um arquivo adulterado não travar o computador. */
const CUSTO_MAXIMO = { N: 2 ** 20, r: 16, p: 4 };

interface Cifrado {
  iv: string;
  dados: string;
  selo: string;
}
type ChaveCifrada = Cifrado & { sal: string };

export interface Envelope {
  formato: typeof FORMATO;
  versao: number;
  custo: typeof CUSTO;
  senha: ChaveCifrada;
  recuperacao: ChaveCifrada;
  conteudo: Cifrado;
}

export class SegredoIncorreto extends Error {}
export class CofreDanificado extends Error {}

/* ---------- Cifra ---------- */

const paraBase64 = (bytes: Buffer) => bytes.toString('base64');
const deBase64 = (texto: string) => Buffer.from(texto, 'base64');

/** `uso` fica autenticado junto: um trecho não pode ser reaproveitado no lugar de outro. */
function cifrar(chave: Buffer, texto: Buffer, uso: string): Cifrado {
  const iv = randomBytes(12);
  const cifra = createCipheriv('aes-256-gcm', chave, iv);
  cifra.setAAD(Buffer.from(`${FORMATO}/${VERSAO}/${uso}`));
  const dados = Buffer.concat([cifra.update(texto), cifra.final()]);
  return { iv: paraBase64(iv), dados: paraBase64(dados), selo: paraBase64(cifra.getAuthTag()) };
}

/** Devolve null se a chave estiver errada ou se algum byte tiver mudado. */
function decifrar(chave: Buffer, { iv, dados, selo }: Cifrado, uso: string): Buffer | null {
  try {
    const cifra = createDecipheriv('aes-256-gcm', chave, deBase64(iv), { authTagLength: 16 });
    cifra.setAAD(Buffer.from(`${FORMATO}/${VERSAO}/${uso}`));
    cifra.setAuthTag(deBase64(selo));
    return Buffer.concat([cifra.update(deBase64(dados)), cifra.final()]);
  } catch {
    return null;
  }
}

/* ---------- Senha e chave de recuperação ---------- */

const daSenha = (senha: string, sal: Buffer, { N, r, p }: typeof CUSTO) =>
  scrypt(senha.normalize('NFKC'), sal, TAMANHO_DA_CHAVE, { N, r, p, maxmem: 256 * N * r });

/** Alfabeto sem I, L, O e U, que se confundem com 1, 0 e V (Crockford). */
const LETRAS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LETRAS_DA_CHAVE = 32;

/** 160 bits aleatórios em 8 grupos de 4 letras, como "7K2M-…". */
export function gerarChaveDeRecuperacao(): string {
  const letras = Array.from(randomBytes(LETRAS_DA_CHAVE), (byte) => LETRAS[byte % LETRAS.length]);
  return letras.join('').match(/.{4}/g)!.join('-');
}

/** Aceita minúsculas, espaços e as trocas comuns ao copiar do papel. */
export function normalizarChave(texto: string): string {
  return texto
    .toUpperCase()
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/[^0-9A-Z]/g, '');
}

/** A chave já tem 160 bits de acaso, então não precisa de uma derivação lenta. */
const daRecuperacao = (chave: string, sal: Buffer) =>
  Buffer.from(hkdfSync('sha256', normalizarChave(chave), sal, 'recuperacao', TAMANHO_DA_CHAVE));

async function protegerComSenha(chave: Buffer, senha: string, custo = CUSTO) {
  const sal = randomBytes(16);
  const derivada = await daSenha(senha, sal, custo);
  const protegida = { sal: paraBase64(sal), ...cifrar(derivada, chave, 'senha') };
  derivada.fill(0);
  return protegida;
}

function protegerComRecuperacao(chave: Buffer, recuperacao: string): ChaveCifrada {
  const sal = randomBytes(16);
  const derivada = daRecuperacao(recuperacao, sal);
  return { sal: paraBase64(sal), ...cifrar(derivada, chave, 'recuperacao') };
}

/** Motivo para recusar uma senha, ou null se ela servir. */
export function problemaDaSenha(senha: string): string | null {
  if (senha.length < TAMANHO_MINIMO_DA_SENHA) {
    return `A senha precisa ter pelo menos ${TAMANHO_MINIMO_DA_SENHA} caracteres.`;
  }
  const simples = senha.toLowerCase();
  const sequencias = ['01234567890123456789', '98765432109876543210', 'abcdefghijklmnopqrstuvwxyz'];
  if (new Set(simples).size < 5 || sequencias.some((s) => s.includes(simples))) {
    return 'Essa senha é fácil de adivinhar. Use uma frase com algumas palavras.';
  }
  return null;
}

/* ---------- Envelope ---------- */

const ehCifrado = (c: unknown): c is Cifrado =>
  ['iv', 'dados', 'selo'].every((campo) => typeof (c as Cifrado)?.[campo as never] === 'string');

export function lerEnvelope(texto: string): Envelope {
  let e: Envelope;
  try {
    e = JSON.parse(texto);
  } catch {
    throw new CofreDanificado('O arquivo de dados não pôde ser lido.');
  }
  if (e?.formato !== FORMATO) throw new CofreDanificado('Este arquivo não é do Causa Aberta.');
  if (e.versao !== VERSAO) {
    throw new CofreDanificado('Este arquivo foi criado por uma versão mais nova do programa.');
  }
  const custoValido = (['N', 'r', 'p'] as const).every(
    (c) => Number.isInteger(e.custo?.[c]) && e.custo[c] > 0 && e.custo[c] <= CUSTO_MAXIMO[c],
  );
  if (!custoValido || ![e.senha, e.recuperacao, e.conteudo].every(ehCifrado)) {
    throw new CofreDanificado('O arquivo de dados está incompleto.');
  }
  return e;
}

/** Cofre aberto: guarda a chave dos dados em memória até ser fechado. */
export class Cofre {
  #chave: Buffer | null;
  #senha: ChaveCifrada;
  #recuperacao: ChaveCifrada;
  /** Custo usado na senha deste arquivo, que pode ser de uma versão anterior. */
  #custo: typeof CUSTO;

  private constructor(
    chave: Buffer,
    senha: ChaveCifrada,
    recuperacao: ChaveCifrada,
    custo = CUSTO,
  ) {
    this.#chave = chave;
    this.#senha = senha;
    this.#recuperacao = recuperacao;
    this.#custo = custo;
  }

  static async criar(senha: string): Promise<{ cofre: Cofre; recuperacao: string }> {
    const chave = randomBytes(TAMANHO_DA_CHAVE);
    const recuperacao = gerarChaveDeRecuperacao();
    const cofre = new Cofre(
      chave,
      await protegerComSenha(chave, senha),
      protegerComRecuperacao(chave, recuperacao),
    );
    return { cofre, recuperacao };
  }

  static async abrirComSenha(envelope: Envelope, senha: string) {
    const { senha: protegida, custo } = envelope;
    const derivada = await daSenha(senha, deBase64(protegida.sal), custo);
    const chave = decifrar(derivada, protegida, 'senha');
    derivada.fill(0);
    if (!chave) throw new SegredoIncorreto('Senha incorreta.');
    return Cofre.#abrir(envelope, chave);
  }

  static abrirComRecuperacao(envelope: Envelope, recuperacao: string) {
    const { recuperacao: protegida } = envelope;
    const chave = decifrar(
      daRecuperacao(recuperacao, deBase64(protegida.sal)),
      protegida,
      'recuperacao',
    );
    if (!chave) throw new SegredoIncorreto('Chave de recuperação incorreta.');
    return Cofre.#abrir(envelope, chave);
  }

  static #abrir(envelope: Envelope, chave: Buffer): { cofre: Cofre; texto: string } {
    const conteudo = decifrar(chave, envelope.conteudo, 'conteudo');
    if (!conteudo) {
      throw new CofreDanificado('A senha está certa, mas o conteúdo do arquivo está danificado.');
    }
    const cofre = new Cofre(chave, envelope.senha, envelope.recuperacao, envelope.custo);
    return { cofre, texto: conteudo.toString('utf8') };
  }

  get #chaveAberta(): Buffer {
    if (!this.#chave) throw new Error('Cofre fechado');
    return this.#chave;
  }

  cifrar(texto: string): string {
    const envelope: Envelope = {
      formato: FORMATO,
      versao: VERSAO,
      custo: this.#custo,
      senha: this.#senha,
      recuperacao: this.#recuperacao,
      conteudo: cifrar(this.#chaveAberta, Buffer.from(texto, 'utf8'), 'conteudo'),
    };
    return JSON.stringify(envelope);
  }

  async trocarSenha(nova: string) {
    this.#senha = await protegerComSenha(this.#chaveAberta, nova);
    this.#custo = CUSTO;
  }

  trocarRecuperacao(): string {
    const recuperacao = gerarChaveDeRecuperacao();
    this.#recuperacao = protegerComRecuperacao(this.#chaveAberta, recuperacao);
    return recuperacao;
  }

  /** Apaga a chave da memória. */
  fechar() {
    this.#chave?.fill(0);
    this.#chave = null;
  }
}
