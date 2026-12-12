# WHALEREX — Database, Supabase & Email Notification Setup

Out of the box, `whalerex-homepage/server.mjs` runs with a local **SQLite** database (`whalerex-homepage/data/whalerex.sqlite`) and local disk upload storage (`whalerex-homepage/uploads/`) so projects, enquiries, and file attachments work immediately.

## 1. Connect Supabase (Database & File Storage)

1. Create a Supabase project at https://supabase.com.
2. Open the **SQL Editor** in Supabase and run `whalerex-homepage/supabase/schema.sql`.
   - Creates `public.projects` and `public.enquiries` tables with status constraints and `updated_at` triggers.
   - Enables Row Level Security (RLS):
     - Public visitors can only read `published` projects.
     - Public visitors can only `INSERT` new enquiries (`status = 'new'`) and cannot read, update, or delete any enquiries.
   - Creates storage buckets `project-images` and `enquiry-attachments`.
3. Create `whalerex-homepage/.env` (never commit this file or put `SUPABASE_SERVICE_ROLE_KEY` in frontend code):

   ```env
   PORT=4173
   SUPABASE_URL=https://YOUR_PROJECT_ID.supabase.co
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
   SUPABASE_STORAGE_BUCKET=project-images
   SUPABASE_ENQUIRY_BUCKET=enquiry-attachments
   ```

## 2. Configure Email Notifications to `whalerex350@gmail.com`

Enquiries are **always saved in the database first** even if email delivery fails or is not yet configured. To enable automatic email notifications when a client submits an enquiry, add one of these server-side options to `whalerex-homepage/.env`:

### Option A — Resend (Recommended)
```env
ADMIN_NOTIFICATION_EMAIL=whalerex350@gmail.com
RESEND_API_KEY=re_xxxxxxxxxxxxxxxxx
RESEND_FROM_EMAIL=WHALEREX Portfolio <onboarding@resend.dev>
```
*(Note: With Resend's default `onboarding@resend.dev` sender, Resend delivers to the email address registered on your Resend account. Verify a custom domain in Resend to send from your own domain.)*

### Option B — Brevo (Sendinblue)
```env
ADMIN_NOTIFICATION_EMAIL=whalerex350@gmail.com
BREVO_API_KEY=xkeysib-xxxxxxxxxxxxxxxxx
BREVO_SENDER_EMAIL=whalerex350@gmail.com
```

### Option C — Supabase Edge Function / Custom Webhook
Deploy `whalerex-homepage/supabase/functions/send-enquiry-notification/index.ts` and configure:
```env
ADMIN_NOTIFICATION_EMAIL=whalerex350@gmail.com
ENQUIRY_EMAIL_WEBHOOK_URL=https://YOUR_PROJECT_ID.supabase.co/functions/v1/send-enquiry-notification
ENQUIRY_WEBHOOK_SECRET=OPTIONAL_BEARER_TOKEN
```

4. Restart `node whalerex-homepage/server.mjs` and inspect **Settings** inside `/admin` (or `GET /api/health`) to confirm `storageMode` and `emailProvider` are active.

## Production Security Reminder

`/admin` currently runs in **temporary development-only open access mode** (no login screen). Before deploying publicly, enforce real authentication inside `requireAdminAccess()` in `whalerex-homepage/server.mjs` protecting `/admin` and all `/api/admin/*` routes.
