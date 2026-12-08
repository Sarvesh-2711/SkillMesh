import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowUpRight, BriefcaseBusiness, CalendarDays, Check, CircleAlert, Compass, ExternalLink, Filter, MapPin, Plus, RefreshCw, Search, ShieldCheck, Sparkles, Trash2, UsersRound, X } from 'lucide-react'
import './OpportunityMarketplace.css'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
type ViewMode = 'browse' | 'tracker' | 'officer'

type Opportunity = {
  id: string
  company: string
  title: string
  description: string
  category: string
  location: string
  job_type: string
  deadline: string | null
  application_url: string | null
  eligibility: string
  required_skills: string[]
  eligible_departments: string[]
  eligible_years: string[]
  stipend: string | null
  source_label: string
  status: 'open' | 'closed'
  is_demo: boolean
}

type Application = {
  id: string
  opportunity_id: string
  opportunity_title: string
  company: string
  status: string
  notes: string
  created_at: string
  updated_at: string
}

type OpportunityForm = {
  company: string
  title: string
  description: string
  category: string
  location: string
  job_type: string
  deadline: string
  application_url: string
  eligibility: string
  required_skills: string
  eligible_departments: string
  eligible_years: string
  stipend: string
  source_label: string
  status: 'open' | 'closed'
}

const blankForm: OpportunityForm = {
  company: '',
  title: '',
  description: '',
  category: '',
  location: '',
  job_type: 'Internship',
  deadline: '',
  application_url: '',
  eligibility: '',
  required_skills: '',
  eligible_departments: '',
  eligible_years: '',
  stipend: '',
  source_label: 'Placement team listing',
  status: 'open',
}

const applicationStatuses = ['Interested', 'In Progress', 'Applied', 'Interview', 'Offer', 'Rejected', 'Withdrawn']

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, init)
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string'
      ? body.detail
      : `Request failed (${response.status}).`
    throw new Error(message)
  }
  return body as T
}

function splitList(value: string) {
  return value.split(',').map((item) => item.trim()).filter(Boolean)
}

async function fetchMarketplaceData() {
  return await Promise.all([
    requestJson<Opportunity[]>('/api/opportunities?status=all'),
    requestJson<Application[]>('/api/applications'),
  ])
}

export default function OpportunityMarketplacePage({ mode }: { mode: 'placement' | 'radar' }) {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([])
  const [applications, setApplications] = useState<Application[]>([])
  const [view, setView] = useState<ViewMode>('browse')
  const [search, setSearch] = useState('')
  const [kind, setKind] = useState('All types')
  const [category, setCategory] = useState('All categories')
  const [location, setLocation] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [officerToken, setOfficerToken] = useState('')
  const [form, setForm] = useState<OpportunityForm>(blankForm)
  const [editingId, setEditingId] = useState('')
  const [adminBusy, setAdminBusy] = useState(false)

  const refresh = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const [offers, tracked] = await fetchMarketplaceData()
      setOpportunities(offers)
      setApplications(tracked)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Opportunity data could not be loaded.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchMarketplaceData().then(([offers, tracked]) => {
      if (!active) return
      setOpportunities(offers)
      setApplications(tracked)
      setError('')
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Opportunity data could not be loaded.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  const availableKinds = useMemo(() => [...new Set(opportunities.map((item) => item.job_type))].sort(), [opportunities])
  const availableCategories = useMemo(() => [...new Set(opportunities.map((item) => item.category))].sort(), [opportunities])
  const filtered = useMemo(() => opportunities.filter((item) => {
    const text = `${item.title} ${item.company} ${item.description} ${item.required_skills.join(' ')}`.toLowerCase()
    const matchesSearch = !search.trim() || text.includes(search.trim().toLowerCase())
    const matchesKind = kind === 'All types' || item.job_type === kind
    const matchesCategory = category === 'All categories' || item.category === category
    const matchesLocation = !location.trim() || item.location.toLowerCase().includes(location.trim().toLowerCase())
    return matchesSearch && matchesKind && matchesCategory && matchesLocation && item.status === 'open'
  }), [opportunities, search, kind, category, location])

  async function trackOpportunity(opportunity: Opportunity) {
    setBusyId(opportunity.id)
    setError('')
    try {
      const created = await requestJson<Application>('/api/applications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ opportunity_id: opportunity.id, status: 'Interested' }),
      })
      setApplications((current) => [created, ...current])
      setNotice('Added to your guest opportunity tracker.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not add this opportunity to your tracker.')
    } finally {
      setBusyId('')
    }
  }

  async function updateApplication(application: Application, values: { status?: string; notes?: string }) {
    setBusyId(application.id)
    setError('')
    try {
      const updated = await requestJson<Application>(`/api/applications/${application.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(values),
      })
      setApplications((current) => current.map((item) => item.id === updated.id ? updated : item))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not update this tracker item.')
    } finally {
      setBusyId('')
    }
  }

  async function removeApplication(application: Application) {
    setBusyId(application.id)
    setError('')
    try {
      await requestJson<void>(`/api/applications/${application.id}`, { method: 'DELETE' })
      setApplications((current) => current.filter((item) => item.id !== application.id))
      setNotice('Removed from your guest tracker.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not remove this tracker item.')
    } finally {
      setBusyId('')
    }
  }

  function editOpportunity(opportunity: Opportunity) {
    setEditingId(opportunity.id)
    setForm({
      company: opportunity.company,
      title: opportunity.title,
      description: opportunity.description,
      category: opportunity.category,
      location: opportunity.location,
      job_type: opportunity.job_type,
      deadline: opportunity.deadline ?? '',
      application_url: opportunity.application_url ?? '',
      eligibility: opportunity.eligibility,
      required_skills: opportunity.required_skills.join(', '),
      eligible_departments: opportunity.eligible_departments.join(', '),
      eligible_years: opportunity.eligible_years.join(', '),
      stipend: opportunity.stipend ?? '',
      source_label: opportunity.source_label,
      status: opportunity.status,
    })
    setView('officer')
  }

  async function saveListing(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setAdminBusy(true)
    setError('')
    const payload = {
      ...form,
      deadline: form.deadline || null,
      application_url: form.application_url.trim() || null,
      stipend: form.stipend.trim() || null,
      required_skills: splitList(form.required_skills),
      eligible_departments: splitList(form.eligible_departments),
      eligible_years: splitList(form.eligible_years),
    }
    try {
      await requestJson<Opportunity>(editingId ? `/api/opportunities/${editingId}` : '/api/opportunities', {
        method: editingId ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Placement-Token': officerToken },
        body: JSON.stringify(payload),
      })
      setNotice(editingId ? 'Listing updated.' : 'Listing published.')
      setEditingId('')
      setForm(blankForm)
      await refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this listing.')
    } finally {
      setAdminBusy(false)
    }
  }

  const title = mode === 'placement' ? 'Placement Hub' : 'Opportunity Radar'
  const subtitle = mode === 'placement'
    ? 'Browse demo listings, track your next steps, and manage listings with an optional placement officer token.'
    : 'Scan internships, workshops, hackathons, and project opportunities in one clearly labeled workspace.'

  return (
    <div className="opportunity-page">
      <header className="opportunity-heading">
        <div><p className="section-overline">{mode === 'placement' ? 'CAREER OPPORTUNITIES' : 'EXPLORE WHAT’S NEXT'}</p><h1>{title}</h1><p>{subtitle}</p></div>
        <span className="opportunity-data-badge"><Sparkles size={14} /> Demo data is labeled</span>
      </header>

      {error && <div className="opportunity-alert" role="alert"><CircleAlert size={16} />{error}<button onClick={() => setError('')}>Dismiss</button></div>}
      {notice && <div className="opportunity-notice" role="status"><Check size={15} />{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}

      <div className="opportunity-toolbar">
        <div className="opportunity-tabs">
          <button className={view === 'browse' ? 'active' : ''} onClick={() => setView('browse')}><Compass size={15} /> Browse</button>
          <button className={view === 'tracker' ? 'active' : ''} onClick={() => setView('tracker')}><Check size={15} /> My tracker <span>{applications.length}</span></button>
          {mode === 'placement' && <button className={view === 'officer' ? 'active' : ''} onClick={() => setView('officer')}><ShieldCheck size={15} /> Officer tools</button>}
        </div>
        <button className="opportunity-refresh" onClick={() => void refresh()} disabled={loading}><RefreshCw size={14} /> Refresh</button>
      </div>

      {view === 'browse' && <>
        <section className="opportunity-filter-panel">
          <div className="opportunity-search"><Search size={16} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search title, skill, or provider…" aria-label="Search opportunities" /></div>
          <label><Filter size={14} /><select value={kind} onChange={(event) => setKind(event.target.value)}><option>All types</option>{availableKinds.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label><BriefcaseBusiness size={14} /><select value={category} onChange={(event) => setCategory(event.target.value)}><option>All categories</option>{availableCategories.map((value) => <option key={value}>{value}</option>)}</select></label>
          <label><MapPin size={14} /><input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="Location" aria-label="Filter by location" /></label>
        </section>
        <div className="opportunity-list-heading"><div><p className="section-overline">{mode === 'radar' ? 'LIVE RADAR · LOCAL DATA' : 'OPEN OPPORTUNITIES'}</p><h2>{filtered.length} opportunities to explore</h2></div><span>Nothing is submitted automatically.</span></div>
        {loading ? <div className="opportunity-empty"><span className="loading-dot" />Loading listings…</div> : filtered.length ? <div className="opportunity-card-grid">{filtered.map((opportunity) => {
          const tracked = applications.some((application) => application.opportunity_id === opportunity.id)
          return <article className="opportunity-card" key={opportunity.id}>
            <div className="opportunity-card-top"><span className={`opportunity-kind kind-${opportunity.job_type.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}>{opportunity.job_type}</span><span className={opportunity.is_demo ? 'demo-listing-label' : 'verified-listing-label'}>{opportunity.is_demo ? 'DEMO LISTING' : opportunity.source_label.toUpperCase()}</span></div>
            <h3>{opportunity.title}</h3><div className="opportunity-company">{opportunity.company} <span>·</span> {opportunity.category}</div>
            <p className="opportunity-description">{opportunity.description}</p>
            <div className="opportunity-meta"><span><MapPin size={13} />{opportunity.location}</span><span><CalendarDays size={13} />{opportunity.deadline ? new Date(`${opportunity.deadline}T00:00:00`).toLocaleDateString() : 'No deadline set'}</span>{opportunity.stipend && <span><UsersRound size={13} />{opportunity.stipend}</span>}</div>
            {opportunity.required_skills.length > 0 && <div className="opportunity-skill-tags">{opportunity.required_skills.map((skill) => <span key={skill}>{skill}</span>)}</div>}
            <div className="opportunity-eligibility"><strong>Eligibility</strong><p>{opportunity.eligibility || 'Not specified by the listing provider.'}</p>{(opportunity.eligible_departments.length > 0 || opportunity.eligible_years.length > 0) && <small>{[...opportunity.eligible_departments, ...opportunity.eligible_years].join(' · ')}</small>}</div>
            {opportunity.is_demo && <p className="opportunity-demo-warning">Fictional demonstration content. No real provider or application submission is connected.</p>}
            <div className="opportunity-card-actions">
              <button className="opportunity-track-button" disabled={tracked || busyId === opportunity.id} onClick={() => void trackOpportunity(opportunity)}>{tracked ? <><Check size={14} /> In tracker</> : busyId === opportunity.id ? 'Saving…' : <><Plus size={14} /> Track interest</>}</button>
              {opportunity.application_url ? <a href={opportunity.application_url} target="_blank" rel="noopener noreferrer">External application <ExternalLink size={13} /></a> : <span className="no-application-link">No application link</span>}
              {mode === 'placement' && !opportunity.is_demo && <button className="edit-listing-button" onClick={() => editOpportunity(opportunity)}>Edit listing</button>}
            </div>
          </article>
        })}</div> : <div className="opportunity-empty"><BriefcaseBusiness size={22} /><strong>No opportunities match these filters</strong><span>Try a different search or clear one of the filters.</span></div>}
      </>}

      {view === 'tracker' && <section className="opportunity-tracker-list">
        <div className="opportunity-list-heading"><div><p className="section-overline">YOUR GUEST WORKSPACE</p><h2>Application tracker</h2></div><span>Local demo tracker · no account linked</span></div>
        {loading ? <div className="opportunity-empty">Loading your tracker…</div> : applications.length ? applications.map((application) => <article className="tracker-card" key={application.id}>
          <div className="tracker-card-title"><span className="tracker-icon"><BriefcaseBusiness size={16} /></span><div><h3>{application.opportunity_title}</h3><span>{application.company} · Updated {new Date(application.updated_at).toLocaleDateString()}</span></div><button title="Remove from tracker" disabled={busyId === application.id} onClick={() => void removeApplication(application)}><Trash2 size={15} /></button></div>
          <div className="tracker-controls"><label>Status<select value={application.status} disabled={busyId === application.id} onChange={(event) => void updateApplication(application, { status: event.target.value })}>{applicationStatuses.map((status) => <option key={status}>{status}</option>)}</select></label><label>Private note<textarea value={application.notes} maxLength={3000} placeholder="Add a local reminder…" onChange={(event) => setApplications((current) => current.map((item) => item.id === application.id ? { ...item, notes: event.target.value } : item))} onBlur={(event) => void updateApplication(application, { notes: event.target.value })} /></label></div>
        </article>) : <div className="opportunity-empty"><Check size={22} /><strong>Your tracker is empty</strong><span>Choose “Track interest” on a listing to save a local reminder.</span><button className="opportunity-track-button" onClick={() => setView('browse')}>Browse opportunities</button></div>}
      </section>}

      {view === 'officer' && mode === 'placement' && <section className="opportunity-admin-panel">
        <div className="opportunity-list-heading"><div><p className="section-overline">SERVER-ENFORCED ACCESS</p><h2>{editingId ? 'Edit listing' : 'Placement officer tools'}</h2></div><ShieldCheck size={19} /></div>
        <div className="officer-security-note"><ShieldCheck size={16} /><span><strong>Optional setup</strong> Set <code>PLACEMENT_ADMIN_TOKEN</code> on the backend, then enter that token here. It is sent only with listing changes and is not stored by the browser.</span></div>
        <label className="officer-token-field">Placement officer token<input type="password" autoComplete="off" value={officerToken} onChange={(event) => setOfficerToken(event.target.value)} placeholder="Enter server-configured token" /></label>
        <form className="opportunity-admin-form" onSubmit={(event) => void saveListing(event)}>
          <label>Organization / provider<input required maxLength={150} value={form.company} onChange={(event) => setForm({ ...form, company: event.target.value })} /></label>
          <label>Listing title<input required minLength={3} maxLength={200} value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} /></label>
          <label>Description<textarea required minLength={10} maxLength={5000} value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} /></label>
          <label>Category<input required value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })} /></label>
          <label>Opportunity type<input required value={form.job_type} onChange={(event) => setForm({ ...form, job_type: event.target.value })} /></label>
          <label>Location<input required value={form.location} onChange={(event) => setForm({ ...form, location: event.target.value })} /></label>
          <label>Deadline<input type="date" value={form.deadline} onChange={(event) => setForm({ ...form, deadline: event.target.value })} /></label>
          <label>External application URL<input type="url" value={form.application_url} onChange={(event) => setForm({ ...form, application_url: event.target.value })} placeholder="https://" /></label>
          <label>Required skills, comma-separated<input value={form.required_skills} onChange={(event) => setForm({ ...form, required_skills: event.target.value })} /></label>
          <label>Eligibility<input value={form.eligibility} onChange={(event) => setForm({ ...form, eligibility: event.target.value })} /></label>
          <label>Eligible departments<input value={form.eligible_departments} onChange={(event) => setForm({ ...form, eligible_departments: event.target.value })} /></label>
          <label>Eligible academic years<input value={form.eligible_years} onChange={(event) => setForm({ ...form, eligible_years: event.target.value })} /></label>
          <label>Stipend / compensation<input value={form.stipend} onChange={(event) => setForm({ ...form, stipend: event.target.value })} /></label>
          <label>Source label<input required minLength={3} value={form.source_label} onChange={(event) => setForm({ ...form, source_label: event.target.value })} /></label>
          <label>Status<select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as 'open' | 'closed' })}><option value="open">Open</option><option value="closed">Closed</option></select></label>
          <div className="officer-form-actions"><button type="button" className="opportunity-cancel-button" onClick={() => { setEditingId(''); setForm(blankForm); setView('browse') }}><X size={14} /> Cancel</button><button className="opportunity-track-button" disabled={adminBusy || !officerToken.trim()}>{adminBusy ? 'Saving…' : editingId ? 'Update listing' : 'Publish listing'} <ArrowUpRight size={14} /></button></div>
        </form>
        <p className="officer-not-configured">No token is included in this frontend. Without server configuration, listing administration returns an explicit unavailable response.</p>
      </section>}
    </div>
  )
}

