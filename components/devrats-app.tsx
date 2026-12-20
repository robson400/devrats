'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, BookOpen,
  Check, ChevronDown, Code2, Flame, FolderKanban, Home, Layers3, LogOut,
  Menu, MessageCircle, MoreHorizontal, Plus, Search, Settings, Shield, Sparkles, Swords,
  Terminal, Trophy, UserRound, Users, X, Zap,
} from 'lucide-react'
import {
  fetchAppData, createPost, togglePostLike, submitChallenge, toggleGroupMembership,
  updateProjectProgress, updatePathProgress, fmt, getSessionUser, signOut,
  type Section, type SessionUser, type Profile, type Course, type Project, type Path,
  type Challenge, type ArenaEntry, type ActivityDay, type StudyGroup,
  type Medal, type Notification, type Post,
} from '@/lib/data'
import { supabase } from '@/lib/supabase'
import AuthScreen from './auth-screen'

interface AppData {
  profile: Profile | null
  courses: Course[]
  projects: Project[]
  paths: Path[]
  challenges: Challenge[]
  arena: ArenaEntry[]
  activity: ActivityDay[]
  groups: StudyGroup[]
  medals: Medal[]
  notifications: Notification[]
  posts: Post[]
}

const navItems: { label: Section; icon: typeof Home }[] = [
  { label: 'Dashboard', icon: Home }, { label: 'Arena', icon: Trophy },
  { label: 'Projetos', icon: FolderKanban }, { label: 'Trilhas', icon: BookOpen },
  { label: 'Desafios', icon: Code2 }, { label: 'Comunidade', icon: Users },
  { label: 'Perfil', icon: UserRound },
]

const postTimes = (iso: string) => {
  const minutes = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000))
  if (minutes < 60) return `há ${minutes} min`
  const hours = Math.round(minutes / 60)
  if (hours < 24) return `há ${hours} ${hours === 1 ? 'hora' : 'horas'}`
  const days = Math.round(hours / 24)
  return `há ${days} ${days === 1 ? 'dia' : 'dias'}`
}

function Brand() {
  return <div className="brand"><div className="brand-mark"><Terminal size={20} strokeWidth={2.4} /></div><div><strong>DevRats</strong><span>CODE & ARENA</span></div></div>
}
function Avatar({ initials, color = 'pink', size = 'normal' }: { initials: string; color?: string; size?: string }) {
  return <div className={`avatar avatar-${color} avatar-${size}`}>{initials}</div>
}
function SectionHeading({ eyebrow, title, children }: { eyebrow?: string; title: string; children?: React.ReactNode }) {
  return <div className="section-heading"><div>{eyebrow && <p className="eyebrow">{eyebrow}</p>}<h2>{title}</h2></div>{children}</div>
}
function ProgressBar({ value, tone = 'pink' }: { value: number; tone?: string }) {
  return <div className="progress-track"><span className={`progress-fill fill-${tone}`} style={{ width: `${value}%` }} /></div>
}
function MetricCard({ icon: Icon, label, value, change, tone }: { icon: typeof Zap; label: string; value: string; change: string; tone: string }) {
  return <article className="metric-card"><div className="metric-top"><span className={`metric-icon ${tone}`}><Icon size={17} /></span><span className="metric-change"><ArrowUpRight size={13} />{change}</span></div><div className="metric-value">{value}</div><div className="metric-label">{label}</div><div className="metric-spark"><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /><span /></div></article>
}

function DashboardContent({ data, setSection }: { data: AppData; setSection: (value: Section) => void }) {
  const { profile, courses, challenges, arena, activity } = data
  if (!profile) return null
  const daily = challenges.find(c => c.is_daily) ?? challenges[0]
  const maxDayXp = Math.max(...activity.map(d => d.xp), 1)
  return <>
    <div className="welcome-row"><div><p className="eyebrow">SEXTA-FEIRA, 27 DE NOVEMBRO</p><h1>Olá, {profile.name.split(' ')[0]} <Sparkles className="wave" aria-hidden="true" /></h1><p className="muted">Seu próximo nível está mais perto do que nunca.</p></div><button className="button button-primary" onClick={() => setSection('Desafios')}><Code2 size={16} /> Continuar aprendendo <ArrowRight size={15} /></button></div>
    <div className="metrics-grid">
      <MetricCard icon={Zap} label="XP acumulado" value={fmt(profile.total_xp)} change={`+${fmt(profile.weekly_xp)} esta semana`} tone="metric-pink" />
      <MetricCard icon={Flame} label="Sequência atual" value={`${profile.streak_days} dias`} change={`Seu recorde: ${profile.best_streak_days}`} tone="metric-orange" />
      <MetricCard icon={Trophy} label="Posição na Arena" value={`#${String(profile.arena_position).padStart(2, '0')}`} change={profile.arena_position_change > 0 ? `Subiu ${profile.arena_position_change} posições` : 'Sem mudanças'} tone="metric-purple" />
      <MetricCard icon={Layers3} label="Nível atual" value={profile.level_name} change={`${profile.xp_to_next_level} XP para subir`} tone="metric-green" />
    </div>
    <div className="content-grid dashboard-grid">
      <section className="panel learning-panel"><SectionHeading eyebrow="RETOME DE ONDE PAROU" title="Projetos em andamento"><button className="text-button" onClick={() => setSection('Projetos')}>Ver todos <ArrowRight size={14}/></button></SectionHeading><div className="course-list">{courses.map(course => { const lessonLabel = course.lessons_total > 0 ? `Aula ${Math.min(course.lessons_done + 1, course.lessons_total)} de ${course.lessons_total}` : course.meta; return <article className="course-row" key={course.id}><div className={`course-art art-${course.color}`}>{course.symbol}</div><div className="course-info"><div className="course-line"><span className={`tag tag-${course.color}`}>{course.tag}</span><span className="course-lesson">{lessonLabel}</span></div><h3>{course.title}</h3><div className="course-bottom"><ProgressBar value={course.progress} tone={course.color}/><span>{course.progress}%</span></div><p className="micro muted">{course.meta}</p></div><button aria-label={`Continuar ${course.title}`} className="round-arrow" onClick={() => setSection('Projetos')}><ArrowRight size={17}/></button></article> })}</div><button className="add-course" onClick={() => setSection('Projetos')}><Plus size={15}/> Explorar novos projetos</button></section>
      {daily && <section className="panel challenge-panel"><SectionHeading eyebrow="SEU PRÓXIMO PASSO" title="Desafio do dia"><span className="daily-pill"><Zap size={12}/> +{daily.xp} XP</span></SectionHeading><div className="challenge-feature"><div className="challenge-graphic"><div className="graphic-ring ring-one"/><div className="graphic-ring ring-two"/><Code2 size={29}/><span className="graphic-spark spark-a">✦</span><span className="graphic-spark spark-b">✧</span></div><span className="tag tag-purple">ESTRUTURA DE DADOS</span><h3>{daily.title}</h3><p className="muted">{daily.description}</p><div className="challenge-meta"><span><span className="difficulty-dot"/> {daily.level}</span><span><Terminal size={13}/> {daily.language}</span><span>~20 min</span></div><button className="button button-primary full-button" onClick={() => setSection('Desafios')}>Começar desafio <ArrowRight size={15}/></button></div></section>}
      <section className="panel leaderboard-panel"><SectionHeading eyebrow="SEMANA 48" title="Ranking da Arena"><button className="icon-button" aria-label="Mais opções"><MoreHorizontal size={18}/></button></SectionHeading><div className="ranking-list">{arena.slice(0, 3).map((person, i) => <div className={`rank-row ${person.is_me ? 'rank-you' : ''}`} key={person.id}><span className={`rank-number rank-${person.tone}`}>{String(person.position).padStart(2, '0')}</span><Avatar initials={person.initials} color={person.tone}/><div className="rank-person"><strong>{person.name}</strong><span>{person.handle}</span></div><span className="rank-xp">{fmt(person.xp)} <small>XP</small></span></div>)}</div><div className="your-position"><div><span className="eyebrow">SUA POSIÇÃO</span><strong>#{String(profile.arena_position).padStart(2, '0')} <span>de {fmt(profile.arena_total)} devs</span></strong></div><span className="position-up"><ArrowUpRight size={14}/> +{profile.arena_position_change}</span></div><button className="text-button centered" onClick={() => setSection('Arena')}>Ver ranking completo <ArrowRight size={14}/></button></section>
      <section className="panel activity-panel"><SectionHeading eyebrow="SEU PROGRESSO" title="Atividade semanal"><span className="select-label">Últimos 7 dias <ChevronDown size={13}/></span></SectionHeading><div className="activity-total"><strong>{fmt(profile.weekly_xp)}</strong><span>XP nesta semana <em><ArrowUpRight size={13}/> {profile.weekly_change_pct}%</em></span></div><div className="activity-chart" aria-label="Gráfico de atividade semanal"><div className="chart-guide"><span>600</span><span>400</span><span>200</span><span>0</span></div><div className="chart-columns">{activity.map((d, i) => { const h = Math.round((d.xp / maxDayXp) * 88); return <div className="chart-col" key={d.id}><div className="chart-bar-wrap"><span className={`chart-bar ${d.xp === maxDayXp ? 'bar-active' : ''}`} style={{height:`${h}%`}}/></div><span className={d.xp===maxDayXp?'day-active':''}>{d.weekday}</span></div> })}</div></div><div className="chart-legend"><span/><span>XP conquistado</span><span className="legend-target"/><span>Meta diária</span></div></section>
    </div>
  </>
}

function ProjectsContent({ data, setSection, onStartProject }: { data: AppData; setSection: (value: Section) => void; onStartProject: (project: Project) => void }) {
 const [filter, setFilter] = useState('Todos'); const [query, setQuery] = useState('')
 const visible = data.projects.filter(p => (filter==='Todos'||p.category===filter) && p.title.toLowerCase().includes(query.toLowerCase()))
 return <><SectionHeading eyebrow="APRENDA CONSTRUINDO" title="Projetos guiados"><button className="button button-primary" onClick={()=>setSection('Trilhas')}><Plus size={15}/> Explorar trilhas</button></SectionHeading><p className="page-subtitle">Projetos reais, passo a passo. Construa seu portfólio enquanto aprende.</p><div className="filter-row"><div className="filter-pills">{['Todos','Front-end','Back-end','Full-stack'].map(f=><button key={f} className={`filter-pill ${filter===f?'selected':''}`} onClick={()=>setFilter(f)}>{f}</button>)}</div><label className="search-field"><Search size={15}/><input aria-label="Buscar projetos" placeholder="Buscar projetos..." value={query} onChange={e=>setQuery(e.target.value)}/></label></div><div className="project-grid">{visible.map(p=><article className="project-card" key={p.id}><div className={`project-cover cover-${p.tone}`}><span className="project-symbol">{p.symbol}</span><span className="project-index">PROJETO {String(data.projects.indexOf(p)+1).padStart(2,'0')}</span><span className="project-level">{p.level}</span></div><div className="project-body"><span className={`tag tag-${p.tone}`}>{p.category.toUpperCase()}</span><h3>{p.title}</h3><p className="muted">{p.description}</p><div className="project-tags">{p.tags.map(t=><span key={t}>{t}</span>)}</div><div className="project-meta"><span><BookOpen size={13}/>{p.duration}</span><span><Activity size={13}/>{p.progress?`${p.progress}% concluído`:'Novo projeto'}</span></div>{p.progress>0&&<ProgressBar value={p.progress} tone={p.tone}/>}<button className={`button ${p.progress?'button-primary':'button-secondary'} full-button`} onClick={()=>{onStartProject(p);setSection('Desafios')}}>{p.progress?'Continuar projeto':'Começar projeto'}<ArrowRight size={14}/></button></div></article>)}</div>{!visible.length&&<div className="empty-state">Nenhum projeto encontrado. Tente outro filtro.</div>}</>
}

function ChallengesContent({ data }: { data: AppData }) {
 const { profile, challenges } = data
 const [selected, setSelected] = useState(0); const [sending, setSending] = useState(false); const [code, setCode] = useState('// Escreva sua solução aqui\nfunction inverterArvore(raiz) {\n  // Seu código começa aqui\n  return raiz;\n}')
 if (!challenges.length) return null
 const current = challenges[Math.min(selected, challenges.length - 1)]
 return <><SectionHeading eyebrow="PRATIQUE. EVOLUA. REPITA." title="Desafios de código"><span className="streak-note"><Flame size={15}/> {profile?.streak_days ?? 0} dias de sequência</span></SectionHeading><p className="page-subtitle">Um pouco de prática todos os dias faz toda a diferença.</p><div className="challenge-workspace"><section className="panel challenge-list"><div className="list-head"><h3>Desafios disponíveis</h3><span>{String(challenges.length).padStart(2,'0')} desafios</span></div>{challenges.map((c,i)=><button className={`challenge-list-item ${selected===i?'active':''}`} key={c.id} onClick={()=>setSelected(i)}><span className="list-icon">{c.icon}</span><span className="list-description"><strong>{c.title}</strong><small>{c.language} · {c.level}</small></span><span className="list-xp">+{c.xp} XP</span></button>)}</section><section className="panel editor-panel"><div className="editor-head"><div><span className="tag tag-pink">{current.level.toUpperCase()}</span><h3>{current.title}</h3></div><button className="icon-button" aria-label="Mais opções"><MoreHorizontal size={18}/></button></div><p className="editor-description">{current.description}</p><div className="editor-toolbar"><span><Code2 size={14}/> {current.language}</span><span>Ctrl + Enter para executar</span></div><div className="code-editor"><div className="line-numbers">{code.split('\n').map((_,i)=><span key={i}>{i+1}</span>)}</div><textarea aria-label="Editor de código JavaScript" spellCheck={false} value={code} onChange={e=>setCode(e.target.value)}/></div><div className="test-summary"><div><Check size={15}/> Casos de teste <span>0 / 4</span></div><button className="button button-primary" disabled={sending||!code.trim()} onClick={async()=>{setSending(true);try{await submitChallenge(current.id,code,current.language);alert('Solução enviada! Ela foi salva e será avaliada.')}catch(err){alert(err instanceof Error?err.message:'Não foi possível enviar a solução.')}finally{setSending(false)}}}>{sending?'Enviando...':'Enviar solução'} <ArrowRight size={14}/></button></div></section></div></>
}

function ArenaContent({ data }: { data: AppData }) {
 const { profile, arena } = data
 const [tab,setTab]=useState('Individual')
 if (!profile) return null
 return <><SectionHeading eyebrow="COMPITA COM A COMUNIDADE" title="Arena DevRats"><span className="week-pill">{arena[0]?.week_label ?? 'SEMANA 48 · 2025'}</span></SectionHeading><p className="page-subtitle">Mostre sua evolução e conquiste seu lugar no topo.</p><div className="arena-hero"><div><span className="tag tag-pink">TEMPORADA ATIVA</span><h2>O topo é seu para conquistar.</h2><p>Ganhe XP resolvendo desafios e suba no ranking semanal.</p><span className="arena-countdown"><Activity size={14}/> Reinicia em 3 dias e 14 horas</span></div><div className="arena-score"><Trophy size={30}/><strong>#{String(profile.arena_position).padStart(2,'0')}</strong><span>Sua posição</span></div></div><div className="arena-tabs">{['Individual','Equipes'].map(t=><button className={tab===t?'selected':''} onClick={()=>setTab(t)} key={t}>{t}</button>)}</div><div className="arena-columns"><section className="panel arena-table"><div className="list-head"><h3>Ranking {tab==='Individual'?'individual':'de equipes'}</h3><span>{fmt(profile.arena_total)} participantes</span></div>{arena.map(p=><div className={`rank-row ${p.is_me?'rank-you':''}`} key={p.id}><span className="rank-number">{String(p.position).padStart(2,'0')}</span><Avatar initials={p.initials} color={p.tone}/><div className="rank-person"><strong>{p.name}</strong><span>{p.handle}</span></div><span className="rank-xp">{fmt(p.xp)} <small>XP</small></span></div>)}</section><section className="panel your-arena"><div className="section-heading"><div><p className="eyebrow">SUA TEMPORADA</p><h2>Seu progresso</h2></div><Trophy className="pink-text" size={19}/></div><div className="arena-progress"><div><strong>{fmt(profile.total_xp)}</strong><span> / {fmt(profile.next_level_xp)} XP</span></div><ProgressBar value={Math.min(100, Math.round((profile.total_xp / profile.next_level_xp) * 100))}/><small>Faltam apenas {profile.xp_to_next_level} XP para o próximo nível!</small></div><div className="arena-stat"><span>Desafios concluídos</span><strong>{profile.challenges_completed}</strong></div><div className="arena-stat"><span>Melhor posição</span><strong>#{String(profile.best_arena_position).padStart(2,'0')}</strong></div><div className="arena-stat"><span>Sequência atual</span><strong>{profile.streak_days} dias</strong></div><button className="button button-primary full-button">Ver minhas conquistas <ArrowRight size={15}/></button></section></div></>
}

function PathsContent({ data, setSection, onStartPath }: { data: AppData; setSection: (value: Section) => void; onStartPath: (path: Path) => void }) {
 const [category,setCategory]=useState('Todas')
 return <><SectionHeading eyebrow="SEU MAPA DE EVOLUÇÃO" title="Trilhas de aprendizado"><span className="paths-count"><BookOpen size={14}/> {data.paths.length} trilhas disponíveis</span></SectionHeading><p className="page-subtitle">Uma jornada estruturada do primeiro commit ao seu próximo emprego.</p><div className="filter-pills path-filters">{['Todas','Front-end','Back-end','Full-stack'].map(t=><button key={t} className={`filter-pill ${category===t?'selected':''}`} onClick={()=>setCategory(t)}>{t}</button>)}</div><div className="path-grid">{data.paths.filter(p=>category==='Todas'||p.category===category).map(p=><article className="panel path-card" key={p.id}><div className={`path-icon path-${p.tone}`}>{p.icon}</div><span className={`tag tag-${p.tone}`}>{p.level.toUpperCase()}</span><h3>{p.name}</h3><p className="muted">{p.description}</p><div className="path-details"><span><Layers3 size={14}/>{p.courses_count} módulos</span><span><Activity size={14}/>{p.progress?p.progress+'% concluído':'No seu ritmo'}</span></div>{p.progress>0&&<ProgressBar value={p.progress} tone={p.tone}/>}<button className={`button ${p.progress?'button-primary':'button-secondary'} full-button`} onClick={()=>{onStartPath(p);setSection(p.progress?'Projetos':'Desafios')}}>{p.progress?'Continuar trilha':'Começar trilha'} <ArrowRight size={14}/></button></article>)}</div></>
}

function CommunityContent({ data, user, onPost, onLike, onToggleGroup, posting, postError }: { data: AppData; user: SessionUser; onPost: (body: string) => void; onLike: (post: Post, liked: boolean) => void; onToggleGroup: (group: StudyGroup) => void; posting: boolean; postError: string | null }) {
 const [liked,setLiked]=useState<string[]>(()=>data.posts.filter(item=>item.liked_by_me).map(item=>item.id));const [post,setPost]=useState('')
 const myInitials = user.name.split(' ').map(p => p[0]).slice(0, 2).join('').toUpperCase() || 'DE'
 const submit=()=>{const text=post.trim();if(!text)return;onPost(text);setPost('')}
 return <><SectionHeading eyebrow="APRENDER É MELHOR EM EQUIPE" title="Comunidade"><button className="button button-secondary"><Users size={15}/> Encontrar devs</button></SectionHeading><p className="page-subtitle">Compartilhe conquistas, tire dúvidas e cresça junto.</p><div className="community-layout"><div className="feed-column"><section className="panel compose-box"><Avatar initials={myInitials}/><div className="compose-main"><textarea aria-label="Escreva uma publicação" placeholder="O que você está construindo hoje?" value={post} onChange={e=>setPost(e.target.value)}/><div className="compose-footer"><span><Code2 size={14}/> Compartilhe seu progresso</span><button className="button button-primary" disabled={!post.trim()||posting} onClick={submit}>{posting?'Publicando...':'Publicar'} <ArrowRight size={14}/></button></div></div></section>{postError&&<div className="panel empty-state">Não foi possível publicar: {postError}</div>}{data.posts.map(item=><article className="panel feed-post" key={item.id}><div className="post-head"><Avatar initials={item.author_initials} color={item.author_color}/><div className="rank-person"><strong>{item.author_name} {item.badge&&<span className="mentor-badge">{item.badge}</span>}</strong><span>{postTimes(item.created_at)} · DevRats</span></div><button aria-label="Opções da publicação" className="icon-button"><MoreHorizontal size={18}/></button></div><p>{item.body}</p>{item.tags.length>0&&<div className="post-tags">{item.tags.map(t=><span key={t}>{t}</span>)}</div>}<div className="post-actions"><button onClick={()=>{const willLike=!liked.includes(item.id);setLiked(v=>willLike?[...v,item.id]:v.filter(x=>x!==item.id));onLike(item,willLike)}} className={liked.includes(item.id)?'liked':''}><span>♡</span> {item.likes} curtidas</button><button><MessageCircle size={15}/> comentários</button><button><ArrowDownRight size={15}/> Compartilhar</button></div></article>)}</div><aside className="panel community-aside"><p className="eyebrow">GRUPOS DE ESTUDO</p><h3>Encontre sua tribo</h3>{data.groups.map(g=><div className="group-row" key={g.id}><span className={`group-icon group-${g.color}`}>{g.icon}</span><div><strong>{g.name}</strong><small>{g.members_label}</small></div><button aria-label={g.is_member?`Sair de ${g.name}`:`Entrar em ${g.name}`} title={g.is_member?'Você participa deste grupo':'Entrar no grupo'} className="mini-plus" onClick={()=>onToggleGroup(g)}>{g.is_member?<Check size={14}/>:<Plus size={14}/>}</button></div>)}<button className="text-button">Ver todos os grupos <ArrowRight size={14}/></button><div className="aside-divider"/><p className="eyebrow">DEV DA SEMANA</p><div className="dev-week"><Avatar initials="MB" color="orange"/><div><strong>Mariana Barros</strong><span>1.240 XP esta semana</span></div></div><p className="muted aside-quote">“Consistência vence intensidade. Um commit por dia muda tudo.”</p></aside></div></>
}

function ProfileContent({ data }: { data: AppData }) {
 const { profile, medals } = data
 if (!profile) return null
 return <><SectionHeading eyebrow="SUA JORNADA, SEU ORGULHO" title="Meu perfil"><button className="button button-secondary"><Settings size={15}/> Editar perfil</button></SectionHeading><section className="panel profile-hero"><div className="profile-banner"/><div className="profile-main"><Avatar initials={profile.avatar_initials} size="large"/><div className="profile-identity"><h2>{profile.name} <span className="verified">✓</span></h2><p>{profile.handle} · {profile.member_since_label}</p><div className="profile-badges"><span><Shield size={13}/> {profile.level_name} · Nível {profile.level_number}</span><span><Flame size={13}/> {profile.streak_days} dias de sequência</span></div></div><button className="button button-secondary profile-edit">Editar perfil</button></div><p className="profile-bio">{profile.bio}</p><div className="profile-stats"><div><strong>{fmt(profile.total_xp)}</strong><span>XP total</span></div><div><strong>{profile.challenges_completed}</strong><span>Desafios</span></div><div><strong>{profile.projects_count}</strong><span>Projetos</span></div><div><strong>{profile.achievements_count}</strong><span>Conquistas</span></div></div></section><div className="profile-lower"><section className="panel profile-skills"><SectionHeading eyebrow="MINHA STACK" title="Tecnologias"/><div className="skill-list">{[{name:'JavaScript',value:82,tone:'pink'},{name:'React',value:68,tone:'blue'},{name:'Node.js',value:55,tone:'green'},{name:'TypeScript',value:42,tone:'purple'}].map(s=><div className="skill-row" key={s.name}><div><strong>{s.name}</strong><span>{s.value}%</span></div><ProgressBar value={s.value} tone={s.tone}/></div>)}</div><SectionHeading eyebrow="CONQUISTAS RECENTES" title="Medalhas"/><div className="medal-list">{medals.map(m=><div className="medal" key={m.id}><span className={`medal-icon medal-${m.position}`}>{m.icon}</span><strong>{m.name}</strong></div>)}</div></section><section className="panel profile-projects"><SectionHeading eyebrow="MÃO NA MASSA" title="Projetos desenvolvidos"/><div className="profile-project-item"><div className="project-mini-icon mini-pink"><Code2 size={18}/></div><div><strong>API REST com Node.js</strong><span>Node.js · Express · há 3 dias</span></div><ArrowUpRight size={16}/></div><div className="profile-project-item"><div className="project-mini-icon mini-blue"><Layers3 size={18}/></div><div><strong>Landing page DevFinance</strong><span>React · CSS · há 2 semanas</span></div><ArrowUpRight size={16}/></div><div className="activity-empty"><Activity size={18}/><strong>Consistência é tudo</strong><span>Seu gráfico de atividade aparece aqui.</span></div></section></div></>
}

function LoadingScreen() {
  return <div className="app-shell" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><p className="muted">Carregando DevRats...</p></div>
}

function ErrorScreen({ message, onRetry }: { message: string; onRetry: () => void }) {
  return <div className="app-shell" style={{ minHeight: '100vh', display: 'grid', placeItems: 'center' }}><div style={{ textAlign: 'center' }}><p className="muted">Não foi possível carregar os dados.</p><p className="muted">{message}</p><button className="button button-primary" style={{ marginTop: 12 }} onClick={onRetry}>Tentar novamente</button></div></div>
}

export default function DevRatsApp() {
 const [section,setSection] = useState<Section>('Dashboard')
 const [mobileMenu,setMobileMenu] = useState(false)
 const [notifications,setNotifications] = useState(false)
 const [installEvent,setInstallEvent] = useState<Event|null>(null)
 const [installed,setInstalled] = useState(false)
 const [session,setSession] = useState<SessionUser|null>(null)
 const [sessionChecked,setSessionChecked] = useState(false)
 const [data,setData] = useState<AppData|null>(null)
 const [loadError,setLoadError] = useState<string|null>(null)
 const [posting,setPosting] = useState(false)
 const [postError,setPostError] = useState<string|null>(null)

 useEffect(()=>{
   getSessionUser().then(u => { setSession(u); setSessionChecked(true) }).catch(() => setSessionChecked(true))
   const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
     const u = s?.user
     setSession(u ? { id: u.id, email: u.email ?? '', name: (u.user_metadata?.name as string) ?? u.email?.split('@')[0] ?? '' } : null)
   })
   return () => sub.subscription.unsubscribe()
 }, [])

 useEffect(()=>{
   if (!session) { setData(null); setLoadError(null); return }
   fetchAppData()
     .then(res => { setData(res); setLoadError(null) })
     .catch((err: unknown) => setLoadError(err instanceof Error ? err.message : 'Erro inesperado'))
 }, [session])

 useEffect(()=>{
   if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(()=>undefined)
   const handleInstall=(event:Event)=>{event.preventDefault();setInstallEvent(event)}
   window.addEventListener('beforeinstallprompt',handleInstall)
   window.addEventListener('appinstalled',()=>setInstalled(true))
   return ()=>window.removeEventListener('beforeinstallprompt',handleInstall)
 },[])

 const handlePost = async (body: string) => {
   if (!session) return
   setPosting(true); setPostError(null)
   try {
     const created = await createPost({ authorName: session.name, body })
     setData(prev => prev ? { ...prev, posts: [created, ...prev.posts] } : prev)
   } catch (err) { setPostError(err instanceof Error ? err.message : 'Erro inesperado') } finally { setPosting(false) }
 }

 const handleSignOut = async () => {
   try { await signOut() } catch { /* sessão já encerrada */ }
 }

 const handleLike = (item: Post, liked: boolean) => {
   setData(prev => prev ? { ...prev, posts: prev.posts.map(post => post.id === item.id ? { ...post, likes: Math.max(0, post.likes + (liked ? 1 : -1)), liked_by_me: liked } : post) } : prev)
   togglePostLike(item.id)
     .then(result => setData(prev => prev ? { ...prev, posts: prev.posts.map(post => post.id === item.id ? { ...post, likes: result.likes, liked_by_me: result.liked } : post) } : prev))
     .catch(() => fetchAppData().then(res => setData(res)).catch(() => undefined))
 }

 const handleToggleGroup = (group: StudyGroup) => {
   toggleGroupMembership(group.id, group.is_member)
     .then(isMember => setData(prev => prev ? { ...prev, groups: prev.groups.map(g => {
       if (g.id !== group.id) return g
       const count = Math.max(0, g.members_count + (isMember ? 1 : -1))
       return { ...g, is_member: isMember, members_count: count, members_label: count ? `${fmt(count)} ${count === 1 ? 'membro' : 'membros'}` : 'Seja o primeiro membro' }
     }) } : prev))
     .catch(() => undefined)
 }

 const handleStartProject = (project: Project) => {
   if (!project.progress) updateProjectProgress(project.id, 'in_progress', 0).catch(() => undefined)
 }

 const handleStartPath = (path: Path) => {
   if (!path.progress) updatePathProgress(path.id, 'in_progress', 0).catch(() => undefined)
 }

 const pageDescription = useMemo(()=>({Dashboard:'Seu espaço de evolução no código.',Arena:'Compita, ganhe XP e chegue ao topo.',Projetos:'Aprenda construindo projetos reais.',Trilhas:'Seu mapa de evolução como dev.',Desafios:'Pratique lógica e evolua todos os dias.',Comunidade:'Cresça junto com a comunidade DevRats.',Perfil:'Acompanhe sua jornada de desenvolvimento.'}[section]),[section])
 const startInstall=async()=>{const prompt=installEvent as (Event & {prompt:()=>Promise<void>;userChoice:Promise<{outcome:string}>})|null;if(prompt){await prompt.prompt();const result=await prompt.userChoice;if(result.outcome==='accepted')setInstalled(true);setInstallEvent(null)}else alert('Para instalar: abra o menu do navegador e escolha “Adicionar à tela inicial”.')}

 if (!sessionChecked) return <LoadingScreen />
 if (!session) return <AuthScreen />
 if (loadError) return <ErrorScreen message={loadError} onRetry={() => { setLoadError(null); fetchAppData().then(res => setData(res)).catch((err: unknown) => setLoadError(err instanceof Error ? err.message : 'Erro inesperado')) }} />
 if (!data) return <LoadingScreen />

 const renderContent=()=>{switch(section){case 'Dashboard':return <DashboardContent data={data} setSection={setSection}/>;case 'Arena':return <ArenaContent data={data}/>;case 'Projetos':return <ProjectsContent data={data} setSection={setSection} onStartProject={handleStartProject}/>;case 'Trilhas':return <PathsContent data={data} setSection={setSection} onStartPath={handleStartPath}/>;case 'Desafios':return <ChallengesContent data={data}/>;case 'Comunidade':return <CommunityContent data={data} user={session} onPost={handlePost} onLike={handleLike} onToggleGroup={handleToggleGroup} posting={posting} postError={postError}/>;case 'Perfil':return <ProfileContent data={data}/>}}

 return <div className="app-shell"><aside className={`sidebar ${mobileMenu?'sidebar-open':''}`}><div className="sidebar-top"><Brand/><button className="mobile-close icon-button" aria-label="Fechar menu" onClick={()=>setMobileMenu(false)}><X size={19}/></button><div className="workspace-label"><span className="online-dot"/> ESPAÇO DE ESTUDOS <ChevronDown size={13}/></div><nav className="main-nav" aria-label="Navegação principal">{navItems.map(({label,icon:Icon})=><button key={label} className={`nav-item ${section===label?'nav-active':''}`} onClick={()=>{setSection(label);setMobileMenu(false)}}><Icon size={17}/><span>{label}</span>{label==='Arena'&&<span className="nav-hot">LIVE</span>}{section===label&&<span className="nav-indicator"/>}</button>)}</nav><div className="sidebar-promo"><div className="promo-icon promo-mascot"><Image src="/devrats-icon.png" alt="Mascote DevRats" width={40} height={40}/></div><strong>Um desafio por dia.</strong><p>Pequenos passos. Grandes devs.</p><button onClick={()=>setSection('Desafios')}>Ver desafio <ArrowRight size={13}/></button><div className="promo-glow"/></div></div><div className="sidebar-bottom"><button className="nav-item settings-item"><Settings size={17}/><span>Configurações</span></button><div className="user-card"><Avatar initials={data.profile?.avatar_initials ?? 'LM'}/><div className="user-copy"><strong>{data.profile?.name ?? session.name}</strong><span>{data.profile?.level_name ?? 'Code Rat'} · Nv. {data.profile?.level_number ?? 1}</span></div><button className="icon-button logout-button" aria-label="Sair" title="Sair" onClick={handleSignOut}><LogOut size={16}/></button></div></div></aside>
 <div className="sidebar-scrim" onClick={()=>setMobileMenu(false)} aria-hidden="true"/><main className="main-area"><header className="topbar"><div className="topbar-left"><button className="mobile-menu-button icon-button" aria-label="Abrir menu" onClick={()=>setMobileMenu(true)}><Menu size={20}/></button><div className="breadcrumb"><span>DevRats</span><span className="breadcrumb-slash">/</span><strong>{section}</strong></div></div><div className="topbar-actions"><div className="top-streak"><Flame size={15}/><span>{data.profile?.streak_days ?? 0}</span></div><div className="top-xp"><Zap size={15}/><span>{fmt(data.profile?.total_xp ?? 0)} XP</span></div><div className="notification-wrap"><button className={`icon-button notification-button ${notifications?'notification-on':''}`} aria-label="Notificações" onClick={()=>setNotifications(!notifications)}><Bell size={18}/><i/></button>{notifications&&<div className="notification-popover"><div className="notification-title"><strong>Notificações</strong><span>{data.notifications.length} novas</span></div>{data.notifications.map(n=><div className="notification-item" key={n.id}><span className="notification-dot"/><div><strong>{n.title}</strong><small>{n.body}</small></div></div>)}</div>}</div><Avatar initials={data.profile?.avatar_initials ?? 'DE'}/></div></header><div className="page-content"><div className="page-title-mobile"><h1>{section}</h1><p>{pageDescription}</p></div>{renderContent()}<footer className="app-footer"><span>DEV RATS <b>·</b> CODIFIQUE SEU PRÓXIMO NÍVEL</span><button onClick={startInstall} disabled={installed}>{installed?'App instalado':<><Plus size={13}/> Instalar app</>}</button></footer></div></main><nav className="mobile-nav" aria-label="Navegação mobile">{navItems.slice(0,5).map(({label,icon:Icon})=><button key={label} className={section===label?'mobile-nav-active':''} onClick={()=>setSection(label)}><Icon size={19}/><span>{label}</span></button>)}</nav>{installEvent&&<button className="install-banner" onClick={startInstall}><span className="install-icon"><Terminal size={17}/></span><span><strong>Leve o DevRats com você</strong><small>Instale o app no seu dispositivo</small></span><ArrowRight size={17}/></button>}</div>
}
