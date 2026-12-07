<!-- bloco-saas-standards v11 — início (copiado do saas-standards; não editar à mão). ADICIONADO no topo do CLAUDE.md do repo; o conteúdo local continua abaixo. -->
Este repositório segue os padrões de `saas-standards` (fonte única da verdade).
**Em conflito entre este bloco e o conteúdo local abaixo, o bloco vence** (ex.: fluxo, PR, revisão, merge).

- **Fluxograma primeiro:** toda feature nova **ou mudança de comportamento** passa pelo fluxograma antes do design. Depois: pesquisa → protótipo em HTML → código. O fluxograma é fluxo/dados/conexões/toques, não visual.
- **Git é a única via de escrita em produção;** MCP é leitura/rascunho.
- **Tudo por PR em português, com revisor independente; nunca push na `main`.** Quem dá o merge é o **orquestrador** (sessão do `saas-standards`), com a CI verde; PR que apaga dado em produção precisa do ok do Jean antes. Esta sessão abre o PR e para; não mergeia.
- **Alinhamento perfeito:** o PR escreve a doc no estado de **depois do merge** ("saiu", "concluída", nunca "aberto" sobre si mesmo); o último PR de um trabalho fecha tudo; Issues e índice são atualizados logo depois do merge.
- **Transversal é ADR; local é DEC; ADR vence DEC.**
- **Banco:** mora no projeto de cada um no Dokploy, no Postgres do modelo "n8n with Postgres", num banco separado do banco do n8n (ADR 0012). **Sem Supabase.** Mudança de banco só por plano aprovado — não migre nem adapte por conta própria.
- **Tarefas do Jean:** a lista única do que o Jean faz à mão é a Issue "Tarefas do Jean" do `saas-standards` (saas-standards#2, ADR 0015); só o orquestrador escreve nela. A sessão não mantém lista própria: termina cada resultado com "O que o Jean faz à mão", só o obrigatório, passo a passo.
- **GitHub Actions econômico (ADR 0016):** todo workflow de PR com `concurrency` e `cancel-in-progress` (a publicação e a cópia não cancelam), `timeout-minutes`, `paths` nos testes pesados (os de tela só quando mexe em tela; PR só de `docs/` roda só a conferência leve), o leve antes do pesado, cache, só `ubuntu-latest` e rotina agendada no mínimo necessário.
- **Recurso compartilhado: pare e pergunte.** Qualquer coisa que não seja só deste site (servidor, automações, banco, formulários que chamam o sistema) é transversal; confira no repositório privado do sistema antes de mexer.
<!-- bloco-saas-standards v11 — fim -->

# Instruções para o Claude neste repositório

**Tudo aqui é público.** Este repositório é o site do Toada no GitHub Pages, que no começo é o próprio app em HTML.

- Nada interno: nenhuma senha, token, chave, endereço de servidor que não seja público, nem dado de usuário.
- Documentos, decisões, Issues, n8n e SQL ficam no repositório privado `BlushingMoonlight/toada-sistema`. As regras de
  trabalho (PR em português, nunca na `main`, primeiro o fluxo e depois o design) estão no `CLAUDE.md` de lá.
- Toda entrega é um pull request em português. Nunca faça merge nem push direto na `main`: esta sessão abre o PR, roda
  o `verificar_design.mjs`, abre um revisor independente e para. O Merge é do orquestrador, com a CI verde.
- Issues não ficam aqui.
- O endereço da API (o n8n) nunca fica escrito aqui: o `assets/config.js` fica com `api: ''`, e a Action "Publicar o
  site" grava o endereço do segredo `N8N_URL` só no que vai para o Pages (DEC-128 do `toada-sistema`). O
  `verificar_design.mjs` recusa endereço de servidor em qualquer arquivo.
- Se um PR daqui depende de um PR do `toada-sistema`, a ordem do Merge vai escrita na descrição.
- A conta das metas do `app/motor.js` é a mesma do servidor (`toada.calcular_metas` no `toada-sistema`, DEC-174). Mudou
  a conta: o `scripts/conferir_motor.mjs` acusa, e o PR vira par com um SQL novo no `toada-sistema`; depois do par, grave
  a conta nova com `node scripts/conferir_motor.mjs --gravar`.

## Sistema de design (Fase 2)

- `assets/design/tokens.css` é a **única** fonte de cores, tamanhos de fonte, espaços, raios, sombras e tempos. Os
  outros arquivos só usam `var(--...)`.
- `assets/design/componentes.css` e a página `prototipo/componentes/` mostram cada componente em todos os estados.
- Antes de abrir um PR: `node scripts/verificar_design.mjs`. A Action "Verificar design" roda o mesmo em todo PR.
- Uma ação principal por tela (`.botao--principal`). O dia da semana vem de `data-data`, nunca escrito à mão.
- Protótipos em `prototipo/` com `<meta name="robots" content="noindex, nofollow">`, só com dados inventados.
