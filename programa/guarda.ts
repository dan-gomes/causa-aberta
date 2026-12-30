import { mkdir, readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import type { EstadoDoBackup, EstadoDaGuarda, Segredo } from './contrato.ts';
import { Cofre, lerEnvelope, problemaDaSenha } from './cofre.ts';
import { copiarDoDia, existe, gravarComSeguranca, lerSeExistir } from './disco.ts';

export class PedidoInvalido extends Error {}

interface Preferencias {
  pastaDeBackup: string | null;
  ultimoBackup: string | null;
  chaveGuardada: boolean;
  minutosParaBloquear: number;
}
const PADRAO: Preferencias = {
  pastaDeBackup: null,
  ultimoBackup: null,
  chaveGuardada: false,
  minutosParaBloquear: 10,
};
const MINUTOS_ACEITOS = [0, 5, 10, 15, 30, 60];

/**
 * Dona dos arquivos e do cofre aberto. Só ela conhece a chave; a tela recebe e entrega texto.
 * As operações passam por uma fila, para uma gravação nunca atropelar outra.
 */
export class Guarda {
  readonly pastaDeCopias: string;
  readonly #arquivo: string;
  readonly #arquivoDePreferencias: string;
  #preferencias = PADRAO;
  #cofre: Cofre | null = null;
  #erroNoBackup: string | null = null;
  #fila: Promise<unknown> = Promise.resolve();

  constructor(pasta: string) {
    this.#arquivo = join(pasta, 'dados.causa');
    this.#arquivoDePreferencias = join(pasta, 'preferencias.json');
    this.pastaDeCopias = join(pasta, 'backups');
  }

  #naVez<T>(operacao: () => Promise<T>): Promise<T> {
    const vez = this.#fila.catch(() => {}).then(operacao);
    this.#fila = vez;
    return vez;
  }

  async iniciar() {
    try {
      const lidas = JSON.parse((await lerSeExistir(this.#arquivoDePreferencias)) ?? '{}');
      this.#preferencias = { ...PADRAO, ...lidas };
    } catch {
      // Preferências ilegíveis não podem impedir o acesso aos dados.
    }
  }

  async #guardarPreferencias(mudanca: Partial<Preferencias>) {
    this.#preferencias = { ...this.#preferencias, ...mudanca };
    await gravarComSeguranca(this.#arquivoDePreferencias, JSON.stringify(this.#preferencias));
  }

  get aberta() {
    return this.#cofre !== null;
  }
  get #cofreAberto() {
    if (!this.#cofre) throw new PedidoInvalido('O programa está bloqueado.');
    return this.#cofre;
  }

  async estado(): Promise<EstadoDaGuarda> {
    return {
      existe: await existe(this.#arquivo),
      chaveGuardada: this.#preferencias.chaveGuardada,
      minutosParaBloquear: this.#preferencias.minutosParaBloquear,
    };
  }

  criar(senha: string, texto: string): Promise<string> {
    return this.#naVez(async () => {
      if (await existe(this.#arquivo)) throw new PedidoInvalido('Já existem dados protegidos.');
      this.#exigirSenha(senha);
      const { cofre, recuperacao } = await Cofre.criar(senha);
      await gravarComSeguranca(this.#arquivo, cofre.cifrar(texto));
      await this.#guardarPreferencias({ chaveGuardada: false });
      this.#cofre = cofre;
      return recuperacao;
    });
  }

  /** Abre com a senha, ou com a chave de recuperação e uma senha nova. */
  abrir(segredo: Segredo): Promise<string> {
    return this.#naVez(async () => {
      const conteudo = await lerSeExistir(this.#arquivo);
      if (conteudo === null) throw new PedidoInvalido('Ainda não há dados neste computador.');
      const { cofre, texto } = await this.#destrancar(conteudo, segredo);
      if ('novaSenha' in segredo) await gravarComSeguranca(this.#arquivo, cofre.cifrar(texto));
      this.#trocarCofre(cofre);
      return texto;
    });
  }

  gravar(texto: string): Promise<void> {
    return this.#naVez(async () => {
      const cifrado = this.#cofreAberto.cifrar(texto);
      // Cópia do estado anterior à primeira alteração do dia. Se falhar, a gravação continua.
      await mkdir(this.pastaDeCopias, { recursive: true })
        .then(() => copiarDoDia(this.#arquivo, this.pastaDeCopias, false))
        .catch(() => {});
      await gravarComSeguranca(this.#arquivo, cifrado);
      await this.#copiarParaFora();
    });
  }

  /** Substitui os dados pelos de um backup, guardando o arquivo atual nas cópias. */
  restaurar(caminho: string, segredo: Segredo): Promise<string> {
    return this.#naVez(async () => {
      const conteudo = await readFile(caminho, 'utf8');
      const { cofre, texto } = await this.#destrancar(conteudo, segredo);
      if (await existe(this.#arquivo)) {
        await mkdir(this.pastaDeCopias, { recursive: true });
        const momento = new Date().toISOString().replace(/[:.]/g, '-');
        await rename(this.#arquivo, join(this.pastaDeCopias, `substituido-${momento}.causa`));
      }
      await gravarComSeguranca(this.#arquivo, cofre.cifrar(texto));
      this.#trocarCofre(cofre);
      return texto;
    });
  }

  trocarSenha(atual: string, nova: string): Promise<void> {
    return this.#naVez(async () => {
      const { cofre, texto } = await this.#confirmar(atual);
      this.#exigirSenha(nova);
      await cofre.trocarSenha(nova);
      await gravarComSeguranca(this.#arquivo, cofre.cifrar(texto));
      this.#trocarCofre(cofre);
      await this.#copiarParaFora();
    });
  }

  novaChave(senha: string): Promise<string> {
    return this.#naVez(async () => {
      const { cofre, texto } = await this.#confirmar(senha);
      const recuperacao = cofre.trocarRecuperacao();
      await gravarComSeguranca(this.#arquivo, cofre.cifrar(texto));
      this.#trocarCofre(cofre);
      await this.#guardarPreferencias({ chaveGuardada: false });
      await this.#copiarParaFora();
      return recuperacao;
    });
  }

  confirmarChaveGuardada = () =>
    this.#naVez(() => {
      void this.#cofreAberto;
      return this.#guardarPreferencias({ chaveGuardada: true });
    });

  definirMinutos(minutos: number): Promise<void> {
    return this.#naVez(async () => {
      void this.#cofreAberto;
      if (!MINUTOS_ACEITOS.includes(minutos)) throw new PedidoInvalido('Tempo inválido.');
      await this.#guardarPreferencias({ minutosParaBloquear: minutos });
    });
  }

  /** Fecha o cofre depois que as gravações em andamento terminarem. */
  bloquear(): Promise<void> {
    return this.#naVez(async () => this.#trocarCofre(null));
  }

  /* ---------- Backup em outro lugar ---------- */

  backup(): EstadoDoBackup {
    const { pastaDeBackup, ultimoBackup } = this.#preferencias;
    return { pasta: pastaDeBackup, ultimo: ultimoBackup, erro: this.#erroNoBackup };
  }

  definirPastaDeBackup(pasta: string | null): Promise<EstadoDoBackup> {
    return this.#naVez(async () => {
      void this.#cofreAberto;
      this.#erroNoBackup = null;
      await this.#guardarPreferencias({ pastaDeBackup: pasta, ultimoBackup: null });
      await this.#copiarParaFora();
      return this.backup();
    });
  }

  copiarAgora(): Promise<EstadoDoBackup> {
    return this.#naVez(async () => {
      void this.#cofreAberto;
      await this.#copiarParaFora();
      return this.backup();
    });
  }

  /** Um pendrive ausente não pode impedir a pessoa de salvar: o erro só fica registrado. */
  async #copiarParaFora() {
    const pasta = this.#preferencias.pastaDeBackup;
    if (!pasta) return;
    try {
      await copiarDoDia(this.#arquivo, pasta, true);
      this.#erroNoBackup = null;
      await this.#guardarPreferencias({ ultimoBackup: new Date().toISOString() });
    } catch {
      this.#erroNoBackup =
        'Não foi possível copiar. Verifique se o pendrive, o HD ou a pasta está acessível.';
    }
  }

  /* ---------- Internos ---------- */

  #exigirSenha(senha: string) {
    const problema = problemaDaSenha(senha);
    if (problema) throw new PedidoInvalido(problema);
  }

  async #destrancar(conteudo: string, segredo: Segredo) {
    const envelope = lerEnvelope(conteudo);
    if ('senha' in segredo) return Cofre.abrirComSenha(envelope, segredo.senha);
    this.#exigirSenha(segredo.novaSenha);
    const aberto = Cofre.abrirComRecuperacao(envelope, segredo.chave);
    await aberto.cofre.trocarSenha(segredo.novaSenha);
    return aberto;
  }

  async #confirmar(senha: string) {
    void this.#cofreAberto;
    const conteudo = await readFile(this.#arquivo, 'utf8');
    return Cofre.abrirComSenha(lerEnvelope(conteudo), senha);
  }

  #trocarCofre(novo: Cofre | null) {
    this.#cofre?.fechar();
    this.#cofre = novo;
  }
}
