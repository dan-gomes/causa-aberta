import { contextBridge, ipcRenderer } from 'electron';
import type { Programa } from './contrato.ts';

/** Única passagem entre a tela e o programa. A tela não recebe acesso ao ipcRenderer. */

const pedir =
  (nome: string) =>
  (...argumentos: unknown[]) =>
    ipcRenderer.invoke(nome, ...argumentos);

const ouvir =
  (nome: string) =>
  <T>(ouvinte: (valor: T) => void) => {
    const receber = (_: unknown, valor: T) => ouvinte(valor);
    ipcRenderer.on(nome, receber);
    return () => void ipcRenderer.off(nome, receber);
  };

const programa: Programa = {
  estado: pedir('estado'),
  criar: pedir('criar'),
  abrir: pedir('abrir'),
  gravar: pedir('gravar'),
  bloquear: pedir('bloquear'),
  escolherBackup: pedir('escolher-backup'),
  restaurar: pedir('restaurar'),
  trocarSenha: pedir('trocar-senha'),
  novaChave: pedir('nova-chave'),
  confirmarChaveGuardada: pedir('confirmar-chave'),
  definirMinutos: pedir('definir-minutos'),
  backup: pedir('backup'),
  escolherPastaDeBackup: pedir('escolher-pasta-de-backup'),
  desligarBackup: pedir('desligar-backup'),
  copiarAgora: pedir('copiar-agora'),
  atualizacao: pedir('atualizacao'),
  atualizar: pedir('atualizar'),
  aoAtualizar: ouvir('atualizacao'),
  aoPedirBloqueio: ouvir('pedir-bloqueio'),
};

contextBridge.exposeInMainWorld('programa', programa);
