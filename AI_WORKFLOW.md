# AI Workflow & Engineering Process

This project was built incrementally with verification gates at every stage:

1. **Phase 1 — Foundation & Tooling Verification**:
   - Scaffolded React + TypeScript + Vite (`create-vite`), configured Tailwind CSS v4 (`@tailwindcss/vite`), installed TipTap v3 (`@tiptap/react`, `@tiptap/starter-kit`, `@tiptap/extension-placeholder`), `@supabase/supabase-js`, `lucide-react`, and Vitest + React Testing Library.
   - Inspected `@tiptap/starter-kit` type definitions before authoring editor setup, confirming `Underline` and `UndoRedo` are built into TipTap v3 `StarterKit` to avoid duplicate extension registration.

2. **Phase 2 — Domain Model, UI & Dual Storage Adapters**:
   - Defined `WorkspaceAdapter` and typed domain errors (`AuthorizationError`, `NotFoundError`, `ValidationError`) so authorization is enforced in the service layer as well as UI controls.
   - Implemented `LocalDemoStorageAdapter`, `SupabaseStorageAdapter`, `.txt`/`.md` parser (`src/utils/importDocument.ts`), Dashboard, Sidebar, TipTap Editor (`800ms` debounced autosave + flush-on-back), Share Modal, and Delete Confirmation Dialog.
   - Resolved React Compiler / `oxlint` warnings (`refs` during render and `set-state-in-effect`) by keying `DocumentEditor` by `document.id` and synchronizing refs in `useEffect`.

3. **Phase 3 — Security Audits, Auth Integration & Live Supabase Verification**:
   - Audited `supabase/schema.sql` and `SupabaseStorageAdapter` across multiple security passes:
     - Added `protect_document_immutable_columns()` and `protect_profile_immutable_columns()` triggers plus column-level `profiles` update grants.
     - Scoped `profiles` `SELECT` RLS via `can_view_profile()` and replaced general-purpose email lookup with the atomic owner-only `share_document_by_email` RPC.
     - Built `AuthScreen` (`signUp`, `signInWithPassword`, `resend`, client-side full name/email/password validation) and wired `getSession()`, `onAuthStateChange()`, `signOut()`, and rate-limit error formatting in `App.tsx`.
     - Added `ensure_current_user_profile()` RPC and FK-retry fallback in `SupabaseStorageAdapter`.
   - Verified live against hosted Supabase (`qhydvqiubvxakokjlrgd.supabase.co`) in Chrome and PostgreSQL: `handle_new_user()` profile creation, sign-in/sign-out, `documents` JSONB persistence across reload, `document_shares` viewer/editor sharing, editor collaboration, and RLS isolation for unshared users.
