import { useEffect, useRef } from 'react';
import { useApp } from '../estado/app.tsx';
import { FormAndamento } from './FormAndamento.tsx';
import { FormColarAndamentos } from './FormColarAndamentos.tsx';
import { FormCompromisso } from './FormCompromisso.tsx';
import { FormNumeros } from './FormNumeros.tsx';
import { FormColarParcelas, FormGerarParcelas } from './FormParcelas.tsx';
import { FormProcesso } from './FormProcesso.tsx';
import type { Formulario } from './tipos.ts';

function Conteudo({ formulario }: { formulario: Formulario }) {
  switch (formulario.nome) {
    case 'processo':
      return <FormProcesso {...formulario} />;
    case 'numeros':
      return <FormNumeros />;
    case 'andamento':
      return <FormAndamento {...formulario} />;
    case 'colarAndamentos':
      return <FormColarAndamentos {...formulario} />;
    case 'compromisso':
      return <FormCompromisso {...formulario} />;
    case 'colarParcelas':
      return <FormColarParcelas {...formulario} />;
    case 'gerarParcelas':
      return <FormGerarParcelas {...formulario} />;
  }
}

/** Janela modal com o formulário aberto, se houver. */
export function Janela() {
  const { formulario, fechar } = useApp();
  const janela = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (formulario) janela.current?.showModal();
  }, [formulario]);
  if (!formulario) return null;
  return (
    <dialog id="dlg" aria-labelledby="dt" ref={janela} onClose={fechar}>
      <Conteudo formulario={formulario} />
    </dialog>
  );
}
