import { nomeDoProcesso } from '../consultas.ts';
import { useApp } from '../estado/app.tsx';
import { DIAS_DA_SEMANA, formatarData, hoje, paraData } from '../nucleo/datas.ts';
import { enderecoSeguro, quando } from '../texto.ts';
import { TIPOS, type ComId, type Compromisso } from '../tipos.ts';

function Detalhes({ item, semProcesso }: { item: ComId<Compromisso>; semProcesso?: boolean }) {
  const { dados } = useApp();
  const processo = item.pid ? dados.processos[item.pid] : undefined;
  const sala = enderecoSeguro(item.local);
  return (
    <div className="m">
      <span className={`tag ${item.tipo}`}>{TIPOS[item.tipo]}</span>
      {processo && !semProcesso && (
        <>
          {' · '}
          <a href={`#proc-${item.pid}`}>{nomeDoProcesso(processo)}</a>
        </>
      )}
      {item.resp && ` · ${item.resp}`}
      {item.local && ' · '}
      {sala ? (
        <a href={sala} target="_blank" rel="noopener">
          Abrir sala
        </a>
      ) : (
        item.local
      )}
      {item.interna && !item.feito && (
        <>
          {' · '}
          <span className={item.interna <= hoje() ? 'bad' : ''}>
            meta interna {formatarData(item.interna)}
          </span>
        </>
      )}
    </div>
  );
}

export function ItemDaAgenda({
  item,
  semProcesso,
}: {
  item: ComId<Compromisso>;
  semProcesso?: boolean;
}) {
  const { abrir, avisar, salvar } = useApp();
  const vencido = !item.feito && item.data && item.data <= hoje();

  const marcar = (feito: boolean) =>
    salvar((dados) => {
      Object.assign(dados.agenda[item.id], { feito, feitoEm: feito ? hoje() : '' });
    });
  const alternar = async () => {
    if (await marcar(!item.feito)) {
      avisar(item.feito ? 'Reaberto.' : 'Concluído.', () => marcar(item.feito));
    }
  };

  return (
    <div className={`it ${item.feito ? 'feito' : ''}`}>
      <label className="ck">
        <input
          type="checkbox"
          checked={item.feito}
          onChange={alternar}
          aria-label={`Concluir ${item.titulo}`}
        />
      </label>
      <div>
        <button
          className="t"
          onClick={() => abrir({ nome: 'compromisso', tipo: item.tipo, id: item.id })}
        >
          {item.titulo}
        </button>
        <Detalhes item={item} semProcesso={semProcesso} />
      </div>
      <div className={`q num ${vencido ? 'bad' : ''}`}>
        {item.data ? (
          <>
            <b>
              {formatarData(item.data).slice(0, 5)}
              {item.hora && ` ${item.hora}`}
            </b>
            {item.feito
              ? 'concluído'
              : `${DIAS_DA_SEMANA[paraData(item.data).getDay()]}, ${quando(item.data)}`}
          </>
        ) : (
          'sem data'
        )}
      </div>
    </div>
  );
}
