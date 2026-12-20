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
  user_id: string | null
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
  members_count: number
  is_member: boolean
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
  user_id: string | null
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
  liked_by_me: boolean
  created_at: string
}

export const fmt = (n: number) => n.toLocaleString('pt-BR')

const throwIfError = <T>(data: T | null, error: { message: string } | null): T => {
  if (error) throw new Error(error.message)
  return data as T
}

async function requireUserId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser()
  if (error || !data.user) throw new Error('Você precisa estar conectado.')
  return data.user.id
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
  if (!data.session) {
    throw new Error('Conta criada! Confirme seu e-mail para entrar.')
  }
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

interface CourseProgressRow { course_id: string; lessons_done: number; progress: number }
interface ProjectProgressRow { project_id: string; progress: number }
interface PathProgressRow { path_id: string; progress: number }
interface DailyActivityRow { activity_date: string; xp: number }
interface UserMedalRow { earned_at: string; medals: Medal | Medal[] | null }

const weekdayLabels = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

function lastSevenDays(rows: DailyActivityRow[]): ActivityDay[] {
  const byDate = new Map(rows.map(r => [r.activity_date, r.xp]))
  const days: ActivityDay[] = []
  for (let offset = 6; offset >= 0; offset--) {
    const date = new Date()
    date.setDate(date.getDate() - offset)
    const iso = date.toISOString().slice(0, 10)
    days.push({
      id: iso,
      weekday: weekdayLabels[date.getDay()],
      xp: byDate.get(iso) ?? 0,
      position: 6 - offset,
    })
  }
  return days
}

export async function fetchAppData() {
  const userId = await requireUserId()
  const since = new Date()
  since.setDate(since.getDate() - 6)

  const [
    profile, courses, projects, paths, challenges, arena, groups,
    notifications, posts, courseProgress, projectProgress, pathProgress,
    activity, userMedals, postLikes, groupMembers, notificationReads,
  ] = await Promise.all([
    supabase.from('profile').select('*').eq('user_id', userId).maybeSingle(),
    supabase.from('courses').select('*').order('position'),
    supabase.from('projects').select('*').order('position'),
    supabase.from('paths').select('*').order('position'),
    supabase.from('challenges').select('*').order('position'),
    supabase.from('arena_entries').select('*').order('position'),
    supabase.from('study_groups').select('*').order('position'),
    supabase.from('notifications').select('*').order('created_at', { ascending: false }),
    supabase.from('posts').select('*').order('created_at', { ascending: false }),
    supabase.from('user_course_progress').select('course_id, lessons_done, progress').eq('user_id', userId),
    supabase.from('user_project_progress').select('project_id, progress').eq('user_id', userId),
    supabase.from('user_path_progress').select('path_id, progress').eq('user_id', userId),
    supabase.from('daily_activity').select('activity_date, xp')
      .eq('user_id', userId).gte('activity_date', since.toISOString().slice(0, 10)),
    supabase.from('user_medals').select('earned_at, medals(id, name, icon, position)')
      .eq('user_id', userId).order('earned_at', { ascending: false }),
    supabase.from('post_likes').select('post_id').eq('user_id', userId),
    supabase.from('study_group_members').select('group_id').eq('user_id', userId),
    supabase.from('notification_reads').select('notification_id').eq('user_id', userId),
  ])

  // Se o trigger de cadastro não criou o perfil (ex.: usuário antigo), cria agora.
  let profileRow = throwIfError<Profile | null>(profile.data, profile.error)
  if (!profileRow) {
    const { data, error } = await supabase.rpc('ensure_my_profile')
    profileRow = throwIfError<Profile>(data, error)
  }

  const courseProgressById = new Map(
    throwIfError<CourseProgressRow[]>(courseProgress.data, courseProgress.error)
      .map(r => [r.course_id, r]),
  )
  const projectProgressById = new Map(
    throwIfError<ProjectProgressRow[]>(projectProgress.data, projectProgress.error)
      .map(r => [r.project_id, r.progress]),
  )
  const pathProgressById = new Map(
    throwIfError<PathProgressRow[]>(pathProgress.data, pathProgress.error)
      .map(r => [r.path_id, r.progress]),
  )
  const likedPostIds = new Set(
    throwIfError<{ post_id: string }[]>(postLikes.data, postLikes.error).map(r => r.post_id),
  )
  const memberGroupIds = new Set(
    throwIfError<{ group_id: string }[]>(groupMembers.data, groupMembers.error).map(r => r.group_id),
  )
  const readNotificationIds = new Set(
    throwIfError<{ notification_id: string }[]>(notificationReads.data, notificationReads.error)
      .map(r => r.notification_id),
  )

  const medals = throwIfError<UserMedalRow[]>(userMedals.data, userMedals.error)
    .flatMap(row => {
      const medal = Array.isArray(row.medals) ? row.medals[0] : row.medals
      return medal ? [medal] : []
    })

  return {
    profile: profileRow,
    // O progresso exibido é o do usuário, não o valor de demonstração do catálogo.
    courses: throwIfError<Course[]>(courses.data, courses.error).map(course => ({
      ...course,
      lessons_done: courseProgressById.get(course.id)?.lessons_done ?? 0,
      progress: courseProgressById.get(course.id)?.progress ?? 0,
    })),
    projects: throwIfError<Project[]>(projects.data, projects.error).map(project => ({
      ...project,
      progress: projectProgressById.get(project.id) ?? 0,
    })),
    paths: throwIfError<Path[]>(paths.data, paths.error).map(path => ({
      ...path,
      progress: pathProgressById.get(path.id) ?? 0,
    })),
    challenges: throwIfError<Challenge[]>(challenges.data, challenges.error),
    arena: throwIfError<ArenaEntry[]>(arena.data, arena.error).map(entry => ({
      ...entry,
      is_me: entry.user_id === userId,
    })),
    activity: lastSevenDays(throwIfError<DailyActivityRow[]>(activity.data, activity.error)),
    groups: throwIfError<StudyGroup[]>(groups.data, groups.error).map(group => ({
      ...group,
      members_count: group.members_count ?? 0,
      members_label: group.members_count
        ? `${fmt(group.members_count)} ${group.members_count === 1 ? 'membro' : 'membros'}`
        : 'Seja o primeiro membro',
      is_member: memberGroupIds.has(group.id),
    })),
    medals,
    notifications: throwIfError<Notification[]>(notifications.data, notifications.error).map(n => ({
      ...n,
      read: n.read || readNotificationIds.has(n.id),
    })),
    posts: throwIfError<Omit<Post, 'liked_by_me'>[]>(posts.data, posts.error).map(post => ({
      ...post,
      liked_by_me: likedPostIds.has(post.id),
    })),
  }
}

export async function createPost(input: { authorName: string; body: string }): Promise<Post> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('posts')
    .insert({
      user_id: userId,
      author_name: input.authorName,
      author_initials: input.authorName.split(' ').filter(Boolean).map(p => p[0]).slice(0, 2).join('').toUpperCase() || 'DE',
      author_color: 'pink',
      badge: 'Code Rat',
      body: input.body.trim(),
      tags: [],
    })
    .select('*')
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('Não foi possível publicar.')
  return { ...(data as Omit<Post, 'liked_by_me'>), liked_by_me: false }
}

/** Curte ou descurte no banco (uma curtida por usuário) e devolve o contador real. */
export async function togglePostLike(id: string): Promise<{ liked: boolean; likes: number }> {
  const { data, error } = await supabase.rpc('toggle_post_like', { p_post_id: id })
  if (error) throw new Error(error.message)
  const row = Array.isArray(data) ? data[0] : data
  if (!row) throw new Error('Não foi possível curtir.')
  return row as { liked: boolean; likes: number }
}

export type ProgressStatus = 'not_started' | 'in_progress' | 'completed'

const progressFields = (status: ProgressStatus, progress: number) => ({
  status,
  progress: Math.min(100, Math.max(0, Math.round(progress))),
  completed_at: status === 'completed' ? new Date().toISOString() : null,
})

export async function updateCourseProgress(
  courseId: string, status: ProgressStatus, progress: number, lessonsDone: number,
): Promise<void> {
  const userId = await requireUserId()
  const { error } = await supabase.from('user_course_progress').upsert({
    user_id: userId,
    course_id: courseId,
    lessons_done: Math.max(0, Math.round(lessonsDone)),
    ...progressFields(status, progress),
  })
  if (error) throw new Error(error.message)
}

export async function updateProjectProgress(
  projectId: string, status: ProgressStatus, progress: number,
): Promise<void> {
  const userId = await requireUserId()
  const { error } = await supabase.from('user_project_progress').upsert({
    user_id: userId,
    project_id: projectId,
    ...progressFields(status, progress),
  })
  if (error) throw new Error(error.message)
}

export async function updatePathProgress(
  pathId: string, status: ProgressStatus, progress: number,
): Promise<void> {
  const userId = await requireUserId()
  const { error } = await supabase.from('user_path_progress').upsert({
    user_id: userId,
    path_id: pathId,
    ...progressFields(status, progress),
  })
  if (error) throw new Error(error.message)
}

/** Salva a submissão; o XP só é creditado quando um juiz confiável aprovar. */
export async function submitChallenge(
  challengeId: string, code: string, language: string,
): Promise<string> {
  const userId = await requireUserId()
  const { data, error } = await supabase
    .from('challenge_submissions')
    .insert({ user_id: userId, challenge_id: challengeId, code, language })
    .select('id')
    .maybeSingle()
  if (error) throw new Error(error.message)
  if (!data) throw new Error('Não foi possível enviar a solução.')
  return (data as { id: string }).id
}

export async function toggleGroupMembership(groupId: string, isMember: boolean): Promise<boolean> {
  const userId = await requireUserId()
  if (isMember) {
    const { error } = await supabase.from('study_group_members')
      .delete().eq('group_id', groupId).eq('user_id', userId)
    if (error) throw new Error(error.message)
    return false
  }
  const { error } = await supabase.from('study_group_members')
    .insert({ group_id: groupId, user_id: userId })
  if (error) throw new Error(error.message)
  return true
}

export async function markNotificationRead(notificationId: string): Promise<void> {
  const userId = await requireUserId()
  const { error } = await supabase.from('notification_reads')
    .upsert({ notification_id: notificationId, user_id: userId })
  if (error) throw new Error(error.message)
}
