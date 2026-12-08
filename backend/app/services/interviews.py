import re
from datetime import datetime
from typing import Any


QUESTION_BANK: dict[str, list[dict[str, Any]]] = {
    "Behavioral": [
        {"id": "behavioral-1", "difficulty": "beginner", "topic": "Ownership", "question": "Tell me about a time you took ownership of a task that was at risk of being delayed.", "terms": ["ownership", "action", "result"], "example": "Describe the situation, the action you personally took, and the measurable or observable result."},
        {"id": "behavioral-2", "difficulty": "intermediate", "topic": "Conflict", "question": "Describe a disagreement in a team and how you helped the team reach a decision.", "terms": ["listen", "evidence", "decision"], "example": "Explain how you listened to each perspective, compared evidence, and supported a clear decision."},
        {"id": "behavioral-3", "difficulty": "advanced", "topic": "Learning", "question": "What is a significant mistake you made, and how did it change the way you work?", "terms": ["mistake", "feedback", "change"], "example": "Share what went wrong, what feedback or evidence you used, and the lasting change you made."},
    ],
    "Problem Solving": [
        {"id": "problem-solving-1", "difficulty": "beginner", "topic": "Decomposition", "question": "How would you approach a problem when the requirements are incomplete?", "terms": ["clarify", "assumption", "iterate"], "example": "Clarify the goal, state assumptions, and iterate with the requester as new information appears."},
        {"id": "problem-solving-2", "difficulty": "intermediate", "topic": "Trade-offs", "question": "How do you choose between two solutions with different performance and maintenance costs?", "terms": ["trade-off", "measure", "maintain"], "example": "Compare the trade-off against real constraints, measure the likely impact, and consider maintenance."},
        {"id": "problem-solving-3", "difficulty": "advanced", "topic": "Debugging", "question": "A production issue is intermittent and cannot be reproduced locally. What do you do?", "terms": ["logs", "hypothesis", "reproduce"], "example": "Use logs and metrics to form a hypothesis, then narrow conditions until the issue can be reproduced safely."},
    ],
    "System Design": [
        {"id": "system-design-1", "difficulty": "beginner", "topic": "Requirements", "question": "What questions would you ask before designing a campus event registration service?", "terms": ["users", "scale", "constraints"], "example": "Identify users, expected scale, and constraints such as accessibility, privacy, and peak traffic."},
        {"id": "system-design-2", "difficulty": "intermediate", "topic": "Reliability", "question": "How would you prevent duplicate registrations when users retry a request?", "terms": ["idempotency", "unique", "retry"], "example": "Use an idempotency key and a database uniqueness constraint so retries return the existing result."},
        {"id": "system-design-3", "difficulty": "advanced", "topic": "Scaling", "question": "How would you evolve a single-service application as traffic and team size grow?", "terms": ["bottleneck", "observability", "boundary"], "example": "Measure bottlenecks first, add observability, and split clear domain boundaries only when justified."},
    ],
    "Python": [
        {"id": "python-1", "difficulty": "beginner", "topic": "Data structures", "question": "When would you use a set instead of a list in Python?", "terms": ["unique", "membership", "unordered"], "example": "A set stores unique values and provides efficient membership checks; it does not preserve list-style indexing."},
        {"id": "python-2", "difficulty": "intermediate", "topic": "Generators", "question": "What problem do generators solve, and when would you avoid them?", "terms": ["yield", "memory", "lazy"], "example": "Generators yield values lazily to reduce memory for streams, but can be inconvenient when repeated iteration is required."},
        {"id": "python-3", "difficulty": "advanced", "topic": "Concurrency", "question": "How would you choose between threading, multiprocessing, and asyncio in Python?", "terms": ["io", "cpu", "event loop"], "example": "Choose threads for blocking I/O, processes for CPU-bound work, and asyncio for cooperative I/O with an event loop."},
    ],
    "Java": [
        {"id": "java-1", "difficulty": "beginner", "topic": "Collections", "question": "How do List, Set, and Map differ in Java?", "terms": ["ordered", "unique", "key"], "example": "A List holds an ordered sequence, a Set enforces uniqueness, and a Map associates keys with values."},
        {"id": "java-2", "difficulty": "intermediate", "topic": "Exceptions", "question": "When should an API use a checked exception versus an unchecked exception?", "terms": ["recover", "contract", "caller"], "example": "Use checked exceptions for recoverable conditions callers are expected to handle; use unchecked exceptions for contract violations."},
        {"id": "java-3", "difficulty": "advanced", "topic": "Concurrency", "question": "How would you make shared mutable state safe across Java threads?", "terms": ["synchronization", "immutable", "visibility"], "example": "Prefer immutable state; otherwise use synchronization or concurrent primitives and ensure visibility between threads."},
    ],
    "JavaScript": [
        {"id": "javascript-1", "difficulty": "beginner", "topic": "Async", "question": "What does a Promise represent, and how do you handle a rejected Promise?", "terms": ["asynchronous", "then", "catch"], "example": "A Promise represents an eventual asynchronous result; handle rejection with catch or try/catch around await."},
        {"id": "javascript-2", "difficulty": "intermediate", "topic": "Event loop", "question": "Explain how the event loop handles asynchronous callbacks.", "terms": ["call stack", "queue", "event loop"], "example": "The event loop runs queued callbacks after the call stack clears, coordinating tasks and microtasks."},
        {"id": "javascript-3", "difficulty": "advanced", "topic": "Performance", "question": "How would you diagnose memory growth in a long-running JavaScript application?", "terms": ["heap", "retained", "profile"], "example": "Profile heap snapshots over time and inspect retained objects and listeners for references that should be released."},
    ],
    "React": [
        {"id": "react-1", "difficulty": "beginner", "topic": "Components", "question": "How do props and state differ in a React component?", "terms": ["parent", "local", "render"], "example": "Props are inputs from a parent, while state is local component data; changes can trigger a render."},
        {"id": "react-2", "difficulty": "intermediate", "topic": "Effects", "question": "What belongs in a useEffect dependency list, and how do you avoid stale data?", "terms": ["dependencies", "cleanup", "closure"], "example": "List reactive values used by the effect, return cleanup when needed, and avoid stale closures by using current dependencies."},
        {"id": "react-3", "difficulty": "advanced", "topic": "Rendering", "question": "How would you investigate and reduce unnecessary renders in a large React view?", "terms": ["profile", "memo", "state"], "example": "Use the React profiler, place state near its consumers, and apply memoization only where profiling shows a benefit."},
    ],
    "SQL": [
        {"id": "sql-1", "difficulty": "beginner", "topic": "Joins", "question": "What is the difference between an INNER JOIN and a LEFT JOIN?", "terms": ["matching", "left", "null"], "example": "INNER JOIN keeps matching rows; LEFT JOIN keeps every left-side row and fills unmatched right-side columns with NULL."},
        {"id": "sql-2", "difficulty": "intermediate", "topic": "Indexes", "question": "How can an index speed up a query, and what does it cost?", "terms": ["lookup", "write", "selectivity"], "example": "An index can speed selective lookups but consumes storage and adds work to writes and maintenance."},
        {"id": "sql-3", "difficulty": "advanced", "topic": "Transactions", "question": "How do transaction isolation levels affect concurrent updates?", "terms": ["isolation", "anomaly", "consistency"], "example": "Isolation levels trade concurrency for protection from anomalies while preserving the consistency required by the application."},
    ],
    "Data Science": [
        {"id": "data-science-1", "difficulty": "beginner", "topic": "Data quality", "question": "How would you investigate missing values in a new dataset?", "terms": ["pattern", "missing", "bias"], "example": "Inspect missingness patterns, determine why values are absent, and assess whether imputation could introduce bias."},
        {"id": "data-science-2", "difficulty": "intermediate", "topic": "Evaluation", "question": "How would you select an evaluation metric for an imbalanced classification problem?", "terms": ["precision", "recall", "baseline"], "example": "Compare precision and recall to the use case, select an appropriate baseline, and inspect class-specific errors."},
        {"id": "data-science-3", "difficulty": "advanced", "topic": "Experimentation", "question": "How would you design an experiment to estimate whether a product change caused an outcome?", "terms": ["hypothesis", "control", "confounder"], "example": "Define a hypothesis, use a suitable control, and identify confounders that could explain the observed outcome."},
    ],
    "Machine Learning": [
        {"id": "machine-learning-1", "difficulty": "beginner", "topic": "Overfitting", "question": "What is overfitting, and how could you recognize it?", "terms": ["training", "validation", "generalize"], "example": "Overfitting occurs when training performance is strong but validation performance degrades, limiting generalization."},
        {"id": "machine-learning-2", "difficulty": "intermediate", "topic": "Data leakage", "question": "Give an example of data leakage and explain how you would prevent it.", "terms": ["future", "split", "pipeline"], "example": "Future information leaking into training is one example; split data first and fit transformations inside the training pipeline."},
        {"id": "machine-learning-3", "difficulty": "advanced", "topic": "Drift", "question": "How would you detect and respond to model performance drift after deployment?", "terms": ["monitor", "distribution", "retrain"], "example": "Monitor outcomes and input distributions, investigate changes, and retrain only after validation on representative data."},
    ],
    "Frontend Development": [
        {"id": "frontend-development-1", "difficulty": "beginner", "topic": "Accessibility", "question": "What steps make a form usable with a keyboard and screen reader?", "terms": ["label", "focus", "semantic"], "example": "Use semantic controls and labels, preserve visible focus, and verify the full form with keyboard navigation."},
        {"id": "frontend-development-2", "difficulty": "intermediate", "topic": "Performance", "question": "How would you reduce the initial load time of a content-heavy page?", "terms": ["bundle", "lazy", "measure"], "example": "Measure first, reduce the initial bundle, and lazy-load noncritical content or routes."},
        {"id": "frontend-development-3", "difficulty": "advanced", "topic": "State", "question": "How do you decide whether UI state belongs in a URL, component, or shared store?", "terms": ["share", "persist", "scope"], "example": "Use the URL for shareable state, local component state for narrow scope, and shared stores for cross-view state."},
    ],
    "Backend Development": [
        {"id": "backend-development-1", "difficulty": "beginner", "topic": "API validation", "question": "Why should an API validate input even when the frontend already validates it?", "terms": ["trust", "boundary", "consistent"], "example": "Clients are not trusted boundaries; server validation protects data and keeps behavior consistent across callers."},
        {"id": "backend-development-2", "difficulty": "intermediate", "topic": "Caching", "question": "What data is a good candidate for caching, and how would you handle invalidation?", "terms": ["read", "stale", "invalidate"], "example": "Cache frequently read data with acceptable staleness, define an invalidation strategy, and monitor hit rates."},
        {"id": "backend-development-3", "difficulty": "advanced", "topic": "Resilience", "question": "How would you prevent a failing downstream service from exhausting your API resources?", "terms": ["timeout", "circuit breaker", "fallback"], "example": "Set timeouts, use a circuit breaker, and provide only safe fallbacks that preserve the API contract."},
    ],
    "Communication": [
        {"id": "communication-1", "difficulty": "beginner", "topic": "Clarity", "question": "How do you explain a technical decision to someone without a technical background?", "terms": ["audience", "analogy", "outcome"], "example": "Adapt to the audience, use a simple analogy, and connect the decision to its practical outcome."},
        {"id": "communication-2", "difficulty": "intermediate", "topic": "Feedback", "question": "How do you give constructive feedback when a teammate's work needs significant revision?", "terms": ["specific", "impact", "support"], "example": "Be specific about the work, explain the impact, and offer support and a clear next step."},
        {"id": "communication-3", "difficulty": "advanced", "topic": "Presentation", "question": "How would you present an uncertain project estimate to stakeholders?", "terms": ["assumption", "range", "risk"], "example": "State assumptions, communicate a range rather than false precision, and identify key risks and confidence."},
    ],
}


def public_question(question: dict[str, Any], category: str) -> dict[str, str]:
    return {
        "id": question["id"],
        "category": category,
        "difficulty": question["difficulty"],
        "question": question["question"],
        "topic": question["topic"],
    }


def evaluate_answers(questions: list[dict[str, Any]], answers: dict[str, str]) -> dict[str, Any]:
    results = []
    for question in questions:
        answer = answers.get(question["id"], "").strip()
        normalized = re.sub(r"\s+", " ", answer.casefold())
        terms = question["terms"]
        matched = [term for term in terms if term in normalized]
        relevance = round(100 * len(matched) / len(terms))
        word_count = len(re.findall(r"\b[\w'-]+\b", answer))
        completeness = min(100, round(word_count / 55 * 100))
        sentence_count = len(re.findall(r"[.!?](?:\s|$)", answer))
        clarity = min(100, (35 if word_count >= 15 else word_count * 2) + min(sentence_count, 4) * 12)
        structure_terms = ("first", "because", "for example", "therefore", "result", "finally")
        structure = min(100, 35 + sum(term in normalized for term in structure_terms) * 22)
        overall = round(relevance * 0.45 + completeness * 0.25 + clarity * 0.15 + structure * 0.15)
        results.append({
            "question_id": question["id"],
            "question": question["question"],
            "topic": question["topic"],
            "answer": answer,
            "score": overall,
            "rubric": {
                "concept_coverage": relevance,
                "completeness": completeness,
                "clarity": clarity,
                "structure": structure,
            },
            "covered_concepts": matched,
            "concepts_to_address": [term for term in terms if term not in matched],
            "feedback": (
                "Good coverage of the expected concepts. Add a concrete example and outcome where possible."
                if relevance >= 67 and word_count >= 35
                else "Address the missing concepts and explain your reasoning with a concise example."
            ),
            "sample_answer": question["example"],
        })

    scores = [item["score"] for item in results]
    average = round(sum(scores) / len(scores)) if scores else 0
    revision_topics = [
        {"topic": item["topic"], "category": item.get("category"), "score": item["score"]}
        for item in results if item["score"] < 65
    ]
    return {
        "overall_score": average,
        "rubric_disclaimer": "Deterministic practice feedback based on concept coverage and answer structure; it does not verify factual correctness or replace an interviewer.",
        "question_results": results,
        "strengths": [item["topic"] for item in results if item["score"] >= 75],
        "revision_topics": revision_topics,
        "generated_at": datetime.utcnow().isoformat(),
    }
