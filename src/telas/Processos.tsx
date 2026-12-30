import { useState } from 'react';
import { ListaGradual } from '../componentes/ListaGradual.tsx';
import {
  andamentosDo,
  comIds,
  estaAtivo,
  porNome,
  proximoCompromisso,
  ultimoAndamento,
} from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { formatarData, formatarDataComDia, hoje } from '../nucleo/datas.ts';
import { plural } from '../texto.ts';
import type { ComId, Dados, Processo } from '../tipos.ts';

type Situacao = 'ativos' | 'arquivados' | 'todos';

function corresponde(dados: Dados, processo: ComId<Processo>, busca: string) {
  if (!busca) return true;
  const { num, cliente, contraria, acao, vara, tribunal, obs } = processo;
  const texto = [num, cliente, contraria, acao, vara, tribunal, obs].join(' ').toLowerCase();
  if (texto.includes(busca)) return true;
  // Número digitado sem pontuação, ou com pontuação diferente.
  const digitos = busca.replace(/\D/g, '');
  const soNumero = digitos.length > 3 && /^[\d.\-\s]+$/.test(busca);
  if (soNumero && num.replace(/\D/g, '').includes(digitos)) return true;
  return andamentosDo(dados, processo.id).some((a) => a.texto.toLowerCase().includes(busca));
}

function Linha({ processo }: { processo: ComId<Processo> }) {
  const { dados } = useApp();
  const ultimo = ultimoAndamento(dados, processo.id);
  const proximo = proximoCompromisso(dados, processo.id);
  return (
    <a className="pr" href={`#proc-${processo.id}`}>
      <div>
        <strong>{processo.cliente || 'Cliente não informado'}</strong>
        {processo.contraria && <span className="m"> x {processo.contraria}</span>}
        <div className="m num">{processo.num}</div>
        <div className="m">{[processo.tribunal, processo.vara].filter(Boolean).join(' · ')}</div>
      </div>
      <div>
        {ultimo ? (
          <>
            <div className="m num">{formatarData(ultimo.data)}</div>
            {ultimo.texto.split('\n')[0].slice(0, 110)}
          </>
        ) : (
          <span className="m">Sem andamentos lançados</span>
        )}
      </div>
      <div className="num">
        {proximo ? (
          <div className={proximo.data! <= hoje() ? 'bad' : ''}>
            {proximo.titulo}
            <div className="m">{formatarDataComDia(proximo.data)}</div>
          </div>
        ) : (
          <span className="tag">{processo.fase}</span>
        )}
      </div>
    </a>
  );
}

export function Processos() {
  const { dados, abrir } = useApp();
  const [busca, setBusca] = useState('');
  const [situacao, setSituacao] = useState<Situacao>('ativos');
  const todos = comIds(dados.processos);
  const visiveis = todos
    .filter((p) => situacao === 'todos' || (situacao === 'ativos') === estaAtivo(p))
    .filter((p) => corresponde(dados, p, busca.trim().toLowerCase()))
    .sort(porNome);

  return (
    <section id="v-processos">
      <div className="busca">
        <input
          id="q"
          type="search"
          placeholder="Buscar por número, cliente, parte ou andamento"
          aria-label="Buscar processos"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        <select
          id="fs"
          aria-label="Situação"
          value={situacao}
          onChange={(e) => setSituacao(e.target.value as Situacao)}
        >
          <option value="ativos">Em andamento</option>
          <option value="arquivados">Arquivados</option>
          <option value="todos">Todos</option>
        </select>
        <button onClick={() => abrir({ nome: 'numeros' })}>Cadastrar vários</button>
        <button className="pri" onClick={() => abrir({ nome: 'processo' })}>
          Novo processo
        </button>
      </div>
      <div id="plista" className="tb">
        {visiveis.length ? (
          <>
            <div className="pr cab">
              <span>Processo</span>
              <span>Último andamento</span>
              <span>Próximo compromisso</span>
            </div>
            <ListaGradual itens={visiveis}>
              {(processo) => <Linha key={processo.id} processo={processo} />}
            </ListaGradual>
            <p className="m rod">{plural(visiveis.length, 'processo', 'processos')}</p>
          </>
        ) : (
          <div className="vazio">
            <h3>{todos.length ? 'Nenhum processo encontrado' : 'Nenhum processo cadastrado'}</h3>
            <p>
              {todos.length
                ? 'Mude a busca ou a situação escolhida.'
                : 'Cadastre um processo ou cole vários números de uma vez.'}
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
