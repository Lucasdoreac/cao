# Propostas de texto e busca para os repositórios públicos

Levantamento de 12/12/2026, só leitura: `gh repo view`, `gh api`, as cópias locais em
`~/gh-personal/repos/<nome>` e as páginas publicadas lidas com `curl`. Nada foi editado nem
publicado fora desta cópia. Cada item diz o que está lá hoje, o que mudar e por quê.

## O que vale para os quatro repositórios

| Situação hoje | Proposta |
|---|---|
| Nenhum dos quatro tem tópicos no GitHub. | Pôr tópicos (lista em cada seção). É o que a busca do GitHub usa para agrupar repositórios. |
| As páginas dos três projetos não têm JSON-LD. | Um bloco `SoftwareSourceCode` por página, igual ao que o `hako-3d` já traz no `index.html` (nome, descrição, repositório, Python 3.11, licença MIT, autor). |
| As três páginas usam a mesma imagem de compartilhamento (`og/home.png`, do site principal). | Uma imagem 1200 × 630 por projeto, com o nome e o número medido dele. Quem recebe o link vê de que projeto se trata. |
| As três páginas não têm `og:url`, `og:type`, `og:locale`, `og:image:alt`, `twitter:image` nem `twitter:image:alt`. | Acrescentar. Sem `og:url`, um link com parâmetro vira outro endereço no compartilhamento; sem `alt`, quem usa leitor de tela não sabe o que a imagem mostra. |
| Cada projeto tem duas páginas: `/trabalho/<nome>/` (no site principal, com canonical próprio) e `/<nome>/` (página do repositório). Só a primeira está no `sitemap.xml`. | Decidir o papel de cada uma e ligar uma à outra no topo. Sugestão: `/<nome>/` como ficha técnica (rodar, regras, limites) e `/trabalho/<nome>/` como estudo de caso; as duas no sitemap. |
| A descrição do `pyproject.toml` usa termos que o README já trocou por texto simples ("motor determinístico", "invariantes", "barreira humana", "trilha criptográfica"). | Usar a mesma frase da descrição do GitHub, que já está em texto simples (frases em cada seção). |

## escudo-mcp

Hoje: descrição "Auditor de segurança para servidores MCP, segredos e publicação, com saída
SARIF 2.1.0"; página <https://lucasdoreac.github.io/escudo-mcp/>; licença MIT; README claro, com
regras, números e limites.

- **Tópicos:** `mcp`, `model-context-protocol`, `security`, `secrets-detection`, `sarif`,
  `static-analysis`, `python`, `portugues`.
- **README:**
  - Logo depois da primeira frase, dizer para quem é: "Para quem publica código, configurações de
    agentes ou servidores MCP e quer conferir a pasta antes de enviar."
  - O CI do `hako-3d` já usa
    `uvx --from git+https://github.com/Lucasdoreac/escudo-mcp escudo-mcp auditar .`.
    Pôr esse jeito de rodar em "Rodar", antes do `PYTHONPATH=src`: é o caminho de quem não clona
    o repositório.
  - Um exemplo de saída em texto (três ou quatro linhas, com o segredo mascarado), para mostrar o
    que a pessoa vai ver.
  - O item "Licença" está dentro de "Limites". Mover para uma seção própria no fim.
- **`pyproject.toml`:** trocar "publicação segura em pipelines de CI" pela descrição do GitHub.
- **Página:** `title` "escudo-mcp · Hako" diz pouco a quem chega por busca. Sugestão:
  "escudo-mcp · confere segredos e configurações MCP antes de publicar".

## crivo-ia

Hoje: descrição "Avaliação determinística e portão de regressão para sistemas de IA"; página
<https://lucasdoreac.github.io/crivo-ia/>; licença MIT.

- **Descrição (mais simples):** "Confere respostas de IA com regras fixas (formato, dado pessoal,
  tempo e custo) e acusa o que piorou desde a rodada anterior." É a frase que a própria página já
  usa.
- **Tópicos:** `llm`, `llm-evaluation`, `regression-testing`, `ai-safety`, `pii-detection`,
  `claude`, `python`, `portugues`.
- **README:**
  - A página mostra "9 de 9 casos de dado pessoal certos (7 acusados, 2 números comuns
    ignorados)", e o README não cita esse número. Pôr na tabela "O que foi medido", com a data.
  - Dizer para quem é: "Para quem coloca uma IA para responder clientes ou gerar dados e precisa
    saber, a cada mudança, se ela piorou."
  - "Portão de regressão" e "baseline" aparecem na descrição e na opção `--baseline`. Explicar uma
    vez em português: "comparar com a rodada anterior e barrar se piorou".
  - Mover "Licença" de "Limites" para uma seção própria.
- **`pyproject.toml`:** trocar "Motor determinístico de avaliação, invariantes e portão de
  regressão" pela descrição nova.
- **Página:** `title` sugerido: "crivo-ia · confere respostas de IA e acusa o que piorou".

## trilha-controle

Hoje: descrição "Execução idempotente com aprovação humana e trilha de auditoria SHA-256";
página <https://lucasdoreac.github.io/trilha-controle/>; licença MIT.

- **Descrição (mais simples):** "Roda um plano em etapas, para antes do passo arriscado até uma
  pessoa aprovar com a chave SSH e anota tudo numa trilha que acusa adulteração."
- **Tópicos:** `human-in-the-loop`, `audit-log`, `ssh-signatures`, `idempotency`, `ai-agents`,
  `tamper-evident`, `python`, `portugues`.
- **README:**
  - O número dos testes diz "24 testes com a fonte local do Harness²", sem data, enquanto os
    outros dois README trazem a data. Pôr a data e dizer quantos rodam sem o Harness².
  - Dizer para quem é: "Para quem deixa um agente ou um roteiro agir sozinho, mas quer que apagar,
    publicar ou pagar só aconteça depois de uma pessoa assinar."
  - Mover "Licença" de "Limites" para uma seção própria.
- **`pyproject.toml`:** trocar "barreira humana e trilha criptográfica" pela descrição nova.
- **Página:** `title` sugerido: "trilha-controle · aprovação humana assinada antes do passo
  arriscado".

## lucasdoreac.github.io

Hoje: o site publicado sai da branch `gh-pages` (origem *legacy*), e está bom em busca: `title`,
`description`, canonical, Open Graph com tamanho da imagem, cartão do Twitter, JSON-LD `Person`,
`robots.txt` e `sitemap.xml`. Já a branch `main` está desatualizada:

- a descrição do repositório é "My personal portfolio website", em inglês, e o campo *Website*
  está vazio;
- o `README.md` da `main` descreve o site antigo (HTML, Tailwind, Font Awesome) e mistura seções
  em inglês;
- o `index.html` da `main` começa com a linha "[Previous HTML content remains the same until
  Projects section]" e lista projetos antigos. Quem abre o repositório pelo GitHub vê esse
  arquivo, não o site publicado;
- a `main` guarda `.sober` e `.personal-dev-harness.json`, de ferramentas que saíram do Mac em
  09/12/2026.

Propostas:

- **Descrição:** "Site de Lucas Dórea Cardoso (Hako): Segurança digital, IA e Sistemas, com os
  projetos e o currículo." **Website:** <https://lucasdoreac.github.io/>.
- **Tópicos:** `portfolio`, `github-pages`, `personal-website`, `portugues`.
- **README novo**, curto: o que é o site, onde ele é publicado (branch `gh-pages`), como rodar no
  computador, onde ficam as páginas de cada projeto e a licença. Hoje não há licença no
  repositório; o Hako decide se o código do site entra em MIT.
- **Decidir o papel da `main`:** ou ela passa a ter o código que gera a `gh-pages`, ou o README
  avisa no topo que o site publicado está na `gh-pages`. Precisa da decisão do Hako, porque muda
  o que o GitHub mostra como página inicial do repositório.
- **Busca:** acrescentar ao `robots.txt` da raiz a linha
  `Sitemap: https://lucasdoreac.github.io/hako-3d/sitemap.xml` quando o `hako-3d` for publicado
  (os buscadores ignoram o `robots.txt` de subpasta) e pôr no `sitemap.xml` as três páginas
  `/<nome>/` dos projetos, que hoje não estão em nenhum sitemap.
- **JSON-LD:** acrescentar `jobTitle` só se o Hako escolher um título que ele assine; e ligar a
  pessoa aos três projetos com `SoftwareSourceCode`, como no `hako-3d`.

## Fica para o hako-3d

- A imagem `public/og.jpg` mostra o parágrafo antigo da primeira tela ("Construo sistemas de IA
  que param, conferem e pedem licença antes de agir."). O título continua o mesmo. Refazer a
  captura quando o texto for aprovado (precisa do Chrome; não foi feito agora para não disputar
  memória com a medição).
- O canonical do `hako-3d` aponta para ele mesmo, e o conteúdo repete boa parte da página
  inicial de `lucasdoreac.github.io`. Se ele virar o site principal, o canonical e o sitemap
  mudam junto.
