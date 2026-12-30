# Metodologia

## Prazos

- **Diário eletrônico:** a publicação é o dia útil seguinte à disponibilização, e a contagem começa no dia útil seguinte à publicação (CPC, art. 224, §§ 2º e 3º).
- **Dias úteis** excluem sábados, domingos e feriados (CPC, art. 219). **Dias corridos** contam todos, mas o vencimento sem expediente é prorrogado.
- **Suspensão** de 20/12 a 20/01, inclusive (CPC, art. 220). Pode ser desligada, pois há exceções.
- **Feriados** nacionais e, se marcado, os da Justiça Federal (Lei 5.010/1966). Os demais são cadastrados pelo usuário.
- **Carnaval, Semana Santa e Corpus Christi** contam como dias normais quando não foram cadastrados, e o programa avisa. A escolha é deliberada: antecipar um vencimento é mais seguro do que adiá-lo.

Publicação durante a suspensão: o programa considera 21/01, ou o dia útil seguinte, como primeiro dia do prazo.

A citação pelo Domicílio Judicial Eletrônico tem regra própria de início e ainda não é calculada.

## Correção monetária

Segue a Calculadora do Cidadão, do Banco Central: produto das variações mensais, com o mês inicial e o final incluídos e fator de 7 casas decimais. É possível começar no mês seguinte ao vencimento.

Séries do SGS: IPCA 433, INPC 188, IGP-M 28655, IGP-DI 190, IPCA-E 10764, IPC-Brasil 191 e IPC-SP 193.

## Juros

- **Taxa Legal** (Lei 14.905/2024 e Resolução CMN 5.171/2024, série 29543): juros simples desde 30/08/2024, proporcionais aos dias corridos do mês, sem o dia final e com 6 casas decimais.
- **Percentual fixo:** meses completos mais dias divididos por 30, em juros simples.
- Antes de 30/08/2024 o usuário informa o percentual. O programa avisa quando esse período ficar sem juros.

Juros e multa incidem sobre o valor corrigido; honorários, sobre a soma de corrigido, juros e multa.

## Comparação com a calculadora oficial

Consultas feitas em 29/12/2026, repetidas nos testes automáticos:

| Cálculo | Período | Fator ou percentual | Resultado |
| --- | --- | --- | --- |
| IPCA sobre R$ 1.500,00 | 03/2024 a 11/2026 | 1,1277561 | R$ 1.691,63 |
| IPCA sobre R$ 1.500,00 | 07/2025 a 11/2026 | 1,0576211 | R$ 1.586,43 |
| IGP-M sobre R$ 987,65 | 01/2023 a 11/2026 | 1,0847145 | R$ 1.071,32 |
| Taxa Legal | 30/08/2024 a 31/08/2024 | 0,019526% | |
| Taxa Legal | 15/10/2025 a 20/12/2026 | 10,798811% | |
| Taxa Legal | 05/11/2026 a 25/11/2026 | 0,499722% | |
