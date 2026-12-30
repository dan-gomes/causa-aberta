import { app, shell } from 'electron';
import { autoUpdater } from 'electron-updater';
import type { Atualizacao } from './contrato.ts';

/** Procura versões novas nos lançamentos do GitHub. */

const PAGINA = 'https://github.com/dan-gomes/causa-aberta/releases/latest';
const INTERVALO = 6 * 60 * 60 * 1000;

/**
 * O Mac só aceita atualização automática de programas com certificado da Apple, e o pacote .deb
 * é gerenciado pelo sistema. Nesses casos, o programa avisa e abre a página de download.
 */
const instalaSozinho = () =>
  process.platform === 'win32' || (process.platform === 'linux' && !!process.env.APPIMAGE);

export function observarAtualizacoes({
  avisar,
  antesDeReiniciar,
  temInternet,
}: {
  avisar(atualizacao: Atualizacao): void;
  antesDeReiniciar(): Promise<void>;
  temInternet(): boolean;
}) {
  let atual: Atualizacao = { situacao: 'nenhuma' };
  const anunciar = (nova: Atualizacao) => {
    atual = nova;
    avisar(nova);
  };

  if (app.isPackaged && !process.env.CAUSA_ABERTA_PASTA) {
    autoUpdater.autoDownload = instalaSozinho();
    autoUpdater.logger = null;
    autoUpdater.on('update-available', ({ version }) => {
      if (!instalaSozinho()) anunciar({ situacao: 'manual', versao: version });
    });
    // O electron-updater confere o SHA-512 do arquivo antes deste aviso.
    autoUpdater.on('update-downloaded', ({ version }) =>
      anunciar({ situacao: 'pronta', versao: version }),
    );
    // Falhas de rede são comuns e não interessam a quem está trabalhando.
    autoUpdater.on('error', () => {});
    const procurar = () => {
      if (temInternet()) void autoUpdater.checkForUpdates().catch(() => {});
    };
    procurar();
    setInterval(procurar, INTERVALO);
  }

  return {
    atual: () => atual,
    async aplicar() {
      if (atual.situacao === 'manual') await shell.openExternal(PAGINA);
      if (atual.situacao !== 'pronta') return;
      await antesDeReiniciar();
      autoUpdater.quitAndInstall(true, true);
    },
  };
}
