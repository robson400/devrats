# Project memory

## Product intent & audience

- DevRats: app para estudantes de programação em português; exibe perfil do estudante, cursos em andamento, projetos guiados, trilhas, desafios de código, ranking "Arena", atividade semanal, grupos de estudo, medalhas, notificações e feed da comunidade.
- Fluxo de acesso agora inclui autenticação: tela de entrada (Entrar / Criar conta); conteúdo das seções carrega após cadastro/login.

## Brand personality & voice

- Nome "DevRats"; copy da UI e comentários em português.

## Visual design & UX direction

- Componente principal carrega todas as seções a partir do banco; sem listas fixas em código.
- Interações persistidas: publicar mensagem na comunidade e curtir posts (contador salva no banco).

## Decisions, constraints & rationale

- Stack: Next.js + Supabase (cliente `@supabase/supabase-js`); credenciais Supabase em variáveis de ambiente — nomes de variáveis precisam bater exatamente com o que `lib/supabase.ts` espera (houve mismatch de key names que quebrou o build).
- Banco: 11 tabelas no Supabase — perfil, cursos, projetos, trilhas, desafios, ranking/atividade, grupos de estudo, medalhas, notificações, posts da comunidade — com seed migrado dos dados antes hardcoded no frontend.
- Trigger no banco cria automaticamente a row de perfil no cadastro (nome, iniciais e nível inicial), evitando telas em branco (Dashboard/Arena/Perfil) para novos usuários.
- Segurança: RLS com leitura pública; escrita restrita — criação de posts e alteração de contadores de curtidas; grants impedem UPDATE/DELETE livre em todas as tabelas.
- Build e typecheck passam; preview funcional. `npm run dev` usa webpack (modo compatível com a plataforma); erros de Turbopack no terminal vieram de execuções one-off manuais, não do app.
- Corrigido arquivo de workspace incompleto que quebrava `npm install`.

## Open questions & assumptions

- Identidade em posts: com auth presente, verificar se posts devem exibir autor (memory anterior assumia anonimato — pode estar desatualizado).
- Curtidas podem duplicar contagem por visitante; sem dedupe.
- Dados de perfil/progresso: além do trigger de criação, sem fluxo definido de atualização de progresso.