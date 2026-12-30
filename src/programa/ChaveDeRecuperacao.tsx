import { useState, type FormEvent } from 'react';
import { createPortal } from 'react-dom';
import { Campo } from '../componentes/campos.tsx';
import { formatarData, hoje } from '../nucleo/datas.ts';

const normalizar = (texto: string) => texto.toUpperCase().replace(/[^0-9A-Z]/g, '');

/** Mostra a chave uma única vez e só segue depois que a pessoa provar que a anotou. */
export function ChaveDeRecuperacao({ chave, aoGuardar }: { chave: string; aoGuardar(): void }) {
  const [conferida, setConferida] = useState('');
  const [situacao, setSituacao] = useState('');
  const ultimoGrupo = chave.split('-').at(-1)!;

  const conferir = (evento: FormEvent) => {
    evento.preventDefault();
    if (normalizar(conferida) === ultimoGrupo) aoGuardar();
    else setSituacao('Não confere. Digite as 4 últimas letras ou números da chave.');
  };
  const copiar = () =>
    navigator.clipboard.writeText(chave).then(
      () => setSituacao('Copiada. Guarde fora deste computador e apague de onde colou.'),
      () => setSituacao('Não foi possível copiar. Anote ou imprima a chave.'),
    );

  return (
    <form className="chave" onSubmit={conferir}>
      <h2>Guarde sua chave de recuperação</h2>
      <p>
        Se você esquecer a senha, só esta chave abre os seus dados. Sem a senha e sem a chave,{' '}
        <strong>ninguém consegue recuperá-los</strong>, nem quem fez o programa. Imprima e guarde
        longe do computador.
      </p>
      <output id="chave">{chave}</output>
      <div className="row">
        <button type="button" onClick={() => print()}>
          Imprimir
        </button>
        <button type="button" onClick={copiar}>
          Copiar
        </button>
      </div>
      <Campo
        id="conferir"
        rotulo="Para confirmar que guardou, digite os 4 últimos caracteres da chave"
        valor={conferida}
        aoMudar={setConferida}
        autoComplete="off"
        maxLength={8}
      />
      <p role="alert">{situacao}</p>
      <button className="pri">Já guardei a chave</button>
      {createPortal(
        <div id="memoria">
          <h1>Causa Aberta: chave de recuperação</h1>
          <p>{chave}</p>
          <p>
            Gerada em {formatarData(hoje())}. Com esta chave é possível abrir seus dados e criar uma
            senha nova. Guarde em lugar seguro, longe do computador.
          </p>
        </div>,
        document.body,
      )}
    </form>
  );
}
