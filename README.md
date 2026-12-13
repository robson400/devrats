# DevRats

Painel de estudos para desenvolvedores: dashboard de XP, arena/ranking, projetos
guiados, trilhas, desafios de código e comunidade. Next.js + Supabase
(Postgres + Auth), deploy no Netlify.

## Banco de dados

A estrutura fica em `supabase/migrations/` e deve ser aplicada **na ordem**:

| Migration | O que faz |
| --- | --- |
| `20261205003400_create_devrats_schema.sql` | Tabelas iniciais + catálogo (cursos, projetos, trilhas, desafios, grupos, medalhas) e seeds |
| `20261205004612_add_auth_multiuser.sql` | Login/cadastro: perfil por usuário, autoria nos posts, RLS só para autenticados |
| `20261213120000_functional_database.sql` | Estrutura funcional: progresso por usuário, submissões, XP, curtidas íntegras, membros de grupos, medalhas/notificações por usuário, constraints e índices |

### Tabelas principais

- **Catálogo compartilhado (somente leitura):** `courses`, `projects`, `paths`,
  `challenges`, `study_groups`, `medals`, `arena_entries`.
- **Por usuário (RLS: cada um só vê o seu):** `profile`,
  `user_course_progress`, `user_project_progress`, `user_path_progress`,
  `challenge_submissions`, `xp_events`, `daily_activity`, `user_medals`,
  `notification_reads`, `post_likes`, `study_group_members`.
- **Comunidade:** `posts` (autor pode editar/apagar o próprio post) e
  `post_likes` (uma curtida por usuário; `posts.likes` é mantido por trigger e
  não pode ser gravado pelo cliente — use a RPC `toggle_post_like`).
- **XP:** submissões nascem como `submitted`. Só um processo confiável
  (service role / juiz de código) marca `passed`; aí um trigger credita o XP
  uma única vez em `xp_events`, atualiza `daily_activity` e os totais do
  perfil. O cliente nunca se dá XP.
- **Perfil:** criado automaticamente no cadastro (`handle_new_user`), com
  `@handle` único. A RPC `ensure_my_profile()` recria se faltar.
- **Resumo:** a view `my_dashboard_stats` deriva XP semanal, desafios e
  projetos concluídos e conquistas do usuário logado.

## Como colocar no ar

1. Crie um projeto no [Supabase](https://supabase.com) (plano gratuito serve).
2. Aplique as migrations, de um destes jeitos:
   - **SQL Editor:** abra cada arquivo de `supabase/migrations/` na ordem da
     tabela acima, cole no SQL Editor do Supabase e execute; ou
   - **CLI:** `npx supabase link --project-ref <ref>` e depois
     `npx supabase db push`.
3. Em **Project Settings → API**, copie a URL do projeto e a chave
   `anon`/`publishable`. Configure as variáveis (veja `.env.example`):
   - local: arquivo `.env.local`;
   - Netlify: **Site settings → Environment variables**.
4. Em **Authentication → Providers → Email**, decida se quer confirmação de
   e-mail. Se estiver ligada, quem se cadastrar precisa confirmar antes de
   entrar (o app avisa na tela).
5. Rode o app: `npm install` e `npm run dev`.

> Nunca exponha a chave `service_role` no front-end nem no repositório. O app
> usa só a chave `anon`, e o RLS é quem protege os dados.

## Testar o banco

Com `.env.local` preenchido:

```bash
npm run test:db
```

O script cria um usuário de teste, confere o perfil automático, leitura do
catálogo, publicação, curtida via RPC, progresso, submissão de desafio,
entrada em grupo e que o catálogo não pode ser apagado pelo cliente.
Se a confirmação de e-mail estiver ligada, use um usuário já confirmado:
`TEST_EMAIL=... TEST_PASSWORD=... npm run test:db`.

## Scripts

- `npm run dev` — desenvolvimento
- `npm run build` — build de produção
- `npm run typecheck` — checagem de tipos
- `npm run test:db` — teste de fumaça do banco/auth
