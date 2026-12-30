import { criarBanco } from './banco.js';
import { deTexto, paraTexto } from './dados.js';
import { dadosDeDemonstracao } from './demonstracao.js';
import { hoje } from './nucleo/datas.js';

/** Grava tudo em um arquivo na pasta escolhida pelo usuário (File System Access API). */

const ARQUIVO = 'dados-processos.json';
const PASTA_DE_BACKUPS = 'backups';
const BACKUPS_MANTIDOS = 30;
const OPCOES_DA_PASTA = { id: 'causaaberta', mode: 'readwrite', startIn: 'documents' };

const porId = (id) => document.getElementById(id);

/* ---------- Lembrar a pasta entre visitas ---------- */

function comIndexedDb(modo, operacao) {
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
const lembrarPasta = (pasta) => comIndexedDb('readwrite', (loja) => loja.put(pasta, 'pasta'));
const pastaLembrada = () => comIndexedDb('readonly', (loja) => loja.get('pasta'));

/* ---------- Arquivos ---------- */

async function escreverArquivo(pasta, nome, texto) {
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

async function lerArquivo(pasta) {
  try {
    return await (await pasta.getFileHandle(ARQUIVO)).getFile();
  } catch (erro) {
    if (erro.name === 'NotFoundError') return null;
    throw erro;
  }
}

/** Uma cópia por dia de uso, com o estado anterior à primeira alteração do dia. */
async function copiaDiaria(pasta, registros) {
  const temConteudo = Object.keys(registros).some((c) => !c.startsWith('config/'));
  if (!temConteudo) return;

  const backups = await pasta.getDirectoryHandle(PASTA_DE_BACKUPS, { create: true });
  const nomes = [];
  for await (const nome of backups.keys()) {
    if (/^backup-\d{4}-\d\d-\d\d\.json$/.test(nome)) nomes.push(nome);
  }
  const deHoje = `backup-${hoje()}.json`;
  if (nomes.includes(deHoje)) return;

  await escreverArquivo(backups, deHoje, paraTexto(registros));
  for (const antigo of [...nomes, deHoje].sort().slice(0, -BACKUPS_MANTIDOS)) {
    await backups.removeEntry(antigo);
  }
}

class ArquivoDanificado extends Error {}

async function abrirPasta(pasta) {
  let registros = {};
  let vistoEm;
  const arquivo = await lerArquivo(pasta);
  if (arquivo) {
    try {
      registros = deTexto(await arquivo.text());
    } catch {
      throw new ArquivoDanificado(
        `O arquivo ${ARQUIVO} desta pasta está danificado e não foi alterado. Para recuperar, ` +
          `copie o arquivo mais recente da subpasta “${PASTA_DE_BACKUPS}” para a pasta principal ` +
          `e troque o nome dele para ${ARQUIVO}.`,
      );
    }
    vistoEm = arquivo.lastModified;
  } else {
    vistoEm = await escreverArquivo(pasta, ARQUIVO, paraTexto(registros));
  }

  let gravados = registros;
  const banco = criarBanco(registros, {
    // Outra aba ou um serviço de sincronização pode ter alterado o arquivo.
    async antes(atuais) {
      const noDisco = await lerArquivo(pasta);
      if (!noDisco || noDisco.lastModified === vistoEm) return atuais;
      const recentes = deTexto(await noDisco.text());
      vistoEm = noDisco.lastModified;
      gravados = recentes;
      return recentes;
    },
    async gravar(novos) {
      // Uma falha no backup não pode impedir a pessoa de salvar.
      await copiaDiaria(pasta, gravados).catch(() => {});
      vistoEm = await escreverArquivo(pasta, ARQUIVO, paraTexto(novos));
      gravados = novos;
    },
  });
  addEventListener('focus', () => banco.atualizar());
  return banco;
}

/* ---------- Tela de entrada ---------- */

/** Mostra a tela de entrada e resolve quando houver um banco aberto. */
export function abrirBanco() {
  return new Promise((resolver) => {
    const mostrarErro = (erro) => {
      if (erro?.name === 'AbortError') return; // a pessoa fechou a janela de escolha
      porId('pe').textContent =
        erro instanceof ArquivoDanificado
          ? erro.message
          : 'Não foi possível abrir a pasta. Autorize a leitura e a gravação quando o navegador perguntar.';
    };
    const mostrar = (texto, botao, acao) => {
      porId('pt').textContent = texto;
      porId('p1').textContent = botao ?? '';
      porId('p1').hidden = !botao;
      porId('p1').onclick = acao;
    };
    const conectar = async (pasta) => {
      const banco = await abrirPasta(pasta);
      await lembrarPasta(pasta).catch(() => {});
      porId('pastanome').textContent = pasta.name;
      porId('porta').hidden = true;
      resolver(banco);
    };
    const tentar = (acao) => async () => {
      porId('pe').textContent = '';
      try {
        await acao();
      } catch (erro) {
        mostrarErro(erro);
      }
    };
    const escolher = tentar(async () => conectar(await showDirectoryPicker(OPCOES_DA_PASTA)));

    porId('p2').onclick = escolher;
    porId('p3').onclick = () => {
      porId('demo').hidden = false;
      porId('porta').hidden = true;
      porId('pastanome').textContent = 'da demonstração, que não é gravada';
      resolver(criarBanco(dadosDeDemonstracao()));
    };
    porId('trocar').onclick = async () => {
      try {
        await lembrarPasta(await showDirectoryPicker(OPCOES_DA_PASTA));
        location.reload();
      } catch {
        // Escolha cancelada: continua na pasta atual.
      }
    };

    (async () => {
      if (!window.showDirectoryPicker) {
        mostrar(
          'Este navegador não consegue gravar em uma pasta do computador. Abra o Causa Aberta no Microsoft Edge ou no Google Chrome, em um computador.',
        );
        return;
      }
      const pasta = await pastaLembrada().catch(() => null);
      if (!pasta) {
        mostrar(
          'Escolha a pasta deste computador onde os dados serão gravados. O navegador vai pedir autorização para salvar nela.',
          'Escolher pasta',
          escolher,
        );
        return;
      }
      const permissao = await pasta.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt');
      if (permissao === 'granted') await tentar(() => conectar(pasta))();
      if (porId('porta').hidden) return;
      porId('p2').hidden = false;
      mostrar(
        `Seus dados estão na pasta “${pasta.name}”. O navegador pede sua autorização para abrir.`,
        'Abrir meus dados',
        tentar(async () => {
          const resposta = await pasta.requestPermission({ mode: 'readwrite' });
          if (resposta !== 'granted') throw new Error('Permissão negada');
          await conectar(pasta);
        }),
      );
    })();
  });
}

/** Entrega um arquivo gerado na página como download. */
export function baixar({ filename, data }) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([data]));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 20_000);
}
