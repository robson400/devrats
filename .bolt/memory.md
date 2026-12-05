# Project memory

## Product intent & audience

- DevRats: app para estudantes de programação em português; exibe perfil do estudante, cursos em andamento, projetos guiados, trilhas, desafios de código, ranking "Arena", atividade semanal, grupos de estudo, medalhas, notificações e feed da comunidade.
- Modelo single-tenant, sem login: qualquer visitante lê o conteúdo e pode participar da comunidade (posts e curtidas).

## Brand personality & voice

- Nome "DevRats"; copy da UI e comentários em português.

## Visual design & UX direction

- Componente principal carrega todas as seções a partir do banco; sem listas fixas em código.
- Interações persistidas: publicar mensagem na comunidade e curtir posts (contador salva no banco).

## Decisions, constraints & rationale

- Stack: Next.js + Supabase (cliente `@supabase/supabase-js`), credenciais via variáveis de ambiente.
- Banco: 11 tabelas no Supabase — perfil, cursos, projetos, trilhas, desafios, ranking/atividade, grupos de estudo, medalhas, notificações, posts da comunidade — com seed inicial migrado dos dados que antes estavam hardcoded no frontend.
- Segurança: RLS com leitura pública; escrita restrita — usuários anônimos só podem criar posts e alterar contadores de curtidas; grants corrigidos para impedir UPDATE/DELETE livre em todas as tabelas.
- Corrigido arquivo de workspace incompleto que quebrava `npm install`; build e typecheck passam.

## Open questions & assumptions

- Sem autenticação: nenhuma noção de identidade/autor individual em posts (assumido aceitável).
- Curtidas contam por interação anônima; possível duplicação de contagem por visitante.
- Dados de perfil e progresso são estáticos no banco; sem fluxo de atualização definido ainda.