'use client'

import { useState } from 'react'
import { ArrowRight, Code2, Loader2, Lock, Mail, Terminal, UserRound } from 'lucide-react'
import { signIn, signUp } from '@/lib/data'

export default function AuthScreen() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (busy) return
    setError(null)
    if (!email.trim() || !password) { setError('Preencha e-mail e senha.'); return }
    if (mode === 'signup' && !name.trim()) { setError('Informe seu nome.'); return }
    if (password.length < 6) { setError('A senha precisa de pelo menos 6 caracteres.'); return }
    setBusy(true)
    try {
      if (mode === 'signup') await signUp(email.trim(), password, name.trim())
      else await signIn(email.trim(), password)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro inesperado. Tente novamente.')
    } finally {
      setBusy(false)
    }
  }

  return <div className="auth-screen">
    <div className="auth-card">
      <div className="brand auth-brand"><div className="brand-mark"><Terminal size={20} strokeWidth={2.4} /></div><div><strong>DevRats</strong><span>CODE &amp; ARENA</span></div></div>
      <div className="auth-tabs">
        <button className={mode === 'signin' ? 'selected' : ''} onClick={() => { setMode('signin'); setError(null) }}>Entrar</button>
        <button className={mode === 'signup' ? 'selected' : ''} onClick={() => { setMode('signup'); setError(null) }}>Criar conta</button>
      </div>
      <form onSubmit={submit} className="auth-form">
        {mode === 'signup' && <label className="auth-field">
          <span><UserRound size={14} /> Nome</span>
          <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Seu nome" autoComplete="name" />
        </label>}
        <label className="auth-field">
          <span><Mail size={14} /> E-mail</span>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="voce@exemplo.com" autoComplete="email" required />
        </label>
        <label className="auth-field">
          <span><Lock size={14} /> Senha</span>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Mínimo 6 caracteres" autoComplete={mode === 'signup' ? 'new-password' : 'current-password'} required minLength={6} />
        </label>
        {error && <p className="auth-error" role="alert">{error}</p>}
        <button type="submit" className="button button-primary full-button" disabled={busy}>
          {busy ? <Loader2 size={15} className="auth-spin" /> : mode === 'signup' ? <><Code2 size={15} /> Criar minha conta</> : <>Entrar</>}
          {!busy && <ArrowRight size={14} />}
        </button>
      </form>
      <p className="auth-foot">Aprenda código, suba no ranking e construa projetos reais.</p>
    </div>
  </div>
}
