# Plano — desbloquear Goo e validar corpo inteiro

## Estado (fatos verificados)

- Host: MacBook Air M1, 8 GB, macOS 27.3 (26C5056a); `Metal Support: Metal 4`.
- Vanilla Blender 5.3.1 instalado e funcional neste host (renderizou `estudio/provas/corpo-roupao-estatico.png`). O stack Metal do host funciona.
- Goo 4.1.0 (hash `8457395892be`) sai com 139 em `MTLBackend::metal_is_supported()` durante `WM_init`, antes do Python. Reproduzido 2x (puro e com `TMPDIR` no workspace). Ponto localizado; gatilho indeterminado.
- Goo só expõe `--gpu-backend metal`; não há backend alternativo em macOS (OpenGL vem embutido/deprecado; Blender não publica backend Vulkan para macOS). Nada a instalar resolve o backend.
- Vanilla 4.1 **não** está instalado.
- Meta aberta: importar `cao-corpo-rig.glb` no Goo 4.1, preservar malhas/rig, reconstruir nós pictóricos e validar render estático do corpo inteiro no Goo. Movimento bloqueado até essa validação passar.

## Hipóteses vivas para o 139

- H1: código Metal da era Blender 4.1 (out/2024) incompatível com o stack Metal do macOS 27.x.
- H2: problema específico do build/packaging do Goo.
- H3: contexto de sessão (shell do agente sem sessão GUI/WindowServer) — descartado parcialmente porque a tentativa de UI também não gerou arquivos, mas não provado.

## Fase 0 — Sincronizar pendência (sem novos testes)

Commitar a evidência de host já editada em `direcao/auditoria-corpo-inteiro.md` (Metal 4 / macOS 27.3 + limites de backend) na branch `cao-corpo-inteiro`, autor `lucasdoreac`, push, sem merge.

## Fase 1 — Discriminar o 139 (um teste por autorização, do mais barato)

1. **T1 — Hako executa no Terminal.app (zero instalação).** Mesmo comando de smoke com `TMPDIR` no workspace, numa sessão GUI do usuário. Discrimina H3. Se passar: o contexto do agente é o gatilho e a importação GLB pode prosseguir nesse contexto. Se falhar: H3 eliminada.
2. ~~**T2 — Instalar vanilla Blender 4.1.x**~~ **EXECUTADO (15/12, autorizado): PASSOU.** Vanilla 4.1.1 oficial (`~/Applications/Blender-4.1-LTS.app`) saiu com `exit=0` no mesmo smoke/host; provas em `direcao/goo-smoke.json` e `arte/cao-corpo/goo-smoke.blend`. H1 falsificada; o problema é específico do build/packaging do Goo (H2). Fato novo: Goo é `adhoc, linker-signed` com `Info.plist=not bound`; vanilla tem assinatura com hardened runtime. Causalidade assinatura→crash segue hipótese.
3. ~~**T3 — Outro Mac**~~ **DESCARTADA:** Hako confirmou que não há outro Mac.
4. **T4 — Mantenedor.** Com dump + hash `8457395892be` + evidência de que vanilla 4.1.1 funciona no mesmo host: reportar e perguntar se há build Goo mais novo.

**Portão de decisão:** T2 já definiu o caminho — não é incompatibilidade do host. Pendente decisão de Hako: (a) T4 (reportar ao mantenedor); (b) ambiente intermediário vanilla 4.1.1 para importar o GLB e gerar render estático com rótulo "não é validação Goo" (limitação: sem add-on `hako_npr` nem light groups do Goo, a fidelidade NPR continua sem validação); (c) novo smoke do Goo só com autorização explícita. T1 ficou opcional.

## Fase 2 — Quando o Goo subir (smoke por autorização, saídas novas, originais intactos)

1. Smoke mínimo de importação do `cao-corpo-rig.glb` em cópia/saída nova.
2. Rodar `scripts/goo-corpo-pintado.py` → render estático do corpo inteiro.
3. Revisão visual contra referência (luzes já calibradas: áreas 38/46/52 W, mundo 0.05); iterar nós/materiais.
4. **Portão:** só após revisão estática aprovada → movimento/rig no Goo.

## Fase 3 — Trabalhos paralelos não bloqueados pelo Goo (Blender 5.3.1, rótulo 5.3)

1. Uniformes: refazer com geometria externa de tecido, sem depender da topologia do corpo (`scripts/fbx-uniforme.py` atual recorta/infla a armadura).
2. Rig do robe: armature modifier + pesos na geometria estática existente.
3. Conceito de paintover de corpo inteiro (atualmente só cabeça) — só com direção visual autorizada.

## Próximo passo (15/12, após T2) — proposta aguardando ok

Fato novo: `scripts/goo-corpo-pintado.py` não depende de `hako_npr` nem de light groups (só glTF importer + EEVEE), então roda no vanilla 4.1.1 sem adaptação de nós.

**A — Render estático no vanilla 4.1.1 (rótulo "não é validação Goo")**
1. Parametrizar as saídas do script por variável de ambiente (`CAO_SAIDA_SUFIXO`), padrão inalterado; com `-vanilla41` gera `arte/cao-corpo/cao-corpo-goo-estatico-vanilla41.blend`, `estudio/provas/cao-corpo-goo-estatico-vanilla41.png` e `direcao/cao-corpo-goo-estatico-vanilla41.json`. Nomes do Goo ficam reservados para a validação real.
2. Uma execução: `~/Applications/Blender-4.1-LTS.app` em background com `TMPDIR` no workspace.
3. Conferir: exit 0, JSON com `blender: 4.1.1`, contagem de malhas/ossos igual ao GLB, PNG aberto e revisado visualmente.
4. Registrar na auditoria e commitar (lucasdoreac, `cao-corpo-inteiro`, sem merge).

**B — T4 em paralelo (só rascunho)**
1. Montar `direcao/relato-mantenedor-goo.md`: versão/hash, macOS 27.3/M1, pilha do dump em `metal_is_supported`, assinatura adhoc vs vanilla, prova de que vanilla 4.1.1 roda no mesmo host, pergunta sobre build novo.
2. Hako envia (mensagem a terceiro não sai daqui sem ok).

**C — Portão:** render vanilla aprovado → Fase 3 (uniformes, rig do robe) segue no 5.3.1; validação NPR continua aberta até o Goo subir.

## Regras mantidas

- Não apagar artefatos; não alterar apps instalados; uma reprodução por autorização.
- Commit como `lucasdoreac`, push só de `cao-corpo-inteiro`, sem merge.
- Fatos vs hipóteses registrados em `direcao/`; nada alegado sem arquivos verificáveis.