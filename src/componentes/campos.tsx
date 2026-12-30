import type { InputHTMLAttributes, TextareaHTMLAttributes } from 'react';

/** Campos de formulário com rótulo. O id recebe o prefixo "i-". */

interface Basico {
  id: string;
  rotulo: string;
  valor: string;
  aoMudar(valor: string): void;
}

type DoInput = Omit<InputHTMLAttributes<HTMLInputElement>, 'id' | 'value' | 'onChange'>;
export function Campo({ id, rotulo, valor, aoMudar, ...resto }: Basico & DoInput) {
  return (
    <label className="f">
      {rotulo}
      <input id={`i-${id}`} value={valor} onChange={(e) => aoMudar(e.target.value)} {...resto} />
    </label>
  );
}

type DaArea = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'id' | 'value' | 'onChange'>;
export function Area({ id, rotulo, valor, aoMudar, ...resto }: Basico & DaArea) {
  return (
    <label className="f">
      {rotulo}
      <textarea id={`i-${id}`} value={valor} onChange={(e) => aoMudar(e.target.value)} {...resto} />
    </label>
  );
}

export type Opcao = readonly [valor: string, texto: string];
export function Selecao({ id, rotulo, valor, aoMudar, opcoes }: Basico & { opcoes: Opcao[] }) {
  return (
    <label className="f">
      {rotulo}
      <select id={`i-${id}`} value={valor} onChange={(e) => aoMudar(e.target.value)}>
        {opcoes.map(([v, texto]) => (
          <option key={v} value={v}>
            {texto}
          </option>
        ))}
      </select>
    </label>
  );
}

export function Marcacao({
  id,
  rotulo,
  marcado,
  aoMudar,
}: {
  id: string;
  rotulo: string;
  marcado: boolean;
  aoMudar(marcado: boolean): void;
}) {
  return (
    <label className="chk">
      <input
        type="checkbox"
        id={`i-${id}`}
        checked={marcado}
        onChange={(e) => aoMudar(e.target.checked)}
      />
      {rotulo}
    </label>
  );
}
