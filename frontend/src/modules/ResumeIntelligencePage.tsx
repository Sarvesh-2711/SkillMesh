import { useState, type FormEvent } from 'react'
import { ArrowDown, ArrowUpRight, FileCheck2, FileText, ShieldCheck, Sparkles, Upload, X } from 'lucide-react'
import './CareerDevelopment.css'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'
const MAX_FILE_SIZE = 5 * 1024 * 1024

type ResumeAnalysis = {
  score: number
  score_label: string
  rubric: Record<string, number>
  sections_detected: Record<string, boolean>
  skills_detected: string[]
  bullet_count: number
  quantified_claim_count: number
  suggestions: string[]
  privacy: string
  disclaimer: string
  extracted_text: string
  text_truncated: boolean
}

type JobMatch = {
  matched_skills: string[]
  missing_skills: string[]
  requirements_found: string[]
  coverage_percent: number
  explanation: string
}

async function responseJson<T>(response: Response): Promise<T> {
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string'
      ? body.detail
      : `Request failed (${response.status}).`
    throw new Error(message)
  }
  return body as T
}

export default function ResumeIntelligencePage() {
  const [analysis, setAnalysis] = useState<ResumeAnalysis | null>(null)
  const [jobDescription, setJobDescription] = useState('')
  const [jobMatch, setJobMatch] = useState<JobMatch | null>(null)
  const [loading, setLoading] = useState(false)
  const [matching, setMatching] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  async function analyze(file?: File) {
    if (!file) return
    setError('')
    setNotice('')
    setAnalysis(null)
    setJobMatch(null)
    if (!file.name.toLowerCase().endsWith('.pdf')) {
      setError('Choose a PDF file. Other formats are not accepted.')
      return
    }
    if (file.size > MAX_FILE_SIZE) {
      setError('This PDF is over 5 MB. Choose a smaller file.')
      return
    }
    setLoading(true)
    const formData = new FormData()
    formData.append('file', file)
    try {
      const result = await responseJson<ResumeAnalysis>(await fetch(`${apiUrl}/api/resume/analyze`, { method: 'POST', body: formData }))
      setAnalysis(result)
      setNotice('Resume reviewed in memory. The file and extracted text are not saved to the server.')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Resume analysis failed.')
    } finally {
      setLoading(false)
    }
  }

  async function compareJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!analysis) return
    setError('')
    setMatching(true)
    try {
      const result = await responseJson<JobMatch>(await fetch(`${apiUrl}/api/resume/match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resume_text: analysis.extracted_text, job_description: jobDescription }),
      }))
      setJobMatch(result)
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not compare the resume with this description.')
    } finally {
      setMatching(false)
    }
  }

  function clearResume() {
    setAnalysis(null)
    setJobMatch(null)
    setJobDescription('')
    setError('')
    setNotice('Resume text cleared from this page.')
  }

  return (
    <div className="career-page resume-page">
      <header className="career-heading">
        <div><p className="section-overline">PRIVATE, LOCAL-FIRST REVIEW</p><h1>Resume Intelligence</h1><p>Get practical, rule-based feedback on resume structure and compare visible skills with a role description.</p></div>
        <span className="career-badge"><ShieldCheck size={15} /> No account required</span>
      </header>

      {error && <div className="career-alert" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
      {notice && <div className="career-notice" role="status">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}

      {!analysis && <section className="career-panel resume-upload-panel">
        <div className="upload-illustration"><FileText size={28} /></div>
        <h2>Start with your resume</h2>
        <p>Upload a text-based PDF up to 5 MB and 25 pages. Scanned-image OCR is not supported.</p>
        <label className="resume-upload-button"><Upload size={16} />{loading ? 'Reviewing PDF…' : 'Choose PDF resume'}<input type="file" accept="application/pdf,.pdf" disabled={loading} onChange={(event) => { void analyze(event.target.files?.[0]); event.currentTarget.value = '' }} /></label>
        <div className="upload-privacy"><ShieldCheck size={15} /><span>In-memory processing only. The PDF and extracted text are not saved in the database.</span></div>
      </section>}

      {analysis && <>
        <div className="resume-results-grid">
          <section className="career-panel resume-score-panel">
            <div className="career-panel-heading"><div><p className="section-overline">STRUCTURE CHECK</p><h2>Resume overview</h2></div><button className="career-icon-action" title="Clear resume text" onClick={clearResume}><X size={16} /></button></div>
            <div className="resume-score-row"><strong>{analysis.score}<small>/100</small></strong><span><b>{analysis.score_label}</b><small>Not an ATS or hiring score</small></span></div>
            <div className="resume-rubric">{Object.entries(analysis.rubric).map(([label, value]) => <div key={label}><span>{label.replaceAll('_', ' ')}</span><b>{value}%</b><i><em style={{ width: `${value}%` }} /></i></div>)}</div>
            <div className="resume-summary-metrics"><span><FileCheck2 size={15} /> {analysis.bullet_count} bullets</span><span><Sparkles size={15} /> {analysis.quantified_claim_count} quantified claims</span></div>
            <div className="resume-sections"><strong>Sections detected</strong><div>{Object.entries(analysis.sections_detected).map(([name, present]) => <span className={present ? 'detected' : 'missing'} key={name}>{present ? <FileCheck2 size={13} /> : <X size={13} />}{name}</span>)}</div></div>
          </section>

          <section className="career-panel resume-skills-panel">
            <div className="career-panel-heading"><div><p className="section-overline">VISIBLE SKILL TERMS</p><h2>Skills detected</h2></div><span className="career-count">{analysis.skills_detected.length}</span></div>
            {analysis.skills_detected.length ? <div className="career-chip-list">{analysis.skills_detected.map((skill) => <span key={skill}>{skill}</span>)}</div> : <div className="career-empty">No terms from the built-in skill list were found in the extracted text.</div>}
            <div className="resume-suggestions"><strong>Practical suggestions</strong>{analysis.suggestions.map((suggestion) => <p key={suggestion}><ArrowUpRight size={14} />{suggestion}</p>)}</div>
            <p className="career-disclaimer">{analysis.disclaimer}</p>
          </section>
        </div>

        <section className="career-panel resume-match-panel">
          <div className="career-panel-heading"><div><p className="section-overline">ROLE ALIGNMENT</p><h2>Compare with a job description</h2><p>Recognized skill overlap only; this does not predict hiring outcomes.</p></div><ArrowDown size={17} /></div>
          <form onSubmit={(event) => void compareJob(event)}>
            <label htmlFor="resume-job-description">Job description</label>
            <textarea id="resume-job-description" value={jobDescription} onChange={(event) => setJobDescription(event.target.value)} minLength={20} maxLength={20000} required placeholder="Paste the role description or its required skills here…" />
            <button className="career-primary" disabled={matching || jobDescription.trim().length < 20}>{matching ? 'Comparing…' : 'Compare visible skills'}</button>
          </form>
          {jobMatch && <div className="job-match-results">
            <div className="job-match-score"><strong>{jobMatch.coverage_percent}%</strong><span>recognized skill overlap</span></div>
            <div className="job-match-lists"><div><strong>Matched</strong><div>{jobMatch.matched_skills.length ? jobMatch.matched_skills.map((skill) => <span className="match-chip" key={skill}>{skill}</span>) : <small>No recognized matches.</small>}</div></div><div><strong>Not found in resume</strong><div>{jobMatch.missing_skills.length ? jobMatch.missing_skills.map((skill) => <span className="missing-chip" key={skill}>{skill}</span>) : <small>No missing recognized terms.</small>}</div></div></div>
            <p>{jobMatch.explanation}</p>
          </div>}
        </section>
      </>}
    </div>
  )
}
