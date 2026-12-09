# Ajaia Workspace

A polished collaborative rich-text document editor built with React, TypeScript, Vite, Tailwind CSS, TipTap, Supabase (PostgreSQL + Auth + RLS), and Vitest.

## Features

- **Document Dashboard**: Left navigation sidebar (`All Documents`, `Recent Documents`, `My Documents`, `Shared with Me`), title search, last-modified sorting, owner attribution, sharing status badges, loading indicators, empty states, and responsive mobile navigation.
- **TipTap Rich-Text Editor**: Editable document title, formatting toolbar (Bold, Italic, Underline, H1, H2, Paragraph, Bullet List, Numbered List, Undo, Redo), TipTap JSON persistence, 800ms debounced autosave (`Saving...` / `Saved` / `Error` + Retry), flush-on-back, and read-only mode for `viewer` shares.
- **Document Operations**: Create, open, inline-rename, and delete documents (with confirmation modal).
- **File Import (`.txt` & `.md`)**: Client-side validation (`.txt` and `.md` only, 2 MB max size, binary rejection) converting plain text and Markdown (H1/H2 headings, paragraphs, bullet/ordered lists, bold/italic marks) directly into TipTap JSON documents persisted in `documents.content`. No Supabase Storage bucket is required. Try [examples/sample-import.md](examples/sample-import.md).
- **Sharing & Authorization**: Owner-only Share modal inviting collaborators by email with `viewer` or `editor` roles, role switching, and access revocation. Enforced in the service layer, PostgreSQL RLS policies, and the atomic `share_document_by_email` RPC.
- **Dual Persistence Modes**:
  - **Supabase Cloud (`PostgreSQL`)**: Activated automatically when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are set, with full Supabase Auth (`signUp`, `signInWithPassword`, `getSession`, `onAuthStateChange`, `resend`, `signOut`).
  - **Local Demo Mode (`localStorage`)**: Activated automatically when Supabase credentials are absent, seeding 3 demo accounts (`javeed@example.com`, `sarah@example.com`, `alex@example.com`) and sample documents. Clearly labeled as browser `localStorage` persistence.

## Clean Setup & Execution

```bash
npm ci
npm run dev
```

Open `http://localhost:5173/` in your browser.

## Supabase Configuration

1. Create a Supabase project and run [supabase/schema.sql](supabase/schema.sql) in the **SQL Editor**.
   - Creates `profiles`, `documents` (`jsonb` content), and `document_shares` with Row Level Security.
   - Installs `handle_new_user()` trigger, `ensure_current_user_profile()`, `share_document_by_email()`, and column-immutability triggers.
2. Copy [.env.example](.env.example) to `.env.local` and configure your project's root URL and **public anon/publishable key** (never expose a `service_role` key):

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

3. For production deployments with email confirmation enabled, configure custom SMTP in **Supabase Dashboard -> Authentication -> SMTP Settings** to avoid Supabase's built-in free-tier email send rate limits.

## Scripts

- `npm run dev` — Start Vite development server
- `npm test` — Run Vitest unit & integration suite
- `npm run build` — Run TypeScript check (`tsc -b`) and build `dist/`
- `npm run lint` — Run `oxlint`
