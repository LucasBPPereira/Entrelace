# Guia de Contribuição

Este documento define as convenções de commit e o fluxo de branches utilizados no projeto.

## Padrão de Commits

Utilize o formato `tipo(escopo): descrição` em português (Brasil):

- **Tipo:** Obrigatório (consulte a tabela abaixo).
- **Escopo:** Opcional, mas recomendado para indicar a área afetada (ex: `diagrama`, `editor`, `simulacao`, `git`).
- **Descrição:** Comece com um **verbo no infinitivo** (ex: _adicionar_, _corrigir_) e **não** use ponto final.
- **Atomicidade:** Registre apenas uma mudança lógica por commit.
- **Corpo e Rodapé:** Use o corpo da mensagem para explicar o motivo ou o impacto quando o título não for suficiente. Para mudanças incompatíveis (ex: alteração no formato de modelos exportados), adicione `!` antes dos dois-pontos (ex: `feat(editor)!: alterar estrutura de exportação`) e descreva a migração no rodapé com `BREAKING CHANGE:`.

| Tipo       | Quando usar                                       | Exemplo                                            |
| ---------- | ------------------------------------------------- | -------------------------------------------------- |
| `feat`     | Nova funcionalidade                               | `feat(diagrama): permitir arrastar entidades`      |
| `fix`      | Correção de comportamento ou bug                  | `fix(diagrama): evitar conexões atrás dos cartões` |
| `docs`     | Alteração apenas na documentação                  | `docs(git): documentar fluxo de promoção`          |
| `style`    | Formatação de código sem impacto visual ou lógico | `style(css): padronizar indentação`                |
| `refactor` | Reorganização interna sem mudar comportamento     | `refactor(editor): simplificar criação de campos`  |
| `test`     | Criação ou ajuste de testes                       | `test(simulacao): cobrir referência obrigatória`   |
| `chore`    | Manutenção de arquivos, dependências e configs    | `chore(git): atualizar regras de exclusão`         |

## Fluxo de Branches

| Branch    | Papel                                                                 |
| --------- | --------------------------------------------------------------------- |
| `dev`     | Desenvolvimento contínuo e integração de funcionalidades e correções. |
| `homolog` | Ambiente de validação das entregas promovidas de `dev`.               |
| `main`    | Versão estável de produção, atualizada após aprovação em `homolog`.   |

### Regras de Promoção

1. Realize as alterações diretamente em `dev` ou em uma branch curta criada a partir dela (ex: `feat/nome` ou `fix/nome`).
2. Com o conjunto pronto para validação, abra um Pull Request (PR) de `dev` para `homolog`.
3. Caso encontre problemas na homologação, corrija em `dev` e promova novamente antes de aprovar a versão.
4. Após a validação em `homolog`, abra um PR de `homolog` para `main`.

> **Nota sobre merges:** Nas promoções entre `dev`, `homolog` e `main`, utilize **merge sem squash** para preservar o histórico de commits. As mensagens automáticas desses merges não precisam seguir o padrão de commits de trabalho.
