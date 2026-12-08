from datetime import date, datetime, timezone
from typing import Any, Literal
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from pydantic import AnyHttpUrl, BaseModel, ConfigDict, Field, field_validator, model_validator


class HealthResponse(BaseModel):
    status: str
    app: str
    mode: str


class SkillResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    name: str
    category: str


class SkillProficiencyResponse(BaseModel):
    name: str
    category: str
    proficiency: int


class ProjectSummaryResponse(BaseModel):
    id: str
    title: str
    category: str


class ProfileSummary(BaseModel):
    id: str
    name: str
    branch: str
    department: str
    academic_year: str
    availability: str
    is_demo: bool


class ProfileCardResponse(ProfileSummary):
    skills: list[SkillProficiencyResponse]
    interests: list[str] = Field(default_factory=list)
    preferred_roles: list[str] = Field(default_factory=list)
    github_url: str | None = None
    linkedin_url: str | None = None
    portfolio_url: str | None = None
    bio: str = ""
    projects: list[ProjectSummaryResponse] = Field(default_factory=list)


class SkillRequirementInput(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    importance: float = Field(default=1.0, ge=0.1, le=1.0)

    @field_validator("name")
    @classmethod
    def trim_name(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Skill name cannot be blank.")
        return cleaned


class ProjectCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10, max_length=5000)
    category: str = Field(min_length=2, max_length=100)
    team_size: int = Field(default=4, ge=1, le=10)
    deadline: date | None = None
    required_skills: list[SkillRequirementInput] = Field(min_length=1, max_length=20)

    @field_validator("required_skills")
    @classmethod
    def unique_skills(cls, value: list[SkillRequirementInput]) -> list[SkillRequirementInput]:
        names = [item.name.casefold() for item in value]
        if len(set(names)) != len(names):
            raise ValueError("Required skills must be unique.")
        return value


class ProjectResponse(BaseModel):
    id: str
    title: str
    description: str
    category: str
    team_size: int
    deadline: date | None
    is_demo: bool
    required_skills: list[SkillRequirementInput]


class MatchingRequest(BaseModel):
    project_name: str = Field(min_length=2, max_length=200)
    project_description: str = Field(default="", max_length=5000)
    required_skills: list[SkillRequirementInput] = Field(min_length=1, max_length=20)
    team_size: int = Field(default=4, ge=1, le=10)
    category: str = Field(default="General", max_length=100)
    availability_requirements: list[str] = Field(default_factory=list, max_length=10)

    @field_validator("required_skills")
    @classmethod
    def matching_skills_unique(cls, value: list[SkillRequirementInput]) -> list[SkillRequirementInput]:
        names = [item.name.casefold() for item in value]
        if len(set(names)) != len(names):
            raise ValueError("Required skills must be unique.")
        return value


class TeamAnalysisRequest(BaseModel):
    member_ids: list[str] = Field(min_length=1, max_length=10)
    required_skills: list[SkillRequirementInput] = Field(default_factory=list, max_length=20)


class TeamCreateRequest(BaseModel):
    name: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)
    project_id: str | None = None
    member_ids: list[str] = Field(min_length=1, max_length=10)
    required_skills: list[SkillRequirementInput] = Field(default_factory=list, max_length=20)
    member_roles: dict[str, Literal["Team Leader", "Developer", "Designer", "Researcher", "Presenter", "Tester", "Other"]] = Field(default_factory=dict)

    @field_validator("member_ids")
    @classmethod
    def member_ids_unique(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("A team cannot include the same profile more than once.")
        return value


class TeamResponse(BaseModel):
    id: str
    name: str
    description: str
    project_id: str | None
    member_ids: list[str]
    required_skills: list[SkillRequirementInput]
    created_at: str
    is_demo: bool = False
    project_title: str | None = None
    members: list[dict[str, Any]] = Field(default_factory=list)
    skill_analysis: dict[str, Any] | None = None


TeamRole = Literal["Team Leader", "Developer", "Designer", "Researcher", "Presenter", "Tester", "Other"]
MeetingType = Literal["Project Discussion", "Team Planning", "Technical Review", "Brainstorming", "Interview Preparation", "General Meeting"]
ActionStatus = Literal["To Do", "In Progress", "Completed", "Blocked"]
ActionPriority = Literal["Low", "Medium", "High", "Urgent"]


class TeamUpdateRequest(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    project_id: str | None = None
    required_skills: list[SkillRequirementInput] | None = Field(default=None, max_length=20)


class TeamMemberAddRequest(BaseModel):
    profile_id: str
    role: TeamRole = "Other"


class TeamMemberUpdateRequest(BaseModel):
    role: TeamRole


class MeetingParticipantInput(BaseModel):
    profile_id: str
    role: str = Field(default="Participant", max_length=50)


class AgendaItemInput(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(default="", max_length=2000)
    owner_profile_id: str | None = None
    estimated_minutes: int = Field(default=10, ge=1, le=480)


class MeetingCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=3000)
    project_id: str | None = None
    starts_at: datetime
    timezone: str = Field(min_length=1, max_length=80)
    duration_minutes: int = Field(ge=15, le=480)
    participant_ids: list[str] = Field(default_factory=list, max_length=50)
    meeting_type: MeetingType = "General Meeting"
    agenda_items: list[AgendaItemInput] = Field(default_factory=list, max_length=30)
    record_history: bool = False

    @field_validator("timezone")
    @classmethod
    def valid_timezone(cls, value: str) -> str:
        try:
            ZoneInfo(value)
        except ZoneInfoNotFoundError as error:
            raise ValueError("Use a valid IANA timezone, such as Asia/Kolkata.") from error
        return value

    @field_validator("starts_at")
    @classmethod
    def timezone_aware_start(cls, value: datetime) -> datetime:
        if value.tzinfo is None or value.utcoffset() is None:
            raise ValueError("Meeting start time must include a timezone offset.")
        return value

    @model_validator(mode="after")
    def reject_unrequested_past_meetings(self):
        if self.starts_at <= datetime.now(timezone.utc) and not self.record_history:
            raise ValueError("Meeting time must be in the future unless recording meeting history.")
        if self.record_history and self.starts_at > datetime.now(timezone.utc):
            raise ValueError("Meeting history must have a past start time.")
        return self

    @field_validator("participant_ids")
    @classmethod
    def unique_participants(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("Meeting participants must be unique.")
        return value


class MeetingUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=3000)
    project_id: str | None = None
    starts_at: datetime | None = None
    timezone: str | None = Field(default=None, min_length=1, max_length=80)
    duration_minutes: int | None = Field(default=None, ge=15, le=480)
    participant_ids: list[str] | None = Field(default=None, max_length=50)
    meeting_type: MeetingType | None = None

    @field_validator("starts_at")
    @classmethod
    def future_timezone_aware_start(cls, value: datetime | None) -> datetime | None:
        if value is not None:
            if value.tzinfo is None or value.utcoffset() is None:
                raise ValueError("Meeting start time must include a timezone offset.")
            if value <= datetime.now(timezone.utc):
                raise ValueError("Meeting time must be in the future.")
        return value

    @field_validator("timezone")
    @classmethod
    def valid_update_timezone(cls, value: str | None) -> str | None:
        if value is not None:
            try:
                ZoneInfo(value)
            except ZoneInfoNotFoundError as error:
                raise ValueError("Use a valid IANA timezone, such as Asia/Kolkata.") from error
        return value

    @field_validator("participant_ids")
    @classmethod
    def unique_update_participants(cls, value: list[str] | None) -> list[str] | None:
        if value is not None and len(set(value)) != len(value):
            raise ValueError("Meeting participants must be unique.")
        return value


class MeetingResponse(BaseModel):
    id: str
    title: str
    description: str
    project_id: str | None
    project_title: str | None
    starts_at: datetime
    timezone: str
    duration_minutes: int
    meeting_type: MeetingType
    status: Literal["scheduled", "cancelled", "completed"]
    room_name: str
    room_url: str
    provider: str
    is_demo: bool
    participant_ids: list[str] = Field(default_factory=list)
    participants: list[dict[str, Any]] = Field(default_factory=list)
    agenda_items: list[dict[str, Any]] = Field(default_factory=list)
    notes: dict[str, Any] | None = None
    decisions: list[dict[str, Any]] = Field(default_factory=list)


class AgendaItemUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=2, max_length=200)
    description: str | None = Field(default=None, max_length=2000)
    owner_profile_id: str | None = None
    estimated_minutes: int | None = Field(default=None, ge=1, le=480)
    completed: bool | None = None


class AgendaReorderRequest(BaseModel):
    item_ids: list[str] = Field(min_length=1, max_length=30)

    @field_validator("item_ids")
    @classmethod
    def unique_agenda_ids(cls, value: list[str]) -> list[str]:
        if len(set(value)) != len(value):
            raise ValueError("Agenda item order cannot contain duplicates.")
        return value


class MeetingNotesUpdateRequest(BaseModel):
    markdown: str = Field(default="", max_length=50000)
    manual_summary: str = Field(default="", max_length=10000)


class MeetingDecisionCreateRequest(BaseModel):
    text: str = Field(min_length=2, max_length=3000)
    owner_profile_id: str | None = None


class ActionItemCreateRequest(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=3000)
    assigned_profile_id: str | None = None
    due_date: date | None = None
    priority: ActionPriority = "Medium"
    status: ActionStatus = "To Do"
    meeting_id: str | None = None
    project_id: str | None = None


class ActionItemUpdateRequest(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=3000)
    assigned_profile_id: str | None = None
    due_date: date | None = None
    priority: ActionPriority | None = None
    status: ActionStatus | None = None
    meeting_id: str | None = None
    project_id: str | None = None


class TeamInvitationCreateRequest(BaseModel):
    team_id: str
    profile_id: str
    role: TeamRole = "Other"


class InvitationResponse(BaseModel):
    id: str
    team_id: str
    team_name: str
    profile_id: str
    profile_name: str
    role: TeamRole
    status: Literal["pending", "accepted", "declined"]
    guest_simulation: bool
    created_at: datetime


class NotificationResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    kind: str
    title: str
    message: str
    related_type: str | None
    related_id: str | None
    read: bool
    created_at: datetime


class MatchingResponse(BaseModel):
    project_name: str
    individual_matches: list[dict[str, Any]]
    best_team: dict[str, Any]
    alternative_teams: list[dict[str, Any]]
    team_contribution_summary: dict[str, Any]


class GraphResponse(BaseModel):
    nodes: list[dict[str, Any]]
    edges: list[dict[str, Any]]
    data_source: str


InterviewCategory = Literal[
    "Behavioral",
    "Problem Solving",
    "System Design",
    "Python",
    "Java",
    "JavaScript",
    "React",
    "SQL",
    "Data Science",
    "Machine Learning",
    "Frontend Development",
    "Backend Development",
    "Communication",
]


class InterviewSessionCreateRequest(BaseModel):
    category: InterviewCategory
    difficulty: Literal["beginner", "intermediate", "advanced"] = "intermediate"
    question_count: int = Field(default=3, ge=1, le=3)
    duration_minutes: int = Field(default=20, ge=5, le=120)
    mode: Literal["text", "voice"] = "text"


class InterviewAnswerRequest(BaseModel):
    answer: str = Field(max_length=10000)


class InterviewQuestionResponse(BaseModel):
    id: str
    category: InterviewCategory
    difficulty: Literal["beginner", "intermediate", "advanced"]
    question: str
    topic: str


class InterviewSessionResponse(BaseModel):
    id: str
    category: InterviewCategory
    difficulty: Literal["beginner", "intermediate", "advanced"]
    duration_minutes: int
    mode: Literal["text", "voice"]
    questions: list[InterviewQuestionResponse]
    answers: dict[str, str]
    status: Literal["in_progress", "completed"]
    created_at: datetime
    completed_at: datetime | None
    report: dict[str, Any] | None


class ResumeMatchRequest(BaseModel):
    resume_text: str = Field(min_length=30, max_length=100000)
    job_description: str = Field(min_length=20, max_length=20000)


class CareerPathRequest(BaseModel):
    current_skills: list[str] = Field(default_factory=list, max_length=40)
    interests: list[str] = Field(default_factory=list, max_length=20)
    target_role: str | None = Field(default=None, max_length=100)
    experience_level: Literal["beginner", "intermediate", "advanced"] = "beginner"

    @field_validator("current_skills", "interests")
    @classmethod
    def clean_career_inputs(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values if value.strip()]
        if any(len(value) > 100 for value in cleaned):
            raise ValueError("Each skill or interest must be 100 characters or fewer.")
        return list(dict.fromkeys(cleaned))


ApplicationStatus = Literal["Interested", "In Progress", "Applied", "Interview", "Offer", "Rejected", "Withdrawn"]


class OpportunityCreateRequest(BaseModel):
    company: str = Field(min_length=2, max_length=150)
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(min_length=10, max_length=5000)
    category: str = Field(min_length=2, max_length=50)
    location: str = Field(min_length=2, max_length=150)
    job_type: str = Field(min_length=2, max_length=50)
    deadline: date | None = None
    application_url: AnyHttpUrl | None = None
    eligibility: str = Field(default="", max_length=3000)
    required_skills: list[str] = Field(default_factory=list, max_length=20)
    eligible_departments: list[str] = Field(default_factory=list, max_length=30)
    eligible_years: list[str] = Field(default_factory=list, max_length=20)
    stipend: str | None = Field(default=None, max_length=100)
    source_label: str = Field(min_length=3, max_length=100)
    status: Literal["open", "closed"] = "open"

    @field_validator("required_skills", "eligible_departments", "eligible_years")
    @classmethod
    def clean_opportunity_lists(cls, values: list[str]) -> list[str]:
        cleaned = [value.strip() for value in values if value.strip()]
        if any(len(value) > 100 for value in cleaned):
            raise ValueError("Each list item must be 100 characters or fewer.")
        return list(dict.fromkeys(cleaned))


class OpportunityResponse(BaseModel):
    id: str
    company: str
    title: str
    description: str
    category: str
    location: str
    job_type: str
    deadline: date | None
    application_url: str | None
    eligibility: str
    required_skills: list[str]
    eligible_departments: list[str]
    eligible_years: list[str]
    stipend: str | None
    source_label: str
    status: Literal["open", "closed"]
    is_demo: bool


class OpportunityApplicationCreateRequest(BaseModel):
    opportunity_id: str = Field(min_length=36, max_length=36)
    status: ApplicationStatus = "Interested"
    notes: str = Field(default="", max_length=3000)


class OpportunityApplicationUpdateRequest(BaseModel):
    status: ApplicationStatus | None = None
    notes: str | None = Field(default=None, max_length=3000)

    @model_validator(mode="after")
    def require_update_field(self):
        if self.status is None and self.notes is None:
            raise ValueError("Provide a status or notes update.")
        return self


class OpportunityApplicationResponse(BaseModel):
    id: str
    opportunity_id: str
    opportunity_title: str
    company: str
    status: ApplicationStatus
    notes: str
    created_at: datetime
    updated_at: datetime
