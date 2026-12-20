/*
# DevRats — estrutura de banco de dados funcional (multiusuário de verdade)

Esta migration transforma o schema inicial (catálogo compartilhado com progresso
"de demonstração" gravado nas próprias tabelas do catálogo) em uma estrutura
relacional funcional, sem quebrar as tabelas que o front-end já usa:

1. Perfil íntegro
   - Um perfil por usuário (unique em user_id) e @handle único (case-insensitive).
   - handle_new_user() reescrito: iniciais corretas, handle sem colisão,
     mês em português e idempotente (cadastro repetido não duplica perfil).
   - Backfill: usuários do Auth que ficaram sem perfil ganham um agora.
   - RPC ensure_my_profile(): o app pode se recuperar se o perfil não existir.

2. Progresso por usuário (o catálogo continua compartilhado e somente leitura)
   - user_course_progress / user_project_progress / user_path_progress:
     status, percentual, aulas concluídas e datas, por usuário, com RLS própria.

3. XP de verdade
   - challenge_submissions: submissões de código (imutáveis para o cliente;
     só um processo confiável/service role marca como 'passed').
   - xp_events: livro-razão de XP, idempotente por origem (não credita 2x).
   - daily_activity: XP por dia, alimentado por trigger a partir de xp_events.
   - profile.total_xp / weekly_xp passam a ser derivados dos eventos.

4. Comunidade íntegra
   - post_likes: uma curtida por usuário por post; posts.likes é mantido por
     trigger e o cliente NÃO pode mais gravar o contador diretamente.
   - RPC toggle_post_like(): curtir/descurtir de forma atômica.
   - Autor pode editar/apagar o próprio post.

5. Grupos, medalhas, notificações e arena por usuário
   - study_group_members (+ members_count mantido por trigger).
   - user_medals: medalhas conquistadas por cada usuário.
   - notifications.user_id (null = aviso geral) + notification_reads.
   - arena_entries.user_id para identificar o próprio usuário no ranking.

6. Integridade e segurança
   - CHECKs de faixa (progresso 0–100, XP >= 0 etc.), índices de FK/consulta,
     updated_at automático e RLS + grants explícitos em todas as tabelas novas.
   - anon continua sem acesso; authenticated só acessa o que é seu ou o
     catálogo compartilhado somente leitura.
*/

-- ============================================================
-- Helpers
-- ============================================================

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- Cria o perfil de um usuário se ele ainda não existir. Uso interno
-- (trigger de cadastro, backfill e ensure_my_profile); não é exposta ao cliente.
CREATE OR REPLACE FUNCTION public.create_profile_for_user(
  p_user_id uuid,
  p_email text,
  p_name text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  display_name text;
  initials text;
  base_handle text;
  candidate text;
  suffix int := 0;
  month_names text[] := ARRAY[
    'janeiro','fevereiro','março','abril','maio','junho',
    'julho','agosto','setembro','outubro','novembro','dezembro'
  ];
BEGIN
  IF EXISTS (SELECT 1 FROM public.profile WHERE user_id = p_user_id) THEN
    RETURN;
  END IF;

  display_name := coalesce(
    nullif(trim(p_name), ''),
    nullif(split_part(coalesce(p_email, ''), '@', 1), ''),
    'Dev'
  );

  -- Iniciais: primeira letra do primeiro e do último nome ("Rodrigo Silva" -> "RS").
  SELECT CASE
    WHEN count(*) > 1 THEN upper(left((array_agg(w ORDER BY ord))[1], 1) || left((array_agg(w ORDER BY ord))[count(*)], 1))
    ELSE upper(left(display_name, 2))
  END
  INTO initials
  FROM unnest(regexp_split_to_array(trim(display_name), '\s+')) WITH ORDINALITY AS t(w, ord)
  WHERE w <> '';

  base_handle := regexp_replace(lower(split_part(coalesce(p_email, ''), '@', 1)), '[^a-z0-9_.-]', '', 'g');
  IF base_handle = '' THEN
    base_handle := 'dev';
  END IF;

  LOOP
    candidate := '@' || base_handle || CASE WHEN suffix = 0 THEN '' ELSE suffix::text END;
    BEGIN
      INSERT INTO public.profile (
        user_id, name, handle, avatar_initials, level_name, level_number,
        bio, member_since_label
      ) VALUES (
        p_user_id, display_name, candidate, coalesce(nullif(initials, ''), 'DE'),
        'Code Rat', 1, '',
        'Entrou em ' || month_names[extract(month FROM now())::int] || ' de ' || to_char(now(), 'YYYY')
      );
      RETURN;
    EXCEPTION WHEN unique_violation THEN
      -- Ou o perfil foi criado em paralelo, ou o handle colidiu: tenta o próximo.
      IF EXISTS (SELECT 1 FROM public.profile WHERE user_id = p_user_id) THEN
        RETURN;
      END IF;
      suffix := suffix + 1;
      IF suffix > 100 THEN
        RAISE;
      END IF;
    END;
  END LOOP;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.create_profile_for_user(uuid, text, text) FROM PUBLIC, anon, authenticated;

-- Trigger de cadastro usando o helper acima.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  PERFORM public.create_profile_for_user(NEW.id, NEW.email, NEW.raw_user_meta_data ->> 'name');
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

REVOKE EXECUTE ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

-- RPC para o app garantir/recuperar o próprio perfil.
CREATE OR REPLACE FUNCTION public.ensure_my_profile()
RETURNS public.profile
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  result public.profile;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;

  PERFORM public.create_profile_for_user(
    uid,
    (SELECT email FROM auth.users WHERE id = uid),
    (SELECT raw_user_meta_data ->> 'name' FROM auth.users WHERE id = uid)
  );

  SELECT * INTO result FROM public.profile WHERE user_id = uid;
  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.ensure_my_profile() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.ensure_my_profile() TO authenticated;

-- ============================================================
-- Perfil: unicidade, faixas válidas e updated_at
-- ============================================================

-- Desfaz handles duplicados legados antes de criar o índice único.
WITH ranked AS (
  SELECT id, user_id,
         row_number() OVER (PARTITION BY lower(handle) ORDER BY created_at, id) AS rn
  FROM profile
)
UPDATE profile p
SET handle = p.handle || '-' || left(p.user_id::text, 6)
FROM ranked r
WHERE r.id = p.id AND r.rn > 1;

CREATE UNIQUE INDEX IF NOT EXISTS profile_user_id_key ON profile (user_id);
CREATE UNIQUE INDEX IF NOT EXISTS profile_handle_lower_key ON profile (lower(handle));

ALTER TABLE profile ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS profile_set_updated_at ON profile;
CREATE TRIGGER profile_set_updated_at
BEFORE UPDATE ON profile
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'profile_xp_nonnegative') THEN
    ALTER TABLE profile ADD CONSTRAINT profile_xp_nonnegative
      CHECK (total_xp >= 0 AND weekly_xp >= 0 AND streak_days >= 0
             AND best_streak_days >= streak_days AND challenges_completed >= 0
             AND projects_count >= 0 AND achievements_count >= 0
             AND level_number >= 1 AND next_level_xp > 0 AND xp_to_next_level >= 0);
  END IF;
END $$;

-- Backfill de perfis para usuários já cadastrados.
DO $$
DECLARE
  u record;
BEGIN
  FOR u IN
    SELECT au.id, au.email, au.raw_user_meta_data ->> 'name' AS name
    FROM auth.users au
    WHERE NOT EXISTS (SELECT 1 FROM public.profile p WHERE p.user_id = au.id)
  LOOP
    PERFORM public.create_profile_for_user(u.id, u.email, u.name);
  END LOOP;
END $$;

-- O dono pode editar os dados de apresentação do próprio perfil.
GRANT UPDATE (name, bio, handle, avatar_initials, avatar_color) ON profile TO authenticated;

-- ============================================================
-- Catálogo: faixas válidas e um único desafio diário
-- ============================================================

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'courses_progress_range') THEN
    ALTER TABLE courses ADD CONSTRAINT courses_progress_range
      CHECK (progress BETWEEN 0 AND 100 AND lessons_total >= 0
             AND lessons_done BETWEEN 0 AND greatest(lessons_total, 0));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'projects_progress_range') THEN
    ALTER TABLE projects ADD CONSTRAINT projects_progress_range
      CHECK (progress BETWEEN 0 AND 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'paths_progress_range') THEN
    ALTER TABLE paths ADD CONSTRAINT paths_progress_range
      CHECK (progress BETWEEN 0 AND 100 AND courses_count >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'challenges_xp_nonnegative') THEN
    ALTER TABLE challenges ADD CONSTRAINT challenges_xp_nonnegative CHECK (xp >= 0);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'posts_body_and_likes') THEN
    ALTER TABLE posts ADD CONSTRAINT posts_body_and_likes
      CHECK (length(body) BETWEEN 1 AND 2000 AND likes >= 0);
  END IF;
END $$;

-- Se houver mais de um desafio marcado como diário, mantém o primeiro.
UPDATE challenges SET is_daily = false
WHERE is_daily AND id <> (
  SELECT id FROM challenges WHERE is_daily ORDER BY position, created_at LIMIT 1
);

CREATE UNIQUE INDEX IF NOT EXISTS challenges_one_daily
  ON challenges (is_daily) WHERE is_daily;

CREATE INDEX IF NOT EXISTS courses_position_idx ON courses (position);
CREATE INDEX IF NOT EXISTS projects_position_idx ON projects (position);
CREATE INDEX IF NOT EXISTS paths_position_idx ON paths (position);
CREATE INDEX IF NOT EXISTS challenges_position_idx ON challenges (position);
CREATE INDEX IF NOT EXISTS posts_created_at_idx ON posts (created_at DESC);
CREATE INDEX IF NOT EXISTS posts_user_id_idx ON posts (user_id);

-- ============================================================
-- Progresso por usuário
-- ============================================================

CREATE TABLE IF NOT EXISTS user_course_progress (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id uuid NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('not_started', 'in_progress', 'completed')),
  lessons_done int NOT NULL DEFAULT 0 CHECK (lessons_done >= 0),
  progress int NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, course_id),
  CHECK ((status = 'completed') = (completed_at IS NOT NULL) OR status <> 'completed')
);

CREATE TABLE IF NOT EXISTS user_project_progress (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('not_started', 'in_progress', 'completed')),
  progress int NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, project_id)
);

CREATE TABLE IF NOT EXISTS user_path_progress (
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  path_id uuid NOT NULL REFERENCES paths(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'in_progress'
    CHECK (status IN ('not_started', 'in_progress', 'completed')),
  progress int NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  started_at timestamptz NOT NULL DEFAULT now(),
  completed_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, path_id)
);

CREATE INDEX IF NOT EXISTS user_course_progress_course_idx ON user_course_progress (course_id);
CREATE INDEX IF NOT EXISTS user_project_progress_project_idx ON user_project_progress (project_id);
CREATE INDEX IF NOT EXISTS user_path_progress_path_idx ON user_path_progress (path_id);

DROP TRIGGER IF EXISTS user_course_progress_set_updated_at ON user_course_progress;
CREATE TRIGGER user_course_progress_set_updated_at
BEFORE UPDATE ON user_course_progress
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS user_project_progress_set_updated_at ON user_project_progress;
CREATE TRIGGER user_project_progress_set_updated_at
BEFORE UPDATE ON user_project_progress
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS user_path_progress_set_updated_at ON user_path_progress;
CREATE TRIGGER user_path_progress_set_updated_at
BEFORE UPDATE ON user_path_progress
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE user_course_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_project_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_path_progress ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_course_progress" ON user_course_progress;
CREATE POLICY "own_course_progress" ON user_course_progress FOR ALL
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_project_progress" ON user_project_progress;
CREATE POLICY "own_project_progress" ON user_project_progress FOR ALL
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "own_path_progress" ON user_path_progress;
CREATE POLICY "own_path_progress" ON user_path_progress FOR ALL
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON user_course_progress, user_project_progress, user_path_progress FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE
  ON user_course_progress, user_project_progress, user_path_progress TO authenticated;

-- ============================================================
-- Desafios, XP e atividade diária
-- ============================================================

CREATE TABLE IF NOT EXISTS challenge_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  challenge_id uuid NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  code text NOT NULL CHECK (length(code) BETWEEN 1 AND 50000),
  language text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'submitted'
    CHECK (status IN ('submitted', 'passed', 'failed')),
  tests_passed int NOT NULL DEFAULT 0 CHECK (tests_passed >= 0),
  tests_total int NOT NULL DEFAULT 0 CHECK (tests_total >= tests_passed),
  xp_awarded int NOT NULL DEFAULT 0 CHECK (xp_awarded >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS challenge_submissions_user_idx
  ON challenge_submissions (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS challenge_submissions_challenge_idx
  ON challenge_submissions (challenge_id, status);

DROP TRIGGER IF EXISTS challenge_submissions_set_updated_at ON challenge_submissions;
CREATE TRIGGER challenge_submissions_set_updated_at
BEFORE UPDATE ON challenge_submissions
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE challenge_submissions ENABLE ROW LEVEL SECURITY;

-- O cliente só cria submissões como 'submitted' e sem XP. Quem marca
-- 'passed'/'failed' é um processo confiável (service role / juiz de código),
-- nunca o próprio usuário — senão ele se daria XP.
DROP POLICY IF EXISTS "select_own_submissions" ON challenge_submissions;
CREATE POLICY "select_own_submissions" ON challenge_submissions FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_submissions" ON challenge_submissions;
CREATE POLICY "insert_own_submissions" ON challenge_submissions FOR INSERT
TO authenticated WITH CHECK (
  auth.uid() = user_id AND status = 'submitted' AND xp_awarded = 0
);

REVOKE ALL ON challenge_submissions FROM anon;
GRANT SELECT, INSERT ON challenge_submissions TO authenticated;

CREATE TABLE IF NOT EXISTS xp_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  source_type text NOT NULL,
  source_id uuid,
  xp int NOT NULL CHECK (xp <> 0),
  description text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- Idempotência: a mesma origem nunca credita XP duas vezes para o usuário.
CREATE UNIQUE INDEX IF NOT EXISTS xp_events_source_unique
  ON xp_events (user_id, source_type, source_id) WHERE source_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS xp_events_user_created_idx
  ON xp_events (user_id, created_at DESC);

ALTER TABLE xp_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_xp_events" ON xp_events;
CREATE POLICY "select_own_xp_events" ON xp_events FOR SELECT
TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON xp_events FROM anon;
GRANT SELECT ON xp_events TO authenticated;

CREATE TABLE IF NOT EXISTS daily_activity (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  activity_date date NOT NULL DEFAULT current_date,
  xp int NOT NULL DEFAULT 0 CHECK (xp >= 0),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, activity_date)
);

ALTER TABLE daily_activity ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_daily_activity" ON daily_activity;
CREATE POLICY "select_own_daily_activity" ON daily_activity FOR SELECT
TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON daily_activity FROM anon;
GRANT SELECT ON daily_activity TO authenticated;

-- Cada evento de XP alimenta a atividade do dia e os totais do perfil.
CREATE OR REPLACE FUNCTION public.apply_xp_event()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.profile WHERE user_id = NEW.user_id) THEN
    PERFORM public.create_profile_for_user(
      NEW.user_id,
      (SELECT email FROM auth.users WHERE id = NEW.user_id),
      (SELECT raw_user_meta_data ->> 'name' FROM auth.users WHERE id = NEW.user_id)
    );
  END IF;

  INSERT INTO public.daily_activity (user_id, activity_date, xp)
  VALUES (NEW.user_id, (NEW.created_at AT TIME ZONE 'America/Sao_Paulo')::date, greatest(NEW.xp, 0))
  ON CONFLICT (user_id, activity_date)
  DO UPDATE SET xp = greatest(public.daily_activity.xp + NEW.xp, 0), updated_at = now();

  UPDATE public.profile p
  SET total_xp = greatest(p.total_xp + NEW.xp, 0),
      weekly_xp = coalesce((
        SELECT sum(da.xp) FROM public.daily_activity da
        WHERE da.user_id = NEW.user_id
          AND da.activity_date >= current_date - 6
      ), 0),
      xp_to_next_level = greatest(p.next_level_xp - greatest(p.total_xp + NEW.xp, 0), 0)
  WHERE p.user_id = NEW.user_id;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS xp_events_apply ON xp_events;
CREATE TRIGGER xp_events_apply
AFTER INSERT ON xp_events
FOR EACH ROW EXECUTE FUNCTION public.apply_xp_event();

REVOKE EXECUTE ON FUNCTION public.apply_xp_event() FROM PUBLIC, anon, authenticated;

-- Submissão aprovada credita o XP do desafio uma única vez por usuário/desafio.
CREATE OR REPLACE FUNCTION public.award_challenge_xp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  challenge_xp int;
  challenge_title text;
BEGIN
  SELECT xp, title INTO challenge_xp, challenge_title
  FROM public.challenges WHERE id = NEW.challenge_id;

  IF coalesce(challenge_xp, 0) <= 0 THEN
    RETURN NEW;
  END IF;

  INSERT INTO public.xp_events (user_id, source_type, source_id, xp, description)
  VALUES (NEW.user_id, 'challenge', NEW.challenge_id, challenge_xp,
          'Desafio concluído: ' || coalesce(challenge_title, ''))
  ON CONFLICT (user_id, source_type, source_id) WHERE source_id IS NOT NULL DO NOTHING;

  IF FOUND THEN
    UPDATE public.challenge_submissions SET xp_awarded = challenge_xp WHERE id = NEW.id;
    UPDATE public.profile
    SET challenges_completed = challenges_completed + 1
    WHERE user_id = NEW.user_id;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS challenge_submissions_award_xp ON challenge_submissions;
CREATE TRIGGER challenge_submissions_award_xp
AFTER INSERT OR UPDATE OF status ON challenge_submissions
FOR EACH ROW WHEN (NEW.status = 'passed')
EXECUTE FUNCTION public.award_challenge_xp();

REVOKE EXECUTE ON FUNCTION public.award_challenge_xp() FROM PUBLIC, anon, authenticated;

-- ============================================================
-- Comunidade: curtidas íntegras e posts do autor
-- ============================================================

ALTER TABLE posts ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DROP TRIGGER IF EXISTS posts_set_updated_at ON posts;
CREATE TRIGGER posts_set_updated_at
BEFORE UPDATE ON posts
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS post_likes (
  post_id uuid NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

CREATE INDEX IF NOT EXISTS post_likes_user_idx ON post_likes (user_id);

ALTER TABLE post_likes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_post_likes" ON post_likes;
CREATE POLICY "select_own_post_likes" ON post_likes FOR SELECT
TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "insert_own_post_likes" ON post_likes;
CREATE POLICY "insert_own_post_likes" ON post_likes FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_post_likes" ON post_likes;
CREATE POLICY "delete_own_post_likes" ON post_likes FOR DELETE
TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON post_likes FROM anon;
GRANT SELECT, INSERT, DELETE ON post_likes TO authenticated;

-- posts.likes é um contador mantido pelo banco, não pelo cliente.
CREATE OR REPLACE FUNCTION public.sync_post_likes()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.posts SET likes = likes + 1 WHERE id = NEW.post_id;
    RETURN NEW;
  ELSE
    UPDATE public.posts SET likes = greatest(likes - 1, 0) WHERE id = OLD.post_id;
    RETURN OLD;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS post_likes_sync ON post_likes;
CREATE TRIGGER post_likes_sync
AFTER INSERT OR DELETE ON post_likes
FOR EACH ROW EXECUTE FUNCTION public.sync_post_likes();

REVOKE EXECUTE ON FUNCTION public.sync_post_likes() FROM PUBLIC, anon, authenticated;

-- Curtir/descurtir atômico; devolve o estado e o contador já atualizados.
CREATE OR REPLACE FUNCTION public.toggle_post_like(p_post_id uuid)
RETURNS TABLE (liked boolean, likes int)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  uid uuid := auth.uid();
  inserted int;
BEGIN
  IF uid IS NULL THEN
    RAISE EXCEPTION 'not authenticated';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.posts WHERE id = p_post_id) THEN
    RAISE EXCEPTION 'post not found';
  END IF;

  INSERT INTO public.post_likes (post_id, user_id) VALUES (p_post_id, uid)
  ON CONFLICT (post_id, user_id) DO NOTHING;
  GET DIAGNOSTICS inserted = ROW_COUNT;

  IF inserted = 0 THEN
    DELETE FROM public.post_likes WHERE post_id = p_post_id AND user_id = uid;
    RETURN QUERY SELECT false, p.likes FROM public.posts p WHERE p.id = p_post_id;
  ELSE
    RETURN QUERY SELECT true, p.likes FROM public.posts p WHERE p.id = p_post_id;
  END IF;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.toggle_post_like(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.toggle_post_like(uuid) TO authenticated;

-- O cliente não grava mais o contador de curtidas nem edita post alheio.
DROP POLICY IF EXISTS "authenticated_like_posts" ON posts;
REVOKE UPDATE (likes) ON posts FROM authenticated;

DROP POLICY IF EXISTS "update_own_posts" ON posts;
CREATE POLICY "update_own_posts" ON posts FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "delete_own_posts" ON posts;
CREATE POLICY "delete_own_posts" ON posts FOR DELETE
TO authenticated USING (auth.uid() = user_id);

GRANT INSERT (user_id, author_name, author_initials, author_color, badge, body, tags)
  ON posts TO authenticated;
GRANT UPDATE (body, tags) ON posts TO authenticated;
GRANT DELETE ON posts TO authenticated;

-- ============================================================
-- Grupos de estudo e membros
-- ============================================================

ALTER TABLE study_groups ADD COLUMN IF NOT EXISTS members_count int NOT NULL DEFAULT 0
  CHECK (members_count >= 0);

CREATE TABLE IF NOT EXISTS study_group_members (
  group_id uuid NOT NULL REFERENCES study_groups(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('member', 'admin')),
  joined_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS study_group_members_user_idx ON study_group_members (user_id);

ALTER TABLE study_group_members ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "authenticated_read_group_members" ON study_group_members;
CREATE POLICY "authenticated_read_group_members" ON study_group_members FOR SELECT
TO authenticated USING (true);

DROP POLICY IF EXISTS "join_group_as_self" ON study_group_members;
CREATE POLICY "join_group_as_self" ON study_group_members FOR INSERT
TO authenticated WITH CHECK (auth.uid() = user_id AND role = 'member');

DROP POLICY IF EXISTS "leave_group_as_self" ON study_group_members;
CREATE POLICY "leave_group_as_self" ON study_group_members FOR DELETE
TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON study_group_members FROM anon;
GRANT SELECT, INSERT, DELETE ON study_group_members TO authenticated;

CREATE OR REPLACE FUNCTION public.sync_group_members_count()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    UPDATE public.study_groups SET members_count = members_count + 1 WHERE id = NEW.group_id;
    RETURN NEW;
  ELSE
    UPDATE public.study_groups SET members_count = greatest(members_count - 1, 0) WHERE id = OLD.group_id;
    RETURN OLD;
  END IF;
END;
$$;

DROP TRIGGER IF EXISTS study_group_members_sync ON study_group_members;
CREATE TRIGGER study_group_members_sync
AFTER INSERT OR DELETE ON study_group_members
FOR EACH ROW EXECUTE FUNCTION public.sync_group_members_count();

REVOKE EXECUTE ON FUNCTION public.sync_group_members_count() FROM PUBLIC, anon, authenticated;

UPDATE study_groups g
SET members_count = (SELECT count(*) FROM study_group_members m WHERE m.group_id = g.id);

-- ============================================================
-- Medalhas por usuário
-- ============================================================

CREATE TABLE IF NOT EXISTS user_medals (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  medal_id uuid NOT NULL REFERENCES medals(id) ON DELETE CASCADE,
  earned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, medal_id)
);

CREATE INDEX IF NOT EXISTS user_medals_medal_idx ON user_medals (medal_id);

ALTER TABLE user_medals ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "select_own_medals" ON user_medals;
CREATE POLICY "select_own_medals" ON user_medals FOR SELECT
TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON user_medals FROM anon;
GRANT SELECT ON user_medals TO authenticated;

-- ============================================================
-- Notificações por usuário (+ avisos gerais)
-- ============================================================

ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS notifications_user_created_idx
  ON notifications (user_id, created_at DESC);

DROP POLICY IF EXISTS "authenticated_read_notifications" ON notifications;
CREATE POLICY "read_own_or_broadcast_notifications" ON notifications FOR SELECT
TO authenticated USING (user_id IS NULL OR auth.uid() = user_id);

DROP POLICY IF EXISTS "update_own_notifications" ON notifications;
CREATE POLICY "update_own_notifications" ON notifications FOR UPDATE
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

GRANT UPDATE (read) ON notifications TO authenticated;

-- Leitura de avisos gerais é por usuário (não marca para todo mundo).
CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id uuid NOT NULL REFERENCES notifications(id) ON DELETE CASCADE,
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  read_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (notification_id, user_id)
);

ALTER TABLE notification_reads ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own_notification_reads" ON notification_reads;
CREATE POLICY "own_notification_reads" ON notification_reads FOR ALL
TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

REVOKE ALL ON notification_reads FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON notification_reads TO authenticated;

-- Remove avisos de demonstração que afirmavam feitos de um usuário fictício.
DELETE FROM notifications
WHERE user_id IS NULL
  AND title IN (
    'Você subiu para #3 na Arena',
    'Ana Clara comentou no seu projeto'
  );

-- ============================================================
-- Arena: identificar o próprio usuário no ranking
-- ============================================================

ALTER TABLE arena_entries
  ADD COLUMN IF NOT EXISTS user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS arena_entries_week_user_unique
  ON arena_entries (week_label, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS arena_entries_week_position_idx
  ON arena_entries (week_label, position);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'arena_entries_valid') THEN
    ALTER TABLE arena_entries ADD CONSTRAINT arena_entries_valid
      CHECK (position > 0 AND xp >= 0);
  END IF;
END $$;

-- ============================================================
-- Resumo do dashboard (derivado, sempre consistente)
-- ============================================================

CREATE OR REPLACE VIEW public.my_dashboard_stats
WITH (security_invoker = true) AS
SELECT
  p.user_id,
  p.total_xp,
  coalesce((
    SELECT sum(da.xp) FROM daily_activity da
    WHERE da.user_id = p.user_id AND da.activity_date >= current_date - 6
  ), 0)::int AS weekly_xp,
  (SELECT count(DISTINCT cs.challenge_id) FROM challenge_submissions cs
    WHERE cs.user_id = p.user_id AND cs.status = 'passed')::int AS challenges_completed,
  (SELECT count(*) FROM user_project_progress upp
    WHERE upp.user_id = p.user_id AND upp.status = 'completed')::int AS projects_completed,
  (SELECT count(*) FROM user_medals um WHERE um.user_id = p.user_id)::int AS achievements_count
FROM profile p
WHERE p.user_id = auth.uid();

REVOKE ALL ON public.my_dashboard_stats FROM anon;
GRANT SELECT ON public.my_dashboard_stats TO authenticated;
