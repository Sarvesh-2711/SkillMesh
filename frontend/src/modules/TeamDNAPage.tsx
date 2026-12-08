import { useEffect, useMemo, useState, type FormEvent } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { AlertCircle, Check, LoaderCircle, Plus, Radar as RadarIcon, Search, UsersRound, X } from 'lucide-react'
import { analyzeTeam, createTeam, getProjects, getSkills, getTalent } from './talentApi'
import type { ProjectBrief, SkillRecord, SkillRequirement, TalentProfile, TeamAnalysis } from './talentTypes'
import './TalentModules.css'

export default function TeamDNAPage() {
  const [profiles, setProfiles] = useState<TalentProfile[]>([])
  const [projects, setProjects] = useState<ProjectBrief[]>([])
  const [skills, setSkills] = useState<SkillRecord[]>([])
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [selectedProject, setSelectedProject] = useState('')
  const [requirements, setRequirements] = useState<SkillRequirement[]>([])
  const [addSkill, setAddSkill] = useState('')
  const [search, setSearch] = useState('')
  const [analysis, setAnalysis] = useState<TeamAnalysis | null>(null)
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [teamName, setTeamName] = useState('My SkillMesh team')

  useEffect(() => {
    let active = true
    Promise.all([getTalent(), getProjects(), getSkills()]).then(([talent, projectList, skillList]) => {
      if (!active) return
      setProfiles(talent)
      setProjects(projectList)
      setSkills(skillList)
      if (projectList[0]) {
        setSelectedProject(projectList[0].id)
        setRequirements(projectList[0].required_skills)
      }
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Could not load team workspace data.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const filteredProfiles = useMemo(() => {
    const query = search.trim().toLowerCase()
    return profiles.filter((profile) => !query || `${profile.name} ${profile.department} ${profile.skills.map((skill) => skill.name).join(' ')}`.toLowerCase().includes(query))
  }, [profiles, search])
  const selectedProfiles = profiles.filter((profile) => selectedIds.includes(profile.id))
  const radarData = (analysis?.required_vs_available ?? []).map((item) => ({
    skill: item.name,
    team: item.best_proficiency * 20,
    required: 100,
  }))

  const selectProject = (projectId: string) => {
    setSelectedProject(projectId)
    const project = projects.find((item) => item.id === projectId)
    if (project) setRequirements(project.required_skills)
    setAnalysis(null)
  }

  const toggleMember = (profileId: string) => {
    setSelectedIds((existing) => existing.includes(profileId)
      ? existing.filter((id) => id !== profileId)
      : existing.length < 10 ? [...existing, profileId] : existing,
    )
    setAnalysis(null)
  }

  const appendSkill = () => {
    const skill = skills.find((item) => item.name === addSkill)
    if (!skill || requirements.some((item) => item.name === skill.name)) return
    setRequirements((existing) => [...existing, { name: skill.name, importance: 0.8 }])
    setAddSkill('')
    setAnalysis(null)
  }

  const updateImportance = (name: string, value: number) => {
    setRequirements((existing) => existing.map((item) => item.name === name ? { ...item, importance: value } : item))
    setAnalysis(null)
  }

  const runAnalysis = async (event?: FormEvent) => {
    event?.preventDefault()
    if (!selectedIds.length) {
      setError('Select at least one demo student before analyzing team composition.')
      return
    }
    setError('')
    setAnalyzing(true)
    try {
      setAnalysis(await analyzeTeam({ member_ids: selectedIds, required_skills: requirements }))
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Team analysis failed.')
    } finally {
      setAnalyzing(false)
    }
  }

  const saveTeam = async () => {
    if (!selectedIds.length) return
    setSaving(true)
    setError('')
    try {
      const saved = await createTeam({
        name: teamName.trim() || 'My SkillMesh team',
        description: `Guest team with ${selectedIds.length} selected collaborators.`,
        project_id: selectedProject || null,
        member_ids: selectedIds,
        required_skills: requirements,
      })
      setNotice(`“${saved.name}” saved to the local workspace.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this team.')
    } finally {
      setSaving(false)
    }
  }

  const availableToAdd = skills.filter((skill) => !requirements.some((item) => item.name === skill.name))

  return (
    <div className="talent-module-page team-dna-page">
      <section className="talent-page-heading">
        <div><p className="module-eyebrow"><UsersRound size={13} /> TEAM BUILDER</p><h1>Team DNA</h1><p>Assemble a team, see its strengths, and surface the missing skills before work begins.</p></div>
        <span className="data-source-pill"><span />Real demo profile data</span>
      </section>

      {error && <div className="talent-error" role="alert"><AlertCircle size={16} />{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
      {notice && <div className="talent-notice" role="status"><Check size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={14} /></button></div>}

      <div className="team-builder-grid">
        <section className="panel team-picker">
          <div className="module-panel-heading"><div><p className="section-overline">BUILD YOUR COLLABORATION CREW</p><h2>Choose team members <span>{selectedIds.length}/10</span></h2></div></div>
          <label className="talent-search team-search"><Search size={15} /><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Find a student or skill..." /></label>
          <div className="team-profile-list">
            {loading ? <div className="talent-loading"><LoaderCircle size={18} className="spin" />Loading demo profiles…</div>
              : filteredProfiles.map((profile) => {
                const checked = selectedIds.includes(profile.id)
                return <button key={profile.id} className={`team-profile-option ${checked ? 'team-profile-selected' : ''}`} onClick={() => toggleMember(profile.id)} aria-pressed={checked}>
                  <span className="select-check">{checked && <Check size={14} />}</span><span className="team-option-copy"><strong>{profile.name.replace(/^Demo\s+/, '')}</strong><small>{profile.department} · {profile.academic_year}</small><span>{profile.skills.slice(0, 3).map((skill) => skill.name).join(' · ')}</span></span><i>{profile.skills.length} skills</i>
                </button>
              })}
          </div>
          <div className="team-picker-footer"><span>{selectedProfiles.length ? `${selectedProfiles.length} people selected` : 'Select people to start building'}</span><button disabled={analyzing || loading || !selectedIds.length} onClick={() => void runAnalysis()} className="talent-button">{analyzing ? <LoaderCircle size={15} className="spin" /> : <RadarIcon size={15} />} Analyze team</button></div>
        </section>

        <section className="panel requirement-editor">
          <div className="module-panel-heading"><div><p className="section-overline">PROJECT CONTEXT</p><h2>What does this team need?</h2></div></div>
          <label className="field-label">Use a project brief<select value={selectedProject} onChange={(event) => selectProject(event.target.value)}><option value="">Custom requirements</option>{projects.map((project) => <option key={project.id} value={project.id}>{project.title}</option>)}</select></label>
          <div className="requirement-list">
            {requirements.length ? requirements.map((requirement) => (
              <div className="requirement-row" key={requirement.name}>
                <span className="requirement-skill-name">{requirement.name}<small>{Math.round(requirement.importance * 100)}% importance</small></span>
                <input aria-label={`${requirement.name} importance`} type="range" min="0.2" max="1" step="0.1" value={requirement.importance} onChange={(event) => updateImportance(requirement.name, Number(event.target.value))} />
                <button aria-label={`Remove ${requirement.name}`} onClick={() => { setRequirements((items) => items.filter((item) => item.name !== requirement.name)); setAnalysis(null) }}><X size={14} /></button>
              </div>
            )) : <div className="inline-empty"><RadarIcon size={17} />Add skills to analyze coverage.</div>}
          </div>
          <div className="add-requirement-row"><select aria-label="Add required skill" value={addSkill} onChange={(event) => setAddSkill(event.target.value)}><option value="">Add a skill...</option>{availableToAdd.map((skill) => <option value={skill.name} key={skill.id}>{skill.name} · {skill.category}</option>)}</select><button className="secondary-button" disabled={!addSkill} onClick={appendSkill}><Plus size={14} /> Add</button></div>
          <p className="privacy-footnote">Analysis uses proficiency and role diversity from the demo profiles. No private contact data is used.</p>
        </section>
      </div>

      {!analysis && <div className="team-analysis-placeholder"><span><RadarIcon size={22} /></span><strong>Team intelligence appears here</strong><p>Select two or more demo profiles and analyze the team to view coverage, balance, and complementary-member recommendations.</p></div>}
      {analysis && (
        <section className="team-analysis-results">
          <div className="analysis-title-row"><div><p className="section-overline">COMPOSITION REPORT</p><h2>Team DNA analysis</h2></div><span className="analysis-date">Calculated from current team selections</span></div>
          <div className="team-metric-grid"><Metric label="Skill coverage" value={`${analysis.skill_coverage_percentage}%`} note="Weighted by proficiency" tone="cyan" /><Metric label="Team balance" value={`${analysis.balance_score}%`} note="Coverage + skill diversity" tone="violet" /><Metric label="Missing skills" value={analysis.missing_skills.length} note={analysis.missing_skills.length ? analysis.missing_skills.slice(0, 2).join(', ') : 'All requirements represented'} tone={analysis.missing_skills.length ? 'amber' : 'green'} /><Metric label="Selected members" value={selectedIds.length} note="Guest team workspace" tone="blue" /></div>

          <div className="team-charts-grid">
            <section className="panel chart-panel"><div className="module-panel-heading"><div><p className="section-overline">REQUIRED VS. AVAILABLE</p><h2>Skill coverage radar</h2></div></div>{radarData.length ? <ResponsiveContainer width="100%" height={265}><RadarChart data={radarData} outerRadius="72%"><PolarGrid stroke="#2b3850" /><PolarAngleAxis dataKey="skill" tick={{ fill: '#9ba8be', fontSize: 10 }} /><PolarRadiusAxis domain={[0, 100]} tick={{ fill: '#68768c', fontSize: 8 }} axisLine={false} /><Radar name="Team proficiency" dataKey="team" stroke="#00d9ff" fill="#00d9ff" fillOpacity={0.25} /><Radar name="Required level" dataKey="required" stroke="#8065ef" fill="#8065ef" fillOpacity={0.05} /></RadarChart></ResponsiveContainer> : <div className="inline-empty">Choose project requirements to visualize team coverage.</div>}</section>
            <section className="panel chart-panel"><div className="module-panel-heading"><div><p className="section-overline">ROLE DISTRIBUTION</p><h2>Team capability mix</h2></div></div>{analysis.role_distribution.length ? <ResponsiveContainer width="100%" height={265}><BarChart data={analysis.role_distribution} layout="vertical" margin={{ left: 10, right: 14 }}><CartesianGrid stroke="#26334a" horizontal={false} /><XAxis type="number" allowDecimals={false} tick={{ fill: '#8190a8', fontSize: 9 }} axisLine={false} tickLine={false} /><YAxis dataKey="role" type="category" width={100} tick={{ fill: '#9ba8be', fontSize: 9 }} axisLine={false} tickLine={false} /><Tooltip contentStyle={{ background: '#111a2e', border: '1px solid #29364d', borderRadius: 8, color: '#edf3ff' }} /><Bar dataKey="members" name="People" fill="#967cff" radius={[0, 5, 5, 0]} maxBarSize={18} /></BarChart></ResponsiveContainer> : <div className="inline-empty">Role preferences are not available for this team.</div>}</section>
          </div>

          <div className="team-report-grid">
            <section className="panel report-panel"><div className="module-panel-heading"><div><p className="section-overline">TEAM SIGNALS</p><h2>Strengths & gaps</h2></div></div><div className="signal-columns"><div><h3>Strengths</h3>{analysis.strengths.length ? analysis.strengths.map((item) => <p className="signal-item positive" key={item}><Check size={14} />{item}</p>) : <p className="signal-muted">Add members to reveal team strengths.</p>}</div><div><h3>Missing talent radar</h3>{analysis.missing_skills.length ? analysis.missing_skills.map((item) => <p className="signal-item missing" key={item}><X size={14} />{item} needs coverage</p>) : <p className="signal-item positive"><Check size={14} />No required skill is completely missing.</p>}{analysis.duplicate_skills.length > 0 && <p className="signal-muted">Shared skills: {analysis.duplicate_skills.map((item) => `${item.name} (${item.member_count})`).join(', ')}</p>}</div></div></section>
            <section className="panel report-panel"><div className="module-panel-heading"><div><p className="section-overline">BUILD THE CREW</p><h2>Complementary people</h2></div></div>{analysis.recommended_additional_members?.length ? analysis.recommended_additional_members.map((member) => <div className="add-member-row" key={member.id}><span><strong>{member.name.replace(/^Demo\s+/, '')}</strong><small>{member.skills_contributed.map((skill) => skill.name).join(' · ') || 'Broader skill contribution'}</small></span><button disabled={selectedIds.length >= 10} aria-label={`Add ${member.name} to team`} onClick={() => toggleMember(member.id)}><Plus size={15} /></button></div>) : <p className="signal-muted">No additional profiles available for the current requirements.</p>}</section>
          </div>

          <section className="panel save-team-bar"><div><p className="section-overline">SAVE YOUR TEAM</p><strong>Keep this roster in the local database</strong></div><div><input aria-label="Team name" value={teamName} onChange={(event) => setTeamName(event.target.value)} maxLength={200} /><button className="talent-button" disabled={saving || !selectedIds.length} onClick={() => void saveTeam()}>{saving ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />} Save team</button></div></section>
        </section>
      )}
    </div>
  )
}

function Metric({ label, value, note, tone }: { label: string; value: string | number; note: string; tone: string }) {
  return <article className={`team-metric metric-${tone}`}><span>{label}</span><strong>{value}</strong><small>{note}</small></article>
}
