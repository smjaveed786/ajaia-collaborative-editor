import {
  Clock,
  FilePlus2,
  Files,
  FolderOpen,
  LogOut,
  RotateCcw,
  Upload,
  Users,
} from 'lucide-react'
import type {
  DashboardSection,
  StorageMode,
  UserProfile,
} from '../../types/document'
import { getInitials } from '../../utils/format'

interface SidebarProps {
  activeSection: DashboardSection
  onSelectSection: (section: DashboardSection) => void
  onCreateDocument: () => void
  onTriggerImport: () => void
  profiles: UserProfile[]
  activeUser: UserProfile
  onSwitchUser: (userId: string) => void
  onSignOut?: () => void
  storageMode: StorageMode
  counts: {
    all: number
    recent: number
    owned: number
    shared: number
  }
  onResetDemo?: () => void
}

export function Sidebar({
  activeSection,
  onSelectSection,
  onCreateDocument,
  onTriggerImport,
  profiles,
  activeUser,
  onSwitchUser,
  onSignOut,
  storageMode,
  counts,
  onResetDemo,
}: SidebarProps) {
  const navItems: Array<{
    id: DashboardSection
    label: string
    count: number
    icon: typeof Files
  }> = [
    { id: 'all', label: 'All Documents', count: counts.all, icon: Files },
    { id: 'recent', label: 'Recent Documents', count: counts.recent, icon: Clock },
    { id: 'my-documents', label: 'My Documents', count: counts.owned, icon: FolderOpen },
    { id: 'shared-with-me', label: 'Shared with Me', count: counts.shared, icon: Users },
  ]

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-white lg:w-72 lg:shrink-0">
      <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-900 text-sm font-bold text-white shadow-xs">
            A
          </div>
          <div>
            <p className="text-sm font-semibold tracking-tight text-slate-900">
              Ajaia Workspace
            </p>
            <p className="text-[11px] text-slate-500">Collaborative Documents</p>
          </div>
        </div>
      </div>

      <div className="space-y-2 px-4 pt-4">
        <button
          type="button"
          onClick={onCreateDocument}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-3.5 py-2.5 text-sm font-medium text-white shadow-xs transition hover:bg-indigo-700"
        >
          <FilePlus2 className="h-4 w-4" />
          New Document
        </button>
        <button
          type="button"
          onClick={onTriggerImport}
          className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50"
        >
          <Upload className="h-4 w-4 text-slate-500" />
          Import File (.txt, .md)
        </button>
      </div>

      <nav className="mt-5 flex-1 space-y-1 px-3" aria-label="Workspace navigation">
        {navItems.map((item) => {
          const Icon = item.icon
          const active = activeSection === item.id
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition ${
                active
                  ? 'bg-indigo-50 text-indigo-700'
                  : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`h-4 w-4 ${active ? 'text-indigo-600' : 'text-slate-400'}`} />
                {item.label}
              </span>
              <span
                className={`rounded-full px-2 py-0.5 text-xs ${
                  active ? 'bg-indigo-100 text-indigo-700' : 'bg-slate-100 text-slate-500'
                }`}
              >
                {item.count}
              </span>
            </button>
          )
        })}
      </nav>

      <div className="border-t border-slate-100 p-4 space-y-3">
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            storageMode === 'local-demo'
              ? 'border-amber-200 bg-amber-50/70 text-amber-900'
              : 'border-emerald-200 bg-emerald-50/70 text-emerald-900'
          }`}
        >
          <div className="flex items-center justify-between font-semibold">
            <span>
              {storageMode === 'local-demo' ? 'Local Demo Mode' : 'Supabase Cloud'}
            </span>
            {storageMode === 'local-demo' && onResetDemo && (
              <button
                type="button"
                onClick={onResetDemo}
                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-100"
                title="Reset local demo seed documents"
              >
                <RotateCcw className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
          <p className="mt-0.5 text-[11px] opacity-85">
            {storageMode === 'local-demo'
              ? 'Persisted in browser localStorage (not cloud DB).'
              : 'Connected to PostgreSQL with Row Level Security.'}
          </p>
        </div>

        {storageMode === 'local-demo' ? (
          <div>
            <label
              htmlFor="demo-user-switcher"
              className="mb-1.5 block text-[11px] font-semibold uppercase tracking-wider text-slate-500"
            >
              Active Demo User
            </label>
            <div className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-slate-50/70 p-2">
              <span
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                style={{ backgroundColor: activeUser.avatarColor }}
              >
                {getInitials(activeUser.fullName)}
              </span>
              <div className="min-w-0 flex-1">
                <select
                  id="demo-user-switcher"
                  aria-label="Switch demo user"
                  value={activeUser.id}
                  onChange={(e) => onSwitchUser(e.target.value)}
                  className="w-full truncate bg-transparent text-xs font-semibold text-slate-900 focus:outline-none"
                >
                  {profiles.map((profile) => (
                    <option key={profile.id} value={profile.id}>
                      {profile.fullName} ({profile.email})
                    </option>
                  ))}
                </select>
                <p className="truncate text-[11px] text-slate-500">{activeUser.email}</p>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              Signed-in Account
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                  style={{ backgroundColor: activeUser.avatarColor }}
                >
                  {getInitials(activeUser.fullName)}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-semibold text-slate-900">
                    {activeUser.fullName}
                  </p>
                  <p className="truncate text-[11px] text-slate-500">
                    {activeUser.email}
                  </p>
                </div>
              </div>
              {onSignOut && (
                <button
                  type="button"
                  onClick={onSignOut}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </aside>
  )
}
