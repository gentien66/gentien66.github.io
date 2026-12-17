# n8n Workflow: Inquiry Form → Lead Sheet (free)

A small, free n8n workflow for freelancers and solo service businesses:
an inquiry webhook receives a form submission, normalizes it into a lead
record, appends it to a Google Sheet, and replies `{"ok": true, ...}`.

## What it does

1. **Inquiry Webhook** — `POST /webhook/lead-inquiry` accepts JSON such as
   `{"name": "...", "email": "...", "service": "...", "message": "..."}`.
2. **Normalize Lead** (Code node) — builds a lead record with `lead_id`,
   `status: New`, `next_followup_at` (tomorrow) and `followup_stage: 0`,
   so no inquiry sits without a next action date.
3. **Append to Leads Sheet** — appends the row to your Google Sheet.
4. **Respond OK** — returns the generated `lead_id` to the caller.

## Setup (about 5 minutes)

1. Import `01-inquiry-form-to-lead-sheet.json` into n8n
   (Workflows → Import from File).
2. Open **Append to Leads Sheet**, connect your own Google Sheets
   credential, and replace `REPLACE_WITH_YOUR_GOOGLE_SHEET_ID` with your
   sheet ID. Create a tab named `Leads` with headers matching the mapped
   columns.
3. Activate the workflow and point your form (or any tool that can POST
   JSON) at the production webhook URL.

## Testing notes (honest scope)

- Imported and run on n8n 2.50.15 (self-hosted, local): a real
  `POST /webhook/lead-inquiry` returned `{"ok": true, "lead_id": "..."}`.
  In that test the Google Sheets node was replaced with a stub, so the
  webhook + normalization path is verified end-to-end; the Sheets append
  uses the standard node and your own credential.
- If you import an older copy without a `webhookId`, n8n may register the
  production path differently and `/webhook/lead-inquiry` can 404 — this
  copy includes the `webhookId`.

## Disclosure

Built with AI assistance as part of a public 180-day zero-base revenue
challenge by Jjang Company 2. Free to use and modify for your own
business. No warranty; check the column mapping against your sheet
before relying on it.
