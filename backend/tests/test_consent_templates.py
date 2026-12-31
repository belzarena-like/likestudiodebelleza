"""Run from backend/: python -m pytest tests"""

import copy
import json
import os
import sys
import tempfile
from pathlib import Path

import pytest

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{Path(_tmp, 'test.db').as_posix()}"
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402

from app.database import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.services.auth_service import create_admin_user  # noqa: E402

LEGACY = [
    (1, "MICROPIGMENTATION", "Cejas", "Alergia al niquel", None, ["procedimiento"], "micropigmentacion"),
    (2, "LASER", "Depilación láser - axilas", '{"birth_date":"1990-01-02","estimated_sessions":6,"contraindications":"Ninguna"}', "Consentimiento depilación láser", ["riesgos"], "laser-depilacion"),
    (3, "LASER", "Láser - antebrazo", '{"age":"30","notes":"x"}', "Consentimiento eliminación de tatuaje/micropigmentación con láser", ["riesgos"], "laser-eliminacion"),
    (4, "AESTHETIC_TREATMENT", "Drenaje", '{"conditions":["diabetes"],"appointment_policy_accepted":true,"sessions":"4"}', None, ["appointment_policy_accepted"], "estetico"),
    (5, "MICROPIGMENTATION", "Micropigmentación capilar - condiciones de pago y reservas", '{"total_amount":"900"}', None, ["caducidad_bono"], "capilar-condiciones"),
]


@pytest.fixture(scope="module")
def client():
    """Start the app on a database created before templates existed."""
    with engine.begin() as conn:
        conn.execute(text(
            "CREATE TABLE clients (id INTEGER PRIMARY KEY, full_name VARCHAR(180) NOT NULL, id_number VARCHAR(40) NOT NULL UNIQUE,"
            " phone VARCHAR(40) UNIQUE, email VARCHAR(180), created_at DATETIME NOT NULL, updated_at DATETIME NOT NULL)"))
        conn.execute(text(
            "CREATE TABLE consents (id INTEGER PRIMARY KEY, client_id INTEGER NOT NULL REFERENCES clients(id), consent_type VARCHAR(25) NOT NULL,"
            " treatment_areas VARCHAR(220) NOT NULL, medical_conditions TEXT, personalized_risks TEXT, case_particularities TEXT,"
            " acceptance_points JSON NOT NULL, photos_allowed BOOLEAN NOT NULL, therapist_name VARCHAR(180) NOT NULL, signature_text VARCHAR(220) NOT NULL,"
            " signed_at DATE NOT NULL, signature_image_path VARCHAR(500), signature_mime_type VARCHAR(10), created_at DATETIME NOT NULL)"))
        conn.execute(text("INSERT INTO clients VALUES (1,'Ana Prueba','NO-DOC-1','600000000',NULL,'2026-01-01 00:00:00','2026-01-01 00:00:00')"))
        for cid, kind, area, medical, risks, points, _ in LEGACY:
            conn.execute(
                text("INSERT INTO consents VALUES (:id,1,:k,:a,:m,:r,NULL,:p,0,'Liege','Ana Prueba','2026-01-01',NULL,NULL,'2026-01-01 00:00:00')"),
                dict(id=cid, k=kind, a=area, m=medical, r=risks, p=json.dumps(points)))
    with TestClient(app) as test_client:
        with SessionLocal() as db:
            create_admin_user(db, "test", "test1234", "Test")
        token = test_client.post("/admin/login", json={"username": "test", "password": "test1234"}).json()["access_token"]
        test_client.headers["Authorization"] = f"Bearer {token}"
        yield test_client


def template(client, slug):
    item = next(t for t in client.get("/admin/consent-templates").json() if t["slug"] == slug)
    return client.get(f"/admin/consent-templates/{item['id']}").json()


def answers(tpl, **extra):
    data = {f["key"]: "2026-01-01" if f["type"] == "date" else "12" for f in tpl["content"]["fields"] if f["required"]}
    data.update({b["key"]: True for b in tpl["content"]["blocks"] if b["type"] == "check" and b.get("required")})
    return {**data, "full_name": "Marta Ejemplo", "phone": "611111111", **extra}


def payload(tpl, form_data, **extra):
    return {
        "consent_type": tpl["consent_type"], "full_name": form_data.get("full_name") or "Marta Ejemplo",
        "id_number": "NO-DOC-2", "phone": "611111111", "treatment_areas": "Cejas", "therapist_name": "Liege",
        "signature_text": "Marta Ejemplo", "signed_at": "2026-02-01", "template_version_id": tpl["version_id"],
        "form_data": form_data, **extra,
    }


def new_template(client, name="Limpieza facial"):
    return client.post("/admin/consent-templates", json={"name": name, "content": {
        "title": "Consentimiento de limpieza", "fields": [
            {"key": "full_name", "label": "Nombre", "required": True},
            {"key": "phone", "label": "Teléfono", "type": "tel", "required": True}],
        "blocks": [{"type": "paragraph", "text": "Yo, {{full_name}} ({{phone}}), acepto."},
                   {"type": "check", "key": "acepto", "text": "Acepto", "required": True}]}})


def test_requires_login(client):
    assert client.get("/admin/consent-templates", headers={"Authorization": ""}).status_code == 401


@pytest.mark.parametrize("cid,kind,area,medical,risks,points,slug", LEGACY)
def test_old_consents_get_their_original_document(client, cid, kind, area, medical, risks, points, slug):
    detail = client.get(f"/admin/consents/{cid}").json()
    tpl = template(client, slug)
    assert detail["document"]["template_id"] == tpl["id"] and detail["document"]["version"] == 1
    assert all(detail["form_data"][p] is True for p in points)
    assert "id_number" not in detail["form_data"]
    assert detail["form_data"]["full_name"] == "Ana Prueba"


def test_old_answers_are_recovered(client):
    laser = client.get("/admin/consents/2").json()["form_data"]
    assert laser["treatment"] == "Depilación láser" and laser["treatment_area"] == "axilas"
    assert laser["planned_sessions"] == 6 and laser["medical_conditions"] == "Ninguna"
    assert client.get("/admin/consents/1").json()["form_data"]["medical_conditions"] == "Alergia al niquel"
    assert client.get("/admin/consents/4").json()["form_data"]["conditions"] == ["diabetes"]


def test_sign_edit_keeps_signature_and_version(client):
    tpl = template(client, "laser-depilacion")
    created = client.post("/consents", json=payload(tpl, answers(tpl)))
    assert created.status_code == 200, created.text
    cid = created.json()["id"]
    assert client.put(f"/consents/{cid}/signature", files={"file": ("s.png", b"img", "image/png")}).status_code == 200

    changed = copy.deepcopy(tpl["content"])
    changed["blocks"][0]["text"] += " Nuevo texto."
    updated = client.put(f"/admin/consent-templates/{tpl['id']}", json={"name": tpl["name"], "content": changed}).json()
    assert updated["version"] == 2

    edited = client.put(f"/consents/{cid}", json=payload(tpl, answers(tpl, treatment_area="piernas")))
    assert edited.status_code == 200, edited.text
    detail = client.get(f"/admin/consents/{cid}").json()
    assert detail["form_data"]["treatment_area"] == "piernas"
    assert detail["signature_image_path"]
    assert detail["document"]["version"] == 1
    assert "Nuevo texto" not in json.dumps(detail["document"])
    # Consents signed long ago are untouched too.
    assert client.get("/admin/consents/2").json()["document"]["version"] == 1


def test_missing_answers_are_rejected(client):
    tpl = template(client, "laser-depilacion")
    data = answers(tpl)
    data.pop("birth_date")
    data["riesgos"] = False
    response = client.post("/consents", json=payload(tpl, data))
    assert response.status_code == 400
    assert "Fecha de nacimiento" in response.json()["detail"] and "riesgos" in response.json()["detail"]


def test_previous_forms_still_work(client):
    body = payload({"consent_type": "laser", "version_id": None}, {}, treatment_areas="Láser - cejas",
                   personalized_risks="Consentimiento eliminación de tatuaje/micropigmentación con láser", acceptance_points=["riesgos"])
    body["form_data"] = None
    cid = client.post("/consents", json=body).json()["id"]
    assert client.get(f"/admin/consents/{cid}").json()["document"]["name"].startswith("Eliminación")


def test_create_archive_delete(client):
    tpl = new_template(client).json()
    assert tpl["consent_type"] == "custom" and tpl["version"] == 1
    assert new_template(client).json()["slug"] == "limpieza-facial-2"
    same = client.put(f"/admin/consent-templates/{tpl['id']}", json={"name": "Otro nombre", "content": tpl["content"]}).json()
    assert same["version"] == 1 and same["name"] == "Otro nombre"

    cid = client.post("/consents", json=payload(tpl, {"full_name": "Marta Ejemplo", "phone": "1", "acepto": True})).json()["id"]
    found = client.get("/admin/consents", params={"template_id": tpl["id"]}).json()
    assert [c["id"] for c in found["items"]] == [cid] and found["items"][0]["template_name"] == "Otro nombre"

    assert client.delete(f"/admin/consent-templates/{tpl['id']}").status_code == 409
    assert client.put(f"/admin/consent-templates/{tpl['id']}/status", json={"is_active": False}).json()["is_active"] is False
    assert tpl["id"] not in [t["id"] for t in client.get("/admin/consent-templates").json()]
    unused = next(t for t in client.get("/admin/consent-templates").json() if t["slug"] == "limpieza-facial-2")
    assert client.delete(f"/admin/consent-templates/{unused['id']}").status_code == 204
    assert client.get(f"/admin/consent-templates/{unused['id']}").status_code == 404


@pytest.mark.parametrize("change", [
    lambda c: c["blocks"].append({"type": "paragraph", "text": "{{no_existe}}"}),
    lambda c: c["blocks"].append({"type": "check", "key": "phone", "text": "x"}),
    lambda c: c["fields"].pop(0),
])
def test_broken_templates_are_rejected(client, change):
    content = copy.deepcopy(template(client, "micropigmentacion")["content"])
    change(content)
    assert client.post("/admin/consent-templates", json={"name": "Mala", "content": content}).status_code in (400, 422)


def test_restart_is_idempotent(client):
    from app.main import on_startup
    before = client.get("/admin/consent-templates", params={"include_archived": True}).json()
    on_startup()
    assert client.get("/admin/consent-templates", params={"include_archived": True}).json() == before
