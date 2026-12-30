/** O que a tela pode pedir ao programa instalado. Nada além disto atravessa. */

export type Segredo = { senha: string } | { chave: string; novaSenha: string };

export interface EstadoDaGuarda {
  /** Já existem dados neste computador. */
  existe: boolean;
  /** A pessoa confirmou que guardou a chave de recuperação. */
  chaveGuardada: boolean;
  /** Zero desliga o bloqueio por inatividade. */
  minutosParaBloquear: number;
}

export interface EstadoDoBackup {
  pasta: string | null;
  ultimo: string | null;
  erro: string | null;
}

export type Atualizacao =
  | { situacao: 'nenhuma' }
  | { situacao: 'pronta'; versao: string }
  /** Precisa ser baixada pela pessoa, como no Mac sem certificado. */
  | { situacao: 'manual'; versao: string };

export type Resposta<T> = { ok: true; valor: T } | { ok: false; erro: string };

export interface Programa {
  estado(): Promise<EstadoDaGuarda>;
  criar(senha: string, texto: string): Promise<Resposta<string>>;
  abrir(segredo: Segredo): Promise<Resposta<string>>;
  gravar(texto: string): Promise<Resposta<void>>;
  bloquear(): Promise<void>;
  /** Abre a escolha de arquivo; null se a pessoa cancelar. Devolve só o nome. */
  escolherBackup(): Promise<string | null>;
  /** Restaura o arquivo escolhido por último. */
  restaurar(segredo: Segredo): Promise<Resposta<string>>;
  trocarSenha(atual: string, nova: string): Promise<Resposta<void>>;
  novaChave(senha: string): Promise<Resposta<string>>;
  confirmarChaveGuardada(): Promise<Resposta<void>>;
  definirMinutos(minutos: number): Promise<Resposta<void>>;
  backup(): Promise<EstadoDoBackup>;
  escolherPastaDeBackup(): Promise<Resposta<EstadoDoBackup>>;
  desligarBackup(): Promise<Resposta<EstadoDoBackup>>;
  copiarAgora(): Promise<Resposta<EstadoDoBackup>>;
  atualizacao(): Promise<Atualizacao>;
  atualizar(): Promise<void>;
  /** Avisa que há versão nova. Devolve a função que cancela o aviso. */
  aoAtualizar(ouvinte: (atualizacao: Atualizacao) => void): () => void;
  /** O sistema vai suspender ou a sessão foi bloqueada. */
  aoPedirBloqueio(ouvinte: () => void): () => void;
}
