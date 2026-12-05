import { supabase } from './supabase'

export type Section = 'Dashboard' | 'Arena' | 'Projetos' | 'Trilhas' | 'Desafios' | 'Comunidade' | 'Perfil'

export interface Profile {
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

export async function fetchAppData() {
  const [profile, courses, projects, paths, challenges, arena, activity, groups, medals, notifications, posts] =
    await Promise.all([
      supabase.from('profile').select('*').limit(1).maybeSingle<Profile>(),
      supabase.from('courses').select('*').order('position') as unknown as { data: Course[] | null; error: unknown },
      supabase.from('projects').select('*').order('position') as unknown as { data: Project[] | null; error: unknown },
      supabase.from('paths').select('*').order('position') as unknown as { data: Path[] | null; error: unknown },
      supabase.from('challenges').select('*').order('position') as unknown as { data: Challenge[] | null; error: unknown },
      supabase.from('arena_entries').select('*').order('position') as unknown as { data: ArenaEntry[] | null; error: unknown },
      supabase.from('activity_days').select('*').order('position') as unknown as { data: ActivityDay[] | null; error: unknown },
      supabase.from('study_groups').select('*').order('position') as unknown as { data: StudyGroup[] | null; error: unknown },
      supabase.from('medals').select('*').order('position') as unknown as { data: Medal[] | null; error: unknown },
      supabase.from('notifications').select('*').order('created_at', { ascending: false }) as unknown as { data: Notification[] | null; error: unknown },
      supabase.from('posts').select('*').order('created_at', { ascending: false }) as unknown as { data: Post[] | null; error: unknown },
    ])

  const results = { profile, courses, projects, paths, challenges, arena, activity, groups, medals, notifications, posts }
  const firstError = Object.values(results).find(r => r && typeof r === 'object' && 'error' in r && r.error)
  if (firstError) throw (firstError as { error: unknown }).error
  return results
}

export async function createPost(input: { author_name: string; body: string }): Promise<Post> {
  const { data, error } = await supabase
    .from('posts')
    .insert({
      author_name: input.author_name,
      author_initials: 'LM',
      author_color: 'pink',
      badge: 'Code Rat',
      body: input.body,
      tags: [],
    })
    .select('*')
    .maybeSingle<Post>()
  if (error) throw error
  if (!data) throw new Error('Não foi possível publicar.')
  return data
}

export async function likePost(id: string, likes: number): Promise<void> {
  const { error } = await supabase.from('posts').update({ likes }).eq('id', id)
  if (error) throw error
}
