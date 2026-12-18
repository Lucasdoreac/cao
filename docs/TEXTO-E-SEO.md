# Texto e busca do site do CAO

## Resultado do crivo-ia

“9 de 9 casos de dado pessoal com o resultado certo, inclusive números que parecem CPF e não são.”

Em 18/12/2026, o teste marcou os sete casos com dados pessoais e deixou passar os dois
identificadores comuns. Para repetir, rode `python3 provas/dados_pessoais.py` no repositório
do crivo-ia. A página só poderá citar uma medida de latência depois de uma prova específica.
[Prova dos nove casos](https://github.com/Lucasdoreac/crivo-ia/blob/c99cd8603c422f9f114b5072c1b815d6d31740fd/provas/dados_pessoais.py).

## Indexação de /cao/

A configuração atual permite indexação de `/cao/`. A primeira página tem canônico próprio
e consta no sitemap. O `robots.txt` permite a leitura e o erro 404 usa `noindex`.
A decisão sobre o papel de `/cao/` na busca continua com o Hako.
