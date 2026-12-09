# Architecture Overview — Ajaia Workspace

## Layered Structure

```text
src/
├── components/
│   ├── auth/            # AuthScreen (Supabase Sign In, Create Account, confirmation resend)
│   ├── common/          # ConfirmDialog, ShareModal
│   ├── dashboard/       # DashboardView, DocumentCard
│   ├── editor/          # DocumentEditor, EditorToolbar
│   └── layout/          # Sidebar (nav, mode badge, demo switcher / signed-in user + sign out)
├── data/
│   └── seed.ts          # Local Demo Mode profiles & sample TipTap JSON documents
├── lib/
│   └── supabase.ts      # Browser-safe Supabase client (normalizes URL, anon/publishable key only)
├── services/
│   ├── errors.ts        # AuthorizationError, NotFoundError, ValidationError
│   ├── localStorageAdapter.ts # LocalDemoStorageAdapter (localStorage)
│   ├── supabaseAdapter.ts     # SupabaseStorageAdapter (PostgreSQL + RLS + RPCs)
│   └── storage.ts       # Environment-based adapter factory
├── types/
│   └── document.ts      # Shared domain models & WorkspaceAdapter contract
└── utils/
    ├── format.ts        # Relative timestamps, plain-text preview, initials
    └── importDocument.ts # .txt / .md validation and TipTap JSON conversion
supabase/
└── schema.sql           # PostgreSQL tables, triggers, RPCs, grants, and RLS policies
```

## Storage Adapter & Auth Architecture

All UI components interact strictly with the typed `WorkspaceAdapter` interface ([src/types/document.ts](src/types/document.ts)):

1. **`SupabaseStorageAdapter`** ([src/services/supabaseAdapter.ts](src/services/supabaseAdapter.ts))
   - Activated when `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are configured. `normalizeSupabaseUrl()` strips trailing `/rest/v1/` paths if provided.
   - `App.tsx` restores sessions via `getSession()`, subscribes to `onAuthStateChange()`, uses `session.user.id` exclusively (never `DEMO_PROFILES`), and redirects to `AuthScreen` on sign-out or expired-session `AuthorizationError`.
   - `listProfiles()` and `createDocument()` include a self-healing fallback calling `ensure_current_user_profile()` if a profile row is missing.
   - `shareDocument()` invokes `share_document_by_email` RPC rather than exposing a general-purpose user lookup endpoint.
2. **`LocalDemoStorageAdapter`** ([src/services/localStorageAdapter.ts](src/services/localStorageAdapter.ts))
   - Activated when Supabase credentials are absent. Persists under `localStorage` key `ajaia_workspace_demo_v1` and enforces identical ownership/role checks in the service layer.

## Database Security & Row Level Security ([supabase/schema.sql](supabase/schema.sql))

- **`profiles`**: Linked to `auth.users(id)` (`on delete cascade`), provisioned automatically by `on_auth_user_created` (`handle_new_user()`) and backfilled for pre-existing users.
  - Column-level `grant update (full_name, avatar_color)` + `protect_profile_immutable_columns()` prevent modifying `id`, `email`, or `created_at`.
  - `SELECT` policy uses `can_view_profile(id)` (`SECURITY DEFINER`) so users only see themselves, owners of shared documents, and collaborators on documents they own — never the full user directory.
- **`documents`**: Stores TipTap `JSONContent` in `content jsonb`.
  - `SELECT`: owner or `viewer`/`editor` in `document_shares`.
  - `INSERT`: `owner_id = auth.uid()`.
  - `UPDATE`: owner or `editor` share; `protect_document_immutable_columns()` trigger blocks modifying `id`, `owner_id`, or `created_at` from client APIs.
  - `DELETE`: owner only.
- **`document_shares`**:
  - `SELECT`: recipient (`user_id = auth.uid()`) or document owner (`is_document_owner(document_id)`).
  - `INSERT` / `UPDATE` / `DELETE`: document owner only (`user_id <> auth.uid()`).
- **RPCs (`SECURITY DEFINER`, `SET search_path = ''`, execute granted to `authenticated` only)**:
  - `share_document_by_email(target_document_id, target_email, share_role)`: Verifies ownership first, validates role/email, resolves recipient internally without returning profile info, rejects self-sharing, and upserts `document_shares` atomically.
  - `ensure_current_user_profile()`: Provisions `public.profiles` for `auth.uid()` directly from `auth.users`.
- **Anonymous access**: `anon` privileges are revoked on all tables and functions; private documents have zero public access.

## Editor Autosave & File Import

- `DocumentEditor` ([src/components/editor/DocumentEditor.tsx](src/components/editor/DocumentEditor.tsx)) is keyed by `document.id`, debounces saves by `800ms`, flushes pending changes on **Back to Dashboard**, and guards browser unload.
- File import ([src/utils/importDocument.ts](src/utils/importDocument.ts)) parses `.txt` and `.md` files (<= 2 MB) client-side directly into TipTap `JSONContent` stored in `documents.content`.
