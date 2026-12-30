import { useState } from 'react';
import { ItemDaAgenda } from '../componentes/ItemDaAgenda.tsx';
import { ListaGradual } from '../componentes/ListaGradual.tsx';
import { comIds, estaAtivo, porData } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { useHoje } from '../estado/rota.ts';
import { formatarDataComDia, somarDias } from '../nucleo/datas.ts';
import type { ComId, Compromisso, TipoDeCompromisso } from '../tipos.ts';
import { Calendario } from './Calendario.tsx';

type Filtro = 'todos' | TipoDeCompromisso | 'feitos';
const FILTROS: [Filtro, string][] = [
  ['todos', 'Tudo'],
  ['prazo', 'Prazos'],
  ['audiencia', 'Audiências'],
  ['tarefa', 'Tarefas'],
  ['feitos', 'Concluídos'],
];

type Grupo = [titulo: string, itens: ComId<Compromisso>[]];

function agrupar(
  itens: ComId<Compromisso>[],
  filtro: Filtro,
  dia: string | null,
  hoje: string,
): Grupo[] {
  const visiveis = itens
    .filter((c) => (filtro === 'feitos' ? c.feito : !c.feito))
    .filter((c) => filtro === 'todos' || filtro === 'feitos' || c.tipo === filtro)
    .sort(porData);
  if (filtro === 'feitos') visiveis.reverse();
  if (dia) return [[formatarDataComDia(dia), visiveis.filter((c) => c.data === dia)]];
  if (filtro === 'feitos') return [['Concluídos', visiveis]];

  const limite = somarDias(hoje, 7);
  const grupos: Grupo[] = [
    ['Atrasados', visiveis.filter((c) => c.data && c.data < hoje)],
    ['Hoje', visiveis.filter((c) => c.data === hoje)],
    ['Próximos 7 dias', visiveis.filter((c) => c.data && c.data > hoje && c.data <= limite)],
    ['Depois', visiveis.filter((c) => c.data && c.data > limite)],
    ['Sem data', visiveis.filter((c) => !c.data)],
  ];
  return grupos.filter(([, daVez]) => daVez.length);
}

function Resumo({ hoje }: { hoje: string }) {
  const { dados } = useApp();
  const datas = Object.values(dados.agenda).flatMap((c) => (!c.feito && c.data ? [c.data] : []));
  const atrasados = datas.filter((d) => d < hoje).length;
  const indicadores: [string, number, boolean?][] = [
    ['Atrasados', atrasados, atrasados > 0],
    ['Para hoje', datas.filter((d) => d === hoje).length],
    ['Próximos 7 dias', datas.filter((d) => d > hoje && d <= somarDias(hoje, 7)).length],
    ['Processos ativos', Object.values(dados.processos).filter(estaAtivo).length],
  ];
  return (
    <div id="kpis">
      {indicadores.map(([texto, valor, alerta]) => (
        <div key={texto} className={`kpi ${alerta ? 'al' : ''}`}>
          <b className="num">{valor}</b>
          <span>{texto}</span>
        </div>
      ))}
    </div>
  );
}

function PrimeiroUso() {
  const { abrir } = useApp();
  return (
    <div id="inicio" className="vazio">
      <h2>Comece colando os números dos seus processos</h2>
      <p>
        Pode colar vários de uma vez, um por linha. O tribunal e o ano saem do próprio número CNJ; o
        cliente e os demais dados você completa depois.
      </p>
      <button className="pri" onClick={() => abrir({ nome: 'numeros' })}>
        Cadastrar processos
      </button>
    </div>
  );
}

export function Agenda() {
  const { dados } = useApp();
  const hoje = useHoje();
  const [filtro, setFiltro] = useState<Filtro>('todos');
  const [dia, setDia] = useState<string | null>(null);

  const vazio = !Object.keys(dados.processos).length && !Object.keys(dados.agenda).length;
  if (vazio) {
    return (
      <section id="v-agenda">
        <PrimeiroUso />
      </section>
    );
  }
  const itens = comIds(dados.agenda);
  const grupos = agrupar(itens, filtro, dia, hoje);
  return (
    <section id="v-agenda">
      <Resumo hoje={hoje} />
      <div className="ag">
        <Calendario itens={itens} hoje={hoje} dia={dia} aoEscolher={setDia} />
        <div className="pn">
          <div className="row chips">
            {FILTROS.map(([valor, texto]) => (
              <button key={valor} aria-pressed={filtro === valor} onClick={() => setFiltro(valor)}>
                {texto}
              </button>
            ))}
          </div>
          {dia && (
            <button className="txt" onClick={() => setDia(null)}>
              Ver todos os dias
            </button>
          )}
          {grupos.some(([, daVez]) => daVez.length) ? (
            grupos.map(([titulo, daVez]) => (
              <div key={titulo} className="grp">
                <h3 className={titulo === 'Atrasados' ? 'bad' : ''}>
                  {titulo} <span className="m">{daVez.length}</span>
                </h3>
                <ListaGradual itens={daVez}>
                  {(item) => <ItemDaAgenda key={item.id} item={item} />}
                </ListaGradual>
              </div>
            ))
          ) : (
            <p className="grp m">
              Nada por aqui. Use os botões do topo para lançar um prazo, uma audiência ou uma
              tarefa.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
