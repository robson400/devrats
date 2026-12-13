// Teste de fumaça do banco + auth do DevRats.
// Uso: npm run test:db   (lê .env.local)
// Com confirmação de e-mail ligada no Supabase, passe um usuário já confirmado:
//   TEST_EMAIL=voce@exemplo.com TEST_PASSWORD=... npm run test:db
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
if (!url || !anonKey) {
  console.error('Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY (veja .env.example).')
  process.exit(1)
}

const supabase = createClient(url, anonKey)
let failures = 0
const check = (label, ok, detail = '') => {
  console.log(`${ok ? 'ok  ' : 'FALHA'} ${label}${detail ? ` — ${detail}` : ''}`)
  if (!ok) failures++
}

// --- Conta (nova ou existente) ---
let email = process.env.TEST_EMAIL
let password = process.env.TEST_PASSWORD
if (!email || !password) {
  email = `teste.auth.${Date.now()}@example.com`
  password = 'DevRats-' + Date.now() + '-x9!'
  const { data, error } = await supabase.auth.signUp({
    email, password, options: { data: { name: 'Teste Auth' } },
  })
  if (error) { console.error('SIGNUP ERROR:', error.message); process.exit(1) }
  console.log('signup ok:', data.user?.id)
  if (!data.session) {
    console.log('Confirmação de e-mail está ligada: confirme a conta ou use TEST_EMAIL/TEST_PASSWORD.')
    process.exit(0)
  }
}

const { data: sess, error: signInError } =
  await supabase.auth.signInWithPassword({ email, password })
if (signInError) { console.error('SIGNIN ERROR:', signInError.message); process.exit(1) }
const userId = sess.user.id
console.log('signin ok:', userId)

// --- Perfil automático ---
const { data: profile, error: profileError } = await supabase
  .from('profile').select('name, handle, avatar_initials, level_name')
  .eq('user_id', userId).maybeSingle()
check('perfil criado automaticamente', !profileError && !!profile, JSON.stringify(profile ?? profileError?.message))

// --- Catálogo somente leitura ---
const { data: courses, error: coursesError } = await supabase.from('courses').select('id').limit(1)
check('catálogo legível', !coursesError && courses.length > 0, coursesError?.message)
const { error: deleteError } = await supabase.from('courses')
  .delete().neq('id', '00000000-0000-0000-0000-000000000000')
check('catálogo não pode ser apagado pelo cliente', !!deleteError)

// --- Progresso por usuário ---
if (courses?.[0]) {
  const { error } = await supabase.from('user_course_progress').upsert({
    user_id: userId, course_id: courses[0].id,
    status: 'in_progress', lessons_done: 1, progress: 10,
  })
  check('progresso de curso salvo', !error, error?.message)
}

// --- Comunidade: post + curtida íntegra ---
const { data: post, error: postError } = await supabase.from('posts').insert({
  user_id: userId, author_name: 'Teste Auth', author_initials: 'TA',
  author_color: 'pink', badge: 'Code Rat', body: 'post de teste do banco', tags: [],
}).select('id, likes').maybeSingle()
check('publicação criada', !postError && !!post, postError?.message)

if (post) {
  const { data: like1, error: likeError } = await supabase.rpc('toggle_post_like', { p_post_id: post.id })
  check('curtir via RPC', !likeError && like1?.[0]?.liked === true && like1?.[0]?.likes === post.likes + 1,
    JSON.stringify(like1?.[0] ?? likeError?.message))
  const { data: like2 } = await supabase.rpc('toggle_post_like', { p_post_id: post.id })
  check('descurtir via RPC', like2?.[0]?.liked === false && like2?.[0]?.likes === post.likes,
    JSON.stringify(like2?.[0]))
  const { error: directLikeError } = await supabase.from('posts')
    .update({ likes: 999999 }).eq('id', post.id)
  check('contador de curtidas não é gravável pelo cliente', !!directLikeError)
  await supabase.from('posts').delete().eq('id', post.id)
}

// --- Submissão de desafio (sem XP até um juiz aprovar) ---
const { data: challenges } = await supabase.from('challenges').select('id, language').limit(1)
if (challenges?.[0]) {
  const { data: submission, error } = await supabase.from('challenge_submissions').insert({
    user_id: userId, challenge_id: challenges[0].id,
    code: '// solução de teste', language: challenges[0].language,
  }).select('id, status, xp_awarded').maybeSingle()
  check('submissão salva como submitted e sem XP',
    !error && submission?.status === 'submitted' && submission?.xp_awarded === 0,
    error?.message)
  const { error: cheatError } = await supabase.from('challenge_submissions').insert({
    user_id: userId, challenge_id: challenges[0].id,
    code: '// tentando trapacear', language: challenges[0].language,
    status: 'passed', xp_awarded: 9999,
  })
  check('usuário não aprova a própria submissão', !!cheatError)
}

// --- Grupo de estudo ---
const { data: groups } = await supabase.from('study_groups').select('id, members_count').limit(1)
if (groups?.[0]) {
  const { error: joinError } = await supabase.from('study_group_members')
    .insert({ group_id: groups[0].id, user_id: userId })
  check('entrar em grupo', !joinError, joinError?.message)
  const { error: leaveError } = await supabase.from('study_group_members')
    .delete().eq('group_id', groups[0].id).eq('user_id', userId)
  check('sair do grupo', !leaveError, leaveError?.message)
}

// --- Resumo do dashboard ---
const { data: stats, error: statsError } = await supabase
  .from('my_dashboard_stats').select('*').maybeSingle()
check('view my_dashboard_stats', !statsError && !!stats, JSON.stringify(stats ?? statsError?.message))

await supabase.auth.signOut()
console.log(failures ? `\n${failures} verificação(ões) falharam.` : '\nTudo certo: banco funcional.')
process.exit(failures ? 1 : 0)
