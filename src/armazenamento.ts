import { criarBanco, type Banco } from './banco.ts';
import { dadosVazios, deTexto, paraTexto } from './dados.ts';
import { hoje } from './nucleo/datas.ts';
import type { Dados } from './tipos.ts';

/** Grava tudo em um arquivo na pasta escolhida pelo usuário (File System Access API). */

const ARQUIVO = 'dados-processos.json';
const PASTA_DE_BACKUPS = 'backups';
const BACKUPS_MANTIDOS = 30;

// Partes da API que ainda não estão nos tipos padrão do TypeScript.
type Permissao = { mode: 'readwrite' };
type Pasta = FileSystemDirectoryHandle & {
  queryPermission(opcoes: Permissao): Promise<PermissionState>;
  requestPermission(opcoes: Permissao): Promise<PermissionState>;
};
declare global {
  interface Window {
    showDirectoryPicker?(opcoes: object): Promise<FileSystemDirectoryHandle>;
  }
}
export type { Pasta };

export const navegadorCompativel = () => Boolean(window.showDirectoryPicker);

export const escolherPasta = () =>
  window.showDirectoryPicker!({
    id: 'causaaberta',
    mode: 'readwrite',
    startIn: 'documents',
  }) as Promise<Pasta>;

/* ---------- Lembrar a pasta entre visitas ---------- */

function comIndexedDb<T>(
  modo: IDBTransactionMode,
  operacao: (loja: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolver, rejeitar) => {
    const abertura = indexedDB.open('causa-aberta', 1);
    abertura.onupgradeneeded = () => abertura.result.createObjectStore('preferencias');
    abertura.onerror = () => rejeitar(abertura.error);
    abertura.onsuccess = () => {
      const transacao = abertura.result.transaction('preferencias', modo);
      const pedido = operacao(transacao.objectStore('preferencias'));
      transacao.oncomplete = () => {
        resolver(pedido.result);
        abertura.result.close();
      };
      transacao.onerror = () => rejeitar(transacao.error);
    };
  });
}

export const lembrarPasta = (pasta: Pasta) =>
  comIndexedDb('readwrite', (loja) => loja.put(pasta, 'pasta'));

export const pastaLembrada = (): Promise<Pasta | null> =>
  comIndexedDb<Pasta | undefined>('readonly', (loja) => loja.get('pasta')).then(
    (pasta) => pasta ?? null,
    () => null,
  );

/* ---------- Arquivos ---------- */

async function escreverArquivo(pasta: FileSystemDirectoryHandle, nome: string, texto: string) {
  const arquivo = await pasta.getFileHandle(nome, { create: true });
  const escrita = await arquivo.createWritable();
  try {
    await escrita.write(texto);
    await escrita.close(); // só aqui o arquivo antigo é substituído
  } catch (erro) {
    await escrita.abort().catch(() => {});
    throw erro;
  }
  return (await arquivo.getFile()).lastModified;
}

async function lerArquivo(pasta: Pasta): Promise<File | null> {
  try {
    return await (await pasta.getFileHandle(ARQUIVO)).getFile();
  } catch (erro) {
    if ((erro as DOMException).name === 'NotFoundError') return null;
    throw erro;
  }
}

/** Uma cópia por dia de uso, com o estado anterior à primeira alteração do dia. */
async function copiaDiaria(pasta: Pasta, dados: Dados) {
  const { config: _, ...colecoes } = dados;
  if (!Object.values(colecoes).some((colecao) => Object.keys(colecao).length)) return;

  const backups = await pasta.getDirectoryHandle(PASTA_DE_BACKUPS, { create: true });
  const nomes: string[] = [];
  for await (const nome of backups.keys()) {
    if (/^backup-\d{4}-\d\d-\d\d\.json$/.test(nome)) nomes.push(nome);
  }
  const deHoje = `backup-${hoje()}.json`;
  if (nomes.includes(deHoje)) return;

  await escreverArquivo(backups, deHoje, paraTexto(dados));
  for (const antigo of [...nomes, deHoje].sort().slice(0, -BACKUPS_MANTIDOS)) {
    await backups.removeEntry(antigo);
  }
}

export class ArquivoDanificado extends Error {
  constructor() {
    super(
      `O arquivo ${ARQUIVO} desta pasta está danificado e não foi alterado. Para recuperar, ` +
        `copie o arquivo mais recente da subpasta “${PASTA_DE_BACKUPS}” para a pasta principal ` +
        `e troque o nome dele para ${ARQUIVO}.`,
    );
  }
}

export async function abrirPasta(pasta: Pasta): Promise<Banco> {
  let dados = dadosVazios();
  let vistoEm: number;
  const arquivo = await lerArquivo(pasta);
  if (arquivo) {
    try {
      dados = deTexto(await arquivo.text());
    } catch {
      throw new ArquivoDanificado();
    }
    vistoEm = arquivo.lastModified;
  } else {
    vistoEm = await escreverArquivo(pasta, ARQUIVO, paraTexto(dados));
  }

  let gravados = dados;
  const banco = criarBanco(dados, {
    // Outra aba ou um serviço de sincronização pode ter alterado o arquivo.
    async recentes(atuais) {
      const noDisco = await lerArquivo(pasta);
      if (!noDisco || noDisco.lastModified === vistoEm) return atuais;
      const lidos = deTexto(await noDisco.text());
      vistoEm = noDisco.lastModified;
      gravados = lidos;
      return lidos;
    },
    async gravar(novos) {
      // Uma falha no backup não pode impedir a pessoa de salvar.
      await copiaDiaria(pasta, gravados).catch(() => {});
      vistoEm = await escreverArquivo(pasta, ARQUIVO, paraTexto(novos));
      gravados = novos;
    },
  });
  addEventListener('focus', () => void banco.reler());
  await lembrarPasta(pasta).catch(() => {});
  return banco;
}
