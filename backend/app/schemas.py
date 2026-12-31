import re
from datetime import date, datetime, time
from enum import Enum
from typing import Any, Literal

from pydantic import BaseModel, Field, model_validator, ConfigDict

if __package__:
    from .models import ConsentType
else:
    from models import ConsentType  # type: ignore


class ClientCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    id_number: str = Field(min_length=3, max_length=40)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = None


class ClientRead(ClientCreate):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


class ClientUpdate(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    id_number: str = Field(min_length=3, max_length=40)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = None


class AdminClientRead(BaseModel):
    id: int
    full_name: str
    id_number: str
    phone: str | None
    email: str | None
    consent_count: int | None = None


class AdminClientSearchResponse(BaseModel):
    items: list[AdminClientRead]
    total: int
    limit: int
    offset: int


class ServiceCreate(BaseModel):
    name: str = Field(min_length=2, max_length=220)
    active: bool = True
    duration_minutes: int = Field(default=60, ge=15, le=480)
    show_in_web: bool = True


class ServiceUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=220)
    active: bool | None = None
    duration_minutes: int | None = Field(default=None, ge=15, le=480)
    show_in_web: bool | None = None


class ServiceRead(BaseModel):
    id: int
    name: str
    active: bool
    duration_minutes: int
    show_in_web: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class ServiceSearchResponse(BaseModel):
    items: list[ServiceRead]
    total: int
    limit: int
    offset: int


class ClientProfileUpsert(BaseModel):
    instagram: str | None = Field(default=None, max_length=120)
    shoot_type: str | None = Field(default=None, max_length=120)
    shoot_date: date | None = None


class ClientProfileRead(ClientProfileUpsert):
    id: int
    client_id: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AdminClientProfileRead(BaseModel):
    client_id: int
    full_name: str
    id_number: str
    phone: str | None
    email: str | None
    instagram: str | None
    shoot_type: str | None
    shoot_date: date | None


class AdminClientProfileSearchResponse(BaseModel):
    items: list[AdminClientProfileRead]
    total: int
    limit: int
    offset: int


class WorkingHoursDay(BaseModel):
    weekday: int = Field(ge=0, le=6)
    is_open: bool
    start_time: time | None = None
    end_time: time | None = None


class WorkingHoursUpdate(BaseModel):
    items: list[WorkingHoursDay] = Field(min_length=1)


class WorkingHoursResponse(BaseModel):
    items: list[WorkingHoursDay]


class AvailabilityResponse(BaseModel):
    date: date
    professional_name: str
    service_id: int
    service_name: str
    duration_minutes: int
    start_times: list[str]


class PublicBookingCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    phone: str = Field(min_length=3, max_length=40)
    email: str = Field(min_length=3, max_length=180)
    instagram: str | None = Field(default=None, max_length=120)
    professional_name: str = Field(min_length=2, max_length=180)
    service_id: int
    appointment_date: date
    start_time: time
    notes: str | None = None


class PublicBookingResponse(BaseModel):
    appointment_id: int


class TreatmentSessionCreate(BaseModel):
    client_id: int
    treatment_name: str = Field(min_length=2, max_length=180)
    planned_sessions: int = Field(default=1, ge=1)
    completed_sessions: int = Field(default=0, ge=0)
    status: str = Field(default="planned", max_length=40)
    notes: str | None = None


class TreatmentSessionRead(TreatmentSessionCreate):
    id: int
    created_at: datetime

    model_config = {"from_attributes": True}


class TreatmentSessionUpsert(BaseModel):
    client_id: int
    treatment_name: str = Field(min_length=2, max_length=180)
    planned_sessions: int = Field(default=1, ge=1)
    status: str = Field(default="planned", max_length=40)
    notes: str | None = None


class TreatmentSessionUpdate(BaseModel):
    planned_sessions: int | None = Field(default=None, ge=1)
    completed_sessions: int | None = Field(default=None, ge=0)
    status: str | None = Field(default=None, max_length=40)
    notes: str | None = None


class TreatmentSessionAdminRead(BaseModel):
    id: int
    client_id: int
    client_name: str
    client_id_number: str
    client_phone: str | None
    treatment_name: str
    planned_sessions: int
    completed_sessions: int
    status: str
    notes: str | None
    created_at: datetime


class TreatmentSessionSearchResponse(BaseModel):
    items: list[TreatmentSessionAdminRead]
    total: int
    limit: int
    offset: int


class SessionAgendaItem(BaseModel):
    appointment_id: int
    appointment_date: date
    start_time: time
    end_time: time
    professional_name: str
    service_name: str
    client_id: int
    client_name: str
    client_phone: str | None
    session_id: int
    planned_sessions: int
    completed_sessions: int
    status: str
    notes: str | None


class SessionAgendaResponse(BaseModel):
    items: list[SessionAgendaItem]


class SessionAttendanceUpdate(BaseModel):
    appointment_id: int
    attended: bool


class SessionAppointmentHistoryItem(BaseModel):
    id: int
    appointment_date: date
    start_time: time
    end_time: time
    professional_name: str
    service_name: str
    status: str
    notes: str | None


class SessionAppointmentHistoryResponse(BaseModel):
    items: list[SessionAppointmentHistoryItem]


class SessionAppointmentCreate(BaseModel):
    appointment_date: date
    start_time: time
    end_time: time
    professional_name: str = Field(min_length=2, max_length=180)
    status: str = Field(default="completed", max_length=32)
    notes: str | None = None


class SessionDeleteResponse(BaseModel):
    id: int
    deleted: bool


class AppointmentType(str, Enum):
    APPOINTMENT = "appointment"
    BLOCK = "block"


class AppointmentCreate(BaseModel):
    client_id: int | None = None
    service_id: int | None = None
    service_name: str | None = Field(default=None, min_length=2, max_length=220)
    professional_name: str = Field(min_length=2, max_length=180)
    appointment_date: date
    start_time: time
    end_time: time
    appointment_type: AppointmentType = AppointmentType.APPOINTMENT
    status: str = Field(default="scheduled", max_length=32)
    notes: str | None = None
    bypass_validations: bool = Field(default=False, exclude=True)  # Admin-only flag


class AppointmentUpdate(BaseModel):
    client_id: int | None = None
    session_id: int | None = None
    service_id: int | None = None
    service_name: str | None = Field(default=None, min_length=2, max_length=220)
    professional_name: str | None = Field(default=None, min_length=2, max_length=180)
    appointment_date: date | None = None
    start_time: time | None = None
    end_time: time | None = None
    appointment_type: AppointmentType | None = None
    status: str | None = Field(default=None, max_length=32)
    notes: str | None = None
    deleted: bool | None = None


class AppointmentRead(AppointmentCreate):
    id: int
    session_id: int | None = None
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class AppointmentAdminRead(BaseModel):
    id: int
    client_id: int | None
    client_name: str | None
    client_phone: str | None
    session_id: int | None = None
    service_id: int | None
    service_name: str
    professional_name: str
    appointment_date: date
    start_time: time
    end_time: time
    appointment_type: str
    status: str
    notes: str | None
    created_at: datetime
    updated_at: datetime


class AppointmentSearchResponse(BaseModel):
    items: list[AppointmentAdminRead]
    total: int
    limit: int
    offset: int


class ConsentCreate(BaseModel):
    consent_type: ConsentType
    full_name: str = Field(min_length=2, max_length=180)
    id_number: str = Field(min_length=3, max_length=40)
    phone: str | None = Field(default=None, max_length=40)
    email: str | None = None
    treatment_areas: str = Field(min_length=2, max_length=220)
    medical_conditions: str | None = None
    personalized_risks: str | None = None
    case_particularities: str | None = None
    acceptance_points: list[str] = Field(default_factory=list)
    photos_allowed: bool = False
    therapist_name: str = Field(min_length=2, max_length=180)
    signature_text: str = Field(min_length=2, max_length=220)
    signed_at: date
    signature_image_path: str | None = Field(default=None, max_length=500)
    signature_mime_type: str | None = Field(default=None, max_length=10)
    template_version_id: int | None = None
    form_data: dict[str, Any] | None = None


class ConsentRead(BaseModel):
    id: int
    client_id: int
    consent_type: ConsentType
    treatment_areas: str
    medical_conditions: str | None
    personalized_risks: str | None
    case_particularities: str | None
    acceptance_points: list[str]
    photos_allowed: bool
    therapist_name: str
    signature_text: str
    signature_image_path: str | None = None
    signature_mime_type: str | None = None
    signed_at: date
    created_at: datetime
    template_name: str | None = None

    model_config = {"from_attributes": True}


class SignatureUpdate(BaseModel):
    signature_image_path: str | None = None
    signature_mime_type: str | None = None


class ConsentAdminRead(BaseModel):
    id: int
    client_id: int
    client_name: str
    client_id_number: str
    consent_type: ConsentType
    treatment_areas: str
    therapist_name: str
    signed_at: date
    created_at: datetime
    template_name: str | None = None


class ConsentSearchResponse(BaseModel):
    items: list[ConsentAdminRead]
    total: int
    limit: int
    offset: int


class ConsentAdminDetailRead(BaseModel):
    id: int
    client_id: int
    client_name: str
    client_id_number: str
    client_phone: str | None
    client_email: str | None
    consent_type: ConsentType
    treatment_areas: str
    medical_conditions: str | None
    personalized_risks: str | None
    case_particularities: str | None
    acceptance_points: list[str]
    photos_allowed: bool
    therapist_name: str
    signature_text: str
    signature_image_path: str | None = None
    signature_mime_type: str | None = None
    signed_at: date
    created_at: datetime
    form_data: dict[str, Any]
    document: "ConsentDocumentRead"


PLACEHOLDER_RE = re.compile(r"\{\{\s*([a-z][a-z0-9_]*)\s*\}\}")


class ConsentTemplateOption(BaseModel):
    value: str = Field(min_length=1, max_length=120)
    label: str = Field(min_length=1, max_length=120)


class ConsentTemplateField(BaseModel):
    key: str = Field(pattern=r"^[a-z][a-z0-9_]{0,59}$")
    label: str = Field(min_length=1, max_length=200)
    type: Literal[
        "text",
        "textarea",
        "number",
        "date",
        "email",
        "tel",
        "select",
        "multiselect",
        "service",
    ] = "text"
    required: bool = False
    placeholder: str | None = Field(default=None, max_length=200)
    options: list[ConsentTemplateOption] = Field(default_factory=list)


class ConsentTemplateBlock(BaseModel):
    type: Literal["heading", "paragraph", "list", "fields", "check"]
    text: str | None = None
    ordered: bool = False
    items: list[str] = Field(default_factory=list)
    keys: list[str] = Field(default_factory=list)
    key: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9_]{0,59}$")
    required: bool = False


class ConsentTemplateContent(BaseModel):
    title: str = Field(min_length=2, max_length=250)
    intro: str | None = None
    fields: list[ConsentTemplateField]
    blocks: list[ConsentTemplateBlock] = Field(min_length=1)

    @model_validator(mode="after")
    def check_references(self):
        """Every placeholder must point to a field, and keys must be unique."""
        field_keys = [field.key for field in self.fields]
        check_keys = [b.key for b in self.blocks if b.type == "check"]
        if None in check_keys:
            raise ValueError("Cada casilla necesita una clave")
        all_keys = field_keys + check_keys
        if len(all_keys) != len(set(all_keys)):
            raise ValueError("Hay campos o casillas con la misma clave")
        known = set(field_keys) | {"signed_at", "therapist_name"}
        for block in self.blocks:
            texts = [block.text or "", *block.items]
            used = set(block.keys if block.type == "fields" else [])
            for text in texts:
                used.update(PLACEHOLDER_RE.findall(text))
            unknown = used - known
            if unknown:
                raise ValueError(f"Campo sin definir: {', '.join(sorted(unknown))}")
        return self


class ConsentTemplateWrite(BaseModel):
    name: str = Field(min_length=2, max_length=180)
    description: str | None = Field(default=None, max_length=300)
    content: ConsentTemplateContent


class ConsentTemplateStatusUpdate(BaseModel):
    is_active: bool


class ConsentTemplateSummary(BaseModel):
    id: int
    slug: str
    name: str
    description: str | None
    consent_type: ConsentType
    is_builtin: bool
    is_active: bool
    version: int
    consent_count: int
    updated_at: datetime


class ConsentTemplateRead(ConsentTemplateSummary):
    version_id: int
    content: dict[str, Any]


class ConsentDocumentRead(BaseModel):
    """The exact text a consent was signed with."""

    template_id: int
    version_id: int
    name: str
    version: int
    content: dict[str, Any]


class AdminClientPrefillRead(BaseModel):
    client_id: int
    full_name: str
    id_number: str
    phone: str | None
    email: str | None


# Training/Course Management Schemas


class TrainingVideoCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str | None = None
    filename: str = Field(..., min_length=1, max_length=500)
    s3_key: str = Field(..., min_length=1, max_length=500)
    s3_bucket: str = Field(..., min_length=1, max_length=200)
    duration_seconds: int | None = None
    file_size_bytes: int | None = None
    mime_type: str = Field(default="video/mp4", max_length=100)
    is_public: bool = False


class TrainingVideoRead(TrainingVideoCreate):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TrainingSessionCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: str | None = None
    instructor_name: str = Field(..., min_length=2, max_length=180)
    category: str = Field(..., min_length=2, max_length=100)
    difficulty_level: str = Field(
        default="beginner", pattern="^(beginner|intermediate|advanced)$"
    )
    access_expiry_days: int = Field(default=30, ge=1, le=365)
    is_active: bool = True


class TrainingSessionRead(TrainingSessionCreate):
    id: int
    total_duration_minutes: int = 0
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TrainingSessionUpdate(BaseModel):
    title: str | None = Field(None, min_length=2, max_length=200)
    description: str | None = None
    instructor_name: str | None = Field(None, min_length=2, max_length=180)
    category: str | None = Field(None, min_length=2, max_length=100)
    difficulty_level: str | None = Field(
        None, pattern="^(beginner|intermediate|advanced)$"
    )
    access_expiry_days: int | None = Field(None, ge=1, le=365)
    is_active: bool | None = None


class TrainingSessionVideoLink(BaseModel):
    training_session_id: int
    video_id: int
    display_order: int = 0


class TrainingUserAccessCreate(BaseModel):
    training_session_id: int
    username: str = Field(..., min_length=3, max_length=100)
    password: str = Field(..., min_length=6, max_length=100)
    full_name: str = Field(..., min_length=2, max_length=180)
    email: str | None = Field(None, max_length=180)
    access_days: int = Field(30, ge=1, le=365)


class TrainingUserAccessRead(BaseModel):
    id: int
    training_session_id: int
    username: str
    full_name: str
    email: str | None
    access_granted_at: datetime
    access_expires_at: datetime
    is_active: bool
    last_access_at: datetime | None
    access_count: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class TrainingVideoViewLogCreate(BaseModel):
    video_id: int
    training_session_id: int
    user_access_id: int
    ip_address: str | None = None
    user_agent: str | None = None


class TrainingSessionWithVideos(TrainingSessionRead):
    videos: list[TrainingVideoRead] = []
    user_access_count: int = 0
    active_users: int = 0


class TrainingSessionSearchResponse(BaseModel):
    items: list[TrainingSessionRead]
    total: int
    limit: int
    offset: int


class TrainingUserAccessSearchResponse(BaseModel):
    items: list[TrainingUserAccessRead]
    total: int
    limit: int
    offset: int


# Email Settings Schemas
class EmailSettingsCreate(BaseModel):
    smtp_host: str = Field(default="smtp.gmail.com", max_length=200)
    smtp_port: int = Field(default=587, ge=1, le=65535)
    smtp_user: str = Field(..., max_length=200)
    smtp_password: str = Field(..., max_length=200)
    from_email: str = Field(..., max_length=200)
    from_name: str = Field(default="Like Studio", max_length=100)
    enabled: bool = False


class EmailSettingsUpdate(BaseModel):
    smtp_host: str | None = Field(default=None, max_length=200)
    smtp_port: int | None = Field(default=None, ge=1, le=65535)
    smtp_user: str | None = Field(default=None, max_length=200)
    smtp_password: str | None = Field(default=None, max_length=200)
    from_email: str | None = Field(default=None, max_length=200)
    from_name: str | None = Field(default=None, max_length=100)
    enabled: bool | None = None


class EmailSettingsRead(BaseModel):
    id: int
    smtp_host: str
    smtp_port: int
    smtp_user: str
    smtp_password: str
    from_email: str
    from_name: str
    enabled: bool
    updated_at: datetime

    model_config = {"from_attributes": True}


class EmailSettingsResponse(BaseModel):
    smtp_host: str
    smtp_port: int
    smtp_user: str
    smtp_password: str
    from_email: str
    from_name: str
    enabled: bool


class EmailTestResult(BaseModel):
    success: bool
    message: str


# Payment Schemas

class PaymentType(str, Enum):
    INCOME = "income"
    EXPENSE = "expense"

class PaymentMethod(str, Enum):
    CASH = "CASH"
    CARD = "CARD"
    TRANSFER = "TRANSFER"
    COUPON = "COUPON"
    OTHER = "OTHER"

class PaymentRecipient(str, Enum):
    LIEGE = "liege"
    JOSEMI = "josemi"
    COMPANY = "company"

class PaymentPartCreate(BaseModel):
    amount: float = Field(gt=0, description="Payment part amount")
    payment_date: date
    payment_method: PaymentMethod
    description: str | None = None
    notes: str | None = None

class PaymentCreate(BaseModel):
    amount: float = Field(gt=0, description="Payment amount")
    payment_date: date = Field(default_factory=date.today)
    payment_type: PaymentType
    payment_method: PaymentMethod
    recipient: PaymentRecipient | None = None
    client_id: int | None = None
    service_id: int | None = None
    appointment_id: int | None = None
    description: str | None = ""
    notes: str | None = None
    reference_number: str | None = None
    
    # New fields for enhancements
    is_split: bool = False
    split_parts: list[PaymentPartCreate] | None = None
    is_tentative: bool = False
    coupon_code: str | None = Field(default=None, max_length=100)
    
    model_config = ConfigDict(validate_default=True)
    

class PaymentUpdate(BaseModel):
    amount: float | None = Field(default=None, gt=0)
    payment_date: date | None = None
    payment_type: PaymentType | None = None
    payment_method: PaymentMethod | None = None
    recipient: PaymentRecipient | None = None
    description: str | None = Field(default=None, min_length=0, max_length=500)
    notes: str | None = None
    reference_number: str | None = Field(default=None, max_length=100)

class PaymentRead(PaymentCreate):
    id: int
    created_at: datetime
    updated_at: datetime
    deleted_at: datetime | None = None
    
    # New fields for enhancements
    payment_group_id: str | None = None
    parent_payment_id: int | None = None
    confirmed_at: datetime | None = None
    child_parts: list["PaymentRead"] = []
    
    # Optional relationship data
    client_name: str | None = None
    service_name: str | None = None
    appointment_date: date | None = None
    
    model_config = {"from_attributes": True}

class PaymentSearchResponse(BaseModel):
    items: list[PaymentRead]
    total: int
    limit: int
    offset: int
    summary: dict[str, float]

class PaymentSummaryItem(BaseModel):
    service_id: int | None
    service_name: str | None
    payment_type: PaymentType
    payment_method: PaymentMethod
    month: str  # YYYY-MM
    total_amount: float
    payment_count: int
    avg_amount: float

class PaymentSummaryResponse(BaseModel):
    items: list[PaymentSummaryItem]
    period_start: date
    period_end: date
    summary: dict[str, float]

# QR Code Schemas

class QRCodeCreate(BaseModel):
    content: str = Field(min_length=1, max_length=2000)
    title: str | None = Field(default=None, max_length=200)
    description: str | None = None
    
    # Optional configuration
    size: int = Field(default=300, ge=100, le=2000)
    format: str = Field(default="png", pattern="^(png|svg|jpg)$")
    error_correction: str = Field(default="M", pattern="^[LMQH]$")
    color: str = Field(default="#000000", pattern="^#[0-9A-Fa-f]{6}$")
    background_color: str = Field(default="#FFFFFF", pattern="^#[0-9A-Fa-f]{6}$")
    
    # Logo overlay options
    add_logo: bool = Field(default=False)
    logo_size: int | None = Field(default=None, ge=20, le=100)
    logo_position: str | None = Field(default="center", pattern="^(center|top-left|top-right|bottom-left|bottom-right)$")
    
    # Optional relationships
    client_id: int | None = None
    appointment_id: int | None = None
    service_id: int | None = None
    
    # Expiration
    expires_at: datetime | None = None

class QRCodeUpdate(BaseModel):
    title: str | None = Field(default=None, max_length=200)
    description: str | None = None
    expires_at: datetime | None = None
    add_logo: bool | None = None
    logo_size: int | None = None
    logo_position: str | None = None

class QRCodeRead(QRCodeCreate):
    id: int
    code: str
    use_count: int
    last_used_at: datetime | None = None
    created_at: datetime
    updated_at: datetime
    image_url: str | None = None
    image_data: str | None = None
    image_mime_type: str | None = None
    
    model_config = {"from_attributes": True}
class QRCodeScanCreate(BaseModel):
    qr_code_id: int
    ip_address: str | None = None
    user_agent: str | None = None
    referrer: str | None = None
    client_id: int | None = None

class QRCodeScanRead(QRCodeScanCreate):
    id: int
    scanned_at: datetime
    
    model_config = {"from_attributes": True}

class QRCodeSearchResponse(BaseModel):
    items: list[QRCodeRead]
    total: int
    limit: int
    offset: int


# Payment Schemas


# Admin Authentication Schemas

class AdminLoginRequest(BaseModel):
    username: str = Field(min_length=3, max_length=100)
    password: str = Field(min_length=6, max_length=100)


class AdminLoginResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int  # seconds


class AdminTokenVerify(BaseModel):
    valid: bool
    username: str | None = None
    expires_at: datetime | None = None


# WhatsApp Schemas

class WhatsAppMessageRead(BaseModel):
    id: int
    conversation_id: int
    message_id: str | None = None
    direction: str
    sender_phone: str | None = None
    body: str | None = None
    media_url: str | None = None
    media_type: str | None = None
    status: str
    created_at: datetime

    model_config = {"from_attributes": True}


class WhatsAppConversationRead(BaseModel):
    id: int
    tenant_id: str
    jid: str
    phone: str
    client_id: int | None = None
    client_name: str | None = None
    avatar_url: str | None = None
    unread_count: int
    last_message: str | None = None
    last_message_at: datetime
    created_at: datetime
    updated_at: datetime
    messages: list[WhatsAppMessageRead] = []

    model_config = {"from_attributes": True}


class WhatsAppSendMessageRequest(BaseModel):
    phone: str | None = None
    jid: str | None = None
    body: str
    media_url: str | None = None


class WhatsAppAutomationRuleCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    trigger_type: str = Field(default="contains")  # contains, exact, starts_with, any
    keywords: str | None = None
    action_type: str = Field(default="reply_text")  # reply_text, send_session_reminder
    reply_message: str | None = None
    is_active: bool = True


class WhatsAppAutomationRuleUpdate(BaseModel):
    name: str | None = None
    trigger_type: str | None = None
    keywords: str | None = None
    action_type: str | None = None
    reply_message: str | None = None
    is_active: bool | None = None


class WhatsAppAutomationRuleRead(WhatsAppAutomationRuleCreate):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class WhatsAppWebhookPayload(BaseModel):
    tenant_id: str = "default"
    message_id: str | None = None
    remote_jid: str
    sender_pn: str | None = None
    resolved_phone: str | None = None
    phone: str | None = None
    name: str | None = None
    push_name: str | None = None
    message_type: str | None = None
    outbound: bool = False
    text: str | None = None
    media: list[dict] | None = None
    profile_photo_url: str | None = None
    timestamp: int | None = None



