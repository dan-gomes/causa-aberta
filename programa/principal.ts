import { readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import {
  BrowserWindow,
  Menu,
  app,
  dialog,
  ipcMain,
  net,
  powerMonitor,
  protocol,
  session,
  shell,
  type IpcMainInvokeEvent,
} from 'electron';
import { observarAtualizacoes } from './atualizacoes.ts';
import { CofreDanificado, SegredoIncorreto } from './cofre.ts';
import type { Resposta, Segredo } from './contrato.ts';
import { EXTENSAO } from './disco.ts';
import { Guarda, PedidoInvalido } from './guarda.ts';

/** Processo principal: janela, arquivos e tudo o que a tela não pode fazer sozinha. */

const ENDERECO = 'causa://app/';
const ESPERA_PARA_BLOQUEAR = 4000;
const TAMANHO_MAXIMO = 200 * 1024 * 1024;

// Em desenvolvimento, os dados ficam separados dos dados reais de quem também usa o programa.
const pastaPropria =
  process.env.CAUSA_ABERTA_PASTA ??
  (app.isPackaged ? null : `${app.getPath('userData')} (desenvolvimento)`);
if (pastaPropria) app.setPath('userData', pastaPropria);

// Datas em dia/mês/ano, qualquer que seja o idioma do sistema.
app.commandLine.appendSwitch('lang', 'pt-BR');
app.enableSandbox();
protocol.registerSchemesAsPrivileged([
  { scheme: 'causa', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

const guarda = new Guarda(join(app.getPath('userData'), 'dados'));
let janela: BrowserWindow | null = null;
let encerrando = false;
let backupEscolhido: string | null = null;

/* ---------- Janela ---------- */

const ehLinkSeguro = (endereco: string) => {
  try {
    return new URL(endereco).protocol === 'https:';
  } catch {
    return false;
  }
};

function protegerSessao() {
  const { defaultSession } = session;
  // Sem isto, o Chromium baixa dicionários de um servidor do Google.
  defaultSession.setSpellCheckerEnabled(false);
  defaultSession.setSpellCheckerDictionaryDownloadURL('causa://app/sem-dicionario/');
  // A tela só pode copiar texto; câmera, microfone, localização e o resto são negados.
  const permitida = (nome: string) => nome === 'clipboard-sanitized-write';
  defaultSession.setPermissionRequestHandler((_, nome, responder) => responder(permitida(nome)));
  defaultSession.setPermissionCheckHandler((_, nome) => permitida(nome));

  protocol.handle('causa', async ({ url }) => {
    if (new URL(url).pathname !== '/') return new Response(null, { status: 404 });
    const pagina = await readFile(join(app.getAppPath(), 'dist', 'causa-aberta.html'));
    return new Response(new Uint8Array(pagina), {
      headers: { 'content-type': 'text/html; charset=utf-8' },
    });
  });
}

function abrirJanela() {
  const nova = new BrowserWindow({
    width: 1320,
    height: 860,
    minWidth: 480,
    minHeight: 600,
    show: false,
    title: 'Causa Aberta',
    backgroundColor: '#18213f',
    webPreferences: {
      preload: join(import.meta.dirname, 'ponte.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      devTools: !app.isPackaged,
      spellcheck: false,
    },
  });
  janela = nova;
  nova.once('ready-to-show', () => nova.show());
  nova.webContents.setWindowOpenHandler(({ url }) => {
    if (ehLinkSeguro(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  nova.webContents.on('will-navigate', (evento) => {
    if (!evento.url.startsWith(ENDERECO)) evento.preventDefault();
  });
  nova.webContents.on('will-attach-webview', (evento) => evento.preventDefault());
  nova.webContents.on('render-process-gone', () => void bloquear());
  nova.on('close', (evento) => {
    if (encerrando) return;
    // Dá tempo de a tela salvar o que estiver pendente antes de fechar.
    evento.preventDefault();
    encerrando = true;
    pedirBloqueio();
  });
  nova.on('closed', () => {
    janela = null;
    encerrando = false;
  });
  void nova.loadURL(ENDERECO);
}

/* ---------- Bloqueio ---------- */

let prazo: NodeJS.Timeout | undefined;

/** Fecha o cofre e recarrega a tela, para os dados também saírem da memória dela. */
async function bloquear() {
  clearTimeout(prazo);
  await guarda.bloquear();
  if (!janela || janela.isDestroyed()) return;
  if (encerrando) janela.destroy();
  else await janela.loadURL(ENDERECO);
}

/** Pede para a tela salvar e bloquear; se ela não responder, bloqueia assim mesmo. */
function pedirBloqueio() {
  if (!guarda.aberta) {
    if (encerrando) janela?.destroy();
    return;
  }
  janela?.webContents.send('pedir-bloqueio');
  clearTimeout(prazo);
  prazo = setTimeout(() => void bloquear(), ESPERA_PARA_BLOQUEAR);
}

async function bloquearPeloSistema() {
  const { minutosParaBloquear } = await guarda.estado();
  if (guarda.aberta && minutosParaBloquear > 0) pedirBloqueio();
}

/* ---------- Pedidos da tela ---------- */

const texto = (valor: unknown, maximo = 1000): string => {
  if (typeof valor !== 'string' || valor.length > maximo)
    throw new PedidoInvalido('Pedido inválido.');
  return valor;
};
function segredo(valor: unknown): Segredo {
  const pedido = (valor ?? {}) as Record<string, unknown>;
  if ('senha' in pedido) return { senha: texto(pedido.senha) };
  return { chave: texto(pedido.chave), novaSenha: texto(pedido.novaSenha) };
}

/** Só a nossa página, na janela principal, pode pedir algo. */
function conferirOrigem({ senderFrame, sender }: IpcMainInvokeEvent) {
  const nossa = senderFrame?.url.startsWith(ENDERECO) && senderFrame === sender.mainFrame;
  if (!nossa) throw new Error('Origem não permitida');
}

function atender(nome: string, funcao: (...argumentos: unknown[]) => unknown) {
  ipcMain.handle(nome, (evento, ...argumentos) => {
    conferirOrigem(evento);
    return funcao(...argumentos);
  });
}

/** Como `atender`, mas transforma falhas em uma explicação que a tela pode mostrar. */
function atenderComResposta<T>(nome: string, funcao: (...argumentos: unknown[]) => Promise<T>) {
  atender(nome, async (...argumentos): Promise<Resposta<T>> => {
    try {
      return { ok: true, valor: await funcao(...argumentos) };
    } catch (erro) {
      const explicado = [PedidoInvalido, SegredoIncorreto, CofreDanificado].some(
        (tipo) => erro instanceof tipo,
      );
      return {
        ok: false,
        erro: explicado
          ? (erro as Error).message
          : 'Não foi possível acessar os arquivos do programa. Verifique o espaço em disco e as permissões.',
      };
    }
  });
}

function registrarPedidos() {
  atender('estado', () => guarda.estado());
  atenderComResposta('criar', (senha, dados) =>
    guarda.criar(texto(senha), texto(dados, TAMANHO_MAXIMO)),
  );
  atenderComResposta('abrir', (pedido) => guarda.abrir(segredo(pedido)));
  atenderComResposta('gravar', (dados) => guarda.gravar(texto(dados, TAMANHO_MAXIMO)));
  atender('bloquear', () => bloquear());

  atender('escolher-backup', async () => {
    const { filePaths } = await dialog.showOpenDialog(janela!, {
      title: 'Escolha o backup',
      defaultPath: guarda.pastaDeCopias,
      properties: ['openFile'],
      filters: [{ name: 'Backup do Causa Aberta', extensions: [EXTENSAO] }],
    });
    backupEscolhido = filePaths[0] ?? null;
    return backupEscolhido && basename(backupEscolhido);
  });
  atenderComResposta('restaurar', async (pedido) => {
    if (!backupEscolhido) throw new PedidoInvalido('Escolha o arquivo de backup.');
    const dados = await guarda.restaurar(backupEscolhido, segredo(pedido));
    backupEscolhido = null;
    return dados;
  });

  atenderComResposta('trocar-senha', (atual, nova) =>
    guarda.trocarSenha(texto(atual), texto(nova)),
  );
  atenderComResposta('nova-chave', (senha) => guarda.novaChave(texto(senha)));
  atenderComResposta('confirmar-chave', () => guarda.confirmarChaveGuardada());
  atenderComResposta('definir-minutos', (minutos) => guarda.definirMinutos(Number(minutos)));

  atender('backup', () => guarda.backup());
  atenderComResposta('escolher-pasta-de-backup', async () => {
    const { filePaths } = await dialog.showOpenDialog(janela!, {
      title: 'Onde guardar as cópias',
      properties: ['openDirectory', 'createDirectory'],
    });
    return filePaths[0] ? guarda.definirPastaDeBackup(filePaths[0]) : guarda.backup();
  });
  atenderComResposta('desligar-backup', () => guarda.definirPastaDeBackup(null));
  atenderComResposta('copiar-agora', () => guarda.copiarAgora());
}

/* ---------- Início ---------- */

/** Sem este menu, copiar e colar pelo teclado não funcionam no Mac. */
const menuDoMac = () =>
  Menu.buildFromTemplate([{ role: 'appMenu' }, { role: 'editMenu' }, { role: 'windowMenu' }]);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (janela?.isMinimized()) janela.restore();
    janela?.focus();
  });
  app.on('window-all-closed', () => app.quit());
  void app.whenReady().then(async () => {
    Menu.setApplicationMenu(process.platform === 'darwin' ? menuDoMac() : null);
    await guarda.iniciar();
    protegerSessao();
    registrarPedidos();
    abrirJanela();
    powerMonitor.on('suspend', () => void bloquearPeloSistema());
    powerMonitor.on('lock-screen', () => void bloquearPeloSistema());
    const atualizacoes = observarAtualizacoes({
      avisar: (atualizacao) => janela?.webContents.send('atualizacao', atualizacao),
      antesDeReiniciar: () => {
        encerrando = true;
        return guarda.bloquear();
      },
      temInternet: () => net.isOnline(),
    });
    atender('atualizacao', () => atualizacoes.atual());
    atender('atualizar', () => atualizacoes.aplicar());
  });
}
