"""Admin endpoints to create and manage consent templates."""

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.orm import Session

from .. import schemas
from ..services import consent_template_service as service
from .whatsapp_controller import get_db, verify_admin_auth

router = APIRouter(
    prefix="/admin/consent-templates",
    tags=["consent templates"],
    dependencies=[Depends(verify_admin_auth)],
)


def _found(template):
    if not template:
        raise HTTPException(status_code=404, detail="Plantilla no encontrada")
    return template


@router.get("", response_model=list[schemas.ConsentTemplateSummary])
def list_templates(
    include_archived: bool = Query(default=False), db: Session = Depends(get_db)
):
    return service.list_templates(db, include_archived)


@router.get("/{template_id}", response_model=schemas.ConsentTemplateRead)
def get_template(template_id: int, db: Session = Depends(get_db)):
    return _found(service.get_template(db, template_id))


@router.post("", response_model=schemas.ConsentTemplateRead, status_code=201)
def create_template(
    payload: schemas.ConsentTemplateWrite, db: Session = Depends(get_db)
):
    try:
        return service.create_template(db, payload)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.put("/{template_id}", response_model=schemas.ConsentTemplateRead)
def update_template(
    template_id: int,
    payload: schemas.ConsentTemplateWrite,
    db: Session = Depends(get_db),
):
    try:
        return _found(service.update_template(db, template_id, payload))
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.put("/{template_id}/status", response_model=schemas.ConsentTemplateRead)
def set_template_status(
    template_id: int,
    payload: schemas.ConsentTemplateStatusUpdate,
    db: Session = Depends(get_db),
):
    return _found(service.set_active(db, template_id, payload.is_active))


@router.delete("/{template_id}", status_code=204)
def delete_template(template_id: int, db: Session = Depends(get_db)):
    try:
        _found(service.delete_template(db, template_id))
    except service.TemplateInUseError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
