# Submission Summary — Ajaia Workspace

- **Live Deployment (Vercel)**: https://ajaia-collaborative-editor-eight.vercel.app
- **GitHub Repository**: https://github.com/smjaveed786/ajaia-collaborative-editor

## Implemented Scope

- **Dashboard & Navigation**: Left sidebar with Ajaia Workspace branding, New Document, Import File (`.txt`/`.md`), section filters (`All Documents`, `Recent Documents`, `My Documents`, `Shared with Me`), title search, last-modified sorting, owner & sharing badges, loading/empty states, and responsive mobile drawer.
- **TipTap Rich-Text Editor**: Full formatting toolbar (Bold, Italic, Underline, H1, H2, Paragraph, Bullet List, Numbered List, Undo, Redo), editable title, JSONB persistence, `800ms` debounced autosave (`Saving...` / `Saved` / `Error` + Retry), flush-on-back, and read-only enforcement for `viewer` shares.
- **Supabase Auth & Dual Storage**:
  - **Supabase Cloud Mode**: Email/password Sign In & Create Account (`AuthScreen`), session restoration (`getSession()`), auth state listener (`onAuthStateChange()`), confirmation resend (`resend()`), Sign Out, and real PostgreSQL persistence via `SupabaseStorageAdapter`.
  - **Local Demo Mode**: Automatic `localStorage` fallback with 3 demo accounts (`javeed@example.com`, `sarah@example.com`, `alex@example.com`) when Supabase env vars are absent.
- **Database Security (`supabase/schema.sql`)**:
  - `profiles`, `documents`, and `document_shares` with RLS enabled and `anon` revoked.
  - `handle_new_user()` trigger + `ensure_current_user_profile()` RPC, `can_view_profile()` scoped profile RLS, `share_document_by_email()` atomic sharing RPC, and immutable column protection triggers (`id`, `owner_id`, `email`, `created_at`).
- **File Import**: Client-side `.txt`/`.md` validation (2 MB max, binary rejection) converting Markdown headings, lists, paragraphs, and bold/italic formatting into TipTap JSON (`documents.content`). No Supabase Storage bucket is needed.

## Verification Results

- **Automated Tests (`npm test`)**: **5 test files passed, 26 tests passed** (`localStorageAdapter.test.ts`, `supabaseAdapter.test.ts`, `importDocument.test.ts`, `SupabaseAuth.test.tsx`, `App.test.tsx`).
- **Build & Lint**: `npm run build` (`tsc -b && vite build`) passed cleanly; `npm run lint` (`oxlint`) passed with **0 warnings and 0 errors**.
- **Live Supabase & Production Verification**:
  - Verified on both `http://localhost:5173/` and `https://ajaia-collaborative-editor-eight.vercel.app/`: `handle_new_user()` profile creation, Sign Up / Sign In / Sign Out, session restoration on reload, `documents` JSONB persistence, `document_shares` creation (`viewer` -> `editor`), viewer read-only enforcement, editor collaborative edits, and RLS isolation for unshared users.

## Known Limitations

- **Supabase Built-in Email Rate Limit**: Hosted Supabase's default SMTP caps confirmation emails (~2–4/hour on Free tier, returning `429 over_email_send_rate_limit`). Configuring custom SMTP in Supabase Auth settings resolves this for production signups.
- **Live Browser File-Picker Upload**: Automated `.txt`/`.md` parsing and `<input type="file">` UI tests pass in Vitest; live Chrome DevTools MCP `upload_file` was blocked by MCP's configured workspace-root policy (`examples/sample-import.md` is provided for manual browser verification).
- **Real-Time Multi-Cursor Sync**: Persistence uses `800ms` debounced JSONB snapshots rather than live CRDT streaming.
- **Bundle Size**: Production client bundle (`dist/assets/index-*.js`) is ~925 kB with TipTap + Supabase bundled together; route/editor code-splitting can reduce initial load.
