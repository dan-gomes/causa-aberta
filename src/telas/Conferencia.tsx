import { BotoesDeConferencia } from '../componentes/BotoesDeConferencia.tsx';
import { ListaGradual } from '../componentes/ListaGradual.tsx';
import { comIds, estaAtivo, nomeDoProcesso } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { useHoje } from '../estado/rota.ts';
import { diferencaEmDias } from '../nucleo/datas.ts';
import { plural } from '../texto.ts';

const DIAS_DE_ALERTA = 7;

export function Conferencia() {
  const { dados, abrir } = useApp();
  const hoje = useHoje();
  const processos = comIds(dados.processos)
    .filter(estaAtivo)
    .sort((a, b) => (a.conferido ?? '').localeCompare(b.conferido ?? ''));

  const situacao = (conferido?: string) => {
    if (!conferido) return 'Nunca conferido';
    const dias = diferencaEmDias(hoje, conferido);
    return dias ? `Conferido há ${plural(dias, 'dia', 'dias')}` : 'Conferido hoje';
  };
  const atrasado = (conferido?: string) =>
    !conferido || diferencaEmDias(hoje, conferido) > DIAS_DE_ALERTA;

  return (
    <section id="v-conferencia">
      <p className="intro">
        Os processos há mais tempo sem consulta aparecem primeiro. Copie o número, abra o site do
        tribunal e cole aqui os andamentos novos, ou marque que não houve novidade.
      </p>
      <p className="m intro">
        Publicações por OAB ou por número:{' '}
        <a href="https://comunica.pje.jus.br/" target="_blank" rel="noopener">
          Diário de Justiça Eletrônico Nacional
        </a>
      </p>
      <div id="clista" className="tb">
        <ListaGradual itens={processos}>
          {(processo) => (
            <div className="cf" key={processo.id}>
              <div>
                <a href={`#proc-${processo.id}`}>
                  <b>{nomeDoProcesso(processo)}</b>
                </a>
                <div className="m num">
                  {processo.num} · {processo.tribunal}
                </div>
                <div className={atrasado(processo.conferido) ? 'm bad' : 'm'}>
                  {situacao(processo.conferido)}
                </div>
              </div>
              <BotoesDeConferencia processo={processo} />
            </div>
          )}
        </ListaGradual>
        {!processos.length && (
          <div className="vazio">
            <h3>Nenhum processo em andamento</h3>
            <button className="pri" onClick={() => abrir({ nome: 'numeros' })}>
              Cadastrar processos
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
