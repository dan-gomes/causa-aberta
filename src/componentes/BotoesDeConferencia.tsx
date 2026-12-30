import { siteDoProcesso } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { hoje } from '../nucleo/datas.ts';
import { enderecoSeguro } from '../texto.ts';
import type { ComId, Processo } from '../tipos.ts';

/** Copiar o número, abrir o tribunal e registrar o que foi encontrado. */
export function BotoesDeConferencia({ processo }: { processo: ComId<Processo> }) {
  const { abrir, avisar, salvar } = useApp();
  const site = siteDoProcesso(processo);

  const copiar = () =>
    navigator.clipboard.writeText(processo.num).then(
      () => avisar('Número copiado.'),
      () => avisar(`Copie manualmente: ${processo.num}`),
    );
  const conferir = (data?: string) =>
    salvar((dados) => {
      dados.processos[processo.id].conferido = data;
    });
  const semNovidade = async () => {
    if (await conferir(hoje())) {
      avisar('Conferência registrada.', () => conferir(processo.conferido));
    }
  };

  return (
    <div className="row">
      <button onClick={copiar}>Copiar número</button>
      {site && (
        <a className="btn" href={site} target="_blank" rel="noopener">
          Abrir {enderecoSeguro(processo.link) ? 'autos' : processo.tribunal || 'tribunal'}
        </a>
      )}
      <button onClick={() => abrir({ nome: 'colarAndamentos', pid: processo.id })}>
        Colar andamentos
      </button>
      <button onClick={semNovidade}>Sem novidade</button>
    </div>
  );
}
