import {
  hoje,
  paraData,
  paraIso,
  somarDias,
  diferencaEmDias,
  ehFimDeSemana,
  somarMeses,
  diaNoMes,
  formatarData,
  formatarDataComDia,
  formatarMes,
  DIAS_DA_SEMANA,
} from './nucleo/datas.js';
import { feriado, emSuspensao } from './nucleo/feriados.js';
import { calcularPrazo } from './nucleo/prazos.js';
import { lerNumeroCnj } from './nucleo/cnj.js';
import { lerAndamentos, chaveDoAndamento } from './nucleo/andamentos.js';
import {
  INDICES,
  SERIE_TAXA_LEGAL,
  ErroDeCalculo,
  atualizarParcelas,
  totalizar,
  ultimoMes,
  centavos,
  somar,
} from './nucleo/correcao.js';
import { lerNumero, lerParcelas, gerarParcelas } from './nucleo/parcelas.js';
import { buscarIndice, emMemoria } from './indices.js';
import { abrirBanco, baixar } from './armazenamento.js';
const porId = (i) => document.getElementById(i),
  escapar = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';');
const quando = (s) => {
  const n = diferencaEmDias(s, hoje());
  return n === 0
    ? 'hoje'
    : n === 1
      ? 'amanhã'
      : n === -1
        ? 'ontem'
        : n < 0
          ? `há ${-n} dias`
          : `em ${n} dias`;
};
/* ---------- Dados ---------- */
let banco = null,
  pronto = false,
  processos = {},
  andamentos = {},
  agenda = {},
  calculos = {},
  config = {
    feriados: [],
  };
let filtro = 'todos',
  diaEscolhido = null,
  mesExibido = hoje().slice(0, 7),
  limite = 80,
  limiteDeProcessos = 100;
const novoId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
  TIPO = {
    prazo: 'Prazo',
    audiencia: 'Audiência',
    tarefa: 'Tarefa',
  };
const FASES = ['Conhecimento', 'Recursal', 'Cumprimento ou execução', 'Suspenso', 'Arquivado'];
/** Operações: 'set' substitui o registro, 'update' altera campos e 'delete' exclui. */
function gravar(operacao, caminho, dados) {
  if (!pronto) return Promise.reject({ code: 'espera' });
  return banco.doc(caminho)[operacao](dados);
}
const mostrarErro = (x) =>
  avisar(
    x?.code === 'espera'
      ? 'Os dados ainda estão carregando. Tente de novo em instantes.'
      : 'Não foi possível gravar na pasta de dados. Verifique se ela ainda existe e recarregue a página.',
  );
const tentar = async (f) => {
  try {
    await f();
    return true;
  } catch (x) {
    mostrarErro(x);
    return false;
  }
};
let temporizadorDoAviso;
function avisar(msg, desf) {
  porId('toast').replaceChildren(
    Object.assign(document.createElement('span'), {
      textContent: msg,
    }),
  );
  if (desf) {
    const b = Object.assign(document.createElement('button'), {
      textContent: 'Desfazer',
    });
    b.onclick = () => {
      porId('toast').hidden = true;
      tentar(desf);
    };
    porId('toast').append(b);
  }
  if (porId('dlg').open) porId('dlg').append(porId('toast'));
  else document.body.append(porId('toast'));
  porId('toast').hidden = false;
  clearTimeout(temporizadorDoAviso);
  temporizadorDoAviso = setTimeout(() => (porId('toast').hidden = true), desf ? 9000 : 4500);
}
const nomeDoProcesso = (p) => (p ? p.cliente || p.num : ''),
  listaDeProcessos = () => Object.values(processos),
  estaAtivo = (p) => p.fase !== 'Arquivado';
/* ---------- Telas ---------- */
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
function itemDaAgenda(a, semP) {
  const p = processos[a.pid],
    atras = !a.feito && a.data && a.data < hoje(),
    int = a.interna && !a.feito;
  return `<div class="it ${a.feito ? 'feito' : ''}"><label class="ck"><input type="checkbox" data-a="feito" data-id="${escapar(a.id)}" ${a.feito ? 'checked' : ''} aria-label="Concluir ${escapar(a.titulo)}"></label><div><button class="t" data-a="editar" data-id="${escapar(a.id)}">${escapar(a.titulo)}</button><div class="m"><span class="tag ${escapar(a.tipo)}">${TIPO[a.tipo] || ''}</span>${!semP && p ? ` · <a href="#proc-${escapar(p.id)}">${escapar(nomeDoProcesso(p))}</a>` : ''}${a.resp ? ' · ' + escapar(a.resp) : ''}${a.local ? ' · ' + (/^https:\/\//.test(a.local) ? `<a href="${escapar(a.local)}" target="_blank" rel="noopener">Abrir sala</a>` : escapar(a.local)) : ''}${int ? ` · <span class="${a.interna <= hoje() ? 'bad' : ''}">meta interna ${formatarData(a.interna)}</span>` : ''}</div></div><div class="q num ${atras || (!a.feito && a.data === hoje()) ? 'bad' : ''}">${a.data ? `<b>${formatarData(a.data).slice(0, 5)}${a.hora ? ' ' + escapar(a.hora) : ''}</b>${a.feito ? 'concluído' : DIAS_DA_SEMANA[paraData(a.data).getDay()] + ', ' + quando(a.data)}` : 'sem data'}</div></div>`;
}
const porData = (a, b) =>
  (a.data || '9') < (b.data || '9')
    ? -1
    : (a.data || '9') > (b.data || '9')
      ? 1
      : (a.hora || '') < (b.hora || '')
        ? -1
        : 1;
function desenharAgenda() {
  const h = hoje(),
    tem = listaDeProcessos().length || Object.keys(agenda).length;
  porId('inicio').hidden = !pronto || !!tem;
  porId('agcorpo').hidden = !tem;
  const [y, m] = mesExibido.split('-').map(Number);
  porId('mes').textContent = new Date(y, m - 1, 1).toLocaleDateString('pt-BR', {
    month: 'long',
    year: 'numeric',
  });
  const por = {};
  for (const a of Object.values(agenda))
    if (!a.feito && a.data) ((por[a.data] ??= {})[a.tipo] ??= []).push(a);
  let s = somarDias(mesExibido + '-01', -paraData(mesExibido + '-01').getDay()),
    c = DIAS_DA_SEMANA.map((x) => `<b>${x}</b>`).join('');
  do {
    for (let i = 0; i < 7; i++, s = somarDias(s, 1)) {
      const f = feriado(s, config.feriados),
        k = por[s] || {},
        out = s.slice(0, 7) !== mesExibido;
      c += out
        ? '<span></span>'
        : `<button data-a="dia" data-v="${s}" class="${ehFimDeSemana(s) || f || emSuspensao(s) ? 'off' : ''} ${s === h ? 'hoje' : ''} ${s === diaEscolhido ? 'sel' : ''}" ${f ? `title="${escapar(f)}"` : ''} aria-label="${formatarData(s)}${f ? ', ' + escapar(f) : ''}${Object.keys(
            k,
          )
            .map((t) => ', ' + k[t].length + ' ' + t)
            .join('')}">${+s.slice(8)}<span class="dots">${['prazo', 'audiencia', 'tarefa']
            .filter((t) => k[t])
            .map((t) => `<span class="dot ${t}">${k[t].length}</span>`)
            .join('')}</span></button>`;
    }
  } while (s.slice(0, 7) === mesExibido);
  porId('cal').innerHTML = c;
  porId('filtros').innerHTML = [
    ['todos', 'Tudo'],
    ['prazo', 'Prazos'],
    ['audiencia', 'Audiências'],
    ['tarefa', 'Tarefas'],
    ['feitos', 'Concluídos'],
  ]
    .map(
      ([v, t]) => `<button data-a="fil" data-v="${v}" aria-pressed="${filtro === v}">${t}</button>`,
    )
    .join('');
  let l = Object.values(agenda)
    .filter((a) =>
      filtro === 'feitos' ? a.feito : !a.feito && (filtro === 'todos' || a.tipo === filtro),
    )
    .sort(porData);
  if (filtro === 'feitos') l.reverse();
  let g;
  if (diaEscolhido) {
    l = l.filter((a) => a.data === diaEscolhido);
    g = [[formatarDataComDia(diaEscolhido), l]];
  } else if (filtro === 'feitos') g = [['Concluídos', l]];
  else {
    const f7 = somarDias(h, 7);
    g = [
      ['Atrasados', l.filter((a) => a.data && a.data < h)],
      ['Hoje', l.filter((a) => a.data === h)],
      ['Próximos 7 dias', l.filter((a) => a.data > h && a.data <= f7)],
      ['Depois', l.filter((a) => a.data > f7)],
      ['Sem data', l.filter((a) => !a.data)],
    ].filter((x) => x[1].length);
  }
  porId('lista').innerHTML =
    (diaEscolhido
      ? `<button class="txt" data-a="dia" data-v="${diaEscolhido}">Ver todos os dias</button>`
      : '') +
    (g.some((x) => x[1].length)
      ? g
          .map(
            ([t, x]) =>
              `<div class="grp"><h3 class="${t === 'Atrasados' ? 'bad' : ''}">${escapar(t)} <span class="m">${x.length}</span></h3>${x
                .slice(0, limite)
                .map((a) => itemDaAgenda(a))
                .join(
                  '',
                )}${x.length > limite ? '<button class="txt" data-a="mais">Mostrar mais</button>' : ''}</div>`,
          )
          .join('')
      : '<p class="grp m">Nada por aqui. Use os botões do topo para lançar um prazo, uma audiência ou uma tarefa.</p>');
  const abt = Object.values(agenda).filter((a) => !a.feito && a.data);
  porId('kpis').innerHTML = [
    ['Atrasados', abt.filter((a) => a.data < h).length, 'al'],
    ['Para hoje', abt.filter((a) => a.data === h).length],
    ['Próximos 7 dias', abt.filter((a) => a.data > h && a.data <= somarDias(h, 7)).length],
    ['Processos ativos', listaDeProcessos().filter(estaAtivo).length],
  ]
    .map(
      ([t, n, c]) =>
        `<div class="kpi ${c && n ? c : ''}"><b class="num">${n}</b><span>${t}</span></div>`,
    )
    .join('');
  porId('kpis').hidden = !tem;
  const ab = abt,
    at = ab.filter((a) => a.data < h).length,
    px = ab.filter((a) => a.data >= h).sort(porData)[0];
  if (pronto)
    porId('resumo').textContent = !tem
      ? 'Prazos, audiências, tarefas e andamentos em um só lugar.'
      : (at ? plural(at, 'compromisso atrasado. ', 'compromissos atrasados. ') : '') +
        (px
          ? `A seguir: ${px.titulo}, ${formatarDataComDia(px.data)} (${quando(px.data)}).`
          : 'Nenhum compromisso futuro lançado.');
}
const ultimoAndamento = (p) =>
    (andamentos[p.id]?.itens || []).reduce((m, a) => (!m || a.data > m.data ? a : m), null),
  proximoCompromisso = (p) =>
    Object.values(agenda)
      .filter((a) => a.pid === p.id && !a.feito && a.data)
      .sort(porData)[0];
function desenharProcessos() {
  const q = porId('q').value.trim().toLowerCase(),
    qn = q.replace(/\D/g, ''),
    s = porId('fs').value;
  const l = listaDeProcessos()
    .filter(
      (p) =>
        (s === 'todos' || (s === 'ativos') === estaAtivo(p)) &&
        (!q ||
          [p.num, p.cliente, p.contraria, p.acao, p.vara, p.tribunal, p.obs]
            .join(' ')
            .toLowerCase()
            .includes(q) ||
          (qn.length > 3 && /^[\d.\-\s]+$/.test(q) && p.num.replace(/\D/g, '').includes(qn)) ||
          (andamentos[p.id]?.itens || []).some((a) => a.texto.toLowerCase().includes(q))),
    )
    .sort((a, b) => nomeDoProcesso(a).localeCompare(nomeDoProcesso(b), 'pt-BR'));
  porId('plista').innerHTML = l.length
    ? `<div class="pr cab"><span>Processo</span><span>Último andamento</span><span>Próximo compromisso</span></div>` +
      l
        .slice(0, limiteDeProcessos)
        .map((p) => {
          const u = ultimoAndamento(p),
            x = proximoCompromisso(p);
          return `<a class="pr" href="#proc-${escapar(p.id)}"><div><strong>${escapar(p.cliente || 'Cliente não informado')}</strong>${p.contraria ? ` <span class="m">x ${escapar(p.contraria)}</span>` : ''}<div class="m num">${escapar(p.num)}</div><div class="m">${escapar([p.tribunal, p.vara].filter(Boolean).join(' · '))}</div></div><div>${u ? `<span class="m num">${formatarData(u.data)}</span><br>${escapar(u.texto.split('\n')[0].slice(0, 110))}` : '<span class="m">Sem andamentos lançados</span>'}</div><div class="num">${x ? `<span class="${x.data <= hoje() ? 'bad' : ''}">${escapar(x.titulo)}<br><span class="m">${formatarDataComDia(x.data)}</span></span>` : `<span class="tag">${escapar(p.fase)}</span>`}</div></a>`;
        })
        .join('') +
      (l.length > limiteDeProcessos
        ? '<button class="txt" data-a="maisp">Mostrar mais</button>'
        : '') +
      `<p class="m rod">${plural(l.length, 'processo', 'processos')}</p>`
    : `<div class="vazio"><h3>${listaDeProcessos().length ? 'Nenhum processo encontrado' : 'Nenhum processo cadastrado'}</h3><p>${listaDeProcessos().length ? 'Mude a busca ou a situação escolhida.' : 'Cadastre um processo ou cole vários números de uma vez.'}</p></div>`;
}
const siteDoProcesso = (p) =>
  /^https:\/\//.test(p.link || '') ? p.link : lerNumeroCnj(p.num)?.site;
function desenharConferencia() {
  const l = listaDeProcessos()
    .filter(estaAtivo)
    .sort((a, b) => ((a.conferido || '') < (b.conferido || '') ? -1 : 1));
  porId('clista').innerHTML = l.length
    ? l
        .slice(0, limiteDeProcessos)
        .map((p) => {
          const n = p.conferido ? diferencaEmDias(hoje(), p.conferido) : null;
          return `<div class="cf"><div><a href="#proc-${escapar(p.id)}"><b>${escapar(nomeDoProcesso(p))}</b></a><div class="m num">${escapar(p.num)} · ${escapar(p.tribunal || '')}</div><div class="${n === null || n > 7 ? 'bad' : 'm'}" style="font-size:14px">${n === null ? 'Nunca conferido' : n === 0 ? 'Conferido hoje' : 'Conferido há ' + plural(n, 'dia', 'dias')}</div></div>${botoesDeConferencia(p)}</div>`;
        })
        .join('') +
      (l.length > limiteDeProcessos
        ? '<button class="txt" data-a="maisp">Mostrar mais</button>'
        : '')
    : '<div class="vazio"><h3>Nenhum processo em andamento</h3><button class="pri" data-a="lote">Cadastrar processos</button></div>';
}
const botoesDeConferencia = (p) =>
  `<div class="row"><button data-a="copiar" data-id="${escapar(p.id)}">Copiar número</button>${siteDoProcesso(p) ? `<a class="btn" href="${escapar(siteDoProcesso(p))}" target="_blank" rel="noopener">Abrir ${/^https:\/\//.test(p.link || '') ? 'autos' : escapar(p.tribunal || 'tribunal')}</a>` : ''}<button data-a="colar" data-id="${escapar(p.id)}">Colar andamentos</button><button data-a="semnov" data-id="${escapar(p.id)}">Sem novidade</button></div>`;
function desenharProcesso(pid) {
  const p = processos[pid];
  if (!p) {
    porId('v-proc').innerHTML = pronto
      ? '<div class="vazio"><h2>Processo não encontrado</h2><a href="#processos">Ver todos os processos</a></div>'
      : '<p class="m">Carregando…</p>';
    return;
  }
  const it = (andamentos[pid]?.itens || [])
      .map((a, i) => [a, i])
      .sort((a, b) => (a[0].data + (a[0].hora || '') < b[0].data + (b[0].hora || '') ? 1 : -1)),
    ag = Object.values(agenda)
      .filter((a) => a.pid === pid)
      .sort((a, b) => !!a.feito - !!b.feito || porData(a, b));
  const f = [
    ['Número', p.num],
    ['Tribunal', p.tribunal],
    ['Vara ou órgão', p.vara],
    ['Ação', p.acao],
    ['Cliente é', p.papel],
    ['Fase', p.fase],
    ['Valor da causa', p.valor],
    ['Última conferência', p.conferido ? formatarData(p.conferido) : 'Nunca'],
  ].filter((x) => x[1]);
  porId('v-proc').innerHTML =
    `<a href="#processos">Todos os processos</a><div class="row" style="justify-content:space-between;margin:12px 0"><h2>${escapar(p.cliente || 'Cliente não informado')}${p.contraria ? ' x ' + escapar(p.contraria) : ''}</h2><button data-a="editproc" data-id="${escapar(pid)}">Editar dados</button></div>${botoesDeConferencia(p)}<dl class="fatos">${f.map(([k, v]) => `<div><dt>${k}</dt><dd class="num">${escapar(v)}</dd></div>`).join('')}</dl>${p.obs ? `<p style="margin-top:14px;white-space:pre-wrap;overflow-wrap:anywhere">${escapar(p.obs)}</p>` : ''}
 <div class="dt"><div class="pn"><div class="row" style="justify-content:space-between"><h3>Andamentos <span class="m">${it.length}</span></h3><button data-a="andamento" data-id="${escapar(pid)}">Lançar andamento</button></div>${
   it
     .slice(0, limite)
     .map(
       ([a, i]) =>
         `<div class="an"><div class="num"><b>${formatarData(a.data)}</b><div class="m">${escapar(a.hora || '')}</div></div><div><p>${escapar(a.texto)}</p><button class="txt" data-a="prazode" data-id="${escapar(pid)}" data-i="${i}">Criar prazo</button><button class="txt" data-a="editand" data-id="${escapar(pid)}" data-i="${i}">Editar</button></div></div>`,
     )
     .join('') ||
   '<p class="m" style="padding:16px 0">Copie a lista de andamentos no site do tribunal e use “Colar andamentos”. As datas são separadas e os repetidos ficam de fora.</p>'
 }${it.length > limite ? '<button class="txt" data-a="mais">Mostrar mais</button>' : ''}</div>
 <div class="pn"><h3>Prazos, audiências e tarefas</h3><div class="row" style="margin:10px 0">${Object.keys(
   TIPO,
 )
   .map((t) => `<button data-a="novo-${t}" data-id="${escapar(pid)}">${TIPO[t]}</button>`)
   .join(
     '',
   )}</div>${ag.map((a) => itemDaAgenda(a, true)).join('') || '<p class="m">Nenhum lançamento para este processo.</p>'}<div class="row" style="justify-content:space-between;margin-top:28px"><h3>Cálculos</h3><button data-a="novocalc" data-id="${escapar(pid)}">Novo cálculo</button></div>${
   Object.values(calculos)
     .filter((c) => c.pid === pid)
     .map(linhaDoCalculo)
     .join('') || '<p class="m" style="margin-top:8px">Nenhum cálculo para este processo.</p>'
 }</div></div>`;
}
function desenharConfiguracoes() {
  const l = [...(config.feriados || [])].sort((a, b) => (a.data < b.data ? -1 : 1));
  porId('flista').innerHTML =
    l
      .map(
        (f) =>
          `<div class="row" style="border-bottom:1px solid var(--line)"><span class="num" style="width:130px">${formatarDataComDia(f.data)}</span><span style="flex:1">${escapar(f.nome)}</span><button class="txt bad" data-a="delfer" data-v="${escapar(f.data)}">Remover</button></div>`,
      )
      .join('') || '<p class="m">Nenhum feriado local cadastrado.</p>';
}
let rota = '';
function desenhar() {
  const h = location.hash.slice(1),
    pid = h.startsWith('proc-') ? h.slice(5) : null,
    cid = h.startsWith('calc-') ? h.slice(5) : null,
    v = pid
      ? 'proc'
      : cid
        ? 'calc'
        : ['agenda', 'processos', 'conferencia', 'calculos', 'ajustes'].includes(h)
          ? h
          : 'agenda';
  if (rota !== h) {
    if (rota !== '' || h) scrollTo(0, 0);
    rota = h;
    limite = 80;
    limiteDeProcessos = 100;
  }
  porId('titulo').textContent = {
    agenda: 'Agenda',
    processos: 'Processos',
    proc: 'Processos',
    conferencia: 'Conferência',
    calculos: 'Cálculos',
    calc: 'Cálculos',
    ajustes: 'Configurações',
  }[v];
  for (const x of ['agenda', 'processos', 'conferencia', 'proc', 'calculos', 'calc', 'ajustes'])
    porId('v-' + x).hidden = x !== v;
  document
    .querySelectorAll('nav a')
    .forEach((a) =>
      a.hash === (pid ? '#processos' : cid ? '#calculos' : '#' + v)
        ? a.setAttribute('aria-current', 'page')
        : a.removeAttribute('aria-current'),
    );
  desenharAgenda();
  (
    ({
      processos: desenharProcessos,
      conferencia: desenharConferencia,
      ajustes: desenharConfiguracoes,
      calculos: desenharCalculos,
    })[v] || (() => {})
  )();
  if (pid) desenharProcesso(pid);
  cid ? entrarNoCalculo(cid) : sairDoCalculo();
}
let quadroPendente;
const agendarDesenho = () => {
  cancelAnimationFrame(quadroPendente);
  quadroPendente = requestAnimationFrame(desenhar);
};
/* ---------- Formulários ---------- */
let atual = null;
const campo = (k, t, v = '', x = '') =>
    `<label class="f">${t}<input id="i-${k}" value="${escapar(v)}" ${x}></label>`,
  area = (k, t, v = '', r = 4, x = '') =>
    `<label class="f">${t}<textarea id="i-${k}" rows="${r}" ${x}>${escapar(v)}</textarea></label>`;
const seletor = (k, t, o, v) =>
    `<label class="f">${t}<select id="i-${k}">${o
      .map((x) => {
        const [a, b] = Array.isArray(x) ? x : [x, x];
        return `<option value="${escapar(a)}" ${a === v ? 'selected' : ''}>${escapar(b)}</option>`;
      })
      .join('')}</select></label>`,
  caixa = (k, t, v) =>
    `<label class="chk"><input type="checkbox" id="i-${k}" ${v ? 'checked' : ''}>${t}</label>`;
const botoesDoFormulario = (t, del) =>
  `<div class="acts"><button class="pri" type="submit">${t}</button><button type="button" data-a="fechar">Cancelar</button>${del ? `<button type="button" class="txt bad" data-a="excluir">Excluir</button>` : ''}</div>`;
const valorDe = (k) => {
  const x = porId('i-' + k);
  return x ? (x.type === 'checkbox' ? x.checked : x.value.trim()) : '';
};
const opcoesDeProcesso = (v) => [
  ['', 'Sem processo vinculado'],
  ...listaDeProcessos()
    .filter((p) => estaAtivo(p) || p.id === v)
    .sort((a, b) => nomeDoProcesso(a).localeCompare(nomeDoProcesso(b), 'pt-BR'))
    .map((p) => [p.id, p.cliente ? `${p.cliente} (${p.num})` : p.num]),
];
function abrirFormulario(kind, ctx = {}, vals) {
  atual = {
    kind,
    ctx,
  };
  let h = '';
  if (kind === 'processo') {
    const p = processos[ctx.id] || {};
    h = `<h2 id="dt">${p.id ? 'Editar processo' : 'Novo processo'}</h2>${campo('num', 'Número CNJ', p.num, 'inputmode="numeric" placeholder="0000000-00.0000.0.00.0000"')}<p class="m" id="numinfo" aria-live="polite"></p><div class="g2">${campo('cliente', 'Cliente', p.cliente)}${campo('contraria', 'Parte contrária', p.contraria)}${seletor('papel', 'Cliente é', [['', 'Não informado'], 'Autor', 'Réu', 'Terceiro'], p.papel || '')}${seletor('fase', 'Fase', FASES, p.fase || FASES[0])}${campo('acao', 'Ação ou assunto', p.acao)}${campo('vara', 'Vara ou órgão', p.vara)}${campo('valor', 'Valor da causa', p.valor)}${campo('link', 'Link dos autos (https)', p.link, 'type="url" placeholder="https://"')}</div>${area('obs', 'Observações', p.obs, 3)}${botoesDoFormulario('Salvar processo', p.id)}`;
  }
  if (kind === 'lote')
    h = `<h2 id="dt">Cadastrar processos</h2>${area('lote', 'Números CNJ, um por linha. Se quiser, escreva o cliente depois do número.', '', 9)}<p class="m" id="loteinfo" aria-live="polite"></p>${botoesDoFormulario('Cadastrar')}`;
  if (kind === 'andamento') {
    const a = ctx.i != null ? andamentos[ctx.id]?.itens[ctx.i] : null;
    atual.orig = a ? chaveDoAndamento(a) : null;
    h = `<h2 id="dt">${a ? 'Editar andamento' : 'Lançar andamento'}</h2><div class="g2">${campo('data', 'Data', a?.data || hoje(), 'type="date"')}${campo('hora', 'Hora', a?.hora, 'type="time"')}</div>${area('texto', 'Andamento', a?.texto, 6)}${botoesDoFormulario('Salvar andamento', a)}`;
  }
  if (kind === 'colar')
    h = `<h2 id="dt">Colar andamentos</h2><p class="m">${escapar(nomeDoProcesso(processos[ctx.id]))}</p>${area('cola', 'Texto copiado do site do tribunal', '', 7)}<p id="colainfo" class="m" aria-live="polite">Cada andamento precisa trazer a data, como 10/12/2026 ou 10 dez 2026.</p><div id="prev"></div>${botoesDoFormulario('Importar selecionados')}`;
  if (kind === 'colaparc')
    h = `<h2 id="dt">Colar parcelas</h2>${area('pcola', 'Copie do Excel, do extrato ou da petição. Uma parcela por linha, com data e valor.', '', 9, 'placeholder="05/03/2024  1.500,00  Aluguel de março&#10;05/04/2024  1.500,00  Aluguel de abril"')}<p class="m" id="pinfo" aria-live="polite"></p>${botoesDoFormulario('Adicionar parcelas')}`;
  if (kind === 'geraparc')
    h = `<h2 id="dt">Gerar parcelas iguais</h2><div class="g2">${campo('pdata', 'Primeiro vencimento', '', 'type="date"')}${campo('pvalor', 'Valor de cada parcela', '', 'inputmode="decimal" placeholder="1.500,00"')}${campo('pqtd', 'Quantidade', '12', 'type="number" min="1" max="600"')}${seletor(
      'pper',
      'Periodicidade',
      [
        ['1', 'Mensal'],
        ['2', 'Bimestral'],
        ['3', 'Trimestral'],
        ['6', 'Semestral'],
        ['12', 'Anual'],
      ],
      '1',
    )}</div>${campo('pdesc', 'Descrição (opcional)', '', 'placeholder="Aluguel"')}<p class="m" id="ginfo" aria-live="polite"></p>${botoesDoFormulario('Gerar parcelas')}`;
  if (TIPO[kind]) {
    const a = agenda[ctx.id] || {},
      P = kind === 'prazo',
      c = a.calc || {};
    h = `<h2 id="dt">${a.id ? 'Editar' : kind === 'prazo' ? 'Novo' : 'Nova'} ${TIPO[kind].toLowerCase()}</h2>${campo('titulo', P ? 'O que precisa ser feito' : kind === 'audiencia' ? 'Tipo de audiência' : 'Tarefa', a.titulo, `placeholder="${P ? 'Contestação' : kind === 'audiencia' ? 'Audiência de instrução' : 'Ligar para o cliente'}"`)}${seletor('pid', 'Processo', opcoesDeProcesso(a.pid || ctx.pid || ''), a.pid || ctx.pid || '')}
 ${
   P
     ? `<fieldset><legend>Calcular o vencimento</legend>${seletor(
         'forma',
         'Data conhecida',
         [
           ['djen', 'Disponibilização no DJEN ou diário eletrônico'],
           ['pub', 'Publicação'],
           ['ciencia', 'Intimação, ciência ou juntada'],
         ],
         c.forma || 'djen',
       )}<div class="g2">${campo('base', 'Data', c.base || ctx.base || '', 'type="date"')}${campo('dias', 'Prazo em dias', c.dias || '', 'type="number" min="1" max="2000" inputmode="numeric"')}</div>${seletor(
         'tipo',
         'Contagem',
         [
           ['uteis', 'Dias úteis'],
           ['corridos', 'Dias corridos'],
         ],
         c.tipo || 'uteis',
       )}${caixa('susp', 'Suspender de 20/12 a 20/01', c.susp ?? true)}${caixa('jf', 'Usar feriados da Justiça Federal (Lei 5.010/66)', c.jf ?? ['4', '5'].includes((processos[a.pid || ctx.pid]?.num || '').replace(/\D/g, '')[13]))}<div id="res" hidden aria-live="polite"></div></fieldset>`
     : ''
 }
 <div class="g2">${campo('data', P ? 'Vencimento' : 'Data', a.data, 'type="date"')}${P ? campo('interna', 'Meta interna (opcional)', a.interna, 'type="date"') : kind === 'audiencia' ? campo('hora', 'Hora', a.hora, 'type="time"') : campo('resp', 'Responsável', a.resp, 'placeholder="Eu, correspondente, cliente"')}</div>${kind === 'audiencia' ? campo('local', 'Local ou link da sala', a.local) : ''}${P ? campo('resp', 'Responsável', a.resp) : ''}${area('obs', 'Observações', a.obs, 2)}${botoesDoFormulario('Salvar', a.id)}`;
  }
  porId('form').innerHTML = h;
  if (vals)
    for (const [k, v] of Object.entries(vals)) {
      const x = porId(k);
      if (x) x.type === 'checkbox' ? (x.checked = v) : (x.value = v);
    }
  if (!porId('dlg').open) porId('dlg').showModal();
  if (kind === 'prazo') mostrarPrazo(!!vals || !!agenda[ctx.id]);
  if (kind === 'processo') conferirNumero();
  if (vals && kind === 'colar') mostrarPrevia();
  if (vals && kind === 'lote') conferirNumeros();
}
function mostrarPrazo(manter) {
  const c = {
      forma: valorDe('forma'),
      base: valorDe('base'),
      dias: +valorDe('dias'),
      tipo: valorDe('tipo'),
      susp: valorDe('susp'),
      jf: valorDe('jf'),
    },
    r = calcularPrazo(c, config.feriados);
  porId('res').hidden = !r;
  if (!r) return;
  if (!manter) porId('i-data').value = r.fim;
  const p = [];
  if (c.forma === 'djen') p.push('Publicação: ' + formatarDataComDia(r.pub) + '.');
  p.push('Primeiro dia contado: ' + formatarDataComDia(r.ini) + '.');
  if (r.sus) p.push(plural(r.sus, 'dia', 'dias') + ' de suspensão.');
  if (r.pulados.length)
    p.push(
      'Feriados descontados: ' +
        r.pulados.map((x) => formatarData(x[0]).slice(0, 5) + ' ' + x[1]).join(', ') +
        '.',
    );
  if (r.prorrogado) p.push('O último dia caiu em dia sem expediente e foi prorrogado.');
  porId('res').innerHTML =
    `<b>Vence ${escapar(formatarDataComDia(r.fim))}</b><p>${escapar(p.join(' '))}</p>${r.avisos.length ? `<p><strong>Confira no tribunal:</strong> ${escapar(r.avisos.map((x) => formatarData(x[0]).slice(0, 5) + ' ' + x[1]).join(', '))}: no cálculo, contagem normal. Se não houver expediente, cadastre em Feriados e recalcule.</p>` : ''}<p>Confirme sempre com a certidão do processo e o calendário do tribunal.</p>`;
}
function conferirNumero() {
  const t = valorDe('num'),
    c = lerNumeroCnj(t);
  porId('numinfo').textContent = !t
    ? ''
    : !c
      ? 'O número CNJ tem 20 dígitos.'
      : !c.ok
        ? 'O dígito verificador não confere. Revise o número.'
        : `${c.sigla || 'Tribunal não identificado'}, ajuizado em ${c.ano}.`;
}
const lerNumeros = () => {
  const vis = new Set(listaDeProcessos().map((p) => p.num)),
    r = {
      novos: [],
      rep: 0,
      ruins: [],
    };
  for (const l of valorDe('lote').split('\n')) {
    if (!l.trim()) continue;
    const m = l.match(/\d{7}[-.\s]?\d{2}[-.\s]?\d{4}[-.\s]?\d[-.\s]?\d{2}[-.\s]?\d{4}/),
      c = m && lerNumeroCnj(m[0]);
    if (!c || !c.ok) {
      r.ruins.push(l.trim().slice(0, 40));
      continue;
    }
    if (vis.has(c.num)) {
      r.rep++;
      continue;
    }
    vis.add(c.num);
    r.novos.push({
      ...c,
      cliente: l.replace(m[0], '').replace(/^[\s,;|–-]+|[\s,;|–-]+$/g, ''),
    });
  }
  return r;
};
function conferirNumeros() {
  const r = lerNumeros();
  porId('loteinfo').textContent = [
    r.novos.length &&
      plural(r.novos.length, 'processo pronto para cadastrar', 'processos prontos para cadastrar'),
    r.rep && plural(r.rep, 'repetido ignorado', 'repetidos ignorados'),
    r.ruins.length && 'Revise: ' + r.ruins.slice(0, 5).join('; '),
  ]
    .filter(Boolean)
    .join('. ');
}
let andamentosLidos = [];
function mostrarPrevia() {
  const ja = new Set((andamentos[atual.ctx.id]?.itens || []).map(chaveDoAndamento)),
    t = lerAndamentos(valorDe('cola'));
  let rep = 0;
  andamentosLidos = t.filter((a) => {
    const k = chaveDoAndamento(a);
    if (ja.has(k)) {
      rep++;
      return false;
    }
    ja.add(k);
    return true;
  });
  porId('colainfo').textContent = !valorDe('cola')
    ? ''
    : t.length
      ? `${plural(andamentosLidos.length, 'andamento novo', 'andamentos novos')}${rep ? `, ${plural(rep, 'repetido ignorado', 'repetidos ignorados')}` : ''}.`
      : 'Nenhuma data reconhecida. Cole o texto com as datas dos andamentos.';
  porId('prev').innerHTML = andamentosLidos
    .map(
      (a, i) =>
        `<label><input type="checkbox" data-n="${i}" checked><span><b class="num">${formatarData(a.data)}</b> ${escapar(a.texto.slice(0, 220))}</span></label>`,
    )
    .join('');
}
const semId = (o) => {
    const { id: _, ...r } = o;
    return r;
  },
  fecharFormulario = () => {
    atual = null;
    porId('dlg').close();
  };
const salvarAndamentos = (pid, itens) => {
  if (JSON.stringify(itens).length > 235000) {
    avisar('Este processo atingiu o limite de andamentos. Exclua os mais antigos.');
    return Promise.reject({
      code: 'cheio',
    });
  }
  return gravar('set', 'andamentos/' + pid, {
    itens,
  });
};
porId('form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!atual) return;
  const { kind, ctx, orig } = atual,
    b = porId('form').querySelector('[type=submit]');
  b.disabled = true;
  let ok,
    msg = 'Salvo.';
  const falta = (k, m) => {
    avisar(m);
    porId('i-' + k).focus();
    b.disabled = false;
  };
  if (kind === 'processo') {
    const c = lerNumeroCnj(valorDe('num'));
    if (!c || !c.ok) return falta('num', 'Revise o número do processo.');
    if (listaDeProcessos().some((p) => p.num === c.num && p.id !== ctx.id))
      return falta('num', 'Este processo já está cadastrado.');
    if (valorDe('link') && !/^https:\/\//.test(valorDe('link')))
      return falta('link', 'O link precisa começar com https://');
    const o = {
      ...semId(
        processos[ctx.id] || {
          criado: hoje(),
        },
      ),
      num: c.num,
      tribunal: c.sigla,
    };
    for (const k of [
      'cliente',
      'contraria',
      'papel',
      'fase',
      'acao',
      'vara',
      'valor',
      'link',
      'obs',
    ])
      o[k] = valorDe(k);
    const pid = ctx.id || novoId();
    ok = await tentar(() => gravar('set', 'processos/' + pid, o));
    if (ok && !ctx.id) location.hash = 'proc-' + pid;
  } else if (kind === 'lote') {
    const r = lerNumeros();
    if (!r.novos.length)
      return falta('lote', 'Cole ao menos um número válido e ainda não cadastrado.');
    let n = 0;
    ok = await tentar(async () => {
      for (const c of r.novos) {
        await gravar('set', 'processos/' + novoId(), {
          num: c.num,
          tribunal: c.sigla,
          cliente: c.cliente,
          fase: FASES[0],
          criado: hoje(),
        });
        porId('loteinfo').textContent = `Cadastrando ${++n} de ${r.novos.length}…`;
      }
    });
    msg = plural(r.novos.length, 'processo cadastrado.', 'processos cadastrados.');
    if (ok) location.hash = 'processos';
  } else if (kind === 'andamento') {
    if (!valorDe('data') || !valorDe('texto'))
      return falta(valorDe('data') ? 'texto' : 'data', 'Informe a data e o texto do andamento.');
    const l = [...(andamentos[ctx.id]?.itens || [])],
      n = {
        data: valorDe('data'),
        hora: valorDe('hora'),
        texto: valorDe('texto'),
      };
    if (orig) {
      const i = l.findIndex((a) => chaveDoAndamento(a) === orig);
      i < 0 ? l.push(n) : (l[i] = n);
    } else l.push(n);
    ok = await tentar(() => salvarAndamentos(ctx.id, l));
  } else if (kind === 'colar') {
    const s = [...porId('prev').querySelectorAll('input:checked')].map(
      (x) => andamentosLidos[x.dataset.n],
    );
    if (!s.length) return falta('cola', 'Nenhum andamento selecionado.');
    ok = await tentar(async () => {
      await salvarAndamentos(ctx.id, [...(andamentos[ctx.id]?.itens || []), ...s]);
      await gravar('update', 'processos/' + ctx.id, {
        conferido: hoje(),
      });
    });
    msg = plural(s.length, 'andamento importado.', 'andamentos importados.');
  } else if (kind === 'colaparc') {
    const r = lerParcelas(valorDe('pcola'));
    if (!r.ok.length) return falta('pcola', 'Nenhuma linha com data e valor foi reconhecida.');
    adicionarParcelas(r.ok);
    ok = true;
    msg = plural(r.ok.length, 'parcela adicionada.', 'parcelas adicionadas.');
  } else if (kind === 'geraparc') {
    const r = lerFormularioDeParcelas();
    if (!r) return falta('pdata', 'Informe a data, o valor e a quantidade.');
    adicionarParcelas(r);
    ok = true;
    msg = plural(r.length, 'parcela gerada.', 'parcelas geradas.');
  } else {
    if (!valorDe('titulo')) return falta('titulo', 'Escreva um título.');
    if (kind !== 'tarefa' && !valorDe('data')) return falta('data', 'Informe a data.');
    const a = agenda[ctx.id];
    const o = {
      feito: false,
      criado: hoje(),
      ...semId(a || {}),
      tipo: kind,
    };
    for (const k of ['titulo', 'pid', 'data', 'hora', 'interna', 'local', 'resp', 'obs'])
      o[k] = valorDe(k);
    if (kind === 'prazo' && valorDe('base') && valorDe('dias'))
      o.calc = {
        forma: valorDe('forma'),
        base: valorDe('base'),
        dias: +valorDe('dias'),
        tipo: valorDe('tipo'),
        susp: valorDe('susp'),
        jf: valorDe('jf'),
      };
    else delete o.calc;
    ok = await tentar(() => gravar('set', 'agenda/' + (ctx.id || novoId()), o));
  }
  b.disabled = false;
  if (ok) {
    fecharFormulario();
    avisar(msg);
  }
});
porId('form').addEventListener('input', (ev) => {
  const k = ev.target.id.slice(2);
  if (!atual) return;
  if (atual.kind === 'prazo' && ['forma', 'base', 'dias', 'tipo', 'susp', 'jf'].includes(k))
    mostrarPrazo();
  if (atual.kind === 'prazo' && k === 'pid') {
    const n = (processos[valorDe('pid')]?.num || '').replace(/\D/g, '');
    if (n) {
      porId('i-jf').checked = ['4', '5'].includes(n[13]);
      if (valorDe('base') && valorDe('dias')) mostrarPrazo();
    }
  }
  if (k === 'num') conferirNumero();
  if (k === 'lote') conferirNumeros();
  if (k === 'cola') mostrarPrevia();
  if (k === 'pcola') {
    const r = lerParcelas(valorDe('pcola'));
    porId('pinfo').textContent = !valorDe('pcola')
      ? ''
      : `${plural(r.ok.length, 'parcela reconhecida', 'parcelas reconhecidas')}, somando ${reais(somar(r.ok, 'valor'))}.` +
        (r.ruins.length
          ? ' Linhas ignoradas: ' + r.ruins.slice(0, 4).join('; ') + (r.ruins.length > 4 ? '…' : '')
          : '');
  }
  if (atual.kind === 'geraparc') {
    const r = lerFormularioDeParcelas();
    porId('ginfo').textContent = r
      ? `De ${formatarData(r[0].data)} a ${formatarData(r.at(-1).data)}, somando ${reais(somar(r, 'valor'))}.`
      : '';
  }
});
porId('dlg').addEventListener('close', () => {
  atual = null;
  document.body.append(porId('toast'));
});
async function excluir(b) {
  const { kind, ctx, orig } = atual;
  if (kind === 'processo') {
    if (!b.dataset.c) {
      b.dataset.c = 1;
      b.textContent = 'Excluir processo e tudo dele';
      return;
    }
    const p = semId(processos[ctx.id]),
      an = andamentos[ctx.id]?.itens,
      ag = Object.values(agenda).filter((a) => a.pid === ctx.id),
      cs = Object.values(calculos).filter((a) => a.pid === ctx.id);
    if (
      await tentar(async () => {
        for (const a of ag) await gravar('delete', 'agenda/' + a.id);
        for (const a of cs) await gravar('delete', 'calculos/' + a.id);
        if (an) await gravar('delete', 'andamentos/' + ctx.id);
        await gravar('delete', 'processos/' + ctx.id);
      })
    ) {
      fecharFormulario();
      location.hash = 'processos';
      avisar('Processo excluído.', async () => {
        await gravar('set', 'processos/' + ctx.id, p);
        if (an)
          await gravar('set', 'andamentos/' + ctx.id, {
            itens: an,
          });
        for (const a of ag) await gravar('set', 'agenda/' + a.id, semId(a));
        for (const a of cs) await gravar('set', 'calculos/' + a.id, semId(a));
      });
    }
  } else if (kind === 'andamento') {
    const l = andamentos[ctx.id].itens,
      x = l.find((a) => chaveDoAndamento(a) === orig);
    if (
      x &&
      (await tentar(() =>
        salvarAndamentos(
          ctx.id,
          l.filter((a) => a !== x),
        ),
      ))
    ) {
      fecharFormulario();
      avisar('Andamento excluído.', () =>
        salvarAndamentos(ctx.id, [...(andamentos[ctx.id]?.itens || []), x]),
      );
    }
  } else {
    const a = semId(agenda[ctx.id]);
    if (await tentar(() => gravar('delete', 'agenda/' + ctx.id))) {
      fecharFormulario();
      avisar('Excluído.', () => gravar('set', 'agenda/' + ctx.id, a));
    }
  }
}
/* ---------- Exportação ---------- */
const celulaCsv = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@]/.test(s)) s = "'" + s;
  return '"' + s.replace(/"/g, '""') + '"';
};
const textoIcs = (s) =>
    String(s || '')
      .replace(/[\\;,]/g, '\\$&')
      .replace(/\n/g, '\\n'),
  dobrarLinhaIcs = (l) => {
    const r = [];
    let s = '',
      n = 0;
    for (const c of l) {
      const b = new TextEncoder().encode(c).length;
      if (n + b > 73) {
        r.push(s);
        s = ' ';
        n = 1;
      }
      s += c;
      n += b;
    }
    r.push(s);
    return r.join('\r\n');
  };
async function exportar(t) {
  let data;
  if (t === 'json')
    data = JSON.stringify(
      {
        versao: 1,
        processos,
        andamentos: andamentos,
        agenda,
        calculos,
        config: config,
      },
      null,
      1,
    );
  if (t === 'csv')
    data =
      '\ufeff' +
      [
        [
          'Número',
          'Tribunal',
          'Cliente',
          'Parte contrária',
          'Ação',
          'Vara',
          'Fase',
          'Último andamento',
          'Data',
          'Próximo compromisso',
          'Data',
          'Conferido em',
        ],
        ...listaDeProcessos().map((p) => {
          const u = ultimoAndamento(p),
            x = proximoCompromisso(p);
          return [
            p.num,
            p.tribunal,
            p.cliente,
            p.contraria,
            p.acao,
            p.vara,
            p.fase,
            u?.texto,
            formatarData(u?.data),
            x?.titulo,
            formatarData(x?.data),
            formatarData(p.conferido),
          ];
        }),
      ]
        .map((l) => l.map(celulaCsv).join(';'))
        .join('\r\n');
  if (t === 'ics') {
    const st = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    data =
      [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//Causa Aberta//PT-BR',
        ...Object.values(agenda)
          .filter((a) => !a.feito && a.data)
          .flatMap((a) => {
            const c = (s) => s.replace(/-/g, ''),
              p = processos[a.pid];
            let q = [
              `DTSTART;VALUE=DATE:${c(a.data)}`,
              `DTEND;VALUE=DATE:${c(somarDias(a.data, 1))}`,
            ];
            if (a.hora) q = [`DTSTART:${c(a.data)}T${a.hora.replace(':', '')}00`, 'DURATION:PT1H'];
            return [
              'BEGIN:VEVENT',
              'UID:' + a.id + '@causa-aberta',
              'DTSTAMP:' + st,
              ...q,
              'SUMMARY:' +
                textoIcs(TIPO[a.tipo] + ': ' + a.titulo + (p ? ' - ' + nomeDoProcesso(p) : '')),
              'DESCRIPTION:' + textoIcs([p?.num, a.obs].filter(Boolean).join('\n')),
              ...(a.local ? ['LOCATION:' + textoIcs(a.local)] : []),
              'BEGIN:VALARM',
              'ACTION:DISPLAY',
              'DESCRIPTION:Lembrete',
              'TRIGGER:-P1D',
              'END:VALARM',
              'END:VEVENT',
            ];
          }),
        'END:VCALENDAR',
      ]
        .map(dobrarLinhaIcs)
        .join('\r\n') + '\r\n';
  }
  try {
    await baixar({
      filename: {
        json: `backup-processos-${hoje()}.json`,
        csv: 'processos.csv',
        ics: 'agenda-processos.ics',
      }[t],
      data,
    });
  } catch (x) {
    if (x?.code !== 'declined') avisar('Não foi possível baixar o arquivo.');
  }
}
porId('frest').addEventListener('change', async (ev) => {
  const f = ev.target.files[0];
  ev.target.value = '';
  if (!f) return;
  let j;
  try {
    j = JSON.parse(await f.text());
    if (j.versao !== 1 || !j.processos) throw 0;
  } catch {
    return avisar('Este arquivo não é um backup deste sistema.');
  }
  const ok = (k) => /^[a-z0-9]{6,40}$/.test(k);
  let n = 0;
  const v = Object.entries(j.processos).filter(([k]) => ok(k) && !processos[k]);
  if (
    await tentar(async () => {
      for (const [k, p] of v) {
        if (!lerNumeroCnj(p.num)) continue;
        await gravar('set', 'processos/' + k, semId(p));
        n++;
      }
      for (const [k, a] of Object.entries(j.andamentos || {}))
        if (ok(k) && !andamentos[k] && Array.isArray(a.itens))
          await gravar('set', 'andamentos/' + k, {
            itens: a.itens,
          });
      for (const [k, a] of Object.entries(j.agenda || {}))
        if (ok(k) && !agenda[k] && TIPO[a.tipo]) await gravar('set', 'agenda/' + k, semId(a));
      for (const [k, a] of Object.entries(j.calculos || {}))
        if (ok(k) && !calculos[k] && Array.isArray(a.parcelas))
          await gravar('set', 'calculos/' + k, semId(a));
      const t = config.feriados.map((x) => x.data),
        nf = (j.config?.feriados || []).filter((x) => !t.includes(x.data));
      if (nf.length)
        await gravar('set', 'config/geral', {
          feriados: [...config.feriados, ...nf],
        });
    })
  )
    avisar(
      `Backup restaurado. ${plural(n, 'processo recuperado', 'processos recuperados')}; o que já existia foi mantido.`,
    );
});
porId('ff').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const f = {
    data: porId('fdata').value,
    nome: porId('fnome').value.trim(),
  };
  if (!f.data || !f.nome) return;
  if (
    await tentar(() =>
      gravar('set', 'config/geral', {
        feriados: [...config.feriados.filter((x) => x.data !== f.data), f],
      }),
    )
  ) {
    ev.target.reset();
    avisar('Feriado acrescentado. Os prazos já lançados não mudam sozinhos.');
  }
});
/* ---------- Ações ---------- */
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('[data-a]');
  if (!b) return;
  const { a, id: i, v } = b.dataset;
  if (a === 'fechar') return fecharFormulario();
  if (a === 'excluir') return excluir(b);
  if (a === 'mes') {
    mesExibido =
      v === '0'
        ? hoje().slice(0, 7)
        : paraIso(new Date(+mesExibido.slice(0, 4), +mesExibido.slice(5) - 1 + +v, 1, 12)).slice(
            0,
            7,
          );
    if (v === '0') diaEscolhido = null;
    return desenhar();
  }
  if (a === 'dia') {
    diaEscolhido = diaEscolhido === v ? null : v;
    return desenhar();
  }
  if (a === 'fil') {
    filtro = v;
    return desenhar();
  }
  if (a === 'mais') {
    limite += 200;
    return desenhar();
  }
  if (a === 'maisp') {
    limiteDeProcessos += 200;
    return desenhar();
  }
  if (a === 'exp') return exportar(v);
  if (a === 'copiar') {
    try {
      await navigator.clipboard.writeText(processos[i].num);
      avisar('Número copiado.');
    } catch {
      avisar('Copie manualmente: ' + processos[i].num);
    }
    return;
  }
  if (!pronto)
    return mostrarErro({
      code: 'espera',
    });
  if (acaoDoCalculo(a, b)) return;
  if (a === 'feito') {
    const x = agenda[i],
      f = !x.feito;
    if (
      await tentar(() =>
        gravar('update', 'agenda/' + i, {
          feito: f,
          feitoEm: f ? hoje() : '',
        }),
      )
    )
      avisar(f ? 'Concluído.' : 'Reaberto.', () =>
        gravar('update', 'agenda/' + i, {
          feito: !f,
        }),
      );
    else desenhar();
    return;
  }
  if (a === 'semnov') {
    const x = processos[i].conferido || '';
    if (
      await tentar(() =>
        gravar('update', 'processos/' + i, {
          conferido: hoje(),
        }),
      )
    )
      avisar('Conferência registrada.', () =>
        gravar('update', 'processos/' + i, {
          conferido: x,
        }),
      );
    return;
  }
  if (a === 'delfer') {
    const x = config.feriados;
    if (
      await tentar(() =>
        gravar('set', 'config/geral', {
          feriados: x.filter((f) => f.data !== v),
        }),
      )
    )
      avisar('Feriado removido.', () =>
        gravar('set', 'config/geral', {
          feriados: x,
        }),
      );
    return;
  }
  if (a === 'novo-processo') abrirFormulario('processo');
  else if (a === 'lote') abrirFormulario('lote');
  else if (a === 'editproc')
    abrirFormulario('processo', {
      id: i,
    });
  else if (a === 'colar')
    abrirFormulario('colar', {
      id: i,
    });
  else if (a === 'andamento')
    abrirFormulario('andamento', {
      id: i,
    });
  else if (a === 'editand')
    abrirFormulario('andamento', {
      id: i,
      i: +b.dataset.i,
    });
  else if (a === 'prazode')
    abrirFormulario('prazo', {
      pid: i,
      base: andamentos[i].itens[+b.dataset.i].data,
    });
  else if (a === 'editar')
    abrirFormulario(agenda[i].tipo, {
      id: i,
    });
  else if (a.startsWith('novo-'))
    abrirFormulario(a.slice(5), {
      pid: i || (location.hash.startsWith('#proc-') ? location.hash.slice(6) : ''),
    });
});
porId('q').addEventListener('input', () => {
  limiteDeProcessos = 100;
  desenharProcessos();
});
porId('fs').addEventListener('change', desenharProcessos);
addEventListener('hashchange', desenhar);
let diaExibido = hoje();
setInterval(() => {
  if (diaExibido !== hoje()) {
    diaExibido = hoje();
    desenhar();
  }
}, 60000);
/* ---------- Cálculos: índices do Banco Central ---------- */
const reais = (n) =>
    n.toLocaleString('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }),
  comCentavos = (n) =>
    n.toLocaleString('pt-BR', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
function lerFormularioDeParcelas() {
  const inicio = valorDe('pdata'),
    valor = lerNumero(valorDe('pvalor')),
    quantidade = Math.floor(+valorDe('pqtd'));
  if (!inicio || !(valor > 0) || !(quantidade > 0 && quantidade <= 600)) return null;
  return gerarParcelas({
    inicio,
    valor,
    quantidade,
    intervalo: +valorDe('pper'),
    descricao: valorDe('pdesc') || 'Parcela',
  });
}
/* ---------- Cálculos: tela ---------- */
let calculo = null,
  idDoCalculo = null,
  processoDoNovoCalculo = '',
  resultados = [],
  salvamentoPendente = null,
  sequencia = 0;
const linhaDoCalculo = (c) =>
  `<a class="lc" href="#calc-${escapar(c.id)}"><div><strong>${escapar(c.titulo || 'Cálculo sem título')}</strong><div class="m">${processos[c.pid] ? escapar(nomeDoProcesso(processos[c.pid])) + ' · ' : ''}${escapar(c.indice)}${c.mesFim ? ` até ${formatarMes(c.mesFim)}` : ''} · ${plural(c.parcelas.length, 'parcela', 'parcelas')}</div></div><b class="num">${c.total != null ? reais(c.total) : ''}</b></a>`;
function desenharCalculos() {
  const l = Object.values(calculos).sort((a, b) =>
    (b.alterado || '') < (a.alterado || '') ? -1 : 1,
  );
  porId('calcs').innerHTML = l.length
    ? l.map(linhaDoCalculo).join('')
    : '<div class="vazio"><h3>Atualize todas as parcelas de uma vez</h3><p>Cole a lista do Excel ou gere parcelas iguais. O sistema busca os índices no Banco Central, corrige cada parcela, soma juros, multa e honorários e monta a memória de cálculo.</p><button class="pri" data-a="novocalc">Novo cálculo</button></div>';
}
const calculoVazio = () => ({
  titulo: '',
  pid: processoDoNovoCalculo,
  indice: 'IPCA',
  mesFim: '',
  semIni: false,
  juros: '',
  taxa: 1,
  antes: 0,
  jurosDe: 'venc',
  dataJuros: '',
  dataCalc: hoje(),
  multa: 0,
  hon: 0,
  parcelas: [],
});
function sairDoCalculo() {
  if (!calculo) return;
  if (salvamentoPendente) {
    clearTimeout(salvamentoPendente);
    salvamentoPendente = null;
    salvarCalculo(calculo, idDoCalculo);
  }
  calculo = null;
  idDoCalculo = null;
}
function entrarNoCalculo(id) {
  if (calculo && idDoCalculo === id) return;
  if (calculo) sairDoCalculo();
  if (id !== 'novo' && !calculos[id]) {
    porId('v-calc').innerHTML = pronto
      ? '<div class="vazio"><h3>Cálculo não encontrado</h3><a href="#calculos">Ver todos os cálculos</a></div>'
      : '<p class="m">Carregando…</p>';
    return;
  }
  calculo =
    id === 'novo'
      ? calculoVazio()
      : {
          ...calculoVazio(),
          ...JSON.parse(JSON.stringify(semId(calculos[id]))),
        };
  idDoCalculo = id;
  processoDoNovoCalculo = '';
  montarCalculo();
}
const percentual = (n) => (n ? String(n).replace('.', ',') : '');
function montarCalculo() {
  const c = calculo;
  porId('v-calc').innerHTML =
    `<div class="row" style="justify-content:space-between;margin-bottom:16px"><a href="#calculos">Todos os cálculos</a><span class="m" id="cst" role="status">${idDoCalculo === 'novo' ? 'O cálculo é salvo sozinho quando houver parcelas.' : 'Salvo'}</span></div>
 <div class="ed"><div class="pn cfgc"><h3>Dados do cálculo</h3>${campo('ctitulo', 'Título', c.titulo, 'placeholder="Aluguéis em atraso"')}${seletor('cpid', 'Processo', opcoesDeProcesso(c.pid), c.pid)}
 ${seletor(
   'cindice',
   'Índice de correção',
   Object.entries(INDICES).map(([k, v]) => [k, v.nome]),
   c.indice,
 )}${campo('cmesFim', 'Corrigir até o mês', c.mesFim, 'type="month" min="1994-07"')}${caixa('cini', 'Incluir o índice do mês do vencimento, como faz o Banco Central', !c.semIni)}
 ${seletor(
   'cjuros',
   'Juros de mora',
   [
     ['', 'Sem juros'],
     ['legal', 'Taxa Legal (Lei 14.905/2024)'],
     ['fixo', 'Percentual fixo ao mês'],
   ],
   c.juros,
 )}<div id="cjbox" class="sub">${campo('ctaxa', 'Juros simples (% ao mês)', percentual(c.taxa), 'inputmode="decimal"')}${campo('cantes', 'Juros antes de 30/08/2024 (% ao mês)', percentual(c.antes), 'inputmode="decimal" placeholder="0"')}${seletor(
   'cjurosDe',
   'Contar juros a partir',
   [
     ['venc', 'Do vencimento de cada parcela'],
     ['fixa', 'De uma data, como a citação'],
   ],
   c.jurosDe,
 )}${campo('cdataJuros', 'Data inicial dos juros', c.dataJuros, 'type="date"')}${campo('cdataCalc', 'Juros até', c.dataCalc, 'type="date"')}</div>
 <div class="g2">${campo('cmulta', 'Multa (%)', percentual(c.multa), 'inputmode="decimal" placeholder="0"')}${campo('chon', 'Honorários (%)', percentual(c.hon), 'inputmode="decimal" placeholder="0"')}</div><p class="m" id="cind"></p><button data-a="attind">Usar índices mais recentes</button></div>
 <div class="pn"><div class="row" style="justify-content:space-between"><h3>Parcelas</h3><div class="row"><button class="pri" data-a="colaparc">Colar do Excel</button><button data-a="geraparc">Gerar iguais</button><button data-a="addparc">Adicionar uma</button></div></div>
 <p id="cerr" class="bad" role="alert"></p><div class="scroll"><table id="ctab"><thead><tr><th>Vencimento</th><th>Descrição</th><th class="r">Valor</th><th class="r">Fator</th><th class="r">Corrigido</th><th class="r">Juros</th><th class="r">Total</th><th><span class="vh">Remover</span></th></tr></thead><tbody id="cbody"></tbody></table></div><div id="ctot"></div>
 <div class="row" style="margin-top:16px"><button data-a="cprint">Imprimir ou salvar PDF</button><button data-a="ccopia">Copiar para Word ou Excel</button><button data-a="ccsv">Baixar planilha</button><button class="txt bad" data-a="delcalc" style="margin-left:auto">Excluir cálculo</button></div></div></div>`;
  desenharParcelas();
  ajustarCampos();
  recalcular();
}
const ajustarCampos = () => {
  const j = calculo.juros,
    sh = (k, x) => (porId('i-' + k).closest('label').hidden = !x);
  porId('cjbox').hidden = !j;
  sh('ctaxa', j === 'fixo');
  sh('cantes', j === 'legal');
  sh('cdataJuros', calculo.jurosDe === 'fixa');
};
function desenharParcelas() {
  porId('cbody').innerHTML =
    calculo.parcelas
      .map(
        (p, i) =>
          `<tr data-r="${i}"><td><input type="date" data-k="data" value="${escapar(p.data)}" aria-label="Vencimento"></td><td><input data-k="desc" value="${escapar(p.desc)}" aria-label="Descrição"></td><td><input class="r num" data-k="valor" inputmode="decimal" value="${p.valor ? comCentavos(p.valor) : ''}" aria-label="Valor"></td><td class="r num"></td><td class="r num"></td><td class="r num"></td><td class="r num"></td><td><button class="txt x" data-a="delparc" data-i="${i}" aria-label="Remover parcela">×</button></td></tr>`,
      )
      .join('') ||
    '<tr><td colspan="8" class="m vz">Copie as linhas do Excel com data e valor e clique em “Colar do Excel”.</td></tr>';
}
async function recalcular(forca) {
  const c = calculo,
    s = ++sequencia,
    aviso_ = (t) => {
      if (calculo === c) porId('cerr').textContent = t;
    };
  if (!c) return;
  let vi, vl;
  try {
    if (forca || !emMemoria(INDICES[c.indice].serie))
      porId('cind').textContent = 'Buscando índices no Banco Central…';
    vi = await buscarIndice(INDICES[c.indice].serie, forca);
    if (c.juros === 'legal') vl = await buscarIndice(SERIE_TAXA_LEGAL, forca);
  } catch {
    if (calculo === c && s === sequencia) {
      resultados = [];
      mostrarResultados();
      aviso_(
        'Não foi possível buscar os índices no Banco Central. Verifique a internet e clique em “Usar índices mais recentes”.',
      );
    }
    return;
  }
  if (calculo !== c || s !== sequencia) return;
  const u = ultimoMes(vi.v);
  if (!c.mesFim) {
    c.mesFim = u;
    porId('i-cmesFim').value = u;
  }
  porId('i-cmesFim').max = u;
  porId('cind').textContent =
    `${INDICES[c.indice].nome}: último índice divulgado em ${formatarMes(u)}. ${vi.velho || vl?.velho ? 'Sem conexão: usando os índices baixados em ' + formatarData(vi.em) + '.' : 'Fonte: Banco Central, série ' + INDICES[c.indice].serie + '.'}`;
  let m = '';
  try {
    if (c.mesFim > u) throw new ErroDeCalculo('indice', c.mesFim);
    if ((c.juros === 'legal' && !c.dataCalc) || (c.juros && c.jurosDe === 'fixa' && !c.dataJuros))
      throw new ErroDeCalculo('datas', '');
    resultados = atualizarParcelas(c, vi.v, vl?.v);
    if (resultados.some((x) => x?.semJurosAntes))
      m =
        'Há juros anteriores a 30/08/2024, quando a Taxa Legal começou. Esse período está sem juros: informe o percentual em “Juros antes de 30/08/2024”.';
    else if (c.parcelas.some((p) => p.data && p.data.slice(0, 7) > c.mesFim))
      m = 'Parcelas que vencem depois do mês final não foram corrigidas.';
  } catch (x) {
    resultados = [];
    m =
      {
        indice: `O índice de ${formatarMes(x.quando)} ainda não foi divulgado. Escolha um mês anterior em “Corrigir até o mês”.`,
        taxaLegal: `A Taxa Legal de ${formatarMes(x.quando)} ainda não foi divulgada. Escolha uma data anterior em “Juros até”.`,
        moeda: `A parcela de ${formatarData(x.quando)} é anterior ao Real. O cálculo aceita vencimentos a partir de 01/07/1994.`,
        datas: 'Preencha as datas dos juros.',
      }[x.motivo] || 'Não foi possível calcular. Revise os dados.';
  }
  aviso_(m);
  mostrarResultados();
}
const totais = () => totalizar(calculo, resultados);
const resumoDosTotais = () => {
  const t = totais();
  return [
    ['Valor original', t.original],
    ['Valor corrigido', t.corrigido],
    ...(calculo.juros ? [['Juros', t.juros]] : []),
    ...(calculo.multa ? [[`Multa de ${percentual(calculo.multa)}%`, t.multa]] : []),
    ...(calculo.hon ? [[`Honorários de ${percentual(calculo.hon)}%`, t.honorarios]] : []),
    ['Total', t.total],
  ];
};
const formatarFator = (x) =>
  x.fator.toLocaleString('pt-BR', {
    minimumFractionDigits: 7,
  });
function mostrarResultados() {
  document.querySelectorAll('#cbody tr[data-r]').forEach((tr) => {
    const x = resultados[tr.dataset.r],
      t = tr.children;
    t[3].textContent = x ? formatarFator(x) : '';
    t[4].textContent = x ? comCentavos(x.corrigido) : '';
    t[5].textContent = x && calculo.juros ? comCentavos(x.juros) : '';
    t[5].title =
      x && calculo.juros
        ? x.percentual.toLocaleString('pt-BR', {
            maximumFractionDigits: 6,
          }) + '%'
        : '';
    t[6].textContent = x ? comCentavos(x.total) : '';
  });
  porId('ctot').innerHTML = resultados.some(Boolean)
    ? `<dl class="tot">${resumoDosTotais()
        .map(([k, v]) => `<div><dt>${escapar(k)}</dt><dd class="num">${reais(v)}</dd></div>`)
        .join('')}</dl>`
    : '';
}
async function salvarCalculo(c, id0) {
  if (!c.parcelas.length && id0 === 'novo') return;
  const t = calculo === c && resultados.some(Boolean) ? totais().total : null;
  let k = id0;
  if (id0 === 'novo') {
    k = novoId();
    if (calculo === c) {
      idDoCalculo = k;
      history.replaceState(null, '', '#calc-' + k);
      rota = 'calc-' + k;
    }
  }
  const st = (x) => {
    if (calculo === c && porId('cst')) porId('cst').textContent = x;
  };
  st('Salvando…');
  if (
    await tentar(() =>
      gravar('set', 'calculos/' + k, {
        ...JSON.parse(JSON.stringify(c)),
        total: t,
        alterado: new Date().toISOString(),
      }),
    )
  )
    st(
      'Salvo às ' +
        new Date().toLocaleTimeString('pt-BR', {
          hour: '2-digit',
          minute: '2-digit',
        }),
    );
  else st('Não foi salvo');
}
const aoMudar = async () => {
  const c = calculo;
  clearTimeout(salvamentoPendente);
  salvamentoPendente = setTimeout(() => {}, 9e8);
  await recalcular();
  if (calculo !== c) return;
  clearTimeout(salvamentoPendente);
  salvamentoPendente = setTimeout(() => {
    salvamentoPendente = null;
    if (calculo === c) salvarCalculo(c, idDoCalculo);
  }, 900);
};
const adicionarParcelas = (l) => {
  if (!calculo) return;
  calculo.parcelas = [...calculo.parcelas.filter((p) => p.data || p.valor || p.desc), ...l];
  if (calculo.parcelas.length > 2000) {
    calculo.parcelas.length = 2000;
    avisar('O cálculo aceita até 2.000 parcelas.');
  }
  desenharParcelas();
  aoMudar();
};
porId('v-calc').addEventListener('input', (ev) => {
  if (!calculo) return;
  const t = ev.target,
    k = t.dataset.k;
  if (k) {
    const p = calculo.parcelas[t.closest('tr').dataset.r];
    p[k] = k === 'valor' ? centavos(lerNumero(t.value)) || 0 : t.value;
  } else {
    const i = t.id.slice(3);
    if (i === 'ini') calculo.semIni = !t.checked;
    else if (['taxa', 'antes', 'multa', 'hon'].includes(i)) {
      const n = lerNumero(t.value);
      calculo[i] = n > 0 ? n : 0;
    } else calculo[i] = t.value;
    ajustarCampos();
  }
  aoMudar();
});
porId('v-calc').addEventListener('change', (ev) => {
  if (ev.target.dataset.k === 'valor') {
    const v = calculo?.parcelas[ev.target.closest('tr').dataset.r]?.valor;
    if (v) ev.target.value = comCentavos(v);
  }
});
porId('v-calc').addEventListener('paste', (ev) => {
  if (!ev.target.dataset?.k) return;
  const t = ev.clipboardData.getData('text');
  if (!/\n.*\d/.test(t)) return;
  const r = lerParcelas(t);
  if (r.ok.length) {
    ev.preventDefault();
    adicionarParcelas(r.ok);
    avisar(plural(r.ok.length, 'parcela adicionada.', 'parcelas adicionadas.'));
  }
});
const metodologia = () => {
  const c = calculo,
    l = [
      `Correção pelo ${INDICES[c.indice].nome}, série ${INDICES[c.indice].serie} do Banco Central, até ${formatarMes(c.mesFim)}, pelo produto das variações mensais, ${c.semIni ? 'a partir do mês seguinte ao vencimento' : 'incluído o mês do vencimento'}.`,
    ];
  if (c.juros)
    l.push(
      (c.juros === 'legal'
        ? `Juros simples pela Taxa Legal (Lei 14.905/2024 e Resolução CMN 5.171/2024, série 29543)${c.antes ? `, e de ${percentual(c.antes)}% ao mês até 29/08/2024` : ''}`
        : `Juros simples de ${percentual(c.taxa)}% ao mês`) +
        `, contados ${c.jurosDe === 'fixa' ? 'de ' + formatarData(c.dataJuros) + ' ou do vencimento, se posterior' : 'do vencimento de cada parcela'} até ${formatarData(c.dataCalc)}, sobre o valor corrigido.`,
    );
  if (c.multa) l.push(`Multa de ${percentual(c.multa)}% sobre o valor corrigido.`);
  if (c.hon)
    l.push(`Honorários de ${percentual(c.hon)}% sobre a soma de valor corrigido, juros e multa.`);
  return l.join(' ');
};
const tabela = () => {
  const j = calculo.juros,
    mu = calculo.multa;
  return [
    [
      'Vencimento',
      'Descrição',
      'Valor',
      'Fator',
      'Corrigido',
      ...(j ? ['Juros (%)', 'Juros'] : []),
      ...(mu ? ['Multa'] : []),
      'Total',
    ],
    ...calculo.parcelas
      .map((p, i) => [p, resultados[i]])
      .filter((x) => x[1])
      .map(([p, x]) => [
        formatarData(p.data),
        p.desc || '',
        comCentavos(p.valor),
        formatarFator(x),
        comCentavos(x.corrigido),
        ...(j
          ? [
              x.percentual.toLocaleString('pt-BR', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 6,
              }),
              comCentavos(x.juros),
            ]
          : []),
        ...(mu ? [comCentavos(x.multa)] : []),
        comCentavos(x.total),
      ]),
  ];
};
const memoriaEmHtml = () => {
  const t = tabela(),
    p = processos[calculo.pid],
    al = (i) => (i > 1 ? ' style="text-align:right"' : '');
  return `<h1>${escapar(calculo.titulo || 'Memória de cálculo')}</h1>${p ? `<p>Processo ${escapar(p.num)}${p.cliente ? ', ' + escapar(p.cliente) : ''}${p.contraria ? ' x ' + escapar(p.contraria) : ''}</p>` : ''}<table border="1" cellspacing="0" cellpadding="4"><thead><tr>${t[0].map((x, i) => `<th${al(i)}>${escapar(x)}</th>`).join('')}</tr></thead><tbody>${t
    .slice(1)
    .map((l) => `<tr>${l.map((x, i) => `<td${al(i)}>${escapar(x)}</td>`).join('')}</tr>`)
    .join('')}</tbody></table><table class="rs">${resumoDosTotais()
    .map(([k, v]) => `<tr><td>${escapar(k)}</td><td style="text-align:right">${reais(v)}</td></tr>`)
    .join('')}</table><p>${escapar(metodologia())}</p><p>Calculado em ${formatarData(hoje())}.</p>`;
};
function acaoDoCalculo(a, b) {
  if (a === 'novocalc') {
    processoDoNovoCalculo = b.dataset.id || '';
    if (location.hash === '#calc-novo') {
      calculo = null;
      desenhar();
    } else location.hash = 'calc-novo';
    return true;
  }
  if (
    !calculo ||
    ![
      'colaparc',
      'geraparc',
      'addparc',
      'delparc',
      'attind',
      'cprint',
      'ccopia',
      'ccsv',
      'delcalc',
    ].includes(a)
  )
    return false;
  if (a === 'colaparc' || a === 'geraparc') abrirFormulario(a);
  else if (a === 'addparc') {
    const u = calculo.parcelas.at(-1);
    calculo.parcelas.push({
      data: u?.data ? diaNoMes(somarMeses(u.data.slice(0, 7), 1), +u.data.slice(8)) : '',
      valor: u?.valor || 0,
      desc: '',
    });
    desenharParcelas();
    porId('cbody').lastElementChild.querySelector('input').focus();
    aoMudar();
  } else if (a === 'delparc') {
    const i = +b.dataset.i,
      c = calculo,
      [x] = c.parcelas.splice(i, 1);
    desenharParcelas();
    aoMudar();
    avisar('Parcela removida.', async () => {
      if (calculo === c) {
        c.parcelas.splice(i, 0, x);
        desenharParcelas();
        aoMudar();
      }
    });
  } else if (a === 'attind') {
    calculo.dataCalc = hoje();
    porId('i-cdataCalc').value = calculo.dataCalc;
    const c = calculo;
    (async () => {
      try {
        const x = await buscarIndice(INDICES[c.indice].serie, true);
        if (c.juros === 'legal') await buscarIndice(SERIE_TAXA_LEGAL, true);
        if (calculo !== c) return;
        c.mesFim = ultimoMes(x.v);
        porId('i-cmesFim').value = c.mesFim;
      } catch {
        // Sem conexão: recalcular() avisa a pessoa.
      }
      if (calculo === c) aoMudar();
    })();
  } else if (a === 'delcalc') {
    const k = idDoCalculo,
      x = calculos[k] && semId(calculos[k]);
    clearTimeout(salvamentoPendente);
    salvamentoPendente = null;
    calculo = null;
    idDoCalculo = null;
    if (x)
      tentar(() => gravar('delete', 'calculos/' + k)).then(
        (o) => o && avisar('Cálculo excluído.', () => gravar('set', 'calculos/' + k, x)),
      );
    location.hash = 'calculos';
  } else if (!resultados.some(Boolean))
    avisar('Adicione parcelas e confira os dados antes de exportar.');
  else if (a === 'cprint') {
    porId('memoria').innerHTML = memoriaEmHtml();
    print();
  } else if (a === 'ccopia') {
    const tx = [
      ...tabela(),
      [],
      ...resumoDosTotais().map(([k, v]) => [k, comCentavos(v)]),
      [],
      [metodologia()],
    ]
      .map((l) => l.join('\t'))
      .join('\n');
    navigator.clipboard
      .write([
        new ClipboardItem({
          'text/html': new Blob([memoriaEmHtml()], {
            type: 'text/html',
          }),
          'text/plain': new Blob([tx], {
            type: 'text/plain',
          }),
        }),
      ])
      .then(
        () => avisar('Copiado. Cole no Word ou no Excel.'),
        () => avisar('O navegador não permitiu copiar. Use “Baixar planilha”.'),
      );
  } else if (a === 'ccsv')
    baixar({
      filename: 'calculo.csv',
      data:
        '\ufeff' +
        [
          ...tabela(),
          [],
          ...resumoDosTotais().map(([k, v]) => [k, comCentavos(v)]),
          [],
          [metodologia()],
        ]
          .map((l) => l.map(celulaCsv).join(';'))
          .join('\r\n'),
    });
  return true;
}
addEventListener('beforeunload', (ev) => {
  if (salvamentoPendente) {
    ev.preventDefault();
  }
});
/* ---------- Início ---------- */
const mostrarFaixa = (t) => {
  porId('aviso').textContent = t || '';
  porId('aviso').hidden = !t;
};
/** Abre o banco e redesenha a tela a cada mudança em qualquer coleção. */
async function iniciar() {
  try {
    banco = await abrirBanco();
  } catch {
    porId('resumo').textContent = 'Dados indisponíveis.';
    mostrarFaixa('Não foi possível abrir seus dados. Feche e abra o arquivo novamente.');
    return;
  }
  const receber = {
    processos: (registros) => (processos = registros),
    andamentos: (registros) => (andamentos = registros),
    agenda: (registros) => (agenda = registros),
    calculos: (registros) => (calculos = registros),
    config: (registros) => (config = { feriados: registros.geral?.feriados ?? [] }),
  };
  const faltam = new Set(Object.keys(receber));
  for (const [colecao, guardar] of Object.entries(receber)) {
    banco.collection(colecao).onSnapshot(({ docs }) => {
      guardar(Object.fromEntries(docs.map((d) => [d.id, { ...d.data(), id: d.id }])));
      faltam.delete(colecao);
      pronto = faltam.size === 0;
      agendarDesenho();
    });
  }
}

desenhar();
iniciar();
