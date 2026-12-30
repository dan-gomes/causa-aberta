import { constants } from 'node:fs';
import { access, copyFile, mkdir, open, readFile, readdir, rename, rm } from 'node:fs/promises';
import { dirname, join } from 'node:path';

/** Arquivos do programa: gravação segura e cópias com data. */

export const EXTENSAO = 'causa';
const COPIAS_MANTIDAS = 30;

export const existe = (caminho: string) =>
  access(caminho, constants.F_OK).then(
    () => true,
    () => false,
  );

export async function lerSeExistir(caminho: string): Promise<string | null> {
  try {
    return await readFile(caminho, 'utf8');
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw erro;
  }
}

/**
 * Grava em um arquivo temporário e só então troca pelo definitivo. Se faltar energia no meio,
 * o arquivo antigo continua inteiro.
 */
export async function gravarComSeguranca(caminho: string, conteudo: string) {
  await mkdir(dirname(caminho), { recursive: true });
  const temporario = `${caminho}.tmp`;
  const arquivo = await open(temporario, 'w', 0o600);
  try {
    await arquivo.writeFile(conteudo, 'utf8');
    await arquivo.sync();
  } finally {
    await arquivo.close();
  }
  await rename(temporario, caminho);
}

export function diaLocal(data = new Date()) {
  const dois = (n: number) => String(n).padStart(2, '0');
  return `${data.getFullYear()}-${dois(data.getMonth() + 1)}-${dois(data.getDate())}`;
}

const nomeDaCopia = (dia: string) => `causa-aberta-${dia}.${EXTENSAO}`;
const COPIA = new RegExp(`^causa-aberta-\\d{4}-\\d\\d-\\d\\d\\.${EXTENSAO}$`);

/** Mantém as cópias mais recentes e nunca toca em outros arquivos da pasta. */
async function apagarAntigas(pasta: string) {
  const copias = (await readdir(pasta)).filter((nome) => COPIA.test(nome)).sort();
  for (const nome of copias.slice(0, -COPIAS_MANTIDAS)) await rm(join(pasta, nome));
}

/** Copia para `pasta` com a data do dia, trocando a cópia de hoje se `atualizar`. */
export async function copiarDoDia(origem: string, pasta: string, atualizar: boolean) {
  const destino = join(pasta, nomeDaCopia(diaLocal()));
  if (!atualizar && (await existe(destino))) return;
  const temporario = `${destino}.tmp`;
  await copyFile(origem, temporario);
  await rename(temporario, destino);
  await apagarAntigas(pasta);
}
