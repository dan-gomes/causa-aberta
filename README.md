# Causa Aberta

[![Verificar](https://github.com/dan-gomes/causa-aberta/actions/workflows/verificar.yml/badge.svg)](https://github.com/dan-gomes/causa-aberta/actions/workflows/verificar.yml)
[![Licença MIT](https://img.shields.io/badge/licen%C3%A7a-MIT-2d56d8)](LICENSE)

Gestão de processos, prazos e cálculos judiciais para advogados. Programa para Windows, Mac e Linux, sem servidor nem cadastro: os dados ficam só no seu computador, protegidos por senha e criptografia.

*An offline-first, encrypted case manager for Brazilian lawyers, for Windows, macOS and Linux.*

![Agenda com calendário, prazos, audiências e tarefas](docs/imagens/agenda.png)

## O que faz

- **Processos:** cadastro em lote pelo número CNJ, com tribunal e ano identificados e dígito verificador conferido.
- **Andamentos:** cole o texto copiado do PJe, e-SAJ ou eproc; as datas são separadas e os repetidos, ignorados.
- **Prazos:** contagem em dias úteis ou corridos, com feriados, suspensão de 20/12 a 20/01 e publicação no diário eletrônico.
- **Cálculos:** correção de várias parcelas de uma vez por IPCA, INPC, IGP-M, IGP-DI, IPCA-E, IPC-Brasil ou IPC-SP, com Taxa Legal (Lei 14.905/2024) ou juros fixos, multa e honorários, e memória de cálculo para imprimir.
- **Conferência:** mostra há quanto tempo cada processo não é consultado.
- **Saída livre:** backup em JSON, planilha CSV e calendário ICS.

![Cálculo de atualização de parcelas](docs/imagens/calculo.png)

## Instalar

| Sistema | Baixar | Como abrir na primeira vez |
| --- | --- | --- |
| Windows 10 ou 11 | [Instalador](https://github.com/dan-gomes/causa-aberta/releases/latest/download/Causa-Aberta-Windows.exe) | O Windows avisa que o editor é desconhecido: clique em **Mais informações** e em **Executar assim mesmo**. O atalho aparece na área de trabalho. |
| Mac | [Imagem de disco](https://github.com/dan-gomes/causa-aberta/releases/latest/download/Causa-Aberta-Mac.dmg) | Arraste para Aplicativos e abra. Quando o Mac recusar, vá em **Ajustes do Sistema > Privacidade e Segurança** e clique em **Abrir Mesmo Assim**. |
| Ubuntu, Debian e Mint | [Pacote .deb](https://github.com/dan-gomes/causa-aberta/releases/latest/download/Causa-Aberta-Linux.deb) | Abra com o instalador de programas. O atalho aparece no menu. |
| Outros Linux | [AppImage](https://github.com/dan-gomes/causa-aberta/releases/latest/download/Causa-Aberta-Linux.AppImage) | Permita a execução do arquivo e abra. |

Os avisos aparecem porque o projeto ainda não tem certificado pago de assinatura. Baixe sempre por esta página. Para conferir o arquivo, compare-o com [SHA256.txt](https://github.com/dan-gomes/causa-aberta/releases/latest/download/SHA256.txt).

Na primeira vez, crie uma senha e **guarde a chave de recuperação fora do computador**. Sem as duas, ninguém consegue recuperar os dados.

### Versão em HTML

Para experimentar sem instalar, baixe [causa-aberta.html](https://github.com/dan-gomes/causa-aberta/releases/latest/download/causa-aberta.html), abra no Chrome ou no Edge atualizado e clique em **Ver demonstração**. Ela também serve para usar de verdade, em uma pasta que você escolhe, mas **sem senha nem criptografia**. Para levar esses dados ao programa instalado, use **Configurações > Backup e exportação**.

## Segurança e privacidade

- O arquivo de dados é criptografado com AES-256-GCM, e a senha nunca é gravada.
- O programa bloqueia quando fica sem uso e quando o computador é suspenso ou bloqueado.
- Cópias diárias criptografadas, com a opção de mantê-las também em pendrive, HD externo ou pasta de nuvem.
- Seus dados não são enviados a ninguém. O programa só se conecta ao [Banco Central](https://dadosabertos.bcb.gov.br/), para baixar índices, e ao GitHub, para procurar atualizações.

O que isso protege e o que não protege está em [SECURITY.md](SECURITY.md).

## Limites

- Não consulta os tribunais nem envia alertas: os andamentos são colados por você.
- Feriados estaduais, municipais e do tribunal precisam ser cadastrados.
- É para uma pessoa por vez, em um computador. Não sincroniza entre aparelhos.
- No Mac e no pacote .deb, o programa avisa que há versão nova, mas a instalação é manual.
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
npm run test:tela  # fluxos completos da versão em HTML

npm run programa       # abre o programa instalável, com dados separados dos reais
npm run test:programa  # senha, bloqueio, backup e isolamento
npm run instalador     # gera o instalador do sistema em que você está
```

Veja [como contribuir](CONTRIBUTING.md) e a [arquitetura](docs/arquitetura.md).

## Próximos passos

- Reconhecer andamentos de mais tribunais.
- Correção por TR, poupança, Selic e CDI.
- Calendários de feriados por tribunal, mantidos pela comunidade.
- Certificados de assinatura para Windows e Mac.

## Licença

[MIT](LICENSE).
