import { useState, type FormEvent, type ReactNode } from 'react';
import { useApp } from '../estado/app.tsx';

/** Campos de um formulário em um só estado, com uma função para alterar cada um. */
export function useCampos<T extends object>(iniciais: T | (() => T)) {
  const [campos, setCampos] = useState(iniciais);
  const mudar =
    <C extends keyof T>(campo: C) =>
    (valor: T[C]) =>
      setCampos((atuais) => ({ ...atuais, [campo]: valor }));
  return [campos, mudar, setCampos] as const;
}

/** Avisa o que falta e leva o cursor ao campo. */
export function useFalta() {
  const { avisar } = useApp();
  return (campo: string, texto: string) => {
    avisar(texto);
    document.getElementById(`i-${campo}`)?.focus();
  };
}

/** Título, campos e botões comuns a todos os formulários. */
export function Moldura({
  titulo,
  botao,
  aoEnviar,
  aoExcluir,
  textoExcluir = 'Excluir',
  children,
}: {
  titulo: string;
  botao: string;
  aoEnviar: () => unknown;
  aoExcluir?: () => unknown;
  textoExcluir?: string;
  children: ReactNode;
}) {
  const { fechar } = useApp();
  const [ocupado, setOcupado] = useState(false);
  const enviar = async (evento: FormEvent) => {
    evento.preventDefault();
    if (ocupado) return;
    setOcupado(true);
    try {
      await aoEnviar();
    } finally {
      setOcupado(false);
    }
  };
  return (
    <form id="form" noValidate onSubmit={enviar}>
      <h2 id="dt">{titulo}</h2>
      {children}
      <div className="acts">
        <button className="pri" type="submit" disabled={ocupado}>
          {botao}
        </button>
        <button type="button" onClick={fechar}>
          Cancelar
        </button>
        {aoExcluir && (
          <button type="button" className="txt bad" onClick={aoExcluir}>
            {textoExcluir}
          </button>
        )}
      </div>
    </form>
  );
}
