# Diretrizes para Agentes de Código (AGENTS.md)

Este documento define as regras obrigatórias de controle de versão, fluxo de trabalho e convenções de código que devem ser seguidas ao atuar neste repositório.

## 1. Fluxo de Branches e Segurança (Git)

O repositório utiliza três branches principais com papéis rígidos:

- **`dev`**: Branch principal de desenvolvimento e integração.
- **`homolog`**: Ambiente de validação (recebe código apenas via PR de `dev`).
- **`main`**: Versão estável de produção (recebe código apenas via PR de `homolog`).

### Regras Obrigatórias para o Agente:

1. **NUNCA faça commit ou push diretamente nas branches `main` ou `homolog`.**
2. Antes de iniciar qualquer alteração, verifique a branch atual (`git branch`). Certifique-se de estar na branch **`dev`** ou crie uma branch de trabalho curta a partir dela (ex: `feat/nome-da-tarefa` ou `fix/nome-do-erro`).
3. **Promoções e Merges:** Não realize merges entre `dev` -> `homolog` ou `homolog` -> `main` de forma autônoma, a menos que seja explicitamente solicitado pelo usuário. Quando autorizado, utilize **merge sem squash** (`git merge --no-ff`) para preservar o histórico de commits.
4. **Push:** Sempre que finalizar os commits na branch de trabalho ou na `dev`, você pode executar `git push` (ou `git push -u origin <branch>` se for uma branch nova), desde que não viole a Regra 1.

---

## 2. Padrão de Commits

Consulte o arquivo `CONTRIBUTING.md` para detalhes completos. Todo commit criado pelo agente **deve** seguir estritamente o padrão abaixo:

- **Formato:** `tipo(escopo): descrição`
- **Idioma:** Português (Brasil).
- **Gramática:** A descrição deve começar com um **verbo no infinitivo** (ex: _adicionar, corrigir, ajustar, simplificar_) e **não** deve terminar com ponto final.
- **Atomicidade:** Faça apenas uma mudança lógica por commit.
- **Corpo e Rodapé:** Utilize o corpo do commit para explicar o _motivo_ ou o _impacto_ da mudança quando o título não for suficiente. Para mudanças incompatíveis (breaking changes), adicione `!` após o tipo/escopo (ex: `feat(editor)!: ...`) e descreva a migração no rodapé com `BREAKING CHANGE:`.

### Tipos Permitidos e Escopos Comuns:

- **`feat`**: Nova funcionalidade (`feat(diagrama): permitir arrastar entidades`)
- **`fix`**: Correção de bug ou comportamento (`fix(diagrama): evitar conexões atrás dos cartões`)
- **`docs`**: Alterações apenas na documentação (`docs(git): atualizar fluxo de promoção`)
- **`style`**: Formatação, espaços ou estilo sem alterar lógica (`style(css): padronizar indentação`)
- **`refactor`**: Reorganização de código sem mudar comportamento (`refactor(editor): simplificar criação de campos`)
- **`test`**: Adição ou ajuste de testes (`test(simulacao): cobrir referência obrigatória`)
- **`chore`**: Manutenção, dependências ou configs (`chore(git): atualizar regras do gitignore`)

_Escopos sugeridos:_ `diagrama`, `editor`, `simulacao`, `git`, `ui`, `db`.

---

## 3. Boas Práticas de Execução

- **Validação:** Antes de realizar o commit, verifique o `git status` e o `git diff` para garantir que nenhum arquivo temporário, credencial ou alteração não relacionada foi incluída por engano.
- **Idioma de Resposta:** Comunique-se com o usuário sempre em Português (Brasil), explicando de forma clara os commits realizados e a branch utilizada.
