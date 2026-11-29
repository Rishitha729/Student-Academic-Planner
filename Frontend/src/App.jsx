import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { api } from './services/api'
import { sendFocusBlockerCommand } from './services/focusBlocker'
import './App.css'
import './theme.css'
import './auth.css'
import './focus.css'
import { LegalDialog, PolicyLinks } from './LegalPolicies'
import './policies.css'

const NAV = [
  ['overview', 'Overview', '⌂'], ['subjects', 'Subjects', '▤'], ['assignments', 'Assignments', '✓'],
  ['planner', 'Study planner', '▦'], ['attendance', 'Attendance', '◷'], ['goals', 'Goals', '◎'], ['progress', 'Progress', '▥'], ['profile', 'Profile', '○'],
]
const ENDPOINT = { subjects: '/subjects', assignments: '/assignments', planner: '/study-sessions', attendance: '/attendance', goals: '/goals' }
const BLOCK_SITE_PRESETS = [
  { label: 'YouTube', domains: ['youtube.com', 'youtu.be'] },
  { label: 'Instagram', domains: ['instagram.com'] },
  { label: 'TikTok', domains: ['tiktok.com'] },
  { label: 'Reddit', domains: ['reddit.com'] },
  { label: 'X', domains: ['x.com'] },
  { label: 'Netflix', domains: ['netflix.com'] },
  { label: 'Twitch', domains: ['twitch.tv'] },
  { label: 'Discord', domains: ['discord.com'] },
  { label: 'Facebook', domains: ['facebook.com'] },
]
const TITLES = { overview: 'Your study snapshot for today.', subjects: 'Keep your courses and study focus in one place.', assignments: 'Stay ahead of every deadline.', planner: 'Make a little progress, one focused session at a time.', attendance: 'Keep track of the classes you attend.', goals: 'Small milestones add up to big progress.', progress: 'A clear view of the habits you are building.', profile: 'Manage your account and password.' }
const emptyForm = {
  subjects: { name: '', code: '', description: '', color: '#6478f5' },
  assignments: { title: '', subjectId: '', dueDate: '', priority: 'Medium', status: 'Pending', notes: '' },
  planner: { title: '', subjectId: '', date: new Date().toISOString().slice(0, 10), startTime: '09:00', durationMinutes: 60, priority: 'Medium', notes: '' },
  attendance: { subjectId: '', date: new Date().toISOString().slice(0, 10), present: true, note: '' },
  goals: { title: '', category: 'Study', targetDate: '', progress: 0 },
}
const formatDate = (value) => value ? new Date(`${String(value).slice(0, 10)}T12:00:00`).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'No date'
const subjectLabel = (id, subjects) => subjects.find((subject) => subject._id === (id?._id || id))?.name || 'No subject'
const currentTimeMs = () => Date.now()

function App() {
  const [user, setUser] = useState(null)
  const [resetToken, setResetToken] = useState(() => new URLSearchParams(window.location.search).get('resetToken') || '')
  const [mode, setMode] = useState(() => new URLSearchParams(window.location.search).has('resetToken') ? 'reset' : 'login')
  const [authForm, setAuthForm] = useState({ name: '', email: '', password: '' })
  const [page, setPage] = useState('overview')
  const [data, setData] = useState({ subjects: [], assignments: [], planner: [], attendance: [], goals: [] })
  const [summary, setSummary] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('plannerToken')))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [authMessage, setAuthMessage] = useState('')
  const [toast, setToast] = useState('')
  const [modal, setModal] = useState('')
  const [legalDocument, setLegalDocument] = useState(null)
  const [form, setForm] = useState({})
  const [search, setSearch] = useState('')

  const refresh = useCallback(async () => {
    const keys = Object.keys(ENDPOINT)
    const values = await Promise.all(keys.map((key) => api(ENDPOINT[key])))
    setData(Object.fromEntries(keys.map((key, index) => [key, values[index]])))
    setSummary(await api('/progress/summary'))
  }, [])

  useEffect(() => {
    let active = true
    if (!localStorage.getItem('plannerToken')) return () => { active = false }
    api('/auth/me').then(async ({ user: current }) => {
      if (!active) return
      setUser(current)
      await refresh()
    }).catch((err) => {
      localStorage.removeItem('plannerToken')
      if (active && err.status === 0) setError(err.message)
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [refresh])

  useEffect(() => {
    if (!toast) return undefined
    const timer = window.setTimeout(() => setToast(''), 2600)
    return () => window.clearTimeout(timer)
  }, [toast])

  const counts = useMemo(() => ({
    pending: data.assignments.filter((item) => item.status !== 'Completed').length,
    sessions: data.planner.filter((item) => !item.completed).length,
    attendance: summary?.attendance?.percentage || 0,
  }), [data, summary])

  async function authenticate(event) {
    event.preventDefault()
    if (mode === 'register' && !authForm.policyAccepted) {
      setError('Please agree to the User Policy and acknowledge the Privacy Policy to create an account.')
      return
    }
    setBusy(true); setError('')
    try {
      if (mode === 'forgot') {
        const result = await api('/auth/forgot-password', { method: 'POST', body: { email: authForm.email } })
        setAuthMessage(result.message)
        return
      }
      if (mode === 'reset') {
        const result = await api('/auth/reset-password', { method: 'POST', body: { token: resetToken, password: authForm.password } })
        window.history.replaceState({}, '', window.location.pathname)
        setResetToken('')
        setMode('login')
        setAuthForm({ name: '', email: authForm.email, password: '' })
        setAuthMessage(result.message)
        return
      }
      const result = await api(mode === 'login' ? '/auth/login' : '/auth/register', { method: 'POST', body: authForm })
      localStorage.setItem('plannerToken', result.token); setUser(result.user); await refresh()
    } catch (err) { setError(err.message) } finally { setBusy(false); setLoading(false) }
  }

  const googleSignIn = useCallback(async (credential) => {
    if (mode === 'register' && !authForm.policyAccepted) {
      setError('Please agree to the User Policy and acknowledge the Privacy Policy before creating your account.')
      return
    }
    setBusy(true); setError(''); setAuthMessage('')
    try {
      const result = await api('/auth/google', { method: 'POST', body: { credential, policyAccepted: mode === 'register' && authForm.policyAccepted === true } })
      localStorage.setItem('plannerToken', result.token); setUser(result.user); await refresh()
    } catch (err) { setError(err.message) } finally { setBusy(false); setLoading(false) }
  }, [refresh, mode, authForm.policyAccepted])

  function signOut() {
    localStorage.removeItem('plannerToken'); setUser(null); setData({ subjects: [], assignments: [], planner: [], attendance: [], goals: [] }); setSummary(null)
  }

  function openForm(kind) { setForm({ ...emptyForm[kind] }); setModal(kind); setError('') }

  async function save(event) {
    event.preventDefault(); setBusy(true); setError('')
    const body = { ...form }
    if ('subjectId' in body && !body.subjectId) body.subjectId = null
    for (const key of ['date', 'dueDate', 'targetDate']) if (body[key]) body[key] = new Date(`${body[key]}T12:00:00`).toISOString()
    if (body.durationMinutes !== undefined) body.durationMinutes = Number(body.durationMinutes)
    if (body.progress !== undefined) body.progress = Number(body.progress)
    try { await api(ENDPOINT[modal], { method: 'POST', body }); await refresh(); setModal(''); setToast('Saved successfully') }
    catch (err) { setError(err.message) } finally { setBusy(false) }
  }

  async function update(kind, id, changes, message = 'Updated successfully') {
    try { await api(`${ENDPOINT[kind]}/${id}`, { method: 'PATCH', body: changes }); await refresh(); setToast(message) }
    catch (err) { setError(err.message) }
  }

  async function remove(kind, id) {
    if (!window.confirm('Delete this item? This cannot be undone.')) return
    try { await api(`${ENDPOINT[kind]}/${id}`, { method: 'DELETE' }); await refresh(); setToast('Item deleted') }
    catch (err) { setError(err.message) }
  }

  async function updateProfile(profile) {
    try {
      const result = await api('/auth/me', { method: 'PATCH', body: profile })
      setUser(result.user)
      setToast('Profile updated')
      return true
    } catch (err) {
      setError(err.message)
      return false
    }
  }

  if (loading) return <div className="loading-screen"><span className="brand-mark">S</span><p>Getting your planner ready…</p></div>
  if (!user) return <>
    <AuthScreen mode={mode} setMode={(next) => { setMode(next); setError(''); setAuthMessage('') }} form={authForm} setForm={setAuthForm} submit={authenticate} busy={busy} error={error} message={authMessage} resetToken={resetToken} googleSignIn={googleSignIn} openLegal={setLegalDocument} />
    <LegalDialog policy={legalDocument} onClose={() => setLegalDocument(null)} />
  </>

  const active = NAV.find(([id]) => id === page)
  const subjects = data.subjects
  const filtered = (items, keys) => items.filter((item) => keys.some((key) => String(item[key] || '').toLowerCase().includes(search.toLowerCase())))

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><span className="brand-mark">S</span><span>study<span className="brand-light">space</span></span></div>
      <p className="nav-caption">WORKSPACE</p>
      <nav className="main-nav" aria-label="Main navigation">{NAV.map(([id, label, icon]) => <button key={id} className={`nav-item ${page === id ? 'active' : ''}`} onClick={() => { setPage(id); setSearch('') }}><span className="nav-icon">{icon}</span>{label}{id === 'assignments' && counts.pending > 0 && <span className="nav-count">{counts.pending}</span>}</button>)}</nav>
      <div className="sidebar-bottom"><div className="quote-card"><span>✦</span><p>“The secret of getting ahead is getting started.”</p><small>— Mark Twain</small></div><button className="user-card" onClick={signOut} title="Sign out"><span className="avatar">{user.name?.[0]?.toUpperCase()}</span><span className="user-meta"><strong>{user.name}</strong><small>Sign out</small></span><span className="signout-icon">↗</span></button></div>
    </aside>
    <main className="main-content">
      <header className="topbar"><div className="breadcrumb">My workspace <span>/</span> <strong>{active?.[1]}</strong></div><div className="topbar-right"><span className="today-label">{new Date().toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}</span><span className="top-avatar">{user.name?.[0]?.toUpperCase()}</span></div></header>
      <div className="page-wrap">
        <div className="page-heading"><div><p className="eyebrow">YOUR ACADEMIC HUB</p><h1>{page === 'overview' ? `Good day, ${user.name?.split(' ')[0]} 👋` : active?.[1]}</h1><p className="page-subtitle">{TITLES[page]}</p></div>{page !== 'progress' && page !== 'profile' && <button className="primary-button" onClick={() => openForm(page === 'overview' ? 'planner' : page)}><span>＋</span>{page === 'overview' ? 'Plan a session' : `Add ${page === 'planner' ? 'session' : page === 'attendance' ? 'record' : page.slice(0, -1)}`}</button>}</div>
        {error && <div className="notice error-notice"><span>!</span>{error}<button onClick={() => setError('')} aria-label="Dismiss">×</button></div>}
        {page === 'overview' && <Dashboard data={data} summary={summary} counts={counts} setPage={setPage} openForm={openForm} update={update} />}
        {page === 'subjects' && <SubjectsPage items={filtered(data.subjects, ['name', 'code', 'description'])} remove={(id) => remove('subjects', id)} />}
        {page === 'assignments' && <AssignmentsPage items={filtered(data.assignments, ['title', 'notes'])} subjects={subjects} update={(id, changes) => update('assignments', id, changes)} remove={(id) => remove('assignments', id)} search={search} setSearch={setSearch} />}
        {page === 'planner' && <PlannerPage items={filtered(data.planner, ['title', 'notes'])} subjects={subjects} update={(id, changes, message) => update('planner', id, changes, message)} remove={(id) => remove('planner', id)} userId={user.id} />}
        {page === 'attendance' && <AttendancePage items={data.attendance} subjects={subjects} summary={summary} openForm={openForm} remove={(id) => remove('attendance', id)} />}
        {page === 'goals' && <GoalsPage items={data.goals} update={(id, changes) => update('goals', id, changes)} remove={(id) => remove('goals', id)} />}
        {page === 'progress' && <ProgressPage data={data} summary={summary} />}
        {page === 'profile' && <ProfilePage user={user} onSave={updateProfile} />}
        <PolicyLinks onOpen={setLegalDocument} className="site-policy-links" />
      </div>
    </main>
    <LegalDialog policy={legalDocument} onClose={() => setLegalDocument(null)} />
    {modal && <RecordModal kind={modal} form={form} setForm={setForm} subjects={subjects} close={() => setModal('')} submit={save} busy={busy} error={error} />}
    {toast && <div className="toast"><span>✓</span>{toast}</div>}
  </div>
}

function AuthScreen({ mode, setMode, form, setForm, submit, busy, error, message, resetToken, googleSignIn, openLegal }) {
  const googleButton = useRef(null)
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID
  useEffect(() => {
    if (!googleClientId || !['login', 'register'].includes(mode) || !googleButton.current) return undefined
    let cancelled = false
    const initialize = () => {
      if (cancelled || !window.google?.accounts?.id || !googleButton.current) return
      window.google.accounts.id.initialize({ client_id: googleClientId, callback: ({ credential }) => googleSignIn(credential) })
      googleButton.current.replaceChildren()
      window.google.accounts.id.renderButton(googleButton.current, { theme: 'outline', size: 'large', shape: 'rectangular', width: 360, text: 'continue_with' })
    }
    if (window.google?.accounts?.id) initialize()
    else {
      let script = document.querySelector('script[data-google-identity]')
      if (!script) {
        script = document.createElement('script')
        script.src = 'https://accounts.google.com/gsi/client'
        script.async = true
        script.defer = true
        script.dataset.googleIdentity = 'true'
        document.head.appendChild(script)
      }
      script.addEventListener('load', initialize)
    }
    return () => { cancelled = true }
  }, [googleClientId, googleSignIn, mode])
  const register = mode === 'register'
  const forgot = mode === 'forgot'
  const reset = mode === 'reset'
  const changeMode = (next) => { setMode(next); setForm({ ...form, password: '', policyAccepted: false }) }
  return <div className="auth-layout"><section className="auth-art"><div className="brand auth-brand"><span className="brand-mark">S</span><span>study<span className="brand-light">space</span></span></div><div className="art-copy"><span className="art-orbit">✦</span><p className="eyebrow">YOUR NEXT CHAPTER STARTS HERE</p><h1>Make room for<br /><em>your potential.</em></h1><p>A calmer way to organize your classes, goals, and the work that gets you where you want to go.</p><div className="art-dots"><i /><i /><i /></div></div><div className="auth-illustration"><div className="illustration-card"><div className="illus-top"><span /><span /><span /></div><div className="illus-lines"><b /><b /><b /></div><div className="illus-chart"><i /><i /><i /><i /><i /><i /><i /></div></div><span className="floating-star">✧</span></div><small className="art-footer">A little progress, every day.</small></section><section className="auth-panel"><form className="auth-form" onSubmit={submit}><p className="eyebrow">WELCOME TO STUDYSPACE</p><h2>{register ? 'Create your account' : forgot ? 'Reset your password' : reset ? 'Choose a new password' : 'Welcome back'}</h2><p className="auth-subtitle">{register ? 'Start building a study routine that works for you.' : forgot ? 'We’ll send a reset link if an account matches your email.' : reset ? 'Choose a new password for your account.' : 'Sign in to pick up where you left off.'}</p>{error && <div className="notice error-notice">{error}</div>}{message && <div className="auth-message">{message}</div>}{reset && !resetToken && <div className="notice error-notice">This reset link is missing. Request a new password reset.</div>}{register && <Field label="Full name"><input required autoComplete="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></Field>}{!reset && <Field label="Email address"><input required type="email" autoComplete="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></Field>}{mode !== 'forgot' && <Field label={reset ? 'New password' : 'Password'}><input required minLength="8" type="password" autoComplete={register || reset ? 'new-password' : 'current-password'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="At least 8 characters" /></Field>}{mode === 'login' && <button className="forgot-link" type="button" onClick={() => changeMode('forgot')}>Forgot password?</button>}{reset && <Field label="Confirm new password"><input required minLength="8" type="password" value={form.confirmPassword || ''} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} placeholder="Enter the new password again" /></Field>}{register && <label className="policy-consent"><input type="checkbox" required checked={Boolean(form.policyAccepted)} onChange={(e) => setForm({ ...form, policyAccepted: e.target.checked })} /><span>I agree to the <a href="#user-policy" onClick={(e) => { e.preventDefault(); openLegal('terms') }}>User Policy</a> and acknowledge the <a href="#privacy-policy" onClick={(e) => { e.preventDefault(); openLegal('privacy') }}>Privacy Policy</a>.</span></label>}<button className="primary-button auth-submit" disabled={busy || (reset && (!resetToken || form.password !== form.confirmPassword))}>{busy ? 'Please wait…' : register ? 'Create account' : forgot ? 'Send reset link' : reset ? 'Save new password' : 'Sign in'} <span>→</span></button>{['login', 'register'].includes(mode) && <><div className="auth-divider"><span>or continue with</span></div>{googleClientId ? <div className="google-button-wrap" ref={googleButton} /> : <p className="google-setup-note">Google sign-in will be available after its client ID is configured.</p>}</>}{mode === 'forgot' || mode === 'reset' ? <p className="auth-switch"><button type="button" onClick={() => changeMode('login')}>Back to sign in</button></p> : <p className="auth-switch">{register ? 'Already have an account?' : 'New to Studyspace?'} <button type="button" onClick={() => changeMode(register ? 'login' : 'register')}>{register ? 'Sign in' : 'Create an account'}</button></p>}<p className="auth-note">Your study space is private to your account.</p><PolicyLinks onOpen={openLegal} className="auth-policy-links" /></form></section></div>
}

function Dashboard({ data, summary, counts, setPage, openForm, update }) {
  const pending = data.assignments.filter((item) => item.status !== 'Completed').sort((a, b) => new Date(a.dueDate) - new Date(b.dueDate)).slice(0, 4)
  const sessions = data.planner.filter((item) => !item.completed).sort((a, b) => new Date(a.date) - new Date(b.date)).slice(0, 3)
  const minutes = summary?.study?.totalMinutes || 0
  const stats = [
    ['Active subjects', data.subjects.length, 'Keep your focus clear', '▤', 'lavender'],
    ['Open assignments', counts.pending, 'One step at a time', '✓', 'peach'],
    ['Study time logged', minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`, 'Your effort adds up', '◷', 'mint'],
    ['Attendance rate', `${counts.attendance}%`, 'Showing up matters', '◎', 'blue'],
  ]
  return <>
    <section className="welcome-banner"><div><span className="banner-tag">A GOOD DAY TO LEARN</span><h2>Your goals are closer<br />than they feel.</h2><p>Make today count with one focused study session.</p><button className="banner-button" onClick={() => openForm('planner')}>Plan your day <span>→</span></button></div><div className="banner-art"><div className="sun-disc" /><div className="banner-book book-one" /><div className="banner-book book-two" /><div className="banner-book book-three" /><span className="banner-spark">✦</span></div><div className="banner-index">01 <span>/ 04</span></div></section>
    <section className="stats-grid">{stats.map(([label, value, sub, icon, tone]) => <div className="stat-card" key={label}><div className={`stat-icon ${tone}`}>{icon}</div><p>{label}</p><strong>{value}</strong><small>{sub}</small></div>)}</section>
    <section className="dashboard-columns"><div className="content-card"><div className="section-head"><div><p className="eyebrow">KEEP MOVING</p><h3>Upcoming assignments</h3></div><button className="text-button" onClick={() => setPage('assignments')}>See all <span>→</span></button></div>{pending.length ? <div className="compact-list">{pending.map((item) => <div className="compact-row" key={item._id}><button className="task-check" onClick={() => update('assignments', item._id, { status: 'Completed' }, 'Assignment completed')} aria-label="Mark complete" /><div className="compact-main"><strong>{item.title}</strong><small>{subjectLabel(item.subjectId, data.subjects)}</small></div><span className={`priority-pill ${item.priority?.toLowerCase()}`}>{item.priority}</span><span className="compact-date">{formatDate(item.dueDate)}</span></div>)}</div> : <EmptyState title="No assignments yet" text="Add a deadline and we’ll keep it on your radar." action="Add assignment" onClick={() => openForm('assignments')} />}</div>
      <div className="content-card"><div className="section-head"><div><p className="eyebrow">YOUR ROUTINE</p><h3>Study sessions</h3></div><button className="icon-button" onClick={() => openForm('planner')} aria-label="Add a session">＋</button></div>{sessions.length ? <div className="session-list">{sessions.map((item) => <div className="session-item" key={item._id}><div className="session-time">{item.startTime || '09:00'}<small>{item.durationMinutes} min</small></div><div className="session-divider" /><div className="session-info"><strong>{item.title}</strong><small>{subjectLabel(item.subjectId, data.subjects)} · {formatDate(item.date)}</small></div><button className="tiny-check" onClick={() => update('planner', item._id, { completed: true }, 'Session completed')} aria-label="Complete session">✓</button></div>)}</div> : <EmptyState title="Make time to focus" text="Schedule your first study session." action="Plan a session" onClick={() => openForm('planner')} />}</div></section>
    <section className="bottom-row"><div className="content-card"><div className="section-head"><div><p className="eyebrow">YOUR COURSE LOAD</p><h3>Subject snapshot</h3></div><button className="text-button" onClick={() => setPage('subjects')}>Manage <span>→</span></button></div>{data.subjects.length ? <div className="subject-chips">{data.subjects.slice(0, 6).map((item) => <div className="subject-chip" key={item._id}><span style={{ background: item.color || '#6478f5' }} />{item.name}<small>{item.code}</small></div>)}</div> : <EmptyState title="Add your subjects" text="Build a home for all your courses." action="Add subject" onClick={() => openForm('subjects')} />}</div><div className="motivation-card"><span className="motivation-spark">✦</span><p>“Success is the sum of small efforts, repeated day in and day out.”</p><small>ROBERT COLLIER</small></div></section>
  </>
}

function SubjectsPage({ items, remove }) {
  return items.length ? <div className="entity-grid">{items.map((item) => <article className="subject-card" key={item._id}><div className="subject-card-top"><span className="subject-color" style={{ background: item.color || '#6478f5' }} /><button className="delete-button" onClick={() => remove(item._id)} aria-label={`Delete ${item.name}`}>×</button></div><p className="eyebrow">{item.code || 'SUBJECT'}</p><h3>{item.name}</h3><p>{item.description || 'A space to keep your learning organized.'}</p><div className="subject-card-foot"><span>Added {formatDate(item.createdAt)}</span><span>↗</span></div></article>)}</div> : <EmptyPage icon="▤" title="Your subjects start here" text="Add your courses to connect assignments, sessions, and attendance." />
}

function AssignmentsPage({ items, subjects, update, remove, search, setSearch }) {
  const [filter, setFilter] = useState('All')
  const shown = items.filter((item) => filter === 'All' || item.status === filter)
  return <><div className="list-toolbar"><div className="filter-tabs">{['All', 'Pending', 'In progress', 'Completed'].map((value) => <button key={value} className={filter === value ? 'selected' : ''} onClick={() => setFilter(value)}>{value}</button>)}</div><input className="search-input" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search assignments…" /></div>{shown.length ? <div className="content-card table-card"><div className="table-head assignment-table"><span>ASSIGNMENT</span><span>SUBJECT</span><span>DUE DATE</span><span>PRIORITY</span><span>STATUS</span><span /></div>{shown.map((item) => <div className="table-row assignment-table" key={item._id}><div className="table-title"><button className={`task-check ${item.status === 'Completed' ? 'checked' : ''}`} onClick={() => update(item._id, { status: item.status === 'Completed' ? 'Pending' : 'Completed' })}>{item.status === 'Completed' ? '✓' : ''}</button><div><strong className={item.status === 'Completed' ? 'strikethrough' : ''}>{item.title}</strong><small>{item.notes || 'No notes'}</small></div></div><span>{subjectLabel(item.subjectId, subjects)}</span><span>{formatDate(item.dueDate)}</span><span className={`priority-pill ${item.priority?.toLowerCase()}`}>{item.priority}</span><select className="status-select" value={item.status} onChange={(e) => update(item._id, { status: e.target.value })}><option>Pending</option><option>In progress</option><option>Completed</option></select><button className="delete-button" onClick={() => remove(item._id)} aria-label="Delete assignment">×</button></div>)}</div> : <EmptyPage icon="✓" title={filter === 'All' ? 'No assignments yet' : `No ${filter.toLowerCase()} assignments`} text="Add your next task and give yourself a clear next step." />}</>
}

function PlannerPage({ items, subjects, update, remove, userId }) {
  const siteStorageKey = `plannerBlockedDomains:${userId}`
  const timerStorageKey = `plannerActiveFocus:${userId}`
  const [blockedDomains, setBlockedDomains] = useState(() => {
    try { return JSON.parse(localStorage.getItem(siteStorageKey) || '[]') } catch { return [] }
  })
  const [customDomain, setCustomDomain] = useState('')
  const [activeFocus, setActiveFocus] = useState(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(timerStorageKey) || 'null')
      return stored?.endsAt > Date.now() ? stored : null
    } catch { return null }
  })
  const restoredFocus = useRef(Boolean(activeFocus))
  const [now, setNow] = useState(() => currentTimeMs())
  const [extensionStatus, setExtensionStatus] = useState('checking')
  const [focusNotice, setFocusNotice] = useState('')
  const planned = items.filter((item) => !item.completed).sort((a, b) => new Date(a.date) - new Date(b.date))
  const done = items.filter((item) => item.completed)

  useEffect(() => {
    localStorage.setItem(siteStorageKey, JSON.stringify(blockedDomains))
  }, [blockedDomains, siteStorageKey])

  useEffect(() => {
    let mounted = true
    sendFocusBlockerCommand({ action: 'ping' }).then((result) => {
      if (mounted) setExtensionStatus(result.ok ? 'ready' : 'missing')
    })
    return () => { mounted = false }
  }, [])

  useEffect(() => {
    if (!restoredFocus.current || !activeFocus || extensionStatus !== 'ready') return
    restoredFocus.current = false
    sendFocusBlockerCommand({ action: 'start', domains: activeFocus.domains || blockedDomains, endsAt: activeFocus.endsAt }).then((result) => {
      if (!result.ok) {
        setExtensionStatus('missing')
        setFocusNotice('The saved timer is still running, but its website block could not be restored.')
      }
    })
  }, [activeFocus, blockedDomains, extensionStatus])

  useEffect(() => {
    if (!activeFocus) return undefined
    let finished = false
    const tick = () => {
      const time = Date.now()
      setNow(time)
      if (!finished && activeFocus.endsAt <= time) {
        finished = true
        localStorage.removeItem(timerStorageKey)
        setActiveFocus(null)
        setFocusNotice(`Focus timer finished for “${activeFocus.title}”. The selected sites are available again.`)
        sendFocusBlockerCommand({ action: 'stop' })
      }
    }
    tick()
    const interval = window.setInterval(tick, 1000)
    return () => window.clearInterval(interval)
  }, [activeFocus, timerStorageKey])

  function toggleDomain(domain) {
    setBlockedDomains((current) => current.includes(domain) ? current.filter((item) => item !== domain) : [...current, domain])
    setFocusNotice('')
  }

  function togglePreset(domains) {
    if (activeFocus) return
    const allSelected = domains.every((domain) => blockedDomains.includes(domain))
    if (allSelected) {
      setBlockedDomains(blockedDomains.filter((domain) => !domains.includes(domain)))
      setFocusNotice('')
      return
    }
    const additions = domains.filter((domain) => !blockedDomains.includes(domain))
    if (blockedDomains.length + additions.length > 30) {
      setFocusNotice('You can select up to 30 domains. Remove one before adding this site.')
      return
    }
    setBlockedDomains([...blockedDomains, ...additions])
    setFocusNotice('')
  }

  function addCustomDomain(event) {
    event.preventDefault()
    if (activeFocus) return
    const raw = customDomain.trim()
    let domain
    try { domain = new URL(raw.includes('://') ? raw : `https://${raw}`).hostname.toLowerCase().replace(/^www\./, '') } catch { domain = '' }
    if (!/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(domain) || domain.endsWith('.local')) {
      setFocusNotice('Enter a website domain, such as example.com.')
      return
    }
    if (blockedDomains.includes(domain)) {
      setFocusNotice(`${domain} is already in your block list.`)
      return
    }
    if (blockedDomains.length >= 30) {
      setFocusNotice('You can select up to 30 domains for one focus session.')
      return
    }
    setBlockedDomains((current) => [...current, domain])
    setCustomDomain('')
    setFocusNotice(`${domain} added to your list.`)
  }

  async function startFocus(item) {
    if (activeFocus) return
    if (!blockedDomains.length) {
      setFocusNotice('Choose at least one website to block, or add a custom domain.')
      return
    }
    let extensionReady = extensionStatus === 'ready'
    if (extensionStatus === 'checking') {
      const ping = await sendFocusBlockerCommand({ action: 'ping' })
      extensionReady = ping.ok
      setExtensionStatus(ping.ok ? 'ready' : 'missing')
    }
    const durationMinutes = Math.min(1440, Math.max(1, Number(item.durationMinutes) || 25))
    const focus = { sessionId: item._id, title: item.title, domains: [...blockedDomains], endsAt: currentTimeMs() + durationMinutes * 60 * 1000 }
    const result = extensionReady
      ? await sendFocusBlockerCommand({ action: 'start', domains: focus.domains, endsAt: focus.endsAt })
      : { ok: false, unavailable: true }
    if (!result.ok && !result.unavailable) {
      setFocusNotice(result.error || 'The extension could not start blocking. Reload the extension and try again.')
      return
    }
    localStorage.setItem(timerStorageKey, JSON.stringify(focus))
    restoredFocus.current = false
    setActiveFocus(focus)
    setNow(currentTimeMs())
    setFocusNotice(result.ok
      ? `Focus started. Blocking ${result.domains.length} selected ${result.domains.length === 1 ? 'domain' : 'domains'}.`
      : 'Timer started, but websites are not blocked. Install the Studyspace Chrome extension and reload this page to enable blocking.')
  }

  async function stopFocus() {
    await sendFocusBlockerCommand({ action: 'stop' })
    localStorage.removeItem(timerStorageKey)
    restoredFocus.current = false
    setActiveFocus(null)
    setNow(currentTimeMs())
    setFocusNotice('Focus stopped. Your selected websites are available again.')
  }

  const secondsLeft = activeFocus ? Math.max(0, Math.ceil((activeFocus.endsAt - now) / 1000)) : 0
  const presetDomains = new Set(BLOCK_SITE_PRESETS.flatMap((site) => site.domains))
  const customDomains = blockedDomains.filter((domain) => !presetDomains.has(domain))
  const statusLabel = extensionStatus === 'ready' ? 'Extension connected' : extensionStatus === 'checking' ? 'Checking extension…' : 'Extension not detected'

  return <div className="planner-layout"><div className="content-card planner-calendar"><div className="section-head"><div><p className="eyebrow">FOCUS TIME</p><h3>Upcoming sessions</h3></div><span className="soft-badge">{planned.length} planned</span></div>{activeFocus && <div className="active-focus-banner"><div><span className="eyebrow">FOCUS IN PROGRESS</span><strong>{activeFocus.title}</strong><small>{(activeFocus.domains || blockedDomains).length} selected domains · {statusLabel}</small></div><strong className="focus-countdown">{String(Math.floor(secondsLeft / 60)).padStart(2, '0')}:{String(secondsLeft % 60).padStart(2, '0')}</strong><button className="secondary-button" onClick={stopFocus}>Stop focus</button></div>}{focusNotice && <p className={`focus-notice ${extensionStatus === 'missing' && activeFocus ? 'focus-notice-warning' : ''}`} role="status">{focusNotice}</p>}{planned.length ? <div className="planner-list">{planned.map((item) => <div className="planner-row" key={item._id}><div className="planner-date"><strong>{new Date(item.date).getDate()}</strong><small>{new Date(item.date).toLocaleDateString(undefined, { month: 'short' })}</small></div><div className="planner-line" /><div className="planner-detail"><div><h4>{item.title}</h4><p>{subjectLabel(item.subjectId, subjects)} · {item.startTime || '09:00'} · {item.durationMinutes} minutes</p></div><span className={`priority-pill ${item.priority?.toLowerCase()}`}>{item.priority}</span></div><button className="start-focus-button" disabled={Boolean(activeFocus)} onClick={() => startFocus(item)}>{activeFocus?.sessionId === item._id ? 'Running' : 'Start focus'}</button><button className="tiny-check" onClick={() => update(item._id, { completed: true }, 'Study session completed')} aria-label="Complete session">✓</button><button className="delete-button" onClick={() => remove(item._id)} aria-label="Delete session">×</button></div>)}</div> : <EmptyState title="No sessions planned" text="Put a little focus time on your calendar." />}</div><div className="planner-side"><section className="content-card blocker-card"><div className="blocker-card-heading"><div><p className="eyebrow">YOUR FOCUS RULES</p><h3>Websites to block</h3></div><span className={`extension-status ${extensionStatus}`}>{statusLabel}</span></div><p className="blocker-description">Choose the sites you want blocked while a study timer runs. Your choices are saved on this browser for your account.</p><div className="blocker-presets">{BLOCK_SITE_PRESETS.map((site) => <label className="blocker-choice" key={site.label}><input type="checkbox" disabled={Boolean(activeFocus)} checked={site.domains.every((domain) => blockedDomains.includes(domain))} onChange={() => togglePreset(site.domains)} /><span>{site.label}</span></label>)}</div><form className="custom-domain-form" onSubmit={addCustomDomain}><label htmlFor="focus-custom-domain">Add a website</label><div><input id="focus-custom-domain" disabled={Boolean(activeFocus)} value={customDomain} onChange={(event) => setCustomDomain(event.target.value)} placeholder="example.com" /><button className="secondary-button" type="submit" disabled={Boolean(activeFocus)}>Add</button></div></form>{customDomains.length > 0 && <div className="custom-domain-list" aria-label="Custom websites">{customDomains.map((domain) => <button key={domain} type="button" disabled={Boolean(activeFocus)} onClick={() => toggleDomain(domain)} title={`Remove ${domain}`}>{domain}<span>×</span></button>)}</div>}<p className="extension-help">{extensionStatus === 'ready' ? 'Chrome extension is ready. Selected sites will be blocked until the timer ends.' : 'Install the extension from the project’s extension folder and reload this tab to enable website blocking.'}</p></section><div className="focus-card"><span>✦</span><p className="eyebrow">FOCUS TIP</p><h3>Give your attention a place to land.</h3><p>Try a short, distraction-free session. You can always build from there.</p><div className="focus-duration">25 <small>MIN FOCUS</small></div></div><div className="content-card completed-card"><p className="eyebrow">RECENT WINS</p><h3>Completed sessions</h3>{done.length ? done.slice(0, 4).map((item) => <div className="mini-completed" key={item._id}><span>✓</span><div><strong>{item.title}</strong><small>{formatDate(item.date)}</small></div></div>) : <p className="muted-note">Finished sessions will show up here.</p>}</div></div></div>
}

function AttendancePage({ items, subjects, summary, openForm, remove }) {
  const courseStats = subjects.map((subject) => { const marked = items.filter((item) => (item.subjectId?._id || item.subjectId) === subject._id); const present = marked.filter((item) => item.present).length; return { ...subject, marked: marked.length, present, rate: marked.length ? Math.round(present / marked.length * 100) : 0 } })
  const recent = [...items].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8)
  return <><div className="attendance-summary"><div><span className="stat-icon blue">◷</span><p>Overall attendance</p><strong>{summary?.attendance?.percentage || 0}<small>%</small></strong></div><div><span className="stat-icon mint">✓</span><p>Classes attended</p><strong>{summary?.attendance?.present || 0}<small> / {summary?.attendance?.total || 0}</small></strong></div><div className="attendance-tip"><span>✦</span><div><strong>Consistency is a superpower.</strong><p>Keep marking each class to see a more complete picture.</p></div><button className="primary-button compact" onClick={() => openForm('attendance')}>＋ Mark attendance</button></div></div><div className="section-head standalone-head"><div><p className="eyebrow">BY COURSE</p><h3>Subject attendance</h3></div></div>{courseStats.length ? <div className="attendance-grid">{courseStats.map((item) => <div className="attendance-card" key={item._id}><div className="att-card-head"><span className="subject-color" style={{ background: item.color || '#6478f5' }} /><div><strong>{item.name}</strong><small>{item.marked ? `${item.present} of ${item.marked} classes attended` : 'No classes marked'}</small></div><b>{item.rate}%</b></div><div className="progress-track"><i style={{ width: `${item.rate}%`, background: item.color || '#6478f5' }} /></div></div>)}</div> : <EmptyPage icon="◷" title="Add a subject first" text="Create a subject before you start tracking attendance." />}{recent.length > 0 && <div className="content-card attendance-recent"><div className="section-head"><div><p className="eyebrow">RECENT RECORDS</p><h3>Class history</h3></div></div>{recent.map((item) => <div className="history-row" key={item._id}><span className={`attendance-dot ${item.present ? 'present' : 'absent'}`} /><strong>{subjectLabel(item.subjectId, subjects)}</strong><span>{formatDate(item.date)}</span><span className={item.present ? 'present-text' : 'absent-text'}>{item.present ? 'Present' : 'Absent'}</span><button className="delete-button" onClick={() => remove(item._id)} aria-label="Delete record">×</button></div>)}</div>}</>
}

function GoalsPage({ items, update, remove }) {
  return items.length ? <div className="goals-grid">{items.map((item) => <article className={`goal-card ${item.completed ? 'goal-complete' : ''}`} key={item._id}><div className="goal-card-top"><span className="goal-category">{item.category || 'STUDY'}</span><button className="delete-button" onClick={() => remove(item._id)} aria-label="Delete goal">×</button></div><h3>{item.title}</h3><p className="goal-due">Target · {formatDate(item.targetDate)}</p><div className="goal-progress-label"><span>Your progress</span><strong>{item.progress}%</strong></div><div className="progress-track"><i style={{ width: `${item.progress}%` }} /></div><input className="range-input" type="range" min="0" max="100" step="5" value={item.progress} onChange={(e) => update(item._id, { progress: Number(e.target.value), completed: Number(e.target.value) === 100 })} aria-label={`Progress for ${item.title}`} /><small className="range-hint">Drag to update progress</small></article>)}</div> : <EmptyPage icon="◎" title="What would you like to achieve?" text="Set a clear goal and track how far you’ve come." />
}

function ProgressPage({ data, summary }) {
  const bars = ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((day) => ({ day, minutes: 0 }))
  data.planner.forEach((session) => { const index = (new Date(session.date).getDay() + 6) % 7; bars[index].minutes += Number(session.durationMinutes || 0) })
  const max = Math.max(...bars.map((item) => item.minutes), 60)
  const studyMinutes = summary?.study?.totalMinutes || 0
  return <><div className="progress-hero"><div><p className="eyebrow">KEEP SHOWING UP</p><h2>Progress is built<br />one session at a time.</h2><p>Here’s what your steady effort looks like so far.</p></div><div className="progress-ring" style={{ '--progress': `${summary?.goals?.averageProgress || 0}%` }}><div><strong>{summary?.goals?.averageProgress || 0}%</strong><small>GOAL PROGRESS</small></div></div></div><div className="progress-metrics"><div className="content-card metric-card"><span className="stat-icon lavender">◷</span><p>Total study time</p><strong>{Math.floor(studyMinutes / 60)}<small> hrs </small>{studyMinutes % 60}<small> min</small></strong></div><div className="content-card metric-card"><span className="stat-icon peach">✓</span><p>Assignments finished</p><strong>{summary?.assignments?.completed || 0}<small> / {summary?.assignments?.total || 0}</small></strong></div><div className="content-card metric-card"><span className="stat-icon mint">◎</span><p>Goals in progress</p><strong>{data.goals.filter((item) => !item.completed).length}<small> goals</small></strong></div></div><div className="content-card chart-card"><div className="section-head"><div><p className="eyebrow">YOUR STUDY RHYTHM</p><h3>Study minutes by weekday</h3></div><span className="soft-badge">All sessions</span></div><div className="bar-chart">{bars.map((item, index) => <div className="bar-column" key={`${index}-${item.day}`}><div className="bar-value">{item.minutes ? `${item.minutes}m` : ''}</div><div className="bar-track"><i style={{ height: `${Math.max(item.minutes / max * 100, 4)}%` }} /></div><small>{item.day}</small></div>)}</div></div></>
}

function ProfilePage({ user, onSave }) {
  const [details, setDetails] = useState({ name: user.name || '', email: user.email || '', currentPassword: '', newPassword: '' })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  async function saveProfile(event) {
    event.preventDefault()
    setSaving(true)
    setMessage('')
    const saved = await onSave(details)
    setSaving(false)
    if (saved) {
      setDetails((current) => ({ ...current, currentPassword: '', newPassword: '' }))
      setMessage('Your account details have been saved.')
    }
  }
  return <div className="profile-layout"><div className="profile-intro"><span className="profile-avatar">{details.name?.[0]?.toUpperCase()}</span><p className="eyebrow">YOUR ACCOUNT</p><h2>{details.name}</h2><p>{details.email}</p><div className="profile-note"><span>✦</span><p>Your planner data is tied to this account and stays private to you.</p></div></div><form className="content-card profile-form" onSubmit={saveProfile}><div className="section-head"><div><p className="eyebrow">PERSONAL DETAILS</p><h3>Profile information</h3></div></div><Field label="Full name"><input required autoComplete="name" value={details.name} onChange={(e) => setDetails({ ...details, name: e.target.value })} /></Field><Field label="Email address"><input required type="email" autoComplete="email" value={details.email} onChange={(e) => setDetails({ ...details, email: e.target.value })} /></Field><div className="profile-divider" /><p className="eyebrow">PASSWORD</p><p className="profile-help">Leave these blank if you don’t want to change your password.</p><Field label="Current password"><input type="password" autoComplete="current-password" value={details.currentPassword} onChange={(e) => setDetails({ ...details, currentPassword: e.target.value })} /></Field><Field label="New password"><input type="password" minLength="8" autoComplete="new-password" value={details.newPassword} onChange={(e) => setDetails({ ...details, newPassword: e.target.value })} placeholder="At least 8 characters" /></Field>{message && <p className="profile-success">✓ {message}</p>}<button className="primary-button profile-save" disabled={saving}>{saving ? 'Saving…' : 'Save changes'} <span>→</span></button></form></div>
}

const fields = {
  subjects: [['name', 'Subject name', 'text', true], ['code', 'Course code', 'text'], ['description', 'Short description', 'textarea'], ['color', 'Subject color', 'color']],
  assignments: [['title', 'Assignment title', 'text', true], ['subjectId', 'Subject', 'subject'], ['dueDate', 'Due date', 'date', true], ['priority', 'Priority', 'select', false, ['Low', 'Medium', 'High']], ['status', 'Status', 'select', false, ['Pending', 'In progress', 'Completed']], ['notes', 'Notes', 'textarea']],
  planner: [['title', 'Session focus', 'text', true], ['subjectId', 'Subject', 'subject'], ['date', 'Date', 'date', true], ['startTime', 'Start time', 'time', true], ['durationMinutes', 'Duration in minutes', 'number', true], ['priority', 'Priority', 'select', false, ['Low', 'Medium', 'High']], ['notes', 'Notes', 'textarea']],
  attendance: [['subjectId', 'Subject', 'subject', true], ['date', 'Class date', 'date', true], ['present', 'Attendance', 'select', true, ['Present', 'Absent']], ['note', 'Note (optional)', 'text']],
  goals: [['title', 'What do you want to achieve?', 'text', true], ['category', 'Category', 'text'], ['targetDate', 'Target date', 'date', true], ['progress', 'Starting progress', 'number']],
}

function RecordModal({ kind, form, setForm, subjects, close, submit, busy, error }) {
  const titles = { subjects: 'Add a subject', assignments: 'Add an assignment', planner: 'Plan a study session', attendance: 'Mark attendance', goals: 'Create a goal' }
  return <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) close() }}><form className="record-modal" onSubmit={submit}><div className="modal-head"><div><p className="eyebrow">MAKE IT HAPPEN</p><h2>{titles[kind]}</h2></div><button type="button" className="close-button" onClick={close} aria-label="Close">×</button></div><div className="modal-fields">{fields[kind].map(([name, label, type, required = false, options]) => <Field label={label} wide={type === 'textarea'} key={name}>{type === 'subject' ? <select required={required} value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })}><option value="">Choose a subject</option>{subjects.map((subject) => <option key={subject._id} value={subject._id}>{subject.name}</option>)}</select> : type === 'select' ? <select required={required} value={name === 'present' ? form[name] ? 'Present' : 'Absent' : form[name]} onChange={(e) => setForm({ ...form, [name]: name === 'present' ? e.target.value === 'Present' : e.target.value })}>{options.map((option) => <option key={option}>{option}</option>)}</select> : type === 'textarea' ? <textarea rows="3" value={form[name] || ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} placeholder="Add a few details…" /> : <input required={required} min={name === 'durationMinutes' ? 5 : name === 'progress' ? 0 : undefined} max={name === 'progress' ? 100 : undefined} type={type} value={form[name] ?? ''} onChange={(e) => setForm({ ...form, [name]: e.target.value })} placeholder={type === 'text' && name !== 'name' ? 'Type here…' : undefined} />}</Field>)}</div>{error && <div className="notice error-notice">{error}</div>}<div className="modal-actions"><button className="secondary-button" type="button" onClick={close}>Cancel</button><button className="primary-button" disabled={busy}>{busy ? 'Saving…' : 'Save'} <span>→</span></button></div></form></div>
}

function Field({ label, children, wide = false }) { return <label className={`field-label ${wide ? 'wide-field' : ''}`}>{label}{children}</label> }
function EmptyState({ title, text, action, onClick }) { return <div className="empty-state"><span className="empty-spark">✦</span><strong>{title}</strong><p>{text}</p>{action && <button className="text-button" onClick={onClick}>{action} <span>→</span></button>}</div> }
function EmptyPage({ icon, title, text }) { return <div className="empty-page"><span className="empty-page-icon">{icon}</span><h3>{title}</h3><p>{text}</p></div> }

export default App


