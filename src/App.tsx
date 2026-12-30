import { useState } from 'react';
import type { Banco } from './banco.ts';
import { Icone, type NomeDoIcone } from './componentes/Icone.tsx';
import { ProvedorDoApp, useApp } from './estado/app.tsx';
import { lerRota, useHash, useHoje, type Rota } from './estado/rota.ts';
import { Janela } from './formularios/Janela.tsx';
import { porData } from './consultas.ts';
import { formatarDataComDia } from './nucleo/datas.ts';
import { Agenda } from './telas/Agenda.tsx';
import { EditorDeCalculo } from './telas/calculo/EditorDeCalculo.tsx';
import { Calculos } from './telas/Calculos.tsx';
import { Conferencia } from './telas/Conferencia.tsx';
import { Configuracoes } from './telas/Configuracoes.tsx';
import { Entrada } from './telas/Entrada.tsx';
import { Processo } from './telas/Processo.tsx';
import { Processos } from './telas/Processos.tsx';
import { plural, quando } from './texto.ts';

const SECOES: [NomeDoIcone, string][] = [
  ['agenda', 'Agenda'],
  ['processos', 'Processos'],
  ['conferencia', 'Conferência'],
  ['calculos', 'Cálculos'],
  ['ajustes', 'Configurações'],
];

const secaoDa = ({ tela }: Rota): NomeDoIcone =>
  tela === 'processo' ? 'processos' : tela === 'calculo' ? 'calculos' : tela;

function Menu({ secao }: { secao: NomeDoIcone }) {
  return (
    <aside>
      <b>Causa Aberta</b>
      <nav aria-label="Seções">
        {SECOES.map(([nome, texto]) => (
          <a key={nome} href={`#${nome}`} aria-current={nome === secao ? 'page' : undefined}>
            <Icone nome={nome} />
            {texto}
          </a>
        ))}
      </nav>
      <p className="versao">
        <a href={__REPOSITORIO__} target="_blank" rel="noopener">
          Código aberto
        </a>{' '}
        · versão {__VERSAO__}
      </p>
    </aside>
  );
}

function resumir(compromissos: ReturnType<typeof useApp>['dados']['agenda'], hoje: string) {
  const abertos = Object.values(compromissos)
    .filter((c) => !c.feito && c.data)
    .sort(porData);
  const atrasados = abertos.filter((c) => c.data! < hoje).length;
  const proximo = abertos.find((c) => c.data! >= hoje);
  return [
    atrasados && `${plural(atrasados, 'compromisso atrasado', 'compromissos atrasados')}.`,
    proximo
      ? `A seguir: ${proximo.titulo}, ${formatarDataComDia(proximo.data)} (${quando(proximo.data!)}).`
      : 'Nenhum compromisso futuro lançado.',
  ]
    .filter(Boolean)
    .join(' ');
}

function Cabecalho({ rota }: { rota: Rota }) {
  const { dados, abrir } = useApp();
  const hoje = useHoje();
  const pid = rota.tela === 'processo' ? rota.id : undefined;
  const titulo = SECOES.find(([nome]) => nome === secaoDa(rota))![1];
  return (
    <header>
      <div>
        <h1>{titulo}</h1>
        <p id="resumo">{resumir(dados.agenda, hoje)}</p>
      </div>
      <div className="row">
        <button className="pri" onClick={() => abrir({ nome: 'compromisso', tipo: 'prazo', pid })}>
          Novo prazo
        </button>
        <button onClick={() => abrir({ nome: 'compromisso', tipo: 'audiencia', pid })}>
          Nova audiência
        </button>
        <button onClick={() => abrir({ nome: 'compromisso', tipo: 'tarefa', pid })}>
          Nova tarefa
        </button>
      </div>
    </header>
  );
}

function Tela({ rota, hash }: { rota: Rota; hash: string }) {
  const { dados } = useApp();
  switch (rota.tela) {
    case 'agenda':
      return <Agenda />;
    case 'processos':
      return <Processos />;
    case 'processo':
      return <Processo key={rota.id} id={rota.id} />;
    case 'conferencia':
      return <Conferencia />;
    case 'calculos':
      return <Calculos />;
    case 'ajustes':
      return <Configuracoes />;
    case 'calculo':
      if (rota.id !== null && !dados.calculos[rota.id]) {
        return (
          <section id="v-calc" className="vazio">
            <h3>Cálculo não encontrado</h3>
            <a href="#calculos">Ver todos os cálculos</a>
          </section>
        );
      }
      return <EditorDeCalculo key={hash} id={rota.id} pid={rota.id === null ? rota.pid : ''} />;
  }
}

function Sistema() {
  const { pasta } = useApp();
  const hash = useHash();
  const rota = lerRota(hash);
  return (
    <>
      <div id="app">
        <Menu secao={secaoDa(rota)} />
        <div>
          <Cabecalho rota={rota} />
          {!pasta && (
            <div id="demo">
              Demonstração com dados fictícios. Nada é gravado; ao recarregar a página, tudo volta
              ao início.
            </div>
          )}
          <main>
            <Tela rota={rota} hash={hash} />
          </main>
        </div>
      </div>
      <Janela />
    </>
  );
}

export function App() {
  const [aberto, setAberto] = useState<{ banco: Banco; pasta: string | null } | null>(null);
  if (!aberto) return <Entrada aoAbrir={(banco, pasta) => setAberto({ banco, pasta })} />;
  return (
    <ProvedorDoApp {...aberto}>
      <Sistema />
    </ProvedorDoApp>
  );
}
