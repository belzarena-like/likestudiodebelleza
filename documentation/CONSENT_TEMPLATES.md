# Consent templates

Clients read a document and fill in their details inside the text, then sign it. Documents are managed from **Admin > Plantillas**.

## How it fits together

| Part | Where |
| --- | --- |
| Rules: tokens, required answers, payload | `src/consents/template-schema.js` |
| Drawing a document (fill in or read-only) | `src/ui/components/consent-document.js` |
| Signature | `src/ui/components/signature-pad.js` |
| Pages | `admin/consent-selector.html`, `consent-form.html`, `consent-view.html`, `consent-templates.html`, `consent-template-editor.html` |
| Styles | `css/consent.css` |
| API | `backend/app/controllers/consent_template_controller.py`, `services/consent_template_service.py` |
| Original five documents | `backend/app/data/consent_templates.json` (loaded once, on first start) |

## Rules

- `{{key}}` in a text is where that field is filled in. The first mention is an input, later ones repeat the answer.
- `full_name` and `phone` are mandatory in every template: they link the consent to a client.
- Date, professional and signature are added at the end when the text does not place them.
- Saving a changed text creates a **new version**. A signed consent always shows, and is edited with, the version that was signed.
- Templates with signed consents cannot be deleted, only archived.
- Consents signed before templates existed are linked to version 1 of the original document.
- The old addresses (`consent-laser.html` and the like) redirect to `consent-form.html`.

## Database

`backend/app/schema_upgrades.py` adds what is missing when the API starts. `backend/migrations/007_consent_templates.sql` is the same change as SQL, for reference.

## Tests

From `backend/`: `python -m pytest tests -q`
