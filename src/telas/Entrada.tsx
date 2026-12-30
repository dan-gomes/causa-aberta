import { useEffect, useState } from 'react';
import {
  ArquivoDanificado,
  abrirPasta,
  escolherPasta,
  navegadorCompativel,
  pastaLembrada,
  type Pasta,
} from '../armazenamento.ts';
import { criarBanco, type Banco } from '../banco.ts';
import { dadosDeDemonstracao } from '../demonstracao.ts';
import type { Origem } from '../estado/app.tsx';

const ESCRITA = { mode: 'readwrite' } as const;

/** Tela inicial: escolhe a pasta de dados, pede a permissão ou abre a demonstração. */
export function Entrada({ aoAbrir }: { aoAbrir(banco: Banco, origem: Origem): void }) {
  const [lembrada, setLembrada] = useState<Pasta | null>();
  const [erro, setErro] = useState('');

  const tentar = async (obterPasta: () => Promise<Pasta>) => {
    setErro('');
    try {
      const pasta = await obterPasta();
      aoAbrir(await abrirPasta(pasta), { tipo: 'pasta', nome: pasta.name });
    } catch (motivo) {
      if ((motivo as DOMException).name === 'AbortError') return; // a pessoa cancelou a escolha
      setErro(
        motivo instanceof ArquivoDanificado
          ? motivo.message
          : 'Não foi possível abrir a pasta. Autorize a leitura e a gravação quando o navegador perguntar.',
      );
    }
  };
  const escolher = () => tentar(escolherPasta);
  const reabrir = (pasta: Pasta) =>
    tentar(async () => {
      if ((await pasta.requestPermission(ESCRITA)) !== 'granted') throw new Error('Negada');
      return pasta;
    });

  useEffect(() => {
    if (!navegadorCompativel()) return;
    (async () => {
      const pasta = await pastaLembrada();
      const permissao = await pasta?.queryPermission(ESCRITA).catch(() => 'prompt');
      if (pasta && permissao === 'granted') await tentar(async () => pasta);
      setLembrada(pasta);
    })();
    // Só na abertura da página.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main id="porta" aria-labelledby="ph">
      <h1 id="ph">Causa Aberta</h1>
      {!navegadorCompativel() ? (
        <p>
          Este navegador não consegue gravar em uma pasta do computador. Abra o Causa Aberta no
          Microsoft Edge ou no Google Chrome, em um computador.
        </p>
      ) : lembrada === undefined ? (
        <p>Abrindo…</p>
      ) : lembrada ? (
        <p>
          Seus dados estão na pasta “{lembrada.name}”. O navegador pede sua autorização para abrir.
        </p>
      ) : (
        <p>
          Escolha a pasta deste computador onde os dados serão gravados. O navegador vai pedir
          autorização para salvar nela.
        </p>
      )}
      <div className="row">
        {lembrada && (
          <button className="principal" onClick={() => reabrir(lembrada)}>
            Abrir meus dados
          </button>
        )}
        {lembrada !== undefined && (
          <button className={lembrada ? '' : 'principal'} onClick={escolher}>
            {lembrada ? 'Escolher outra pasta' : 'Escolher pasta'}
          </button>
        )}
        <button
          onClick={() => aoAbrir(criarBanco(dadosDeDemonstracao()), { tipo: 'demonstracao' })}
        >
          Ver demonstração
        </button>
      </div>
      <p id="pe" role="alert">
        {erro}
      </p>
    </main>
  );
}
