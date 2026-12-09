import { useState, type FormEvent } from 'react'
import { Shield, Trash2, UserPlus, Users, X } from 'lucide-react'
import type { DocumentListItem, ShareRole, UserProfile } from '../../types/document'
import { getInitials } from '../../utils/format'

interface ShareModalProps {
  open: boolean
  document: DocumentListItem | null
  profiles: UserProfile[]
  onShare: (documentId: string, email: string, role: ShareRole) => Promise<void>
  onRevoke: (documentId: string, userId: string) => Promise<void>
  onClose: () => void
}

export function ShareModal({
  open,
  document,
  profiles,
  onShare,
  onRevoke,
  onClose,
}: ShareModalProps) {
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<ShareRole>('editor')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  if (!open || !document) return null

  const isOwner = document.accessRole === 'owner'
  const collaboratorCandidates = profiles.filter(
    (p) =>
      p.id !== document.ownerId &&
      !document.shares.some((share) => share.userId === p.id),
  )

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      await onShare(document.id, email, role)
      setNotice(`Shared with ${email.trim().toLowerCase()} as ${role}.`)
      setEmail('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to share document.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRoleChange = async (targetEmail: string, nextRole: ShareRole) => {
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      await onShare(document.id, targetEmail, nextRole)
      setNotice(`Updated access for ${targetEmail} to ${nextRole}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update role.')
    } finally {
      setSubmitting(false)
    }
  }

  const handleRevoke = async (userId: string, userEmail: string) => {
    setError(null)
    setNotice(null)
    setSubmitting(true)
    try {
      await onRevoke(document.id, userId)
      setNotice(`Revoked access for ${userEmail}.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to revoke access.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="share-modal-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
              <Users className="h-4 w-4" />
            </div>
            <div>
              <h2 id="share-modal-title" className="text-base font-semibold text-slate-900">
                Share &ldquo;{document.title}&rdquo;
              </h2>
              <p className="text-xs text-slate-500">
                Manage viewer and editor permissions
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close share dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          {!isOwner && (
            <div className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
              <Shield className="mt-0.5 h-4 w-4 shrink-0" />
              <span>
                Only the document owner ({document.owner.fullName}) can add, modify, or revoke sharing permissions.
              </span>
            </div>
          )}

          {isOwner && (
            <form onSubmit={handleSubmit} className="space-y-3">
              <label htmlFor="share-email-input" className="block text-xs font-medium text-slate-700">
                Invite collaborator by email
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  id="share-email-input"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="colleague@example.com"
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                />
                <select
                  aria-label="Collaborator role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as ShareRole)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="editor">Editor</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white hover:bg-indigo-700 disabled:opacity-50"
                >
                  <UserPlus className="h-4 w-4" />
                  Share
                </button>
              </div>

              {collaboratorCandidates.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-slate-500">Quick fill:</span>
                  {collaboratorCandidates.map((candidate) => (
                    <button
                      key={candidate.id}
                      type="button"
                      onClick={() => setEmail(candidate.email)}
                      className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs text-slate-600 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700"
                    >
                      {candidate.email}
                    </button>
                  ))}
                </div>
              )}
            </form>
          )}

          {error && (
            <div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {notice && (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
              {notice}
            </div>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              People with access
            </h3>

            <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
              <div className="flex items-center justify-between px-3.5 py-2.5">
                <div className="flex items-center gap-2.5">
                  <span
                    className="flex h-7 w-7 items-center justify-center rounded-full text-xs font-semibold text-white"
                    style={{ backgroundColor: document.owner.avatarColor }}
                  >
                    {getInitials(document.owner.fullName)}
                  </span>
                  <div>
                    <p className="text-sm font-medium text-slate-900">
                      {document.owner.fullName}
                    </p>
                    <p className="text-xs text-slate-500">{document.owner.email}</p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                  Owner
                </span>
              </div>

              {document.shares.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-slate-500">
                  Not shared with anyone else yet.
                </div>
              ) : (
                document.shares.map((share) => (
                  <div
                    key={share.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white"
                        style={{ backgroundColor: share.user.avatarColor }}
                      >
                        {getInitials(share.user.fullName)}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-slate-900">
                          {share.user.fullName}
                        </p>
                        <p className="truncate text-xs text-slate-500">{share.user.email}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isOwner ? (
                        <>
                          <select
                            aria-label={`Role for ${share.user.email}`}
                            value={share.role}
                            disabled={submitting}
                            onChange={(e) =>
                              handleRoleChange(share.user.email, e.target.value as ShareRole)
                            }
                            className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-indigo-500 focus:outline-none"
                          >
                            <option value="editor">Editor</option>
                            <option value="viewer">Viewer</option>
                          </select>
                          <button
                            type="button"
                            disabled={submitting}
                            onClick={() => handleRevoke(share.userId, share.user.email)}
                            className="rounded-md p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-50"
                            aria-label={`Revoke access for ${share.user.email}`}
                            title="Revoke access"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium capitalize text-slate-700">
                          {share.role}
                        </span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="flex justify-end border-t border-slate-100 px-6 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  )
}
