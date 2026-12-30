import { useState, type ReactNode } from 'react';

/** Mostra uma lista longa aos poucos, para a página não ficar lenta. */
export function ListaGradual<T>({
  itens,
  passo = 100,
  children,
}: {
  itens: T[];
  passo?: number;
  children: (item: T) => ReactNode;
}) {
  const [limite, setLimite] = useState(passo);
  return (
    <>
      {itens.slice(0, limite).map(children)}
      {itens.length > limite && (
        <button className="txt" onClick={() => setLimite(limite + passo)}>
          Mostrar mais
        </button>
      )}
    </>
  );
}
