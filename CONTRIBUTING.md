# Como contribuir

Advogados e programadores são bem-vindos. Relatos de prazos ou cálculos divergentes são tão úteis quanto código.

## Regra principal

**Nunca envie dados reais de clientes**, em issues, testes, imagens ou commits. Troque nomes, números de processo e valores por dados inventados. Se enviar algo por engano, avise pelo canal descrito em [SECURITY.md](SECURITY.md): apagar o arquivo não o remove do histórico.

## Alterar uma regra de prazo ou de cálculo

1. Indique o fundamento: lei, resolução ou metodologia oficial.
2. Escreva em `testes/` um caso com o resultado esperado e a origem dele.
3. Atualize [docs/metodologia.md](docs/metodologia.md).

Na dúvida entre duas interpretações, o programa deve avisar o usuário em vez de escolher em silêncio, porque um prazo calculado a mais causa prejuízo irreversível.

## Reconhecer andamentos de outro tribunal

Acrescente em `testes/leitura.test.ts` um trecho anonimizado com o mesmo formato e ajuste `src/nucleo/andamentos.ts`.

## Antes de abrir o pull request

```sh
npm run format && npm run lint && npm test && npm run test:tela
```

Os testes de tela usam o Chromium do Playwright. Para usar outro navegador instalado, informe o caminho em `NAVEGADOR`.

- Código, textos e commits em português.
- React é a única dependência embutida no programa. Outra exige justificativa; ferramentas de desenvolvimento também.
- Nada de `dangerouslySetInnerHTML` ou `innerHTML` com texto do usuário ou de fora.
- Regras de prazo e de cálculo ficam em `src/nucleo/`, sem React.

## Convivência

Trate as pessoas com respeito e critique o código, não quem o escreveu. Assédio e discriminação levam à remoção do conteúdo e, se preciso, ao bloqueio.
