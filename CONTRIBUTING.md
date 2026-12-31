# Padrão de commits

Use o formato `tipo(escopo): descrição`, em português. O tipo é obrigatório; o
escopo é opcional. Descreva uma mudança por commit, com um verbo no infinitivo
e sem ponto final. Use o corpo da mensagem para explicar o motivo ou o impacto
quando o título não for suficiente.

| Tipo | Quando usar | Exemplo |
| --- | --- | --- |
| `feat` | Nova funcionalidade | `feat(diagrama): permitir arrastar entidades` |
| `fix` | Correção de comportamento | `fix(diagrama): evitar conexões atrás dos cartões` |
| `docs` | Mudança apenas na documentação | `docs(git): documentar o fluxo de promoção` |
| `style` | Formatação do código sem mudança visual ou funcional | `style(css): padronizar a indentação` |
| `refactor` | Reorganização sem mudar o comportamento | `refactor(editor): simplificar a criação de campos` |
| `test` | Criação ou ajuste de testes | `test(simulacao): cobrir referência obrigatória` |
| `chore` | Manutenção de arquivos e configuração | `chore(git): atualizar regras de exclusão` |

Prefira escopos que indiquem a área afetada, como `diagrama`, `editor`,
`simulacao` ou `git`. Para uma mudança incompatível (por exemplo, alterar o
formato dos modelos exportados), use `!` no título e explique a migração no
rodapé `BREAKING CHANGE:`.

## Fluxo das branches

| Branch | Papel |
| --- | --- |
| `dev` | Desenvolvimento e integração de funcionalidades e correções. |
| `homolog` | Validação do que foi promovido de `dev`. |
| `main` | Versão estável, após aprovação em `homolog`. |

1. Faça as mudanças em `dev` ou em uma branch curta criada a partir dela.
2. Quando o conjunto estiver pronto para validação, abra um PR de `dev` para
   `homolog`.
3. Se encontrar um problema em homologação, corrija em `dev` e promova a
   correção novamente antes de aprovar a versão.
4. Após a validação, abra um PR de `homolog` para `main`.

Nas promoções entre as três branches, prefira **merge sem squash** para
preservar os commits e o histórico compartilhado. As mensagens automáticas
dos merges de promoção não precisam seguir o formato dos commits de trabalho.
