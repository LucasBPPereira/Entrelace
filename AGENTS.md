# Diretrizes para Agentes (AGENTS.md)

## 1. Regras de Git e Segurança

- **Fonte de regras:** Siga estritamente o fluxo de branches e o padrão de commits definidos em `CONTRIBUTING.md`.
- **Bloqueio de branches:** NUNCA faça commit, merge ou push diretamente nas branches `main` ou `homolog`. Atue exclusivamente na branch `dev` ou em branches curtas criadas a partir dela.
- **Promoções e PRs:** Não crie Pull Requests nem execute merges de promoção (`dev` -> `homolog` -> `main`) de forma autônoma, exceto quando solicitado explicitamente pelo usuário.

## 2. Validação e Comunicação

- **Revisão pré-commit:** Antes de executar `git commit`, verifique `git status` e `git diff` para garantir que nenhum arquivo sensível, temporário ou fora de escopo seja incluído.
- **Registro das mudanças:** Ao concluir uma alteração, crie um commit local por mudança lógica e informe na resposta o hash curto e a mensagem de cada commit. Não publique os commits sem solicitação.
- **Idioma:** Responda ao usuário e redija mensagens de commit sempre em português (Brasil).
