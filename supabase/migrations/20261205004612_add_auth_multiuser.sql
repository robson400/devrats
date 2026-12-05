/*
# Login e Cadastro — conversão do banco para multiusuário

1. Visão geral
O app passa a exigir autenticação (Supabase Auth, e-mail/senha). O banco deixa de ser
single-tenant: cada pessoa autenticada tem o próprio perfil, e as publicações da
comunidade passam a ter autoria. O catálogo compartilhado (cursos, projetos, trilhas,
desafios, ranking, grupos, medalhas, notificações) continua comum a todos, mas só pode
ser lido por usuários autenticados.

2. Tabelas modificadas
- `profile`: nova coluna `user_id` (uuid, ligada a auth.users, NÃO NULA por padrão
  preenchida com o usuário da sessão). A linha antiga de exemplo sem dono é removida,
  pois era dado de demonstração sem usuário associado.
- `posts`: nova coluna `user_id` (uuid, ligada a auth.users, preenchida automaticamente
  com o autor da publicação). As publicações antigas de demonstração continuam visíveis
  sem autoria.

3. Nova função e gatilho
- `handle_new_user()` (SECURITY DEFINER, search_path fixado): ao criar uma conta,
  insere automaticamente a linha de perfil do novo usuário, derivando nome e @handle
  do e-mail (ou do nome informado no cadastro).
- Gatilho `on_auth_user_created` em auth.users executa a função a cada novo cadastro.

4. Segurança (RLS e grants)
- Todas as políticas deixam de aceitar `anon` e passam a valer apenas `authenticated`.
- `profile`: leitura e atualização apenas da própria linha (auth.uid() = user_id);
  atualização restrita às colunas de nome e bio.
- Catálogo (courses, projects, paths, challenges, arena_entries, activity_days,
  study_groups, medals, notifications): somente leitura para autenticados.
- `posts`: leitura para todos os autenticados; inserção somente com o próprio user_id;
  atualização permitida apenas na coluna de curtidas.
- `anon` perde todos os grants de escrita; EXECUTE da função é revogado de PUBLIC/anon.
*/

-- ---------- Colunas de dono ----------
ALTER TABLE profile ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;
ALTER TABLE posts ADD COLUMN IF NOT EXISTS user_id uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE;

DELETE FROM profile WHERE user_id IS NULL;

ALTER TABLE profile ALTER COLUMN user_id SET NOT NULL;

-- ---------- Função de criação de perfil ----------
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  display_name text;
BEGIN
  display_name := coalesce(nullif(NEW.raw_user_meta_data->>'name', ''), split_part(NEW.email, '@', 1));
  INSERT INTO public.profile (user_id, name, handle, avatar_initials, level_name, level_number, bio, member_since_label)
  VALUES (
    NEW.id,
    display_name,
    '@' || split_part(NEW.email, '@', 1),
    upper(left(display_name, 2)),
    'Code Rat',
    1,
    '',
    'Entrou em ' || to_char(now(), 'month') || ' de ' || to_char(now(), 'YYYY')
  );
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon;

-- ---------- Polícias: perfil próprio ----------
DROP POLICY IF EXISTS "public_read_profile" ON profile;
DROP POLICY IF EXISTS "select_own_profile" ON profile;
CREATE POLICY "select_own_profile" ON profile FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_profile" ON profile;
CREATE POLICY "update_own_profile" ON profile FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- ---------- Polícias: catálogo compartilhado (somente leitura, autenticados) ----------
DROP POLICY IF EXISTS "public_read_courses" ON courses;
CREATE POLICY "authenticated_read_courses" ON courses FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_projects" ON projects;
CREATE POLICY "authenticated_read_projects" ON projects FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_paths" ON paths;
CREATE POLICY "authenticated_read_paths" ON paths FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_challenges" ON challenges;
CREATE POLICY "authenticated_read_challenges" ON challenges FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_arena_entries" ON arena_entries;
CREATE POLICY "authenticated_read_arena_entries" ON arena_entries FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_activity_days" ON activity_days;
CREATE POLICY "authenticated_read_activity_days" ON activity_days FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_study_groups" ON study_groups;
CREATE POLICY "authenticated_read_study_groups" ON study_groups FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_medals" ON medals;
CREATE POLICY "authenticated_read_medals" ON medals FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_read_notifications" ON notifications;
CREATE POLICY "authenticated_read_notifications" ON notifications FOR SELECT TO authenticated USING (true);

-- ---------- Polícias: comunidade ----------
DROP POLICY IF EXISTS "public_read_posts" ON posts;
CREATE POLICY "authenticated_read_posts" ON posts FOR SELECT TO authenticated USING (true);

DROP POLICY IF EXISTS "public_insert_posts" ON posts;
CREATE POLICY "authenticated_insert_posts" ON posts FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND author_name <> ''
  AND length(body) BETWEEN 1 AND 2000
);

DROP POLICY IF EXISTS "public_like_posts" ON posts;
CREATE POLICY "authenticated_like_posts" ON posts FOR UPDATE TO authenticated
USING (true) WITH CHECK (true);

-- ---------- Grants ----------
REVOKE SELECT, INSERT, UPDATE, DELETE ON profile, courses, projects, paths, challenges,
  arena_entries, activity_days, study_groups, medals, notifications, posts FROM anon;

GRANT SELECT ON profile, courses, projects, paths, challenges, arena_entries,
  activity_days, study_groups, medals, notifications, posts TO authenticated;

GRANT UPDATE (name, bio) ON profile TO authenticated;

GRANT INSERT (author_name, author_initials, author_color, badge, body, tags) ON posts TO authenticated;
GRANT UPDATE (likes) ON posts TO authenticated;
