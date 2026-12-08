import { useEffect, useState, type FormEvent } from 'react'
import { ArrowRight, BookOpenCheck, Compass, Lightbulb, Sparkles, Target } from 'lucide-react'
import './CareerDevelopment.css'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'

type CareerPath = {
  role: string
  skills: string[]
  interests: string[]
  portfolio_project: string
}

type CareerRecommendation = {
  role: string
  match_score: number
  matched_skills: string[]
  skills_to_develop: string[]
  matched_interests: string[]
  learning_steps: string[]
  portfolio_project: string
  experience_level: string
  explanation: string
}

type SkillsResponse = { name: string; category: string }[]

type RecommendationResponse = {
  recommendations: CareerRecommendation[]
  data_source: string
  scoring: string
}

async function fetchJson<T>(path: string, init?: RequestInit): Promise<T> {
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

export default function CareerPathFinderPage() {
  const [skills, setSkills] = useState<SkillsResponse>([])
  const [paths, setPaths] = useState<CareerPath[]>([])
  const [selectedSkills, setSelectedSkills] = useState<string[]>([])
  const [interestText, setInterestText] = useState('')
  const [targetRole, setTargetRole] = useState('')
  const [experienceLevel, setExperienceLevel] = useState('beginner')
  const [result, setResult] = useState<RecommendationResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    Promise.all([
      fetchJson<SkillsResponse>('/api/skills'),
      fetchJson<{ paths: CareerPath[] }>('/api/career-paths'),
    ]).then(([loadedSkills, catalog]) => {
      if (!active) return
      setSkills(loadedSkills)
      setPaths(catalog.paths)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Career guides are unavailable.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  function toggleSkill(skill: string) {
    setSelectedSkills((current) => current.includes(skill)
      ? current.filter((item) => item !== skill)
      : [...current, skill])
  }

  async function recommend(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      const response = await fetchJson<RecommendationResponse>('/api/career-paths/recommend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          current_skills: selectedSkills,
          interests: interestText.split(',').map((interest) => interest.trim()).filter(Boolean),
          target_role: targetRole || null,
          experience_level: experienceLevel,
        }),
      })
      setResult(response)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not build a career path.')
    } finally {
      setBusy(false)
    }
  }

  const skillsByCategory = skills.reduce<Record<string, string[]>>((groups, skill) => {
    groups[skill.category] = [...(groups[skill.category] ?? []), skill.name]
    return groups
  }, {})

  return (
    <div className="career-page path-page">
      <header className="career-heading">
        <div><p className="section-overline">BUILD YOUR NEXT STEP</p><h1>Career Path Finder</h1><p>Explore curated learning paths using the skills and interests you choose to share.</p></div>
        <span className="career-badge"><Compass size={15} /> Transparent matching</span>
      </header>
      {error && <div className="career-alert" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}

      <div className="career-path-layout">
        <form className="career-panel path-input-panel" onSubmit={(event) => void recommend(event)}>
          <div className="career-panel-heading"><div><p className="section-overline">YOUR STARTING POINT</p><h2>Tell us what you enjoy</h2></div><Lightbulb size={18} /></div>
          <label className="career-field">Target role
            <select value={targetRole} onChange={(event) => setTargetRole(event.target.value)}>
              <option value="">Explore all curated paths</option>
              {paths.map((path) => <option key={path.role} value={path.role}>{path.role}</option>)}
            </select>
          </label>
          <div className="career-path-field-row">
            <label className="career-field">Experience level
              <select value={experienceLevel} onChange={(event) => setExperienceLevel(event.target.value)}>
                <option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
              </select>
            </label>
            <label className="career-field">Interests
              <input value={interestText} onChange={(event) => setInterestText(event.target.value)} placeholder="e.g. data, accessibility" />
            </label>
          </div>
          <fieldset className="career-skill-picker">
            <legend>Current skills <small>{selectedSkills.length} selected</small></legend>
            {loading ? <span className="career-empty">Loading skill data…</span> : Object.entries(skillsByCategory).map(([group, groupSkills]) => <div className="skill-picker-group" key={group}><span>{group}</span><div>{groupSkills.map((skill) => <label className={selectedSkills.includes(skill) ? 'selected' : ''} key={skill}><input type="checkbox" checked={selectedSkills.includes(skill)} onChange={() => toggleSkill(skill)} />{skill}</label>)}</div></div>)}
          </fieldset>
          <button className="career-primary" disabled={busy || loading}>{busy ? 'Building recommendations…' : 'Find my career paths'} <ArrowRight size={15} /></button>
          <p className="career-disclaimer">Your selections are sent to the local SkillMesh backend for this request only; no profile is created.</p>
        </form>

        <section className="career-path-results">
          {!result ? <div className="career-panel path-empty">
            <div className="path-empty-orb"><Target size={23} /></div>
            <h2>Your roadmap begins with a goal</h2>
            <p>Select the skills you already have, add a few interests, then compare the curated paths.</p>
            <div className="path-empty-points"><span><Sparkles size={14} /> Skill overlap, explained</span><span><BookOpenCheck size={14} /> Practical learning steps</span></div>
          </div> : <>
            <div className="career-results-heading"><div><p className="section-overline">CURATED ROADMAPS</p><h2>{result.recommendations.length} career {result.recommendations.length === 1 ? 'path' : 'paths'} to explore</h2></div><span>{result.data_source}</span></div>
            {result.recommendations.map((recommendation, index) => <article className="career-panel career-path-card" key={recommendation.role}>
              <div className="path-card-top"><span className="path-rank">0{index + 1}</span><div><h3>{recommendation.role}</h3><span>{recommendation.explanation}</span></div><strong>{recommendation.match_score}<small>%</small></strong></div>
              <div className="path-match-chips">
                {recommendation.matched_skills.map((skill) => <span className="matched" key={skill}>✓ {skill}</span>)}
                {recommendation.skills_to_develop.map((skill) => <span className="to-develop" key={skill}>Learn · {skill}</span>)}
              </div>
              <div className="path-learning-steps"><strong>Suggested next steps</strong>{recommendation.learning_steps.map((step, stepIndex) => <p key={step}><span>{stepIndex + 1}</span>{step}</p>)}</div>
              <div className="path-project"><Sparkles size={15} /><span><b>Portfolio project</b>{recommendation.portfolio_project}</span></div>
            </article>)}
            <p className="career-disclaimer">{result.scoring}</p>
          </>}
        </section>
      </div>
    </div>
  )
}
