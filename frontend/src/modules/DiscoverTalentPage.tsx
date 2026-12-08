import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { ArrowRight, BriefcaseBusiness, Check, Code2, ExternalLink, LoaderCircle, Plus, Search, Sparkles, UserRound, X } from 'lucide-react'
import { getSkills, getTalent } from './talentApi'
import type { SkillRecord, TalentProfile } from './talentTypes'
import './TalentModules.css'

type DiscoverFilters = {
  search: string
  skill: string
  department: string
  academic_year: string
  proficiency: string
  interest: string
  sort: string
}

type ProfileDraft = {
  name: string
  department: string
  academic_year: string
  skills: string
  proficiency: number
  interests: string
  preferred_roles: string
  availability: string
  github_url: string
  linkedin_url: string
  portfolio_url: string
  bio: string
}

const initialDraft: ProfileDraft = {
  name: '',
  department: '',
  academic_year: 'Third Year',
  skills: '',
  proficiency: 3,
  interests: '',
  preferred_roles: '',
  availability: 'Available',
  github_url: '',
  linkedin_url: '',
  portfolio_url: '',
  bio: '',
}

function splitList(value: string) {
  return value.split(',').map((part) => part.trim()).filter(Boolean)
}

function proficiencyLabel(value: number) {
  if (value >= 4) return 'Advanced'
  if (value === 3) return 'Intermediate'
  return 'Beginner'
}

export default function DiscoverTalentPage() {
  const [profiles, setProfiles] = useState<TalentProfile[]>([])
  const [skills, setSkills] = useState<SkillRecord[]>([])
  const [guestProfiles, setGuestProfiles] = useState<TalentProfile[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filters, setFilters] = useState<DiscoverFilters>({
    search: '', skill: '', department: '', academic_year: '', proficiency: '', interest: '', sort: 'name',
  })
  const [selected, setSelected] = useState<TalentProfile | null>(null)
  const [editorOpen, setEditorOpen] = useState(false)
  const [editingId, setEditingId] = useState('')
  const [draft, setDraft] = useState<ProfileDraft>(initialDraft)
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let active = true
    getSkills().then((items) => { if (active) setSkills(items) }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Could not load the skills directory.')
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    let active = true
    const timer = window.setTimeout(() => {
      setLoading(true)
      const params = {
        search: filters.search,
        skill: filters.skill,
        department: filters.department,
        academic_year: filters.academic_year,
        proficiency: filters.proficiency,
        interest: filters.interest,
        sort: filters.sort,
      }
      getTalent(params).then((items) => {
        if (active) {
          setProfiles(items)
          setError('')
        }
      }).catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : 'Could not load talent profiles.')
      }).finally(() => { if (active) setLoading(false) })
    }, 220)
    return () => { active = false; window.clearTimeout(timer) }
  }, [filters])

  const departments = useMemo(() => [...new Set(profiles.map((profile) => profile.department))].sort(), [profiles])
  const academicYears = useMemo(() => [...new Set(profiles.map((profile) => profile.academic_year))].sort(), [profiles])
  const filteredGuestProfiles = guestProfiles.filter((profile) => {
    const query = filters.search.trim().toLowerCase()
    const queryMatches = !query || [profile.name, profile.department, profile.bio, ...profile.skills.map((skill) => skill.name), ...profile.interests].join(' ').toLowerCase().includes(query)
    const skillMatches = !filters.skill || profile.skills.some((skill) => skill.name === filters.skill)
    const departmentMatches = !filters.department || profile.department === filters.department
    const interestMatches = !filters.interest || profile.interests.some((interest) => interest.toLowerCase().includes(filters.interest.toLowerCase()))
    const proficiencyMatches = !filters.proficiency || profile.skills.some((skill) =>
      filters.proficiency === 'beginner' ? skill.proficiency <= 2
        : filters.proficiency === 'intermediate' ? skill.proficiency === 3
          : skill.proficiency >= 4,
    )
    return queryMatches && skillMatches && departmentMatches && interestMatches && proficiencyMatches
  })
  const allProfiles = [...profiles, ...filteredGuestProfiles]

  const openNewEditor = () => {
    setEditingId('')
    setDraft(initialDraft)
    setNotice('')
    setEditorOpen(true)
  }

  const editGuestProfile = (profile: TalentProfile) => {
    setEditingId(profile.id)
    setDraft({
      name: profile.name,
      department: profile.department,
      academic_year: profile.academic_year,
      skills: profile.skills.map((skill) => skill.name).join(', '),
      proficiency: profile.skills[0]?.proficiency ?? 3,
      interests: profile.interests.join(', '),
      preferred_roles: profile.preferred_roles.join(', '),
      availability: profile.availability,
      github_url: profile.github_url ?? '',
      linkedin_url: profile.linkedin_url ?? '',
      portfolio_url: profile.portfolio_url ?? '',
      bio: profile.bio,
    })
    setEditorOpen(true)
  }

  const saveGuestProfile = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const names = splitList(draft.skills)
    const profile: TalentProfile = {
      id: editingId || `guest-${crypto.randomUUID()}`,
      name: draft.name.trim(),
      department: draft.department.trim(),
      branch: draft.department.trim(),
      academic_year: draft.academic_year,
      availability: draft.availability,
      bio: draft.bio.trim(),
      interests: splitList(draft.interests),
      preferred_roles: splitList(draft.preferred_roles),
      github_url: draft.github_url.trim() || null,
      linkedin_url: draft.linkedin_url.trim() || null,
      portfolio_url: draft.portfolio_url.trim() || null,
      is_demo: false,
      is_guest_temporary: true,
      projects: [],
      skills: names.map((name) => {
        const knownSkill = skills.find((skill) => skill.name.toLowerCase() === name.toLowerCase())
        return { name: knownSkill?.name ?? name, category: knownSkill?.category ?? 'Self-described', proficiency: draft.proficiency }
      }),
    }
    setGuestProfiles((existing) => editingId
      ? existing.map((item) => item.id === editingId ? profile : item)
      : [...existing, profile],
    )
    setEditorOpen(false)
    setNotice(editingId ? 'Temporary guest profile updated for this session.' : 'Temporary guest profile added for this session.')
  }

  const removeGuestProfile = (id: string) => {
    setGuestProfiles((existing) => existing.filter((profile) => profile.id !== id))
    if (selected?.id === id) setSelected(null)
    setNotice('Temporary profile removed from this session.')
  }

  const updateFilter = (key: keyof DiscoverFilters, value: string) => setFilters((existing) => ({ ...existing, [key]: value }))

  return (
    <div className="talent-module-page discover-page">
      <section className="talent-page-heading">
        <div><p className="module-eyebrow"><UserRound size={13} /> FIND YOUR PEOPLE</p><h1>Discover Talent</h1><p>Search real demo profiles by skill, interest, department, and experience.</p></div>
        <button className="talent-button" onClick={openNewEditor}><Plus size={16} /> Create guest profile</button>
      </section>

      <section className="discover-toolbar panel">
        <label className="talent-search"><Search size={16} /><input placeholder="Search name, skill, or interest..." value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} /><kbd>{profiles.length + guestProfiles.length}</kbd></label>
        <div className="discover-filters">
          <select aria-label="Filter by skill" value={filters.skill} onChange={(event) => updateFilter('skill', event.target.value)}><option value="">All skills</option>{skills.map((skill) => <option key={skill.id} value={skill.name}>{skill.name}</option>)}</select>
          <select aria-label="Filter by department" value={filters.department} onChange={(event) => updateFilter('department', event.target.value)}><option value="">All departments</option>{departments.map((value) => <option key={value}>{value}</option>)}</select>
          <select aria-label="Filter by academic year" value={filters.academic_year} onChange={(event) => updateFilter('academic_year', event.target.value)}><option value="">All years</option>{academicYears.map((value) => <option key={value}>{value}</option>)}</select>
          <select aria-label="Filter by proficiency" value={filters.proficiency} onChange={(event) => updateFilter('proficiency', event.target.value)}><option value="">Any proficiency</option><option value="beginner">Beginner · 1–2</option><option value="intermediate">Intermediate · 3</option><option value="advanced">Advanced · 4–5</option></select>
          <label className="interest-filter"><Sparkles size={14} /><input placeholder="Interest..." value={filters.interest} onChange={(event) => updateFilter('interest', event.target.value)} /></label>
          <select aria-label="Sort talent" value={filters.sort} onChange={(event) => updateFilter('sort', event.target.value)}><option value="name">Name A–Z</option><option value="skills">Most skills</option><option value="availability">Availability</option></select>
        </div>
      </section>

      {notice && <div className="talent-notice" role="status"><Check size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={14} /></button></div>}
      {editorOpen && <ProfileEditor draft={draft} setDraft={setDraft} editing={Boolean(editingId)} onSubmit={saveGuestProfile} onClose={() => setEditorOpen(false)} />}
      {error && <div className="talent-error" role="alert">{error}<button onClick={() => setFilters({ ...filters })}>Retry</button></div>}

      <div className="discover-results-heading"><div><p className="section-overline">TALENT DIRECTORY</p><h2>{loading ? 'Searching profiles…' : `${allProfiles.length} ${allProfiles.length === 1 ? 'profile' : 'profiles'} found`}</h2></div><span className="data-source-pill"><span />Demo profiles are sample records</span></div>
      {loading ? <div className="talent-loading"><LoaderCircle size={21} className="spin" /> Loading talent profiles…</div>
        : allProfiles.length ? <div className="talent-card-grid">{allProfiles.map((profile, index) => (
          <ProfileCard key={profile.id} profile={profile} index={index} onOpen={() => setSelected(profile)} onEdit={() => editGuestProfile(profile)} onRemove={() => removeGuestProfile(profile.id)} />
        ))}</div>
          : <div className="module-empty"><Search size={22} /><strong>No profiles match these filters</strong><p>Try changing a filter, or create a temporary guest profile.</p><button className="talent-button" onClick={() => setFilters({ search: '', skill: '', department: '', academic_year: '', proficiency: '', interest: '', sort: 'name' })}>Clear filters</button></div>}

      {selected && <ProfileDetails profile={selected} profiles={profiles} onClose={() => setSelected(null)} />}
    </div>
  )
}

function ProfileCard({ profile, index, onOpen, onEdit, onRemove }: { profile: TalentProfile; index: number; onOpen: () => void; onEdit: () => void; onRemove: () => void }) {
  const initials = profile.name.replace(/^Demo\s+/, '').split(' ').map((part) => part[0]).slice(0, 2).join('')
  return (
    <article className="talent-profile-card">
      <div className="profile-card-top"><button className={`talent-avatar tone-${index % 5}`} onClick={onOpen} aria-label={`View ${profile.name} profile`}>{initials}</button><span className={`profile-source ${profile.is_guest_temporary ? 'guest-source' : ''}`}>{profile.is_guest_temporary ? 'GUEST SESSION' : 'DEMO PROFILE'}</span><button className="card-open-button" onClick={onOpen} aria-label={`Open ${profile.name}`}><ArrowRight size={15} /></button></div>
      <button className="profile-card-name" onClick={onOpen}>{profile.name.replace(/^Demo\s+/, '')}</button>
      <p className="profile-card-subtitle">{profile.department} · {profile.academic_year}</p>
      {profile.bio && <p className="profile-card-bio">{profile.bio}</p>}
      <div className="profile-card-skills">{profile.skills.slice(0, 4).map((skill) => <span key={skill.name}>{skill.name}<i className={`proficiency-level level-${skill.proficiency}`} title={`${proficiencyLabel(skill.proficiency)} · ${skill.proficiency}/5`}>{skill.proficiency}</i></span>)}</div>
      <div className="profile-card-meta"><span><span className="availability-dot" />{profile.availability}</span><span>{profile.skills.length} skills</span></div>
      <div className="profile-card-bottom">
        <button className="text-button" onClick={onOpen}>View profile <ArrowRight size={13} /></button>
        {profile.is_guest_temporary && <div><button className="tiny-action" onClick={onEdit} aria-label="Edit temporary profile">Edit</button><button className="tiny-action danger" onClick={onRemove} aria-label="Remove temporary profile">Remove</button></div>}
      </div>
    </article>
  )
}

function ProfileEditor({ draft, setDraft, editing, onSubmit, onClose }: { draft: ProfileDraft; setDraft: (value: ProfileDraft) => void; editing: boolean; onSubmit: (event: FormEvent<HTMLFormElement>) => void; onClose: () => void }) {
  const set = (key: keyof ProfileDraft, value: string | number) => setDraft({ ...draft, [key]: value })
  return (
    <div className="talent-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="talent-modal profile-editor-modal" role="dialog" aria-modal="true" aria-labelledby="guest-profile-title">
        <div className="talent-modal-header"><div><p className="section-overline">GUEST WORKSPACE · THIS SESSION ONLY</p><h2 id="guest-profile-title">{editing ? 'Edit temporary profile' : 'Create a guest profile'}</h2></div><button onClick={onClose} aria-label="Close profile editor"><X size={18} /></button></div>
        <p className="editor-privacy-note">This profile stays in the current browser session and is not sent to the backend or visible to other users.</p>
        <form className="guest-profile-form" onSubmit={onSubmit}>
          <label>Display name<input required maxLength={100} value={draft.name} onChange={(event) => set('name', event.target.value)} placeholder="e.g. Alex Morgan" /></label>
          <div className="form-two-col"><label>Department<input required maxLength={80} value={draft.department} onChange={(event) => set('department', event.target.value)} placeholder="e.g. Computer Science" /></label><label>Academic year<select value={draft.academic_year} onChange={(event) => set('academic_year', event.target.value)}>{['First Year', 'Second Year', 'Third Year', 'Final Year', 'Graduate'].map((year) => <option key={year}>{year}</option>)}</select></label></div>
          <label>Skills <small>Separate skills with commas</small><input required value={draft.skills} onChange={(event) => set('skills', event.target.value)} placeholder="Python, UI/UX, public speaking" /></label>
          <label>Proficiency for listed skills <small>{proficiencyLabel(draft.proficiency)} · {draft.proficiency}/5</small><input type="range" min="1" max="5" value={draft.proficiency} onChange={(event) => set('proficiency', Number(event.target.value))} /></label>
          <div className="form-two-col"><label>Interests<input value={draft.interests} onChange={(event) => set('interests', event.target.value)} placeholder="AI, design, hackathons" /></label><label>Preferred roles<input value={draft.preferred_roles} onChange={(event) => set('preferred_roles', event.target.value)} placeholder="Designer, developer" /></label></div>
          <div className="form-two-col"><label>Availability<select value={draft.availability} onChange={(event) => set('availability', event.target.value)}>{['Available', 'Weekends', 'Evenings', 'Weekdays'].map((value) => <option key={value}>{value}</option>)}</select></label><label>Short bio<input maxLength={300} value={draft.bio} onChange={(event) => set('bio', event.target.value)} placeholder="What are you curious about?" /></label></div>
          <div className="form-two-col"><label>GitHub URL<input type="url" value={draft.github_url} onChange={(event) => set('github_url', event.target.value)} placeholder="https://github.com/..." /></label><label>LinkedIn URL<input type="url" value={draft.linkedin_url} onChange={(event) => set('linkedin_url', event.target.value)} placeholder="https://linkedin.com/in/..." /></label></div>
          <label>Portfolio URL<input type="url" value={draft.portfolio_url} onChange={(event) => set('portfolio_url', event.target.value)} placeholder="https://..." /></label>
          <div className="talent-modal-actions"><button type="button" className="secondary-button" onClick={onClose}>Cancel</button><button className="talent-button" type="submit"><Check size={15} /> Save for this session</button></div>
        </form>
      </section>
    </div>
  )
}

function ProfileDetails({ profile, profiles, onClose }: { profile: TalentProfile; profiles: TalentProfile[]; onClose: () => void }) {
  const owned = new Set(profile.skills.map((skill) => skill.name.toLowerCase()))
  const complementary = profiles.filter((candidate) => candidate.id !== profile.id).map((candidate) => ({
    profile: candidate,
    skills: candidate.skills.filter((skill) => !owned.has(skill.name.toLowerCase())),
  })).filter((item) => item.skills.length).sort((a, b) => b.skills.length - a.skills.length).slice(0, 3)
  return (
    <div className="talent-modal-scrim" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose() }}>
      <section className="talent-modal profile-detail-modal" role="dialog" aria-modal="true" aria-labelledby="profile-detail-title">
        <div className="talent-modal-header"><div><p className="section-overline">{profile.is_demo ? 'DEMO PROFILE' : 'GUEST SESSION PROFILE'}</p><h2 id="profile-detail-title">{profile.name.replace(/^Demo\s+/, '')}</h2></div><button onClick={onClose} aria-label="Close profile details"><X size={18} /></button></div>
        <p className="detail-subtitle">{profile.department} · {profile.academic_year} · {profile.availability}</p>
        {profile.bio && <p className="detail-bio">{profile.bio}</p>}
        <div className="detail-block"><h3>Skills & proficiency</h3><div className="detail-skill-grid">{profile.skills.map((skill) => <span key={skill.name}>{skill.name}<strong>{proficiencyLabel(skill.proficiency)} · {skill.proficiency}/5</strong></span>)}</div></div>
        <div className="form-two-col">
          <div className="detail-block"><h3>Interests</h3><div className="detail-chips">{profile.interests.length ? profile.interests.map((interest) => <span key={interest}>{interest}</span>) : <small>Not specified</small>}</div></div>
          <div className="detail-block"><h3>Preferred roles</h3><div className="detail-chips">{profile.preferred_roles.length ? profile.preferred_roles.map((role) => <span key={role}>{role}</span>) : <small>Not specified</small>}</div></div>
        </div>
        <div className="detail-block"><h3>Projects</h3>{profile.projects.length ? profile.projects.map((project) => <p className="detail-project" key={project.id}><BriefcaseBusiness size={14} />{project.title}<small>{project.category}</small></p>) : <p className="detail-muted">No linked projects in this profile.</p>}</div>
        <div className="profile-links">
          {profile.github_url && <a href={profile.github_url} target="_blank" rel="noreferrer"><Code2 size={15} />GitHub</a>}
          {profile.linkedin_url && <a href={profile.linkedin_url} target="_blank" rel="noreferrer"><ExternalLink size={15} />LinkedIn</a>}
          {profile.portfolio_url && <a href={profile.portfolio_url} target="_blank" rel="noreferrer"><BriefcaseBusiness size={15} />Portfolio</a>}
          {!profile.github_url && !profile.linkedin_url && !profile.portfolio_url && <small>Public portfolio links not provided.</small>}
        </div>
        <div className="detail-block complementary-block"><h3><Sparkles size={15} /> Complementary skills to explore</h3><p className="detail-muted">Other demo profiles with skills not listed on this profile. These are exploratory signals, not match scores.</p>{complementary.length ? complementary.map((item) => <div className="complementary-row" key={item.profile.id}><strong>{item.profile.name.replace(/^Demo\s+/, '')}</strong><span>{item.skills.slice(0, 3).map((skill) => skill.name).join(' · ')}</span></div>) : <p className="detail-muted">No complementary profiles are available yet.</p>}</div>
      </section>
    </div>
  )
}
