import { BotoesDeConferencia } from '../componentes/BotoesDeConferencia.tsx';
import { ItemDaAgenda } from '../componentes/ItemDaAgenda.tsx';
import { LinhaDoCalculo } from '../componentes/LinhaDoCalculo.tsx';
import { ListaGradual } from '../componentes/ListaGradual.tsx';
import { andamentosDo, comIds, compromissosDo, porData } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { ir } from '../estado/rota.ts';
import { chaveDoAndamento } from '../nucleo/andamentos.ts';
import { formatarData } from '../nucleo/datas.ts';
import { TIPOS, type Processo as TipoProcesso, type TipoDeCompromisso } from '../tipos.ts';

function Fatos({ processo }: { processo: TipoProcesso }) {
  const fatos: [string, string | undefined][] = [
    ['Número', processo.num],
    ['Tribunal', processo.tribunal],
    ['Vara ou órgão', processo.vara],
    ['Ação', processo.acao],
    ['Cliente é', processo.papel],
    ['Fase', processo.fase],
    ['Valor da causa', processo.valor],
    ['Última conferência', formatarData(processo.conferido) || 'Nunca'],
  ];
  return (
    <dl className="fatos">
      {fatos.map(
        ([nome, valor]) =>
          valor && (
            <div key={nome}>
              <dt>{nome}</dt>
              <dd className="num">{valor}</dd>
            </div>
          ),
      )}
    </dl>
  );
}

function Andamentos({ pid }: { pid: string }) {
  const { dados, abrir } = useApp();
  const itens = andamentosDo(dados, pid).toSorted((a, b) =>
    (b.data + (b.hora || '')).localeCompare(a.data + (a.hora || '')),
  );
  return (
    <div className="pn">
      <div className="row entre">
        <h3>
          Andamentos <span className="m">{itens.length}</span>
        </h3>
        <button onClick={() => abrir({ nome: 'andamento', pid })}>Lançar andamento</button>
      </div>
      {!itens.length && (
        <p className="m dica">
          Copie a lista de andamentos no site do tribunal e use “Colar andamentos”. As datas são
          separadas e os repetidos ficam de fora.
        </p>
      )}
      <ListaGradual itens={itens} passo={80}>
        {(andamento) => (
          <div className="an" key={chaveDoAndamento(andamento)}>
            <div className="num">
              <b>{formatarData(andamento.data)}</b>
              <div className="m">{andamento.hora}</div>
            </div>
            <div>
              <p>{andamento.texto}</p>
              <button
                className="txt"
                onClick={() =>
                  abrir({ nome: 'compromisso', tipo: 'prazo', pid, base: andamento.data })
                }
              >
                Criar prazo
              </button>
              <button
                className="txt"
                onClick={() => abrir({ nome: 'andamento', pid, original: andamento })}
              >
                Editar
              </button>
            </div>
          </div>
        )}
      </ListaGradual>
    </div>
  );
}

function Vinculados({ pid }: { pid: string }) {
  const { dados, abrir } = useApp();
  const compromissos = compromissosDo(dados, pid).sort(
    (a, b) => Number(a.feito) - Number(b.feito) || porData(a, b),
  );
  const calculos = comIds(dados.calculos).filter((c) => c.pid === pid);
  return (
    <div className="pn">
      <h3>Prazos, audiências e tarefas</h3>
      <div className="row dica">
        {(Object.keys(TIPOS) as TipoDeCompromisso[]).map((tipo) => (
          <button key={tipo} onClick={() => abrir({ nome: 'compromisso', tipo, pid })}>
            {TIPOS[tipo]}
          </button>
        ))}
      </div>
      {compromissos.map((item) => (
        <ItemDaAgenda key={item.id} item={item} semProcesso />
      ))}
      {!compromissos.length && <p className="m">Nenhum lançamento para este processo.</p>}
      <div className="row entre calculos">
        <h3>Cálculos</h3>
        <button onClick={() => ir(`calc-novo-${pid}`)}>Novo cálculo</button>
      </div>
      {calculos.map((calculo) => (
        <LinhaDoCalculo key={calculo.id} calculo={calculo} />
      ))}
      {!calculos.length && <p className="m">Nenhum cálculo para este processo.</p>}
    </div>
  );
}

export function Processo({ id }: { id: string }) {
  const { dados, abrir } = useApp();
  const processo = dados.processos[id];
  if (!processo) {
    return (
      <section id="v-proc" className="vazio">
        <h2>Processo não encontrado</h2>
        <a href="#processos">Ver todos os processos</a>
      </section>
    );
  }
  return (
    <section id="v-proc">
      <a href="#processos">Todos os processos</a>
      <div className="row entre dica">
        <h2>
          {processo.cliente || 'Cliente não informado'}
          {processo.contraria && ` x ${processo.contraria}`}
        </h2>
        <button onClick={() => abrir({ nome: 'processo', id })}>Editar dados</button>
      </div>
      <BotoesDeConferencia processo={{ ...processo, id }} />
      <Fatos processo={processo} />
      {processo.obs && <p className="obs">{processo.obs}</p>}
      <div className="dt">
        <Andamentos pid={id} />
        <Vinculados pid={id} />
      </div>
    </section>
  );
}
