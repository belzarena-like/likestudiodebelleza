"""Consent templates: versioned documents that clients read, fill in and sign."""

import json
import re
import unicodedata
from pathlib import Path
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models, schemas

DEFAULTS_PATH = Path(__file__).resolve().parent.parent / "data" / "consent_templates.json"

# Stored on the client or in dedicated consent columns, so every document has them.
REQUIRED_KEYS = ("full_name", "phone")


class TemplateInUseError(ValueError):
    """The template cannot be deleted because consents depend on it."""


# ── Startup ───────────────────────────────────────────────────────────────────


def seed_defaults(db: Session) -> None:
    """Create the studio's original documents the first time the app starts."""
    existing = set(db.scalars(select(models.ConsentTemplate.slug)))
    for item in json.loads(DEFAULTS_PATH.read_text(encoding="utf-8")):
        if item["slug"] in existing:
            continue
        db.add(
            models.ConsentTemplate(
                slug=item["slug"],
                name=item["name"],
                description=item["description"],
                consent_type=models.ConsentType(item["consent_type"]),
                is_builtin=True,
                versions=[
                    models.ConsentTemplateVersion(version=1, content=item["content"])
                ],
            )
        )
    db.commit()


def link_legacy_consents(db: Session) -> None:
    """Point consents signed before templates existed to the original text."""
    pending = db.scalars(
        select(models.Consent).where(models.Consent.template_version_id.is_(None))
    ).all()
    for consent in pending:
        consent.template_version_id = original_version_id(db, consent)
    db.commit()


# ── Legacy consents ───────────────────────────────────────────────────────────


def _plain(value: str | None) -> str:
    text = unicodedata.normalize("NFKD", value or "")
    return "".join(c for c in text if not unicodedata.combining(c)).lower()


def legacy_slug(consent: models.Consent) -> str:
    """Which of the original forms produced this consent."""
    kind = consent.consent_type
    area = _plain(consent.treatment_areas)
    if kind == models.ConsentType.AESTHETIC_TREATMENT:
        return "estetico"
    if kind == models.ConsentType.LASER:
        hints = f"{area} {_plain(consent.personalized_risks)}"
        return "laser-eliminacion" if "eliminacion" in hints else "laser-depilacion"
    if kind == models.ConsentType.MICROPIGMENTATION_CAPILAR or area.startswith(
        "micropigmentacion capilar - condiciones"
    ):
        return "capilar-condiciones"
    return "micropigmentacion"


def original_version_id(db: Session, consent: models.Consent) -> int | None:
    return db.scalar(
        select(models.ConsentTemplateVersion.id)
        .join(models.ConsentTemplate)
        .where(
            models.ConsentTemplate.slug == legacy_slug(consent),
            models.ConsentTemplateVersion.version == 1,
        )
    )


def _json_object(value: str | None) -> dict[str, Any] | None:
    try:
        parsed = json.loads(value or "")
    except ValueError:
        return None
    return parsed if isinstance(parsed, dict) else None


def consent_form_data(consent: models.Consent) -> dict[str, Any]:
    """Answers keyed by field. Rebuilt from the old columns when needed."""
    client = consent.client
    data: dict[str, Any] = {
        "full_name": consent.signature_text or client.full_name,
        "id_number": client.id_number,
        "phone": client.phone,
        "email": client.email,
        "signed_at": consent.signed_at.isoformat(),
        "therapist_name": consent.therapist_name,
    }
    if consent.form_data is not None:
        data.update(consent.form_data)
    else:
        extra = _json_object(consent.medical_conditions)
        if extra is None:
            data["medical_conditions"] = consent.medical_conditions
        else:
            data.update(extra)
            data["planned_sessions"] = (
                extra.get("estimated_sessions") or extra.get("sessions")
            )
            data["medical_conditions"] = extra.get("contraindications") or extra.get(
                "notes"
            )
        data["personalized_risks"] = consent.personalized_risks
        data["case_particularities"] = consent.case_particularities
        if consent.consent_type == models.ConsentType.LASER:
            treatment, _, area = consent.treatment_areas.partition(" - ")
            data["treatment"] = treatment if area else None
            data["treatment_area"] = area or treatment
        elif consent.consent_type == models.ConsentType.AESTHETIC_TREATMENT:
            data["treatment"] = consent.treatment_areas
        else:
            data["treatment_area"] = consent.treatment_areas
        # Accepted points were stored apart from the answers.
        for point in consent.acceptance_points or []:
            data[point] = True
        data["photos_allowed"] = consent.photos_allowed

    if str(data.get("id_number") or "").startswith("NO-DOC-"):
        data["id_number"] = None
    return {key: value for key, value in data.items() if value not in (None, "")}


def document_for(
    db: Session, consent: models.Consent
) -> schemas.ConsentDocumentRead:
    version = consent.template_version
    if version is None:
        version = db.get(
            models.ConsentTemplateVersion, original_version_id(db, consent)
        )
    return schemas.ConsentDocumentRead(
        template_id=version.template_id,
        version_id=version.id,
        name=version.template.name,
        version=version.version,
        content=version.content,
    )


# ── Validation of a filled-in consent ─────────────────────────────────────────


def validate_answers(db: Session, payload: schemas.ConsentCreate) -> None:
    """Raise ValueError when something mandatory in the document is missing."""
    if payload.template_version_id is None:
        return  # Sent by the previous forms, which validate on their own.
    version = db.get(models.ConsentTemplateVersion, payload.template_version_id)
    if version is None:
        raise ValueError("La plantilla del consentimiento no existe")

    answers = payload.form_data or {}
    missing = [
        field["label"]
        for field in version.content["fields"]
        if field.get("required") and answers.get(field["key"]) in (None, "", [])
    ]
    missing += [
        block["text"]
        for block in version.content["blocks"]
        if block["type"] == "check"
        and block.get("required")
        and answers.get(block["key"]) is not True
    ]
    if missing:
        raise ValueError("Faltan datos obligatorios: " + "; ".join(missing))


# ── Management ────────────────────────────────────────────────────────────────


def _slugify(db: Session, name: str) -> str:
    base = re.sub(r"[^a-z0-9]+", "-", _plain(name)).strip("-")[:60] or "consentimiento"
    slug, suffix = base, 2
    while db.scalar(
        select(models.ConsentTemplate.id).where(models.ConsentTemplate.slug == slug)
    ):
        slug, suffix = f"{base}-{suffix}", suffix + 1
    return slug


def _usage(db: Session) -> dict[int, int]:
    rows = db.execute(
        select(models.ConsentTemplateVersion.template_id, func.count(models.Consent.id))
        .join(
            models.Consent,
            models.Consent.template_version_id == models.ConsentTemplateVersion.id,
        )
        .group_by(models.ConsentTemplateVersion.template_id)
    )
    return {template_id: count for template_id, count in rows}


def _summary(template: models.ConsentTemplate, usage: dict[int, int]) -> dict[str, Any]:
    return {
        "id": template.id,
        "slug": template.slug,
        "name": template.name,
        "description": template.description,
        "consent_type": template.consent_type,
        "is_builtin": template.is_builtin,
        "is_active": template.is_active,
        "version": template.versions[-1].version,
        "consent_count": usage.get(template.id, 0),
        "updated_at": template.updated_at,
    }


def _read(db: Session, template: models.ConsentTemplate) -> schemas.ConsentTemplateRead:
    latest = template.versions[-1]
    return schemas.ConsentTemplateRead(
        **_summary(template, _usage(db)),
        version_id=latest.id,
        content=latest.content,
    )


def _content(payload: schemas.ConsentTemplateWrite) -> dict[str, Any]:
    fields = {field.key: field for field in payload.content.fields}
    for key in REQUIRED_KEYS:
        if key not in fields or not fields[key].required:
            raise ValueError("El nombre y el teléfono deben ser campos obligatorios")
    return payload.content.model_dump(exclude_none=True)


def list_templates(
    db: Session, include_archived: bool = False
) -> list[schemas.ConsentTemplateSummary]:
    query = select(models.ConsentTemplate).order_by(
        models.ConsentTemplate.is_active.desc(), models.ConsentTemplate.id
    )
    if not include_archived:
        query = query.where(models.ConsentTemplate.is_active.is_(True))
    usage = _usage(db)
    return [
        schemas.ConsentTemplateSummary(**_summary(template, usage))
        for template in db.scalars(query)
    ]


def get_template(db: Session, template_id: int) -> schemas.ConsentTemplateRead | None:
    template = db.get(models.ConsentTemplate, template_id)
    return _read(db, template) if template else None


def create_template(
    db: Session, payload: schemas.ConsentTemplateWrite
) -> schemas.ConsentTemplateRead:
    template = models.ConsentTemplate(
        slug=_slugify(db, payload.name),
        name=payload.name,
        description=payload.description,
        consent_type=models.ConsentType.CUSTOM,
        versions=[models.ConsentTemplateVersion(version=1, content=_content(payload))],
    )
    db.add(template)
    db.commit()
    return _read(db, template)


def update_template(
    db: Session, template_id: int, payload: schemas.ConsentTemplateWrite
) -> schemas.ConsentTemplateRead | None:
    """Save changes. A new text becomes a new version; old ones stay as signed."""
    template = db.get(models.ConsentTemplate, template_id)
    if not template:
        return None
    content = _content(payload)
    template.name = payload.name
    template.description = payload.description
    latest = template.versions[-1]
    previous = schemas.ConsentTemplateContent.model_validate(latest.content)
    if content != previous.model_dump(exclude_none=True):
        template.versions.append(
            models.ConsentTemplateVersion(version=latest.version + 1, content=content)
        )
        template.updated_at = func.now()
    db.commit()
    db.refresh(template)
    return _read(db, template)


def set_active(
    db: Session, template_id: int, is_active: bool
) -> schemas.ConsentTemplateRead | None:
    template = db.get(models.ConsentTemplate, template_id)
    if not template:
        return None
    template.is_active = is_active
    db.commit()
    return _read(db, template)


def delete_template(db: Session, template_id: int) -> bool:
    template = db.get(models.ConsentTemplate, template_id)
    if not template:
        return False
    if template.is_builtin or _usage(db).get(template.id):
        raise TemplateInUseError(
            "Esta plantilla no se puede eliminar porque tiene consentimientos "
            "firmados o es una de las originales. Puedes archivarla."
        )
    db.delete(template)
    db.commit()
    return True
