# Causa Aberta

[![Verificar](https://github.com/dan-gomes/causa-aberta/actions/workflows/verificar.yml/badge.svg)](https://github.com/dan-gomes/causa-aberta/actions/workflows/verificar.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-2d56d8)](LICENSE)

Gestão de processos, prazos e cálculos judiciais para advogados. É um único arquivo HTML: abre com dois cliques, não tem servidor nem cadastro, e grava os dados em uma pasta do seu computador.

*An offline-first case manager for Brazilian lawyers: a single HTML file, no server, data stays on your machine.*

![Agenda com calendário, prazos, audiências e tarefas](docs/imagens/agenda.png)

## O que faz

- **Processos:** cadastro em lote pelo número CNJ, com tribunal e ano identificados e dígito verificador conferido.
- **Andamentos:** cole o texto copiado do PJe, e-SAJ ou eproc; as datas são separadas e os repetidos, ignorados.
- **Prazos:** contagem em dias úteis ou corridos, com feriados, suspensão de 20/12 a 20/01 e publicação no diário eletrônico.
- **Cálculos:** correção de várias parcelas de uma vez por IPCA, INPC, IGP-M, IGP-DI, IPCA-E, IPC-Brasil ou IPC-SP, com Taxa Legal (Lei 14.905/2024) ou juros fixos, multa e honorários, e memória de cálculo para imprimir.
- **Conferência:** mostra há quanto tempo cada processo não é consultado.
- **Saída livre:** backup em JSON, planilha CSV e calendário ICS.

![Cálculo de atualização de parcelas](docs/imagens/calculo.png)

## Como usar

1. Baixe `causa-aberta.html` na [versão mais recente](https://github.com/dan-gomes/causa-aberta/releases/latest).
2. Abra no Microsoft Edge ou no Google Chrome, em um computador e com o navegador atualizado. O Chromium 153 fecha sozinho ao reabrir a pasta de dados; as versões 159 e 161 foram testadas.
3. Escolha uma pasta para os dados, ou clique em **Ver demonstração** para experimentar com dados fictícios.

Os dados ficam em `dados-processos.json`, com uma cópia por dia de uso na subpasta `backups`. **O arquivo não é criptografado**: proteja o computador com senha e copie a pasta para outro lugar com frequência.

## Privacidade

Seus dados não são enviados a ninguém. A única conexão permitida é com a [API de dados abertos do Banco Central](https://dadosabertos.bcb.gov.br/), para baixar índices, e ela leva apenas o número da série e o período. A regra é imposta ao navegador por uma [política de segurança de conteúdo](docs/arquitetura.md#segurança) dentro do próprio arquivo.

## Limites

- Não consulta os tribunais nem envia alertas: os andamentos são colados por você.
- Feriados estaduais, municipais e do tribunal precisam ser cadastrados.
- É para uma pessoa por vez. Não há login nem permissões.
- **É um apoio, não substitui a conferência.** Confirme todo prazo na certidão e no calendário do tribunal, e todo cálculo com a decisão. O programa vem sem garantia, nos termos da licença.

O projeto não tem vínculo com o CNJ, o Banco Central ou qualquer tribunal. As regras de cálculo e as comparações com resultados oficiais estão em [docs/metodologia.md](docs/metodologia.md).

## Desenvolvimento

As telas usam React com TypeScript; as regras de prazo e de cálculo não dependem delas. O Node.js só é necessário para desenvolver, na versão 22.18 ou mais recente.

```sh
npm install
npm run dev        # abre com atualização automática
npm run build      # gera dist/causa-aberta.html
npm test           # regras de prazo, correção e leitura de textos
npx playwright install chromium
npm run test:tela  # fluxos completos no navegador
```

Veja [como contribuir](CONTRIBUTING.md) e a [arquitetura](docs/arquitetura.md).

## Próximos passos

- Reconhecer andamentos de mais tribunais.
- Correção por TR, poupança, Selic e CDI.
- Calendários de feriados por tribunal, mantidos pela comunidade.
- Criptografia opcional do arquivo de dados.

## Licença

[MIT](LICENSE).
