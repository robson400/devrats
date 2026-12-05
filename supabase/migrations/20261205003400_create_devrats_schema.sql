/*
# DevRats — schema completo do banco de dados

1. Visão geral
Este aplicativo é um painel de estudos para desenvolvedores (single-tenant, sem tela de login).
Todos os dados exibidos hoje fixos no código passam a viver no banco, e a comunidade
(publicações e curtidas) passa a ser gravada de verdade.

2. Novas tabelas
- `profile` — um único registro com os dados do estudante: nome, @handle, nível, XP total e semanal,
  sequência (streak), posição na Arena, contadores e bio.
- `courses` — cursos em andamento ("Retome de onde parou"): título, categoria, cor, aulas totais/concluídas, progresso.
- `projects` — projetos guiados: título, categoria, nível, duração, progresso, tags, cor e símbolo do cartão.
- `paths` — trilhas de aprendizado: nome, descrição, nível, nº de módulos, progresso, cor, categoria.
- `challenges` — desafios de código: título, dificuldade, XP, linguagem, descrição e flag de desafio do dia.
- `arena_entries` — ranking semanal da Arena: posição, nome, @handle, XP, iniciais e cor do avatar.
- `activity_days` — XP conquistado por dia da semana (gráfico de atividade), com ordem de exibição.
- `study_groups` — grupos de estudo da comunidade: nome, rótulo de membros, ícone e cor.
- `medals` — conquistas/medalhas do perfil: nome, ícone e ordem.
- `notifications` — notificações do sino: título, descrição, flag de lida e data.
- `posts` — publicações da comunidade: autor (nome, iniciais, cor), selo (badge), texto, tags, curtidas e data.
  Curtidas e novas publicações são gravadas no banco.

3. Segurança
- RLS habilitado em TODAS as tabelas.
- App sem autenticação: políticas `TO anon, authenticated` com `USING/WITH CHECK (true)`,
  pois os dados são intencionalmente públicos/compartilhados dentro deste app de estudante único.
- Leitura liberada em todas as tabelas; escrita permitida apenas em `posts`
  (inserir publicação e curtir). Em `posts`, o UPDATE é restrito à coluna `likes`
  para que visitantes só possam alterar o contador de curtidas, nunca o conteúdo.
- GRANTs explícitos correspondentes para que a Data API consiga acessar tudo.

4. Notas
- Seeds populam as tabelas com o conteúdo que o app já exibia, referenciado por valores
  estáveis (títulos/nomes), nunca por IDs gerados.
- Nenhuma coluna sensível; nenhum dado de autenticação.
*/

-- ---------- Profile ----------
CREATE TABLE IF NOT EXISTS profile (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  handle text NOT NULL,
  avatar_initials text NOT NULL,
  avatar_color text NOT NULL DEFAULT 'pink',
  level_name text NOT NULL,
  level_number int NOT NULL,
  total_xp int NOT NULL DEFAULT 0,
  weekly_xp int NOT NULL DEFAULT 0,
  weekly_change_pct int NOT NULL DEFAULT 0,
  streak_days int NOT NULL DEFAULT 0,
  best_streak_days int NOT NULL DEFAULT 0,
  arena_position int NOT NULL DEFAULT 0,
  arena_total int NOT NULL DEFAULT 0,
  arena_position_change int NOT NULL DEFAULT 0,
  challenges_completed int NOT NULL DEFAULT 0,
  best_arena_position int NOT NULL DEFAULT 0,
  xp_to_next_level int NOT NULL DEFAULT 0,
  next_level_xp int NOT NULL DEFAULT 5000,
  projects_count int NOT NULL DEFAULT 0,
  achievements_count int NOT NULL DEFAULT 0,
  bio text NOT NULL DEFAULT '',
  member_since_label text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Courses ----------
CREATE TABLE IF NOT EXISTS courses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  tag text NOT NULL,
  category text NOT NULL,
  color text NOT NULL DEFAULT 'pink',
  symbol text NOT NULL DEFAULT '',
  lessons_total int NOT NULL DEFAULT 0,
  lessons_done int NOT NULL DEFAULT 0,
  progress int NOT NULL DEFAULT 0,
  meta text NOT NULL DEFAULT '',
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Projects ----------
CREATE TABLE IF NOT EXISTS projects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  category text NOT NULL,
  level text NOT NULL,
  duration text NOT NULL DEFAULT '',
  progress int NOT NULL DEFAULT 0,
  tags text[] NOT NULL DEFAULT '{}',
  tone text NOT NULL DEFAULT 'pink',
  symbol text NOT NULL DEFAULT '',
  description text NOT NULL DEFAULT '',
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Paths (trilhas) ----------
CREATE TABLE IF NOT EXISTS paths (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  description text NOT NULL DEFAULT '',
  level text NOT NULL,
  courses_count int NOT NULL DEFAULT 0,
  progress int NOT NULL DEFAULT 0,
  icon text NOT NULL DEFAULT '',
  tone text NOT NULL DEFAULT 'blue',
  category text NOT NULL,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Challenges ----------
CREATE TABLE IF NOT EXISTS challenges (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  level text NOT NULL,
  xp int NOT NULL DEFAULT 0,
  language text NOT NULL,
  icon text NOT NULL DEFAULT '{}',
  description text NOT NULL DEFAULT '',
  is_daily boolean NOT NULL DEFAULT false,
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Arena ranking ----------
CREATE TABLE IF NOT EXISTS arena_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_label text NOT NULL,
  position int NOT NULL,
  name text NOT NULL,
  handle text NOT NULL,
  xp int NOT NULL DEFAULT 0,
  initials text NOT NULL,
  tone text NOT NULL DEFAULT 'pink',
  is_me boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Weekly activity ----------
CREATE TABLE IF NOT EXISTS activity_days (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  weekday text NOT NULL,
  xp int NOT NULL DEFAULT 0,
  position int NOT NULL DEFAULT 0
);

-- ---------- Study groups ----------
CREATE TABLE IF NOT EXISTS study_groups (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  members_label text NOT NULL DEFAULT '',
  icon text NOT NULL DEFAULT '',
  color text NOT NULL DEFAULT 'blue',
  position int NOT NULL DEFAULT 0
);

-- ---------- Medals ----------
CREATE TABLE IF NOT EXISTS medals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  icon text NOT NULL DEFAULT '',
  position int NOT NULL DEFAULT 0
);

-- ---------- Notifications ----------
CREATE TABLE IF NOT EXISTS notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL,
  body text NOT NULL DEFAULT '',
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- Community posts ----------
CREATE TABLE IF NOT EXISTS posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_name text NOT NULL,
  author_initials text NOT NULL,
  author_color text NOT NULL DEFAULT 'purple',
  badge text NOT NULL DEFAULT '',
  body text NOT NULL,
  tags text[] NOT NULL DEFAULT '{}',
  likes int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- RLS ----------
ALTER TABLE profile ENABLE ROW LEVEL SECURITY;
ALTER TABLE courses ENABLE ROW LEVEL SECURITY;
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE paths ENABLE ROW LEVEL SECURITY;
ALTER TABLE challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE arena_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE activity_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE study_groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE medals ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE posts ENABLE ROW LEVEL SECURITY;

-- SELECT: dados intencionalmente públicos neste app single-tenant, sem login.
DROP POLICY IF EXISTS "public_read_profile" ON profile;
CREATE POLICY "public_read_profile" ON profile FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_courses" ON courses;
CREATE POLICY "public_read_courses" ON courses FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_projects" ON projects;
CREATE POLICY "public_read_projects" ON projects FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_paths" ON paths;
CREATE POLICY "public_read_paths" ON paths FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_challenges" ON challenges;
CREATE POLICY "public_read_challenges" ON challenges FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_arena_entries" ON arena_entries;
CREATE POLICY "public_read_arena_entries" ON arena_entries FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_activity_days" ON activity_days;
CREATE POLICY "public_read_activity_days" ON activity_days FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_study_groups" ON study_groups;
CREATE POLICY "public_read_study_groups" ON study_groups FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_medals" ON medals;
CREATE POLICY "public_read_medals" ON medals FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_notifications" ON notifications;
CREATE POLICY "public_read_notifications" ON notifications FOR SELECT TO anon, authenticated USING (true);

DROP POLICY IF EXISTS "public_read_posts" ON posts;
CREATE POLICY "public_read_posts" ON posts FOR SELECT TO anon, authenticated USING (true);

-- INSERT: qualquer visitante pode publicar na comunidade.
DROP POLICY IF EXISTS "public_insert_posts" ON posts;
CREATE POLICY "public_insert_posts" ON posts FOR INSERT TO anon, authenticated
WITH CHECK (
  author_name <> ''
  AND length(body) BETWEEN 1 AND 2000
);

-- UPDATE: apenas o contador de curtidas pode ser alterado (via grant de coluna abaixo).
DROP POLICY IF EXISTS "public_like_posts" ON posts;
CREATE POLICY "public_like_posts" ON posts FOR UPDATE TO anon, authenticated
USING (true) WITH CHECK (true);

-- ---------- Grants ----------
GRANT SELECT ON profile, courses, projects, paths, challenges, arena_entries,
  activity_days, study_groups, medals, notifications, posts TO anon, authenticated;

GRANT INSERT (author_name, author_initials, author_color, badge, body, tags) ON posts TO anon, authenticated;
GRANT UPDATE (likes) ON posts TO anon, authenticated;

-- ---------- Seeds ----------
INSERT INTO profile (
  name, handle, avatar_initials, avatar_color, level_name, level_number,
  total_xp, weekly_xp, weekly_change_pct, streak_days, best_streak_days,
  arena_position, arena_total, arena_position_change, challenges_completed,
  best_arena_position, xp_to_next_level, next_level_xp, projects_count,
  achievements_count, bio, member_since_label
)
SELECT
  'Lucas Mendes', '@lucasmendes', 'LM', 'pink', 'Code Rat', 14,
  4850, 2340, 18, 12, 18,
  3, 248, 2, 24,
  2, 150, 5000, 6,
  18,
  'Desenvolvedor em formação, apaixonado por transformar café em código. Construindo meu caminho um commit de cada vez.',
  'Entrou em março de 2025'
WHERE NOT EXISTS (SELECT 1 FROM profile);

INSERT INTO courses (title, tag, category, color, symbol, lessons_total, lessons_done, progress, meta, position)
SELECT v.title, v.tag, v.category, v.color, v.symbol, v.lessons_total, v.lessons_done, v.progress, v.meta, v.position
FROM (VALUES
  ('API REST com Node.js', 'BACK-END', 'Back-end', 'pink', 'API', 12, 8, 68, '12 aulas · 4h 20min', 0),
  ('Interface com React', 'FRONT-END', 'Front-end', 'blue', 'JS', 9, 3, 32, '9 aulas · 3h 10min', 1)
) AS v(title, tag, category, color, symbol, lessons_total, lessons_done, progress, meta, position)
WHERE NOT EXISTS (SELECT 1 FROM courses c WHERE c.title = v.title);

INSERT INTO projects (title, category, level, duration, progress, tags, tone, symbol, description, position)
SELECT v.title, v.category, v.level, v.duration, v.progress, v.tags, v.tone, v.symbol, v.description, v.position
FROM (VALUES
  ('API REST com Node.js', 'Back-end', 'Intermediário', '6 horas', 68, ARRAY['Node.js','Express','PostgreSQL'], 'pink', '⌘', 'Construa uma aplicação completa com orientação prática em cada etapa.', 0),
  ('Dashboard financeiro', 'Front-end', 'Iniciante', '4 horas', 0, ARRAY['React','TypeScript','CSS'], 'blue', '◈', 'Construa uma aplicação completa com orientação prática em cada etapa.', 1),
  ('Chat em tempo real', 'Full-stack', 'Avançado', '8 horas', 0, ARRAY['Next.js','WebSocket','Redis'], 'purple', '◉', 'Construa uma aplicação completa com orientação prática em cada etapa.', 2),
  ('Portfólio interativo', 'Front-end', 'Iniciante', '3 horas', 32, ARRAY['HTML','CSS','JavaScript'], 'orange', '✳', 'Construa uma aplicação completa com orientação prática em cada etapa.', 3)
) AS v(title, category, level, duration, progress, tags, tone, symbol, description, position)
WHERE NOT EXISTS (SELECT 1 FROM projects p WHERE p.title = v.title);

INSERT INTO paths (name, description, level, courses_count, progress, icon, tone, category, position)
SELECT v.name, v.description, v.level, v.courses_count, v.progress, v.icon, v.tone, v.category, v.position
FROM (VALUES
  ('Front-end Developer', 'Do HTML ao React: crie interfaces que encantam.', 'Iniciante', 8, 48, '◈', 'blue', 'Front-end', 0),
  ('Back-end Developer', 'APIs robustas, bancos de dados e arquitetura.', 'Intermediário', 10, 22, '⌘', 'pink', 'Back-end', 1),
  ('Full-stack Engineer', 'Conecte todas as peças e construa produtos completos.', 'Avançado', 12, 0, '⟡', 'purple', 'Full-stack', 2),
  ('Data & Python', 'Transforme dados em insights com Python e SQL.', 'Iniciante', 7, 0, '⌁', 'orange', 'Back-end', 3)
) AS v(name, description, level, courses_count, progress, icon, tone, category, position)
WHERE NOT EXISTS (SELECT 1 FROM paths p WHERE p.name = v.name);

INSERT INTO challenges (title, level, xp, language, icon, description, is_daily, position)
SELECT v.title, v.level, v.xp, v.language, v.icon, v.description, v.is_daily, v.position
FROM (VALUES
  ('Inverter Árvore Binária', 'Médio', 120, 'JavaScript', '{}', 'Implemente uma função que inverte uma árvore binária trocando os filhos esquerdo e direito de cada nó.', true, 0),
  ('Palíndromo Perfeito', 'Fácil', 80, 'TypeScript', 'Aa', 'Verifique se uma palavra permanece a mesma quando lida de trás para frente, ignorando espaços e acentos.', false, 1),
  ('Fila de Prioridade', 'Difícil', 200, 'Python', '[]', 'Implemente uma fila de prioridade com operações de inserção e remoção do elemento de maior prioridade.', false, 2)
) AS v(title, level, xp, language, icon, description, is_daily, position)
WHERE NOT EXISTS (SELECT 1 FROM challenges c WHERE c.title = v.title);

INSERT INTO arena_entries (week_label, position, name, handle, xp, initials, tone, is_me)
SELECT v.week_label, v.position, v.name, v.handle, v.xp, v.initials, v.tone, v.is_me
FROM (VALUES
  ('SEMANA 48 · 2025', 1, 'Ana Clara', '@anacodes', 5420, 'AC', 'gold', false),
  ('SEMANA 48 · 2025', 2, 'Pedro Costa', '@pedro.dev', 5180, 'PC', 'silver', false),
  ('SEMANA 48 · 2025', 3, 'Você', '@lucasmendes', 4850, 'LM', 'pink', true),
  ('SEMANA 48 · 2025', 4, 'Marina Lima', '@marina.codes', 4620, 'ML', 'blue', false),
  ('SEMANA 48 · 2025', 5, 'João Pedro', '@jpedro', 4310, 'JP', 'green', false)
) AS v(week_label, position, name, handle, xp, initials, tone, is_me)
WHERE NOT EXISTS (SELECT 1 FROM arena_entries a WHERE a.week_label = v.week_label AND a.handle = v.handle);

INSERT INTO activity_days (weekday, xp, position)
SELECT v.weekday, v.xp, v.position
FROM (VALUES
  ('S', 35, 0), ('T', 62, 1), ('Q', 45, 2), ('Q', 88, 3), ('S', 55, 4), ('S', 72, 5), ('D', 30, 6)
) AS v(weekday, xp, position)
WHERE NOT EXISTS (SELECT 1 FROM activity_days);

INSERT INTO study_groups (name, members_label, icon, color, position)
SELECT v.name, v.members_label, v.icon, v.color, v.position
FROM (VALUES
  ('React Brasil', '1.204 membros', '⚛', 'blue', 0),
  ('Node.js Builders', '856 membros', '⌘', 'green', 1),
  ('Python para todos', '2.1k membros', 'Py', 'orange', 2)
) AS v(name, members_label, icon, color, position)
WHERE NOT EXISTS (SELECT 1 FROM study_groups g WHERE g.name = v.name);

INSERT INTO medals (name, icon, position)
SELECT v.name, v.icon, v.position
FROM (VALUES
  ('Primeiro commit', '⌘', 0),
  ('7 dias seguidos', '🔥', 1),
  ('Desafio relâmpago', '⚡', 2),
  ('Construtor', '◇', 3)
) AS v(name, icon, position)
WHERE NOT EXISTS (SELECT 1 FROM medals m WHERE m.name = v.name);

INSERT INTO notifications (title, body)
SELECT v.title, v.body
FROM (VALUES
  ('Novo desafio diário liberado', 'Inverter Árvore Binária · +120 XP'),
  ('Você subiu para #3 na Arena', 'Faltam 150 XP para o próximo nível'),
  ('Ana Clara comentou no seu projeto', 'API REST com Node.js')
) AS v(title, body)
WHERE NOT EXISTS (SELECT 1 FROM notifications n WHERE n.title = v.title);

INSERT INTO posts (author_name, author_initials, author_color, badge, body, tags, likes, created_at)
SELECT v.author_name, v.author_initials, v.author_color, v.badge, v.body, v.tags, v.likes, now() - v.age_minutes * interval '1 minute'
FROM (VALUES
  ('Ana Clara', 'AC', 'purple', 'Mentora', 'Acabei de publicar meu primeiro projeto usando Next.js e TypeScript! Foram 3 semanas de muito aprendizado. O que acharam do resultado?', ARRAY['#nextjs','#primeiroprojeto'], 24, 18::int),
  ('Rafael Costa', 'RC', 'blue', 'Code Rat', 'Dica rápida: usar o método .reduce() para agrupar dados mudou completamente como penso em transformações de arrays. Deixei um exemplo nos comentários!', ARRAY['#javascript','#dicas'], 16, 60::int)
) AS v(author_name, author_initials, author_color, badge, body, tags, likes, age_minutes)
WHERE NOT EXISTS (SELECT 1 FROM posts p WHERE p.author_name = v.author_name AND p.body = v.body);
