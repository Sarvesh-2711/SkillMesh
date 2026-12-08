import { lazy, Suspense, useCallback, useEffect, useMemo, useState, useSyncExternalStore, type FormEvent } from 'react'
import {
  Activity,
  ArrowRight,
  Bell,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  CircleHelp,
  Clock3,
  Compass,
  FileText,
  LayoutDashboard,
  Lightbulb,
  LoaderCircle,
  Menu,
  Network,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Target,
  TrendingUp,
  UsersRound,
  X,
  Zap,
  type LucideIcon,
} from 'lucide-react'
import { useLocation, useNavigate } from 'react-router-dom'
import './App.css'

const SkillDistributionChart = lazy(() => import('./SkillDistributionChart'))
const TalentUniversePage = lazy(() => import('./modules/TalentUniversePage'))
const DiscoverTalentPage = lazy(() => import('./modules/DiscoverTalentPage'))
const TeamDNAPage = lazy(() => import('./modules/TeamDNAPage'))
const ProjectMatcherPage = lazy(() => import('./modules/ProjectMatcherPage'))
const MeetCollaboratePage = lazy(() => import('./modules/MeetCollaboratePage'))
const InterviewStudioPage = lazy(() => import('./modules/InterviewStudioPage'))
const ResumeIntelligencePage = lazy(() => import('./modules/ResumeIntelligencePage'))
const CareerPathFinderPage = lazy(() => import('./modules/CareerPathFinderPage'))
const OpportunityMarketplacePage = lazy(() => import('./modules/OpportunityMarketplacePage'))
const SkillAnalyticsPage = lazy(() => import('./modules/SkillAnalyticsPage'))
const SettingsPage = lazy(() => import('./modules/SettingsPage'))

type SkillDatum = { name: string; category: string; students: number }
type Profile = {
  id: string
  name: string
  branch: string
  department: string
  academic_year: string
  availability: string
  is_demo: boolean
  skills: { name: string; category: string; proficiency: number }[]
}
type Summary = {
  demo_students: number
  available_skills: number
  active_projects: number
  demo_opportunities: number
  data_source: string
  skill_distribution: SkillDatum[]
}
type WorkspaceSearchResult = { type: string; title: string; subtitle: string; path: string; id: string }
type WorkspaceNotification = {
  id: string
  title: string
  message: string
  related_type: string | null
  read: boolean
  created_at: string
}
type PageDefinition = {
  title: string
  path: string
  icon: LucideIcon
  description: string
}

const pages: PageDefinition[] = [
  { title: 'Command Center', path: '/', icon: LayoutDashboard, description: 'Your overview of the SkillMesh demo workspace.' },
  { title: 'Talent Universe', path: '/talent-universe', icon: Network, description: 'Explore the people, skills, and projects that connect your campus.' },
  { title: 'Discover Talent', path: '/discover-talent', icon: UsersRound, description: 'Find people with skills and interests that complement your goals.' },
  { title: 'Team DNA', path: '/team-dna', icon: Activity, description: 'Understand the strengths and skill gaps in a project team.' },
  { title: 'Project Matcher', path: '/project-matcher', icon: Target, description: 'Turn a project brief into a balanced, skill-aware team.' },
  { title: 'Meet & Collaborate', path: '/meet-collaborate', icon: CalendarDays, description: 'Plan focused collaboration sessions and keep the team aligned.' },
  { title: 'Interview Studio', path: '/interview-studio', icon: Sparkles, description: 'Practice technical and behavioral interviews with transparent, rule-based feedback.' },
  { title: 'Resume Intelligence', path: '/resume-intelligence', icon: FileText, description: 'Review your resume and identify practical next improvements.' },
  { title: 'Placement Hub', path: '/placement-hub', icon: BriefcaseBusiness, description: 'Explore demo opportunities and keep application activity organized.' },
  { title: 'Career Path Finder', path: '/career-path-finder', icon: Lightbulb, description: 'Map your interests and current skills to a learning roadmap.' },
  { title: 'Opportunity Radar', path: '/opportunity-radar', icon: Compass, description: 'Discover events, internships, workshops, and project opportunities.' },
  { title: 'Skill Analytics', path: '/skill-analytics', icon: TrendingUp, description: 'See the skills represented in the current demo dataset.' },
  { title: 'Settings', path: '/settings', icon: Settings, description: 'Manage your local guest workspace preferences.' },
]

const quickActions = [
  { title: 'Discover Talent', subtitle: 'Find your next collaborator', icon: UsersRound, path: '/discover-talent', tone: 'cyan' },
  { title: 'Build a Team', subtitle: 'Balance skills for a project', icon: Network, path: '/team-dna', tone: 'violet' },
  { title: 'Practice Interview', subtitle: 'Prepare with guided practice', icon: Sparkles, path: '/interview-studio', tone: 'blue' },
  { title: 'Analyze Resume', subtitle: 'Find your next improvement', icon: FileText, path: '/resume-intelligence', tone: 'pink' },
  { title: 'Explore Opportunities', subtitle: 'Browse demo listings', icon: BriefcaseBusiness, path: '/opportunity-radar', tone: 'green' },
]

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const currentDateLabel = new Intl.DateTimeFormat('en', { weekday: 'short', month: 'short', day: 'numeric' }).format(new Date())
const notificationPreferenceKey = 'skillmesh:notifications-enabled'

function subscribeToNotificationPreference(callback: () => void) {
  window.addEventListener('storage', callback)
  window.addEventListener('skillmesh-settings-changed', callback)
  return () => {
    window.removeEventListener('storage', callback)
    window.removeEventListener('skillmesh-settings-changed', callback)
  }
}

function getNotificationPreference() {
  return localStorage.getItem(notificationPreferenceKey) !== 'false'
}

async function fetchWorkspaceNotifications(): Promise<WorkspaceNotification[]> {
  const response = await fetch(`${apiUrl}/api/notifications?limit=20`)
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const detail = typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string'
      ? body.detail
      : 'Notifications are unavailable.'
    throw new Error(detail)
  }
  return body as WorkspaceNotification[]
}

async function fetchDashboardData(): Promise<{ summary: Summary; profiles: Profile[] }> {
  const [summaryResponse, profilesResponse] = await Promise.all([
    fetch(`${apiUrl}/api/summary`),
    fetch(`${apiUrl}/api/profiles`),
  ])
  if (!summaryResponse.ok || !profilesResponse.ok) {
    throw new Error('The SkillMesh API returned an unsuccessful response.')
  }
  const [summary, profiles] = await Promise.all([
    summaryResponse.json() as Promise<Summary>,
    profilesResponse.json() as Promise<Profile[]>,
  ])
  return { summary, profiles }
}

function App() {
  const navigate = useNavigate()
  const location = useLocation()
  const [summary, setSummary] = useState<Summary | null>(null)
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [loading, setLoading] = useState(true)
  const [apiError, setApiError] = useState('')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchResults, setSearchResults] = useState<WorkspaceSearchResult[]>([])
  const [searchLoading, setSearchLoading] = useState(false)
  const [searchError, setSearchError] = useState('')
  const [notifications, setNotifications] = useState<WorkspaceNotification[]>([])
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationsLoading, setNotificationsLoading] = useState(false)
  const [notificationsError, setNotificationsError] = useState('')
  const notificationsEnabled = useSyncExternalStore(subscribeToNotificationPreference, getNotificationPreference, () => true)
  const [mobileNavOpen, setMobileNavOpen] = useState(false)
  const [profileMenuOpen, setProfileMenuOpen] = useState(false)
  const [toast, setToast] = useState('')

  useEffect(() => {
    document.documentElement.scrollTop = 0
    document.body.scrollTop = 0
  }, [location.pathname])

  const retryDashboardData = useCallback(async () => {
    setLoading(true)
    setApiError('')
    try {
      const data = await fetchDashboardData()
      setSummary(data.summary)
      setProfiles(data.profiles)
    } catch (error) {
      setApiError(error instanceof Error ? error.message : 'Could not load dashboard data.')
      setSummary(null)
      setProfiles([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchDashboardData()
      .then((data) => {
        if (!active) return
        setSummary(data.summary)
        setProfiles(data.profiles)
      })
      .catch((error: unknown) => {
        if (!active) return
        setApiError(error instanceof Error ? error.message : 'Could not load dashboard data.')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(''), 3200)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    let active = true
    const query = search.trim()
    if (query.length < 2) return
    const timer = window.setTimeout(() => {
      setSearchLoading(true)
      fetch(`${apiUrl}/api/search?q=${encodeURIComponent(query)}`)
        .then(async (response) => {
          const body: unknown = await response.json().catch(() => null)
          if (!response.ok) {
            const detail = typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string'
              ? body.detail
              : 'Workspace search is unavailable.'
            throw new Error(detail)
          }
          return body as { results: WorkspaceSearchResult[] }
        })
        .then((body) => {
          if (!active) return
          setSearchResults(body.results)
          setSearchError('')
        })
        .catch((reason: unknown) => {
          if (!active) return
          setSearchError(reason instanceof Error ? reason.message : 'Workspace search is unavailable.')
          setSearchResults([])
        })
        .finally(() => {
          if (active) setSearchLoading(false)
        })
    }, 220)
    return () => {
      active = false
      window.clearTimeout(timer)
    }
  }, [search])

  const refreshNotifications = useCallback(async () => {
    setNotificationsLoading(true)
    try {
      setNotifications(await fetchWorkspaceNotifications())
      setNotificationsError('')
    } catch (reason) {
      setNotificationsError(reason instanceof Error ? reason.message : 'Notifications are unavailable.')
    } finally {
      setNotificationsLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!notificationsEnabled) return
    let active = true
    const loadNotifications = async () => {
      try {
        const items = await fetchWorkspaceNotifications()
        if (active) {
          setNotifications(items)
          setNotificationsError('')
        }
      } catch (reason) {
        if (active) setNotificationsError(reason instanceof Error ? reason.message : 'Notifications are unavailable.')
      } finally {
        if (active) setNotificationsLoading(false)
      }
    }
    void loadNotifications()
    const timer = window.setInterval(() => { void loadNotifications() }, 30000)
    return () => {
      active = false
      window.clearInterval(timer)
    }
  }, [notificationsEnabled])

  const currentPage = pages.find((page) => page.path === location.pathname) ?? pages[0]
  const moduleTitle = currentPage.path === '/team-dna' || currentPage.path === '/project-matcher'
    ? currentPage.title
    : undefined
  const moduleLoading = <ModuleLoading title={moduleTitle} />
  const filteredPages = useMemo(() => {
    const query = search.trim().toLowerCase()
    return query ? pages.filter((page) => page.title.toLowerCase().includes(query)) : []
  }, [search])
  const goTo = (path: string) => {
    navigate(path)
    setMobileNavOpen(false)
    setSearchOpen(false)
    setSearch('')
    setProfileMenuOpen(false)
    setNotificationsOpen(false)
    setSearchResults([])
    setSearchError('')
    setSearchLoading(false)
  }

  const runSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (searchResults[0]) goTo(searchResults[0].path)
    else if (filteredPages[0]) goTo(filteredPages[0].path)
    else if (searchError) setToast(searchError)
    else if (search.trim()) setToast(`No module found for “${search.trim()}”. Try a module name.`)
  }

  const markNotificationRead = async (notification: WorkspaceNotification) => {
    try {
      const response = await fetch(`${apiUrl}/api/notifications/${notification.id}/read`, { method: 'POST' })
      if (!response.ok) throw new Error('Could not mark this notification as read.')
      const updated = await response.json() as WorkspaceNotification
      setNotifications((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (reason) {
      setToast(reason instanceof Error ? reason.message : 'Could not update this notification.')
    }
  }

  return (
    <div className="app-shell">
      {mobileNavOpen && <button className="nav-scrim" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
      <aside className={`sidebar ${mobileNavOpen ? 'sidebar-open' : ''}`}>
        <div className="sidebar-brand-row">
          <button className="brand-lockup" onClick={() => goTo('/')} aria-label="SkillMesh Command Center">
            <span className="brand-mark"><Network size={20} strokeWidth={2.2} /></span>
            <span className="brand-name">skill<span>mesh</span><small>THE TALENT NETWORK</small></span>
          </button>
          <button className="mobile-close" aria-label="Close menu" onClick={() => setMobileNavOpen(false)}><X size={18} /></button>
        </div>
        <div className="workspace-switcher">
          <span className="workspace-avatar">G</span>
          <span><strong>Guest Workspace</strong><small>Demo environment</small></span>
          <span className="workspace-status" />
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="side-nav" aria-label="Main navigation">
          {pages.map((page) => {
            const Icon = page.icon
            const active = page.path === currentPage.path
            return (
              <button key={page.path} className={`nav-item ${active ? 'nav-item-active' : ''}`} onClick={() => goTo(page.path)} aria-current={active ? 'page' : undefined}>
                <Icon size={17} strokeWidth={1.8} />
                <span>{page.title}</span>
                {active && <span className="active-indicator" />}
              </button>
            )
          })}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><span className="help-icon"><CircleHelp size={17} /></span><span><strong>Need a hand?</strong><small>Explore the demo workspace</small></span><ArrowRight size={15} /></div>
          <div className="sidebar-footer"><span className="online-dot" /> Demo data · Local workspace <span className="version">v0.2</span></div>
        </div>
      </aside>

      <div className="main-shell">
        <header className="topbar">
          <div className="topbar-left">
            <button className="mobile-menu" aria-label="Open navigation" onClick={() => setMobileNavOpen(true)}><Menu size={20} /></button>
            <span className="breadcrumb">Workspace <span>/</span> <strong>{currentPage.title}</strong></span>
          </div>
          <div className="topbar-actions">
            <form className="global-search" onSubmit={runSearch}>
              <Search size={16} />
              <input aria-label="Search SkillMesh" placeholder="Search workspace..." value={search} onChange={(event) => { const value = event.target.value; setSearch(value); setSearchResults([]); setSearchError(''); setSearchLoading(value.trim().length >= 2); setSearchOpen(true) }} onFocus={() => setSearchOpen(true)} />
              <kbd>⌘ K</kbd>
              {searchOpen && search && (
                <div className="search-results">
                  {searchLoading && <p>Searching workspace…</p>}
                  {searchError && <p role="alert">{searchError}</p>}
                  {searchResults.length > 0 && <><span className="search-results-caption">WORKSPACE RESULTS</span>{searchResults.slice(0, 5).map((result) => {
                    const Icon = result.type === 'student' ? UsersRound : result.type === 'project' ? Target : result.type === 'opportunity' ? BriefcaseBusiness : result.type === 'meeting' ? CalendarDays : result.type === 'team' ? Network : Activity
                    return <button type="button" className="search-result-row" key={`${result.type}-${result.id}`} onClick={() => goTo(result.path)}><Icon size={15} /><span className="search-result-copy"><strong>{result.title}</strong><small>{result.type} · {result.subtitle}</small></span><ArrowRight size={14} /></button>
                  })}</>}
                  {filteredPages.length > 0 && <><span className="search-results-caption">MODULES</span>{filteredPages.slice(0, 4).map((page) => {
                    const Icon = page.icon
                    return <button type="button" key={page.path} onClick={() => goTo(page.path)}><Icon size={15} /><span className="search-result-copy"><strong>{page.title}</strong><small>Open module</small></span><ArrowRight size={14} /></button>
                  })}</>}
                  {!searchLoading && !searchError && searchResults.length === 0 && filteredPages.length === 0 && <p>No workspace matches. Try a name, skill, project, or module.</p>}
                </div>
              )}
            </form>
            <div className="notification-wrap">
              <button className="icon-button notification-button" aria-label="Open notification center" aria-expanded={notificationsOpen} disabled={!notificationsEnabled} title={notificationsEnabled ? 'Open notification center' : 'Notification center disabled in settings'} onClick={() => setNotificationsOpen((open) => !open)}>
                <Bell size={18} />{notifications.filter((item) => !item.read).length > 0 && <span className="notification-dot" />}
              </button>
              {notificationsOpen && <div className="notification-popover">
                <div className="notification-popover-heading"><span><strong>Notifications</strong><small>{notifications.filter((item) => !item.read).length} unread · guest workspace</small></span><button aria-label="Refresh notifications" onClick={() => void refreshNotifications()} disabled={notificationsLoading}><RefreshCw size={14} /></button></div>
                {notificationsError ? <p className="notification-empty" role="alert">{notificationsError}<button onClick={() => void refreshNotifications()}>Retry</button></p>
                  : notifications.length ? <div className="notification-list">{notifications.slice(0, 8).map((item) => {
                    const path = item.related_type === 'opportunity' ? '/placement-hub' : '/meet-collaborate'
                    return <article className={`notification-row ${item.read ? '' : 'unread'}`} key={item.id}>
                      <button className="notification-open" onClick={() => { if (!item.read) void markNotificationRead(item); goTo(path) }}><strong>{item.title}</strong><span>{item.message}</span><small>{new Date(item.created_at).toLocaleString()}</small></button>
                      {!item.read && <button className="notification-mark-read" aria-label={`Mark ${item.title} as read`} onClick={() => void markNotificationRead(item)}><Check size={13} /></button>}
                    </article>
                  })}</div>
                  : <p className="notification-empty">{notificationsLoading ? 'Loading notifications…' : 'You’re all caught up.'}</p>}
                <button className="notification-footer-link" onClick={() => goTo('/meet-collaborate')}>Open collaboration activity <ArrowRight size={13} /></button>
              </div>}
            </div>
            <div className="topbar-divider" />
            <span className="date-display"><CalendarDays size={15} />{currentDateLabel}</span>
            <div className="profile-menu-wrap">
              <button className="profile-trigger" onClick={() => setProfileMenuOpen((open) => !open)} aria-expanded={profileMenuOpen}>
                <span className="profile-avatar">G</span><span className="profile-copy"><strong>Guest</strong><small>Workspace</small></span><ChevronDown size={14} />
              </button>
              {profileMenuOpen && <div className="profile-popover"><strong>Guest Workspace</strong><p>Exploring with demo data. No account required.</p><button onClick={() => goTo('/settings')}>Workspace settings <ArrowRight size={13} /></button></div>}
            </div>
          </div>
        </header>

        <main className="page-content">
          {apiError && (
            <div className="api-alert" role="alert">
              <span><strong>Dashboard data is unavailable.</strong> {apiError} Check that the backend is running at {apiUrl}.</span>
              <button onClick={() => void retryDashboardData()}>Retry</button>
            </div>
          )}
          {currentPage.path === '/' ? (
            <Dashboard summary={summary} profiles={profiles} loading={loading} notifications={notifications} notificationsError={notificationsError} onRefreshNotifications={() => void refreshNotifications()} onNavigate={goTo} />
          ) : currentPage.path === '/talent-universe' ? (
            <Suspense fallback={moduleLoading}><TalentUniversePage /></Suspense>
          ) : currentPage.path === '/discover-talent' ? (
            <Suspense fallback={moduleLoading}><DiscoverTalentPage /></Suspense>
          ) : currentPage.path === '/team-dna' ? (
            <Suspense fallback={moduleLoading}><TeamDNAPage /></Suspense>
          ) : currentPage.path === '/project-matcher' ? (
            <Suspense fallback={moduleLoading}><ProjectMatcherPage /></Suspense>
          ) : currentPage.path === '/meet-collaborate' ? (
            <Suspense fallback={moduleLoading}><MeetCollaboratePage onNavigate={goTo} /></Suspense>
          ) : currentPage.path === '/interview-studio' ? (
            <Suspense fallback={moduleLoading}><InterviewStudioPage /></Suspense>
          ) : currentPage.path === '/resume-intelligence' ? (
            <Suspense fallback={moduleLoading}><ResumeIntelligencePage /></Suspense>
          ) : currentPage.path === '/career-path-finder' ? (
            <Suspense fallback={moduleLoading}><CareerPathFinderPage /></Suspense>
          ) : currentPage.path === '/placement-hub' ? (
            <Suspense fallback={moduleLoading}><OpportunityMarketplacePage mode="placement" /></Suspense>
          ) : currentPage.path === '/opportunity-radar' ? (
            <Suspense fallback={moduleLoading}><OpportunityMarketplacePage mode="radar" /></Suspense>
          ) : currentPage.path === '/skill-analytics' ? (
            <Suspense fallback={moduleLoading}><SkillAnalyticsPage /></Suspense>
          ) : currentPage.path === '/settings' ? (
            <Suspense fallback={moduleLoading}><SettingsPage /></Suspense>
          ) : (
            <ModulePage page={currentPage} onNavigate={goTo} />
          )}
        </main>
      </div>
      {toast && <div className="toast-message" role="status"><span className="toast-check">✓</span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={15} /></button></div>}
    </div>
  )
}

function ModuleLoading({ title }: { title?: string }) {
  return <section className="module-load-state" aria-busy="true" aria-labelledby={title ? 'module-loading-title' : undefined}>
    {title && <h1 id="module-loading-title">{title}</h1>}
    <p className="module-loading-status" role="status"><LoaderCircle size={20} />Preparing this workspace…</p>
  </section>
}

function Dashboard({ summary, profiles, loading, notifications, notificationsError, onRefreshNotifications, onNavigate }: {
  summary: Summary | null
  profiles: Profile[]
  loading: boolean
  notifications: WorkspaceNotification[]
  notificationsError: string
  onRefreshNotifications: () => void
  onNavigate: (path: string) => void
}) {
  const [recommendationIds, setRecommendationIds] = useState<string[]>([])
  const [recommendationProject, setRecommendationProject] = useState('')
  const [recommendationLoading, setRecommendationLoading] = useState(true)
  const [recommendationError, setRecommendationError] = useState('')
  const [recommendationRefresh, setRecommendationRefresh] = useState(0)
  const [upcomingMeetings, setUpcomingMeetings] = useState<{ id: string; title: string; starts_at: string; timezone: string; project_title: string | null }[]>([])
  const [meetingsError, setMeetingsError] = useState('')
  const [meetingsRefresh, setMeetingsRefresh] = useState(0)
  const recommendedProfiles = profiles.filter((profile) => recommendationIds.includes(profile.id))
  const stats = [
    { label: 'Demo students', value: summary?.demo_students, helper: 'In the talent network', icon: UsersRound, color: 'cyan' },
    { label: 'Available skills', value: summary?.available_skills, helper: 'Across the demo dataset', icon: Zap, color: 'violet' },
    { label: 'Active projects', value: summary?.active_projects, helper: 'Ready for collaboration', icon: Target, color: 'blue' },
    { label: 'Opportunities', value: summary?.demo_opportunities, helper: 'Demo listings to explore', icon: BriefcaseBusiness, color: 'green' },
  ]

  useEffect(() => {
    let active = true
    const loadRecommendations = async () => {
      try {
        const projectsResponse = await fetch(`${apiUrl}/api/projects`)
        if (!projectsResponse.ok) throw new Error('Could not load a demo project for collaborator matching.')
        const projects = await projectsResponse.json() as { title: string; description: string; category: string; team_size: number; is_demo: boolean; required_skills: { name: string; importance: number }[] }[]
        const project = projects.find((item) => item.is_demo)
        if (!project) {
          if (active) setRecommendationError('No demo project brief is available for collaborator matching.')
          return
        }
        const matchResponse = await fetch(`${apiUrl}/api/matching/recommend`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            project_name: project.title,
            project_description: project.description,
            category: project.category,
            team_size: project.team_size,
            availability_requirements: [],
            required_skills: project.required_skills,
          }),
        })
        if (!matchResponse.ok) throw new Error('The matching service could not recommend collaborators.')
        const matching = await matchResponse.json() as { individual_matches: { id: string }[] }
        if (active) {
          setRecommendationProject(project.title)
          setRecommendationIds(matching.individual_matches.map((candidate) => candidate.id))
          setRecommendationError('')
        }
      } catch (reason) {
        if (active) setRecommendationError(reason instanceof Error ? reason.message : 'Collaborator recommendations are unavailable.')
      } finally {
        if (active) setRecommendationLoading(false)
      }
    }
    void loadRecommendations()
    return () => { active = false }
  }, [recommendationRefresh])

  useEffect(() => {
    let active = true
    fetch(`${apiUrl}/api/meetings`)
      .then(async (response) => {
        if (!response.ok) throw new Error('Meeting data is unavailable.')
        return await response.json() as { id: string; title: string; starts_at: string; timezone: string; project_title: string | null; status: string }[]
      })
      .then((meetings) => {
        if (!active) return
        const now = Date.now()
        setUpcomingMeetings(meetings
          .filter((meeting) => meeting.status === 'scheduled' && new Date(meeting.starts_at).getTime() >= now)
          .sort((left, right) => left.starts_at.localeCompare(right.starts_at))
          .slice(0, 3))
        setMeetingsError('')
      })
      .catch((reason: unknown) => {
        if (active) setMeetingsError(reason instanceof Error ? reason.message : 'Could not load upcoming meetings.')
      })
    return () => { active = false }
  }, [meetingsRefresh])

  return (
    <div className="dashboard-page">
      <section className="welcome-row">
        <div><p className="eyebrow"><span className="eyebrow-line" /> YOUR NETWORK IS READY</p><h1>Good morning, <span>Guest</span></h1><p className="welcome-subtitle">A little discovery can lead to something extraordinary.</p></div>
        <span className="demo-pill"><span /> DEMO WORKSPACE</span>
      </section>

      <section className="dashboard-hero">
        <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" /><div className="hero-glow" />
        <div className="hero-content">
          <span className="hero-kicker"><Sparkles size={14} /> YOUR NEXT GREAT TEAM STARTS HERE</span>
          <h2>Discover the Talent<br />Around <span>You.</span></h2>
          <p>Find complementary skills, build stronger teams, and turn ideas into extraordinary projects.</p>
          <button className="primary-button" onClick={() => onNavigate('/discover-talent')}>Discover talent <ArrowRight size={16} /></button>
        </div>
        <div className="hero-graphic" aria-hidden="true">
          <div className="hero-ring ring-a" /><div className="hero-ring ring-b" />
          <div className="hero-center"><Network size={34} /></div>
          <div className="hero-node node-a"><UsersRound size={17} /></div><div className="hero-node node-b"><Zap size={17} /></div><div className="hero-node node-c"><Lightbulb size={17} /></div><div className="hero-node node-d"><Target size={17} /></div>
          <span className="hero-connection connection-a" /><span className="hero-connection connection-b" /><span className="hero-connection connection-c" />
        </div>
        <div className="hero-footnote"><span className="online-dot" /> CONNECTING POTENTIAL, ONE SKILL AT A TIME</div>
      </section>

      <section className="stats-grid" aria-label="Workspace statistics">
        {stats.map((stat, index) => {
          const Icon = stat.icon
          return (
            <article className="stat-card" key={stat.label} style={{ animationDelay: `${index * 70}ms` }}>
              <div className={`stat-icon ${stat.color}`}><Icon size={18} /></div>
              <div className="stat-copy"><span>{stat.label}</span><strong>{loading ? <i className="skeleton-number" /> : stat.value ?? '—'}</strong><small>{stat.helper}</small></div>
              <span className="stat-index">0{index + 1}</span>
            </article>
          )
        })}
      </section>

      <section className="quick-section">
        <div className="section-heading"><div><p className="section-overline">MAKE YOUR NEXT MOVE</p><h2>Quick actions</h2></div><span className="section-note">Choose a path to get started <ArrowRight size={14} /></span></div>
        <div className="quick-grid">
          {quickActions.map((action) => {
            const Icon = action.icon
            return <button key={action.title} className="quick-card" onClick={() => onNavigate(action.path)}><span className={`quick-icon ${action.tone}`}><Icon size={18} /></span><span className="quick-text"><strong>{action.title}</strong><small>{action.subtitle}</small></span><ArrowRight className="quick-arrow" size={16} /></button>
          })}
        </div>
      </section>

      <div className="dashboard-lower-grid">
        <section className="panel skill-panel">
          <div className="panel-heading"><div><p className="section-overline">TALENT SNAPSHOT</p><h2>Skill distribution</h2></div><span className="dataset-badge">DEMO DATA</span></div>
          {loading ? <div className="chart-loading"><i /><i /><i /><i /><i /></div> : summary?.skill_distribution?.length ? (
            <Suspense fallback={<div className="chart-loading"><i /><i /><i /><i /><i /></div>}>
              <SkillDistributionChart data={summary.skill_distribution} />
            </Suspense>
          ) : <div className="inline-empty"><Activity size={18} /><span>Skill data will appear here when available.</span></div>}
          <div className="panel-footnote"><span>Counts are based on demo student skill records.</span><button onClick={() => onNavigate('/skill-analytics')}>View analytics <ArrowRight size={13} /></button></div>
        </section>

        <section className="panel collaborators-panel">
          <div className="panel-heading"><div><p className="section-overline">MEET THE NETWORK</p><h2>Recommended collaborators</h2></div><button className="panel-more" aria-label="Explore all talent" onClick={() => onNavigate('/discover-talent')}><ArrowRight size={16} /></button></div>
          <p className="panel-description">{recommendationProject ? `Matched to ${recommendationProject}` : 'Ranked from the current demo project brief.'}</p>
          {loading || recommendationLoading ? <div className="collaborator-loading"><i /><i /><i /></div> : recommendationError ? <div className="inline-empty"><span>{recommendationError}</span><button className="text-link" onClick={() => { setRecommendationLoading(true); setRecommendationRefresh((value) => value + 1) }}>Retry <ArrowRight size={13} /></button></div> : recommendedProfiles.length ? <div className="collaborator-list">
            {recommendedProfiles.slice(0, 3).map((profile, index) => (
              <div className="collaborator-row" key={profile.id}>
                <span className={`collaborator-avatar avatar-${index % 4}`}>{profile.name.replace('Demo ', '').split(' ').map((part) => part[0]).slice(0, 2).join('')}</span>
                <span className="collaborator-info"><strong>{profile.name.replace('Demo ', '')}</strong><small>{profile.branch} · {profile.academic_year}</small><span className="skill-tags">{profile.skills.slice(0, 2).map((skill) => <i key={skill.name}>{skill.name}</i>)}</span></span>
                <button aria-label={`Explore ${profile.name}`} className="collaborator-arrow" onClick={() => onNavigate('/discover-talent')}><ArrowRight size={15} /></button>
              </div>
            ))}
          </div> : <div className="inline-empty"><UsersRound size={18} /><span>No matching profiles are available for this project.</span></div>}
          <button className="text-link collaborators-link" onClick={() => onNavigate('/discover-talent')}>Explore the talent network <ArrowRight size={14} /></button>
        </section>
      </div>

      <div className="dashboard-lower-grid second-row">
        <section className="panel activity-panel">
          <div className="panel-heading"><div><p className="section-overline">WHAT'S HAPPENING</p><h2>Recent activity</h2></div><span className="dataset-badge">WORKSPACE FEED</span></div>
          {notificationsError ? <div className="inline-empty"><span>{notificationsError}</span><button className="text-link" onClick={onRefreshNotifications}>Retry <ArrowRight size={13} /></button></div>
            : notifications.length ? <div className="dashboard-activity-list">{notifications.slice(0, 4).map((notification) => <button className={`dashboard-activity-row ${notification.read ? '' : 'activity-unread'}`} key={notification.id} onClick={() => onNavigate(notification.related_type === 'opportunity' ? '/placement-hub' : '/meet-collaborate')}><span className="activity-icon"><Activity size={14} /></span><span><strong>{notification.title}</strong><small>{notification.message}</small></span><time>{new Date(notification.created_at).toLocaleDateString()}</time></button>)}</div>
              : <div className="empty-panel"><span className="empty-icon"><Activity size={19} /></span><strong>No recent activity yet</strong><p>Meeting, application, and collaboration updates appear here in your guest workspace.</p></div>}
        </section>
        <section className="panel meetings-panel">
          <div className="panel-heading"><div><p className="section-overline">PLAN TOGETHER</p><h2>Upcoming meetings</h2></div><button className="panel-more" aria-label="Open meetings" onClick={() => onNavigate('/meet-collaborate')}><ArrowRight size={16} /></button></div>
          {meetingsError ? <div className="inline-empty"><span>{meetingsError}</span><button className="text-link" onClick={() => setMeetingsRefresh((value) => value + 1)}>Retry</button></div>
            : upcomingMeetings.length ? <div className="dashboard-meeting-list">{upcomingMeetings.map((meeting) => <button className="dashboard-meeting-row" key={meeting.id} onClick={() => onNavigate('/meet-collaborate')}><span className="dashboard-meeting-icon"><CalendarDays size={16} /></span><span><strong>{meeting.title}</strong><small>{meeting.project_title ?? 'General collaboration'}</small></span><time>{new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: meeting.timezone }).format(new Date(meeting.starts_at))}</time></button>)}</div>
            : <div className="empty-panel meeting-empty"><span className="empty-icon"><CalendarDays size={19} /></span><strong>No upcoming meetings</strong><p>Schedule a session to bring your collaborators together.</p><button className="text-link" onClick={() => onNavigate('/meet-collaborate')}>Open Meet & Collaborate <ArrowRight size={14} /></button></div>}
        </section>
      </div>

      <footer className="page-footer"><span>SkillMesh <i>·</i> Discover hidden talent. Build extraordinary futures.</span><span><span className="online-dot" /> {summary?.data_source ?? 'Demo Data'} <i>·</i> Guest workspace</span></footer>
    </div>
  )
}

function ModulePage({ page, onNavigate }: { page: PageDefinition; onNavigate: (path: string) => void }) {
  const Icon = page.icon
  return (
    <div className="module-page">
      <div className="module-breadcrumb"><span>Workspace</span><span>/</span><strong>{page.title}</strong></div>
      <section className="module-intro">
        <div className="module-title-row"><span className="module-icon"><Icon size={22} /></span><span className="module-status">FOUNDATION</span></div>
        <p className="section-overline">SKILLMESH WORKSPACE</p>
        <h1>{page.title}</h1>
        <p>{page.description}</p>
      </section>
      <section className="module-coming panel">
        <div className="coming-orb"><Sparkles size={23} /></div>
        <span className="coming-label">UP NEXT</span>
        <h2>This module is on the roadmap.</h2>
        <p>This page is connected to the SkillMesh navigation. Its full workflow will be implemented in a later phase; no features are simulated here.</p>
        <div className="coming-steps"><span><span className="step-number">01</span> Workspace foundation</span><span className="step-current"><span className="step-number">02</span> Module experience in progress</span><span><span className="step-number">03</span> Connected workflows</span></div>
        <button className="primary-button" onClick={() => onNavigate('/')}>Back to Command Center <ArrowRight size={16} /></button>
      </section>
      <div className="module-preview-grid">
        <article className="panel preview-card"><span className="preview-icon"><Target size={17} /></span><div><strong>Purpose</strong><p>{page.description}</p></div></article>
        <article className="panel preview-card"><span className="preview-icon purple"><Clock3 size={17} /></span><div><strong>Status</strong><p>In progress — clearly marked as a preview, with no fake actions or results.</p></div></article>
      </div>
      <footer className="page-footer"><span>SkillMesh <i>·</i> Guest workspace</span><span><span className="online-dot" /> Demo environment</span></footer>
    </div>
  )
}

export default App
