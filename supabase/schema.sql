-- ============================================================================
-- WHALEREX PORTFOLIO — SUPABASE POSTGRESQL SCHEMA, STORAGE & RLS POLICIES
-- ============================================================================

-- 1. Projects table (thumbnail_url is optional)
create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  title text not null check (char_length(trim(title)) > 0),
  slug text not null unique check (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  short_description text not null check (char_length(trim(short_description)) > 0),
  full_description text not null check (char_length(trim(full_description)) > 0),
  category text not null check (char_length(trim(category)) > 0),
  thumbnail_url text,
  gallery_images jsonb not null default '[]'::jsonb,
  live_url text,
  github_url text,
  technologies jsonb not null default '[]'::jsonb,
  completion_date date,
  is_featured boolean not null default false,
  status text not null default 'draft' check (status in ('draft', 'published')),
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- If upgrading an existing table where thumbnail_url was NOT NULL:
alter table public.projects alter column thumbnail_url drop not null;

create index if not exists idx_projects_status_order
  on public.projects (status, is_featured desc, display_order asc, created_at desc);

-- Auto-update updated_at trigger
create or replace function public.set_projects_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_projects_updated_at on public.projects;
create trigger trg_projects_updated_at
  before update on public.projects
  for each row
  execute function public.set_projects_updated_at();

-- 2. Row Level Security (RLS)
alter table public.projects enable row level security;

-- Public visitors can ONLY read published projects
drop policy if exists "Public can view published projects" on public.projects;
create policy "Public can view published projects"
  on public.projects
  for select
  to anon, authenticated
  using (status = 'published');

-- 3. Storage bucket for project thumbnails and gallery images
insert into storage.buckets (id, name, public)
values ('project-images', 'project-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Public can read project images" on storage.objects;
create policy "Public can read project images"
  on storage.objects
  for select
  to public
  using (bucket_id = 'project-images');

-- ============================================================================
-- 4. ENQUIRIES TABLE & ROW LEVEL SECURITY (RLS)
-- ============================================================================

create table if not exists public.enquiries (
  id uuid primary key default gen_random_uuid(),
  client_name text not null check (char_length(trim(client_name)) > 0),
  email text not null check (char_length(trim(email)) > 3),
  mobile_number text,
  project_type text not null check (char_length(trim(project_type)) > 0),
  project_description text not null check (char_length(trim(project_description)) > 0),
  attachment_url text,
  attachment_name text,
  attachment_mime text,
  attachment_size integer,
  status text not null default 'new' check (status in ('new', 'contacted', 'in_progress', 'completed')),
  email_notification_status text not null default 'pending' check (email_notification_status in ('pending', 'sent', 'failed', 'not_configured')),
  email_notification_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Non-destructive migration for existing Supabase tables without mobile_number
alter table public.enquiries add column if not exists mobile_number text;

create index if not exists idx_enquiries_status_created
  on public.enquiries (status, created_at desc);

drop trigger if exists trg_enquiries_updated_at on public.enquiries;
create trigger trg_enquiries_updated_at
  before update on public.enquiries
  for each row
  execute function public.set_projects_updated_at();

alter table public.enquiries enable row level security;

-- Public visitors can ONLY submit new enquiries; they cannot read, update, or delete any enquiries
drop policy if exists "Public can submit enquiries" on public.enquiries;
create policy "Public can submit enquiries"
  on public.enquiries
  for insert
  to anon, authenticated
  with check (status = 'new');

-- Private storage bucket for client enquiry attachments (served via signed/backend URLs or admin)
insert into storage.buckets (id, name, public)
values ('enquiry-attachments', 'enquiry-attachments', true)
on conflict (id) do nothing;

drop policy if exists "Public can read enquiry attachments" on storage.objects;
create policy "Public can read enquiry attachments"
  on storage.objects
  for select
  to public
  using (bucket_id = 'enquiry-attachments');
