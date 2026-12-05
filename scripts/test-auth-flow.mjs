import { createClient } from '@supabase/supabase-js'

const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)
const email = `teste.auth.${Date.now()}@example.com`

const password = 'DevRats-' + Date.now() + '-x9!'
const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { name: 'Teste Auth' } } })
if (error) { console.log('SIGNUP ERROR:', error.message); process.exit(1) }
console.log('signup ok:', data.user?.id)
await new Promise(r => setTimeout(r, 1500))

const { data: sess, error: e2 } = await supabase.auth.signInWithPassword({ email, password: 'senha123456' })
if (e2) { console.log('SIGNIN ERROR:', e2.message); process.exit(1) }
console.log('signin ok:', sess.user?.id)

const { data: prof, error: e3 } = await supabase.from('profile').select('name,handle,avatar_initials,level_name').eq('user_id', sess.user.id).maybeSingle()
if (e3) { console.log('PROFILE ERROR:', e3.message); process.exit(1) }
console.log('profile:', JSON.stringify(prof))

const { data: posts, error: e4 } = await supabase.from('posts').select('id').limit(3)
console.log('posts readable:', e4 ? 'ERR ' + e4.message : `${posts.length} rows`)

const { error: e5 } = await supabase.from('posts').insert({ author_name: 'Teste', body: 'post de teste', tags: [] })
console.log('post insert:', e5 ? 'ERR ' + e5.message : 'ok')

const { error: e6 } = await supabase.from('courses').select('id').limit(1)
console.log('catalog read:', e6 ? 'ERR ' + e6.message : 'ok')

const { error: e7 } = await supabase.from('profile').update({ bio: 'nova bio' }).eq('user_id', sess.user.id)
console.log('profile update:', e7 ? 'ERR ' + e7.message : 'ok')

const { error: e8 } = await supabase.from('courses').delete().neq('id', '00000000-0000-0000-0000-000000000000')
console.log('catalog delete blocked:', e8 ? 'ok (bloqueado)' : 'FALHA: deletou!')
