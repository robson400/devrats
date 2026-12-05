import { supabase } from './supabase'

export type Section = 'Dashboard' | 'Arena' | 'Projetos' | 'Trilhas' | 'Desafios' | 'Comunidade' | 'Perfil'

export interface SessionUser {
  id: string
  email: string
  name: string
}

export interface Profile {
  user_id: string
  name: string
  handle: string
  avatar_initials: string
  avatar_color: string
  level_name: string
  level_number: number
  total_xp: number
  weekly_xp: number
  weekly_change_pct: number
  streak_days: number
  best_streak_days: number
  arena_position: number
  arena_total: number
  arena_position_change: number
  challenges_completed: number
  best_arena_position: number
  xp_to_next_level: number
  next_level_xp: number
  projects_count: number
  achievements_count: number
  bio: string
  member_since_label: string
}

export interface Course {
  id: string
  title: string
  tag: string
  category: string
  color: string
  symbol: string
  lessons_total: number
  lessons_done: number
  progress: number
  meta: string
  position: number
}

export interface Project {
  id: string
  title: string
  category: string
  level: string
  duration: string
  progress: number
  tags: string[]
  tone: string
  symbol: string
  description: string
  position: number
}

export interface Path {
  id: string
  name: string
  description: string
  level: string
  courses_count: number
  progress: number
  icon: string
  tone: string
  category: string
  position: number
}

export interface Challenge {
  id: string
  title: string
  level: string
  xp: number
  language: string
  icon: string
  description: string
  is_daily: boolean
  position: number
}

export interface ArenaEntry {
  id: string
  week_label: string
  position: number
  name: string
  handle: string
  xp: number
  initials: string
  tone: string
  is_me: boolean
}

export interface ActivityDay {
  id: string
  weekday: string
  xp: number
  position: number
}

export interface StudyGroup {
  id: string
  name: string
  members_label: string
  icon: string
  color: string
  position: number
}

export interface Medal {
  id: string
  name: string
  icon: string
  position: number
}

export interface Notification {
  id: string
  title: string
  body: string
  read: boolean
  created_at: string
}

export interface Post {
  id: string
  user_id: string | null
  author_name: string
  author_initials: string
  author_color: string
  badge: string
  body: string
  tags: string[]
  likes: number
  created_at: string
}

export const fmt = (n: number) => n.toLocaleString('pt-BR')

const throwIfError = <T>(data: T | null, error: { message: string } | null): T => {
  if (error) throw new Error(error.message)
  return data as T
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const { data } = await supabase.auth.getSession()
  const user = data.session?.user
  if (!user) return null
  return { id: user.id, email: user.email ?? '', name: (user.user_metadata?.name as string) ?? user.email?.split('@')[0] ?? '' }
}

export async function signUp(email: string, password: string, name: string): Promise<SessionUser> {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name } },
  })
  if (error) throw new Error(error.message)
  const user = data.user
  if (!user) throw new Error('Não foi possível criar a conta.')
  return { id: user.id, email: user.email ?? email, name }
}

export async function signIn(email: string, password: string): Promise<SessionUser> {
  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error) throw new Error(error.message)
  const user = data.user
  if (!user) throw new Error('Não foi possível entrar.')
  return { id: user.id, email: user.email ?? email, name: (user.user_metadata?.name as string) ?? email.split('@')[0] }
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut()
  if (error) throw new Error(error.message)
}

export async function fetchAppData() {
  const [profile, courses, projects, paths, challenges, arena, activity, groups, medals, notifications, posts] =
    await Promise.all([
      supabase.from('profile').select('*').limit(1).maybeSingle(),
      supabase.from('courses').select('*').order('position'),
      supabase.from('projects').select('*').order('position'),
      supabase.from('paths').select('*').order('position'),
      supabase.from('challenges').select('*').order('position'),
      supabase.from('arena_entries').select('*').order('position'),
      supabase.from('activity_days').select('*').order('position'),
      supabase.from('study_groups').select('*').order('position'),
      supabase.from('medals').select('*').order('position'),
      supabase.from('notifications').select('*').order('created_at', { ascending: false }),
      supabase.from('posts').select('*').order('created_at', { ascending: false }),
    ])

  return {
    profile: throwIfError<Profile | null>(profile.data, profile.error),
    courses: throwIfError<Course[]>(courses.data, courses.error),
    projects: throwIfError<Project[]>(projects.data, projects.error),
    paths: throwIfError<Path[]>(paths.data, paths.error),
    challenges: throwIfError<Challenge[]>(challenges.data, challenges.error),
    arena: throwIfError<ArenaEntry[]>(arena.data, arena.error),
    activity: throwIfError<ActivityDay[]>(activity.data, activity.error),
    groups: throwIfError<StudyGroup[]>(groups.data, groups.error),
    medals: throwIfError<Medal[]>(medals.data, medals.error),
    notifications: throwIfError<Notification[]>(notifications.data, notifications.error),
    posts: throwIfError<Post[]>(posts.data, posts.error),
  }
}

export async function createPost(input: { authorName: string; body: string }): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_name: input.authorName,
      author_initials: input.authorName.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase() || 'DE',
      author_color: 'pink',
      badge: 'Code Rat',
      body: input.body,
      tags: [],
    })
    .select('*')
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('Não foi possível publicar.')
  return data as Post
}

export async function likePost(id: string, likes: number): Promise<void> {
  const { error } = await supabase.from('posts').update({ likes }).eq('id', id)
  if (error) throw new Error(error.message)
}
