import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { Banco } from '../banco.ts';
import type { Formulario } from '../formularios/tipos.ts';
import type { Dados } from '../tipos.ts';

type Mudanca = (dados: Dados) => void;

/** De onde vêm os dados: pasta escolhida, programa instalado ou exemplo que não é gravado. */
export type Origem =
  { tipo: 'pasta'; nome: string } | { tipo: 'programa' } | { tipo: 'demonstracao' };

interface App {
  dados: Dados;
  origem: Origem;
  /** Grava uma mudança. Se falhar, avisa a pessoa e devolve false. */
  salvar(mudanca: Mudanca): Promise<boolean>;
  /** Mostra um aviso curto, com "Desfazer" quando há como voltar atrás. */
  avisar(texto: string, desfazer?: () => unknown): void;
  formulario: Formulario | null;
  abrir(formulario: Formulario): void;
  fechar(): void;
}

const Contexto = createContext<App | null>(null);

export function useApp(): App {
  const app = useContext(Contexto);
  if (!app) throw new Error('useApp fora de ProvedorDoApp');
  return app;
}

interface Aviso {
  texto: string;
  desfazer?: () => unknown;
}

export function ProvedorDoApp({
  banco,
  origem,
  children,
}: {
  banco: Banco;
  origem: Origem;
  children: ReactNode;
}) {
  const dados = useSyncExternalStore(banco.assinar, banco.obter);
  const [formulario, setFormulario] = useState<Formulario | null>(null);
  const [aviso, setAviso] = useState<Aviso | null>(null);

  const avisar = useCallback(
    (texto: string, desfazer?: () => unknown) => setAviso({ texto, desfazer }),
    [],
  );
  const salvar = useCallback(
    async (mudanca: Mudanca) => {
      try {
        await banco.alterar(mudanca);
        return true;
      } catch {
        avisar(
          'Não foi possível gravar os dados. Verifique se a pasta ainda existe e se há espaço em disco.',
        );
        return false;
      }
    },
    [banco, avisar],
  );

  const app = useMemo<App>(
    () => ({
      dados,
      origem,
      salvar,
      avisar,
      formulario,
      abrir: setFormulario,
      fechar: () => setFormulario(null),
    }),
    [dados, origem, salvar, avisar, formulario],
  );
  return (
    <Contexto value={app}>
      {children}
      {aviso && <AvisoCurto aviso={aviso} aoFechar={() => setAviso(null)} />}
    </Contexto>
  );
}

function AvisoCurto({ aviso, aoFechar }: { aviso: Aviso; aoFechar: () => void }) {
  const elemento = useRef<HTMLDivElement>(null);
  const fechar = useRef(aoFechar);
  useEffect(() => {
    fechar.current = aoFechar;
  });
  useEffect(() => {
    // Popover reaberto a cada aviso: fica acima inclusive de um formulário aberto.
    const caixa = elemento.current!;
    caixa.showPopover();
    const tempo = setTimeout(() => fechar.current(), aviso.desfazer ? 9000 : 4500);
    return () => {
      clearTimeout(tempo);
      caixa.hidePopover();
    };
  }, [aviso]);

  return (
    <div id="toast" role="status" popover="manual" ref={elemento}>
      <span>{aviso.texto}</span>
      {aviso.desfazer && (
        <button
          onClick={() => {
            aoFechar();
            aviso.desfazer!();
          }}
        >
          Desfazer
        </button>
      )}
    </div>
  );
}
