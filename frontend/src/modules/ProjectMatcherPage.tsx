import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { AlertCircle, ArrowRight, Check, ChevronDown, LoaderCircle, Plus, Sparkles, Target, UsersRound, X } from 'lucide-react'
import { createProject, createTeam, getProjects, getSkills, recommendTeam } from './talentApi'
import type { CandidateMatch, MatchingResponse, ProjectBrief, SkillRecord, SkillRequirement } from './talentTypes'
import './TalentModules.css'

const categories = ['Hackathon', 'AI for education', 'Web application', 'Research', 'Social impact', 'General']
const earliestDeadline = new Date().toISOString().slice(0, 10)
const scoreComponents = [
  { key: 'required_skill_coverage', label: 'Required skill coverage', weight: 60 },
  { key: 'proficiency', label: 'Proficiency', weight: 20 },
  { key: 'project_relevance', label: 'Project relevance', weight: 8 },
  { key: 'interest_alignment', label: 'Interest alignment', weight: 7 },
  { key: 'availability', label: 'Availability', weight: 5 },
] as const

export default function ProjectMatcherPage() {
  const [skills, setSkills] = useState<SkillRecord[]>([])
  const [projects, setProjects] = useState<ProjectBrief[]>([])
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState(categories[0])
  const [teamSize, setTeamSize] = useState(4)
  const [deadline, setDeadline] = useState('')
  const [requirements, setRequirements] = useState<SkillRequirement[]>([])
  const [skillToAdd, setSkillToAdd] = useState('')
  const [availabilityRequirements, setAvailabilityRequirements] = useState<string[]>([])
  const [results, setResults] = useState<MatchingResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [savingTeam, setSavingTeam] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [teamName, setTeamName] = useState('')
  const [savedProject, setSavedProject] = useState<ProjectBrief | null>(null)

  useEffect(() => {
    let active = true
    Promise.all([getSkills(), getProjects()]).then(([skillList, projectList]) => {
      if (!active) return
      setSkills(skillList)
      setProjects(projectList)
      setRequirements((existing) => existing.length ? existing : ['Python', 'React', 'UI/UX'].flatMap((name, index) => {
        const found = skillList.find((skill) => skill.name === name)
        return found ? [{ name: found.name, importance: [1, 0.8, 0.7][index] }] : []
      }))
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Could not load project matcher data.')
    }).finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  const availableSkills = useMemo(() => skills.filter((skill) => !requirements.some((item) => item.name === skill.name)), [requirements, skills])

  const addSkill = () => {
    const skill = skills.find((item) => item.name === skillToAdd)
    if (!skill) return
    setRequirements((current) => [...current, { name: skill.name, importance: 0.75 }])
    setSkillToAdd('')
    setResults(null)
  }

  const setImportance = (name: string, value: number) => {
    setRequirements((current) => current.map((item) => item.name === name ? { ...item, importance: value } : item))
    setResults(null)
  }

  const toggleAvailability = (value: string) => {
    setAvailabilityRequirements((current) => current.includes(value)
      ? current.filter((item) => item !== value)
      : [...current, value],
    )
    setResults(null)
  }

  const submitBrief = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!requirements.length) {
      setError('Add at least one required skill before asking for matches.')
      return
    }
    setError('')
    setNotice('')
    setResults(null)
    setSubmitting(true)
    let project: ProjectBrief
    try {
      project = await createProject({
        title: title.trim(),
        description: description.trim(),
        category,
        team_size: teamSize,
        deadline: deadline || null,
        required_skills: requirements,
      })
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this project brief.')
      setSubmitting(false)
      return
    }

    setSavedProject(project)
    setProjects((current) => [project, ...current.filter((item) => item.id !== project.id)])
    try {
      const matching = await recommendTeam({
        project_name: project.title,
        project_description: project.description,
        category: project.category,
        team_size: project.team_size,
        availability_requirements: availabilityRequirements,
        required_skills: project.required_skills,
      })
      setResults(matching)
      setTeamName(`${project.title} team`)
      setNotice('Project brief saved. Recommendations are based on demo profile skill records.')
    } catch (reason) {
      setError(`Project “${project.title}” was saved, but matching failed: ${reason instanceof Error ? reason.message : 'Unknown API error.'}`)
    } finally {
      setSubmitting(false)
    }
  }

  const saveRecommendedTeam = async (memberIds: string[], label: string) => {
    if (!savedProject || !memberIds.length) return
    setSavingTeam(true)
    setError('')
    try {
      const created = await createTeam({
        name: teamName.trim() || `${savedProject.title} team`,
        description: `Complementary project team generated for “${savedProject.title}”.`,
        project_id: savedProject.id,
        member_ids: memberIds,
        required_skills: savedProject.required_skills,
      })
      setNotice(`${label} saved as “${created.name}” in the local database.`)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save this team.')
    } finally {
      setSavingTeam(false)
    }
  }

  const selectedProjectNames = new Set((results?.best_team.members ?? []).map((member) => member.student_id))
  const bestTeamIds = [...selectedProjectNames]

  return (
    <div className="talent-module-page project-matcher-page">
      <section className="talent-page-heading">
        <div><p className="module-eyebrow"><Target size={13} /> COMPLEMENTARY TALENT ENGINE</p><h1>Project Matcher</h1><p>Describe the work. SkillMesh finds a balanced team and shows exactly how each person contributes.</p></div>
        <span className="data-source-pill"><span />Transparent, rule-based matching</span>
      </section>

      {error && <div className="talent-error" role="alert"><AlertCircle size={16} />{error}<button onClick={() => setError('')} aria-label="Dismiss error"><X size={14} /></button></div>}
      {notice && <div className="talent-notice" role="status"><Check size={15} />{notice}<button onClick={() => setNotice('')} aria-label="Dismiss message"><X size={14} /></button></div>}

      <div className="matcher-layout">
        <form className="panel project-brief-form" onSubmit={submitBrief}>
          <div className="module-panel-heading"><div><p className="section-overline">DEFINE YOUR PROJECT</p><h2>Project brief</h2></div><span className="brief-step">01 / 02</span></div>
          <label className="field-label">Project title<input required minLength={3} maxLength={200} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="e.g. Accessible campus navigation" /></label>
          <label className="field-label">What are you building?<textarea required minLength={10} maxLength={5000} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="Describe the goal, the people it helps, and what the team will deliver..." /></label>
          <div className="form-two-col"><label className="field-label">Project category<select value={category} onChange={(event) => setCategory(event.target.value)}>{categories.map((value) => <option key={value}>{value}</option>)}</select></label><label className="field-label">Preferred team size<select value={teamSize} onChange={(event) => setTeamSize(Number(event.target.value))}>{[2, 3, 4, 5, 6, 7, 8].map((value) => <option key={value} value={value}>{value} people</option>)}</select></label></div>
          <label className="field-label">Target deadline <small>Optional</small><input type="date" min={earliestDeadline} value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label>

          <div className="requirement-editor-heading"><span><strong>Required skills</strong><small>Importance affects team coverage score.</small></span><span>{requirements.length} added</span></div>
          <div className="matcher-requirements">
            {requirements.map((requirement) => <div className="requirement-row" key={requirement.name}><span className="requirement-skill-name">{requirement.name}<small>{Math.round(requirement.importance * 100)}% importance</small></span><input aria-label={`${requirement.name} importance`} type="range" min="0.2" max="1" step="0.1" value={requirement.importance} onChange={(event) => setImportance(requirement.name, Number(event.target.value))} /><button type="button" aria-label={`Remove ${requirement.name}`} onClick={() => { setRequirements((items) => items.filter((item) => item.name !== requirement.name)); setResults(null) }}><X size={14} /></button></div>)}
            {!requirements.length && <p className="requirement-empty">Select the core skills your project needs.</p>}
          </div>
          <div className="add-requirement-row"><select aria-label="Choose a skill to add" value={skillToAdd} onChange={(event) => setSkillToAdd(event.target.value)}><option value="">Add skill...</option>{availableSkills.map((skill) => <option value={skill.name} key={skill.id}>{skill.name} · {skill.category}</option>)}</select><button type="button" className="secondary-button" disabled={!skillToAdd} onClick={addSkill}><Plus size={14} /> Add</button></div>

          <fieldset className="availability-fieldset"><legend>Availability preferences <small>Optional filter</small></legend><div>{['Available', 'Weekends', 'Evenings'].map((value) => <label key={value}><input type="checkbox" checked={availabilityRequirements.includes(value)} onChange={() => toggleAvailability(value)} />{value}</label>)}</div></fieldset>
          <p className="matcher-form-note"><Sparkles size={14} /> Scores are calculated from skills, proficiency, relevant interests, project context, and availability. No random ranking.</p>
          <button className="talent-button matcher-submit" disabled={loading || submitting}>{submitting ? <LoaderCircle size={16} className="spin" /> : <Sparkles size={16} />}{submitting ? 'Saving brief & matching...' : 'Save brief & find collaborators'}<ArrowRight size={15} /></button>
        </form>

        <section className="matcher-results-column">
          {!results && <div className="panel matcher-empty-state"><span className="matcher-empty-icon"><UsersRound size={23} /></span><p className="section-overline">YOUR TEAM STARTS HERE</p><h2>Find the missing pieces.</h2><p>Complete a project brief and we’ll identify the people whose skills complement the work, plus a team that covers requirements together.</p><div className="matcher-flow-steps"><span>01 <small>Describe</small></span><i /><span>02 <small>Match</small></span><i /><span>03 <small>Build</small></span></div></div>}
          {results && savedProject && (
            <>
              <section className="panel best-team-card">
                <div className="module-panel-heading"><div><p className="section-overline">BALANCED COMBINATION</p><h2>Recommended team</h2></div><span className="match-score-badge">{results.best_team.team_score}% balance</span></div>
                <p className="best-team-caption">{savedProject.title} · {results.best_team.skill_coverage_percentage}% weighted skill coverage</p>
                <div className="best-team-members">{results.best_team.members.map((member, index) => <article key={member.student_id}><span className={`talent-avatar tone-${index % 5}`}>{member.student_name.replace(/^Demo\s+/, '').split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span><strong>{member.student_name.replace(/^Demo\s+/, '')}</strong><small>{member.availability}</small><i>{member.skills_contributed.length ? member.skills_contributed.join(' · ') : 'Complementary contributor'}</i></span></article>)}</div>
                <div className="team-skill-summary"><div><strong>Covered</strong><span>{results.best_team.covered_skills.length ? results.best_team.covered_skills.join(' · ') : 'No required skills'}</span></div><div className={results.best_team.missing_skills.length ? 'missing-summary' : ''}><strong>{results.best_team.missing_skills.length ? 'Still missing' : 'Coverage complete'}</strong><span>{results.best_team.missing_skills.length ? results.best_team.missing_skills.join(' · ') : 'Every required skill is represented'}</span></div></div>
                <div className="save-recommended-team"><input aria-label="Recommended team name" value={teamName} onChange={(event) => setTeamName(event.target.value)} /><button className="talent-button" disabled={savingTeam || !bestTeamIds.length} onClick={() => void saveRecommendedTeam(bestTeamIds, 'Recommended team')}>{savingTeam ? <LoaderCircle size={15} className="spin" /> : <Check size={15} />} Save team</button></div>
              </section>

              {results.alternative_teams.length > 0 && <section className="alternative-teams"><div className="module-panel-heading"><div><p className="section-overline">OTHER VALID COMBINATIONS</p><h2>Alternative teams</h2></div></div><div className="alternative-team-grid">{results.alternative_teams.map((team, index) => <article className="panel alternative-team-card" key={`${index}-${team.members.map((member) => member.student_id).join('-')}`}><span className="alternative-label">OPTION 0{index + 2}</span><strong>{team.skill_coverage_percentage}% coverage · {team.team_score}% balance</strong><div>{team.members.map((member) => <span key={member.student_id}>{member.student_name.replace(/^Demo\s+/, '')}</span>)}</div><small>{team.missing_skills.length ? `Missing: ${team.missing_skills.join(', ')}` : 'All required skills covered'}</small><button className="text-button" disabled={savingTeam} onClick={() => void saveRecommendedTeam(team.members.map((member) => member.student_id), `Alternative team ${index + 2}`)}>Save this team <ArrowRight size={13} /></button></article>)}</div></section>}

              <section className="individual-matches"><div className="module-panel-heading"><div><p className="section-overline">INDIVIDUAL CONTRIBUTIONS</p><h2>Top collaborator matches</h2></div><span className="results-count">{results.individual_matches.length} profiles assessed</span></div>
                {results.individual_matches.map((candidate) => <MatchCard key={candidate.id} candidate={candidate} />)}
              </section>
            </>
          )}

          <section className="panel saved-brief-list"><div className="module-panel-heading"><div><p className="section-overline">LOCAL PROJECT LIBRARY</p><h2>Saved briefs</h2></div><span>{projects.length} projects</span></div>{loading ? <div className="talent-loading"><LoaderCircle size={17} className="spin" />Loading projects…</div> : <div className="saved-briefs">{projects.slice(0, 4).map((project) => <article key={project.id}><span className={project.is_demo ? 'brief-icon demo' : 'brief-icon'}><Target size={15} /></span><span><strong>{project.title}</strong><small>{project.category} · {project.required_skills.length} skills · {project.is_demo ? 'Demo project' : 'Guest project'}</small></span><ChevronDown size={14} /></article>)}</div>}</section>
        </section>
      </div>
    </div>
  )
}

function MatchCard({ candidate }: { candidate: CandidateMatch }) {
  return (
    <article className="panel match-card">
      <div className="match-card-header"><span className="match-avatar">{candidate.name.replace(/^Demo\s+/, '').split(' ').map((part) => part[0]).slice(0, 2).join('')}</span><span className="match-person"><strong>{candidate.name.replace(/^Demo\s+/, '')}</strong><small>{candidate.department} · {candidate.academic_year} · {candidate.availability}</small></span><span className="match-percent">{candidate.match_score}<i>%</i></span></div>
      <div className="match-score-track"><span style={{ width: `${candidate.match_score}%` }} /></div>
      <div className="match-contribution"><strong>Contributes</strong>{candidate.skills_contributed.length ? candidate.skills_contributed.map((skill) => <span key={skill.name}>{skill.name}<i>{skill.proficiency}/5</i></span>) : <small>No direct requirement skill yet</small>}</div>
      <details className="match-breakdown"><summary>Score breakdown <span>weighted formula</span></summary><div>{scoreComponents.map((component) => <div className="score-breakdown-row" key={component.key}><span>{component.label}<small>{component.weight}% weight</small></span><i><em style={{ width: `${candidate.score_breakdown[component.key]}%` }} /></i><strong>{candidate.score_breakdown[component.key]}%</strong></div>)}</div></details>
      {candidate.missing_skills.length > 0 && <p className="candidate-gap">This individual does not cover: {candidate.missing_skills.join(', ')}. The team combination may cover these gaps.</p>}
      <ul className="match-reasons">{candidate.why_recommended.map((reason) => <li key={reason}><Check size={12} />{reason}</li>)}</ul>
    </article>
  )
}
