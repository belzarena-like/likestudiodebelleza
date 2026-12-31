# Shared UI Polish Spec

## Goal

Improve consistency and usability across the public site and admin without replacing either area's established visual identity.

## Visual foundations

- Keep the public site's rose accent and the admin's violet accent.
- Share tokens for spacing, control sizing, focus rings, and quick transitions.
- Give links and form controls a visible keyboard-focus state.
- Add restrained hover feedback to buttons and honor reduced-motion preferences.
- Keep the existing typefaces and page layouts; avoid a broad redesign.

## Client history

- Use a compact, consistent card pattern across messages, consents, sessions, appointments, and payments.
- Keep all returned records visible; show sessions newest first, grouped by month and year.
- Add an independent text filter to every history section, with treatment and status filters retained for sessions.
- Keep sessions expanded by default and other history sections independently collapsible.
- Keep filters usable at narrow viewport widths and show an empty state when no records match.

## Acceptance criteria

- Shared styles come from `tokens.css` and `components.css`, loaded first on every page.
- Public and admin accent colors remain distinct.
- Keyboard focus remains visible and reduced-motion preferences are respected.
- Filters work independently per section and month groups hide when no matching sessions remain.
- JavaScript syntax, CSS diagnostics, and whitespace checks pass.

## Stylesheets

| File | Contents |
| --- | --- |
| `css/tokens.css` | Colours, sizes, fonts. The only place to change them. |
| `css/components.css` | Buttons, inputs, cards, badges, modals, messages. |
| `css/menu-component.css` | Public top bar and admin sidebar. |
| `css/site.css` | Public pages. |
| `css/admin-common.css` | Admin layout, filters, tables. |
| `css/consent.css` | Consent documents and their pages. |
| Other `css/admin-*.css` | One admin page each. |

Public order: tokens, components, menu-component, site. Admin order: tokens, components, admin-common, menu-component, page file.
Menu entries are defined once, in `static/js/menu-component.js`. Icons are in `assets/icons.svg`.
