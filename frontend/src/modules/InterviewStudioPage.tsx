import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Clock3, Mic, Play, RotateCcw, Sparkles, Volume2 } from 'lucide-react'
import './InterviewStudio.css'

const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:8000'

type InterviewQuestion = {
  id: string
  category: string
  difficulty: string
  question: string
  topic: string
}

type InterviewReport = {
  overall_score: number
  rubric_disclaimer: string
  question_results: {
    question_id: string
    question: string
    topic: string
    answer: string
    score: number
    rubric: Record<string, number>
    covered_concepts: string[]
    concepts_to_address: string[]
    feedback: string
    sample_answer: string
  }[]
  strengths: string[]
  revision_topics: { topic: string; score: number }[]
}

type InterviewSession = {
  id: string
  category: string
  difficulty: string
  duration_minutes: number
  mode: string
  questions: InterviewQuestion[]
  answers: Record<string, string>
  status: 'in_progress' | 'completed'
  created_at: string
  completed_at: string | null
  report: InterviewReport | null
}

type QuestionCategory = { name: string; question_count: number }

type SpeechRecognitionResult = { transcript: string }
type SpeechRecognitionEvent = { results: ArrayLike<ArrayLike<SpeechRecognitionResult>> }
type BrowserSpeechRecognition = {
  lang: string
  interimResults: boolean
  onresult: ((event: SpeechRecognitionEvent) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

function getErrorMessage(body: unknown, fallback: string) {
  if (typeof body === 'object' && body !== null && 'detail' in body && typeof body.detail === 'string') return body.detail
  return fallback
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${apiUrl}${path}`, init)
  const body: unknown = await response.json().catch(() => null)
  if (!response.ok) throw new Error(getErrorMessage(body, `Request failed (${response.status}).`))
  return body as T
}

export default function InterviewStudioPage() {
  const [categories, setCategories] = useState<QuestionCategory[]>([])
  const [history, setHistory] = useState<InterviewSession[]>([])
  const [category, setCategory] = useState('Behavioral')
  const [difficulty, setDifficulty] = useState('intermediate')
  const [questionCount, setQuestionCount] = useState(3)
  const [duration, setDuration] = useState(20)
  const [mode, setMode] = useState<'text' | 'voice'>('text')
  const [session, setSession] = useState<InterviewSession | null>(null)
  const [questionIndex, setQuestionIndex] = useState(0)
  const [draft, setDraft] = useState('')
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [voiceState, setVoiceState] = useState('')
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)
  const question = session?.questions[questionIndex]
  const maxQuestions = categories.find((item) => item.name === category)?.question_count ?? 3

  const refreshHistory = useCallback(async () => {
    const records = await request<InterviewSession[]>('/api/interviews/sessions?limit=10')
    setHistory(records)
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      request<{ categories: QuestionCategory[] }>('/api/interviews/categories'),
      request<InterviewSession[]>('/api/interviews/sessions?limit=10'),
    ]).then(([catalog, records]) => {
      if (!active) return
      setCategories(catalog.categories)
      setHistory(records)
    }).catch((reason: unknown) => {
      if (active) setError(reason instanceof Error ? reason.message : 'Interview practice is unavailable.')
    }).finally(() => {
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [])

  useEffect(() => {
    if (!session || session.status !== 'in_progress') return
    const start = new Date(session.created_at).getTime()
    const total = session.duration_minutes * 60
    const updateTime = () => setRemainingSeconds(Math.max(0, total - Math.floor((Date.now() - start) / 1000)))
    updateTime()
    const timer = window.setInterval(updateTime, 1000)
    return () => window.clearInterval(timer)
  }, [session])

  useEffect(() => () => recognitionRef.current?.stop(), [])

  const formattedTime = useMemo(() => {
    const minutes = Math.floor(remainingSeconds / 60).toString().padStart(2, '0')
    const seconds = (remainingSeconds % 60).toString().padStart(2, '0')
    return `${minutes}:${seconds}`
  }, [remainingSeconds])

  async function startSession() {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const created = await request<InterviewSession>('/api/interviews/sessions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          difficulty,
          question_count: Math.min(questionCount, maxQuestions),
          duration_minutes: duration,
          mode,
        }),
      })
      setSession(created)
      setQuestionIndex(0)
      setDraft(created.answers[created.questions[0]?.id] ?? '')
      setNotice('Practice session started. Your answers are saved in this guest workspace.')
      await refreshHistory()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not start an interview session.')
    } finally {
      setBusy(false)
    }
  }

  async function saveCurrentAnswer() {
    if (!session || !question || session.status !== 'in_progress') return
    const updated = await request<InterviewSession>(
      `/api/interviews/sessions/${session.id}/answers/${question.id}`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answer: draft }),
      },
    )
    setSession(updated)
    return updated
  }

  async function changeQuestion(nextIndex: number) {
    if (!session || nextIndex < 0 || nextIndex >= session.questions.length) return
    setBusy(true)
    setError('')
    try {
      const saved = await saveCurrentAnswer()
      setQuestionIndex(nextIndex)
      setDraft(saved?.answers[session.questions[nextIndex]?.id] ?? '')
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not save your answer.')
    } finally {
      setBusy(false)
    }
  }

  async function submitSession() {
    if (!session || session.status !== 'in_progress') return
    setBusy(true)
    setError('')
    try {
      await saveCurrentAnswer()
      const completed = await request<InterviewSession>(`/api/interviews/sessions/${session.id}/submit`, { method: 'POST' })
      setSession(completed)
      setNotice('Practice report ready. Scores use a transparent, deterministic rubric.')
      await refreshHistory()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Could not complete the practice session.')
    } finally {
      setBusy(false)
    }
  }

  function speakQuestion() {
    if (!question || !('speechSynthesis' in window)) {
      setNotice('Speech playback is not available in this browser.')
      return
    }
    window.speechSynthesis.cancel()
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(question.question))
  }

  function startVoiceInput() {
    const speechWindow = window as Window & {
      SpeechRecognition?: new () => BrowserSpeechRecognition
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition
    }
    const SpeechRecognition = speechWindow.SpeechRecognition ?? speechWindow.webkitSpeechRecognition
    if (!SpeechRecognition) {
      setVoiceState('Speech recognition is not supported here. Type your answer below instead.')
      return
    }
    const recognition = new SpeechRecognition()
    recognition.lang = navigator.language || 'en-US'
    recognition.interimResults = false
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript
      if (transcript) setDraft((current) => `${current}${current ? ' ' : ''}${transcript}`)
      setVoiceState('Voice answer captured. Review it before saving.')
    }
    recognition.onerror = () => setVoiceState('Voice input failed. You can continue by typing your answer.')
    recognition.onend = () => { recognitionRef.current = null }
    recognitionRef.current = recognition
    setVoiceState('Listening…')
    recognition.start()
  }

  function openHistory(record: InterviewSession) {
    setSession(record)
    setQuestionIndex(0)
    setDraft(record.answers[record.questions[0]?.id] ?? '')
    setError('')
    setNotice(record.status === 'completed' ? 'Showing a saved practice session.' : 'Resuming a saved practice session.')
  }

  const report = session?.report

  return (
    <div className="interview-page">
      <header className="interview-heading">
        <div>
          <p className="section-overline">PRACTICE WITH PURPOSE</p>
          <h1>Interview Studio</h1>
          <p>Practice with curated prompts, a timer, and transparent feedback saved to this guest workspace.</p>
        </div>
        <span className="interview-mode-badge"><Sparkles size={15} /> Browser-based practice</span>
      </header>

      {error && <div className="interview-alert" role="alert">{error}<button onClick={() => setError('')}>Dismiss</button></div>}
      {notice && <div className="interview-notice" role="status">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
      {loading ? <div className="interview-panel interview-loading">Loading the question bank and practice history…</div> : null}

      {!session && !loading && (
        <div className="interview-layout">
          <section className="interview-panel interview-setup">
            <div className="interview-section-title"><div><p className="section-overline">BUILD YOUR SESSION</p><h2>Choose a practice focus</h2></div><span className="interview-step">01 / SETUP</span></div>
            <label>Interview category
              <select value={category} onChange={(event) => { setCategory(event.target.value); setQuestionCount(Math.min(questionCount, categories.find((item) => item.name === event.target.value)?.question_count ?? 3)) }}>
                {categories.map((item) => <option key={item.name} value={item.name}>{item.name}</option>)}
              </select>
            </label>
            <div className="interview-form-row">
              <label>Preferred difficulty
                <select value={difficulty} onChange={(event) => setDifficulty(event.target.value)}>
                  <option value="beginner">Beginner</option><option value="intermediate">Intermediate</option><option value="advanced">Advanced</option>
                </select>
              </label>
              <label>Questions
                <select value={Math.min(questionCount, maxQuestions)} onChange={(event) => setQuestionCount(Number(event.target.value))}>
                  {Array.from({ length: maxQuestions }, (_, index) => index + 1).map((count) => <option key={count} value={count}>{count} {count === 1 ? 'question' : 'questions'}</option>)}
                </select>
              </label>
            </div>
            <div className="interview-form-row">
              <label>Time limit
                <select value={duration} onChange={(event) => setDuration(Number(event.target.value))}>
                  <option value={10}>10 minutes</option><option value={20}>20 minutes</option><option value={30}>30 minutes</option><option value={45}>45 minutes</option>
                </select>
              </label>
              <label>Answer mode
                <select value={mode} onChange={(event) => setMode(event.target.value as 'text' | 'voice')}>
                  <option value="text">Text response</option><option value="voice">Voice with text fallback</option>
                </select>
              </label>
            </div>
            <div className="interview-honesty"><Sparkles size={16} /><span><strong>How feedback works</strong> Scores use concept coverage, completeness, clarity, and structure. Nothing is sent to an AI service, and factual correctness is not verified.</span></div>
            <button className="interview-primary" disabled={busy || categories.length === 0} onClick={() => void startSession()}><Play size={16} />{busy ? 'Starting…' : 'Start practice'}</button>
          </section>

          <aside className="interview-panel interview-history">
            <div className="interview-section-title"><div><p className="section-overline">YOUR PRACTICE</p><h2>Recent sessions</h2></div><Clock3 size={18} /></div>
            {history.length ? <div className="interview-history-list">{history.map((record) => (
              <button className="interview-history-row" key={record.id} onClick={() => openHistory(record)}>
                <span className="history-symbol"><Sparkles size={16} /></span>
                <span><strong>{record.category}</strong><small>{new Date(record.created_at).toLocaleDateString()} · {record.questions.length} questions</small></span>
                <span className={`session-status ${record.status}`}>{record.report ? `${record.report.overall_score}%` : 'In progress'}</span>
              </button>
            ))}</div> : <div className="interview-empty"><Sparkles size={20} /><strong>Your practice history starts here</strong><span>Complete a session to see scores and coaching notes.</span></div>}
          </aside>
        </div>
      )}

      {session && (
        <section className="interview-panel interview-session">
          <div className="interview-session-top">
            <div><button className="interview-back" onClick={() => { setSession(null); setError(''); setNotice('') }}><ArrowLeft size={15} /> All sessions</button><p className="section-overline">{session.category.toUpperCase()} PRACTICE</p><h2>{session.status === 'completed' ? 'Session report' : 'Your interview'}</h2></div>
            <span className={`interview-timer ${remainingSeconds < 60 && session.status === 'in_progress' ? 'timer-low' : ''}`}><Clock3 size={17} />{session.status === 'in_progress' ? formattedTime : 'Completed'}</span>
          </div>

          {report ? (
            <div className="interview-report">
              <div className="interview-score-card"><span>Overall practice score</span><strong>{report.overall_score}<small>/100</small></strong><p>Use this as a practice signal, not a hiring assessment.</p></div>
              <div className="interview-rubric-grid">{Object.entries(report.question_results[0]?.rubric ?? {}).map(([name, value]) => <div key={name}><span>{name.replaceAll('_', ' ')}</span><strong>{value}%</strong></div>)}</div>
              <div className="interview-feedback-list">{report.question_results.map((result, index) => (
                <article className="interview-feedback-card" key={result.question_id}>
                  <div className="feedback-card-top"><span>QUESTION {index + 1} · {result.topic}</span><strong>{result.score}/100</strong></div>
                  <h3>{result.question}</h3>
                  <p>{result.feedback}</p>
                  {result.concepts_to_address.length > 0 && <div className="feedback-concepts"><span>Consider covering</span>{result.concepts_to_address.map((concept) => <i key={concept}>{concept}</i>)}</div>}
                  <details><summary>View a sample answer structure</summary><p>{result.sample_answer}</p></details>
                </article>
              ))}</div>
              <p className="interview-disclaimer">{report.rubric_disclaimer}</p>
              <button className="interview-secondary" onClick={() => { setSession(null); setNotice('Choose a focus to start another practice session.') }}><RotateCcw size={15} /> Practice again</button>
            </div>
          ) : question ? (
            <div className="interview-question-area">
              <div className="interview-progress"><span>Question {questionIndex + 1} of {session.questions.length}</span><div><i style={{ width: `${((questionIndex + 1) / session.questions.length) * 100}%` }} /></div><span className="difficulty-label">{question.difficulty}</span></div>
              <div className="question-card">
                <div className="question-card-meta"><span>{question.topic}</span><div><button aria-label="Read question aloud" title="Read question aloud" onClick={speakQuestion}><Volume2 size={16} /></button><span>CURATED PROMPT</span></div></div>
                <h3>{question.question}</h3>
              </div>
              <label className="answer-label" htmlFor="interview-answer">Your answer</label>
              <textarea id="interview-answer" value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Talk through your approach. Include an example, the decisions you made, and what you learned." maxLength={10000} />
              <div className="answer-meta"><span>{draft.trim() ? `${draft.trim().split(/\s+/).length} words` : 'Take a moment to structure your answer.'}</span><span>{draft.length}/10,000</span></div>
              {mode === 'voice' && <div className="voice-input-row"><button className="interview-secondary" onClick={startVoiceInput}><Mic size={15} /> Start voice input</button><span>{voiceState || 'Speech recognition support depends on your browser. A text answer is always available.'}</span></div>}
              <div className="interview-session-actions">
                <button className="interview-secondary" disabled={questionIndex === 0 || busy} onClick={() => void changeQuestion(questionIndex - 1)}><ArrowLeft size={15} /> Previous</button>
                <button className="interview-secondary" disabled={busy} onClick={() => void saveCurrentAnswer().then(() => setNotice('Answer saved.')).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Could not save answer.'))}><Check size={15} /> Save answer</button>
                {questionIndex < session.questions.length - 1
                  ? <button className="interview-primary" disabled={busy} onClick={() => void changeQuestion(questionIndex + 1)}>Next question <ArrowRight size={15} /></button>
                  : <button className="interview-primary" disabled={busy} onClick={() => void submitSession()}>{busy ? 'Preparing report…' : 'Finish practice'} <Check size={15} /></button>}
              </div>
            </div>
          ) : <div className="interview-empty">This session has no available questions.</div>}
        </section>
      )}
    </div>
  )
}
