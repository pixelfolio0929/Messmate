import { useState } from 'react'
import { Receipt, Image as ImageIcon, Trash2 } from 'lucide-react'
import { Avatar } from './Avatar'
import { AttachmentViewerModal } from './AttachmentViewerModal'
import { formatCurrency, formatFriendlyDate } from '../lib/format'

export function PurchaseCard({
  purchase,
  currency = 'SAR',
  currentUserId,
  isAdmin = false,
  isMonthFinalized = false,
  onDelete,
  highlighted = false,
}) {
  const [viewerState, setViewerState] = useState({ open: false, items: [], index: 0, title: '' })
  const [confirmingDelete, setConfirmingDelete] = useState(false)

  const attachments = purchase.attachments || []
  const groceryPhotos = attachments.filter((a) => a.attachment_type === 'grocery_photo')
  const receipts = attachments.filter((a) => a.attachment_type === 'receipt')

  const payerName = purchase.payer?.full_name || 'Roommate'
  const isMine = purchase.paid_by === currentUserId
  const canDelete = !isMonthFinalized && (isMine || isAdmin) && onDelete

  const openViewer = (items, index, title) => {
    setViewerState({ open: true, items, index, title })
  }

  return (
    <>
      <article
        id={`purchase-${purchase.id}`}
        className={`rounded-2xl border bg-white p-4 transition-all sm:p-5 ${
          highlighted
            ? 'border-[#16A34A] ring-2 ring-emerald-500/20'
            : 'border-[#E2E8F0] hover:border-slate-300'
        }`}
      >
        {/* Top Row: Avatar, "Sinan added groceries", "Today · 120 SAR" */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <Avatar name={payerName} src={purchase.payer?.avatar_url} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <p className="text-base font-bold text-[#111827]">
                  {payerName} <span className="font-medium text-[#64748B]">added groceries</span>
                </p>
                {isMine && (
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-[#15803D]">
                    You
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-[#64748B]">
                {formatFriendlyDate(purchase.purchase_date)}
                <span className="mx-1.5 text-slate-300">·</span>
                <span className="font-bold text-[#15803D]">
                  {formatCurrency(purchase.amount, currency)}
                </span>
              </p>
            </div>
          </div>

          {canDelete && (
            <div className="shrink-0">
              {confirmingDelete ? (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onDelete(purchase.id)}
                    className="rounded-xl bg-[#DC2626] px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    Remove
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="rounded-xl border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#64748B] hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="rounded-xl p-2 text-[#64748B] transition-colors hover:bg-red-50 hover:text-[#DC2626]"
                  title="Remove purchase"
                  aria-label="Remove purchase"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Optional Note */}
        {purchase.description && (
          <p className="mt-3 rounded-xl bg-[#F8FAFC] px-3.5 py-2.5 text-sm leading-relaxed text-[#111827]">
            {purchase.description}
          </p>
        )}

        {/* Grocery Photo Previews */}
        {groceryPhotos.length > 0 && (
          <div className="mt-3.5 grid grid-cols-3 gap-2 sm:grid-cols-4">
            {groceryPhotos.slice(0, 4).map((photo, idx) => {
              const extraCount = idx === 3 && groceryPhotos.length > 4 ? groceryPhotos.length - 4 : 0
              return (
                <button
                  key={photo.id || idx}
                  type="button"
                  onClick={() => openViewer(groceryPhotos, idx, `${payerName}'s Grocery Photos`)}
                  className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-50"
                >
                  <img
                    src={photo.url}
                    alt={photo.file_name || 'Grocery item'}
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    loading="lazy"
                  />
                  {extraCount > 0 && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/55 text-sm font-bold text-white">
                      +{extraCount}
                    </div>
                  )}
                </button>
              )
            })}
          </div>
        )}

        {/* Clear Action Row: View Photos | View Bill */}
        {(groceryPhotos.length > 0 || receipts.length > 0) && (
          <div className="mt-3.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
            {groceryPhotos.length > 0 && (
              <button
                type="button"
                onClick={() => openViewer(groceryPhotos, 0, `${payerName}'s Grocery Photos`)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-[#E2E8F0] bg-white px-3.5 py-1.5 text-sm font-semibold text-[#111827] transition-colors hover:bg-slate-50"
              >
                <ImageIcon className="h-4 w-4 text-[#16A34A]" />
                <span>
                  View Photos{groceryPhotos.length > 1 ? ` (${groceryPhotos.length})` : ''}
                </span>
              </button>
            )}

            {receipts.length > 0 && (
              <button
                type="button"
                onClick={() => openViewer(receipts, 0, `${payerName}'s Bill`)}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-1.5 text-sm font-semibold text-[#15803D] transition-colors hover:bg-emerald-100"
              >
                <Receipt className="h-4 w-4" />
                <span>View Bill{receipts.length > 1 ? ` (${receipts.length})` : ''}</span>
              </button>
            )}
          </div>
        )}
      </article>

      <AttachmentViewerModal
        isOpen={viewerState.open}
        onClose={() => setViewerState((s) => ({ ...s, open: false }))}
        attachments={viewerState.items}
        initialIndex={viewerState.index}
        title={viewerState.title}
      />
    </>
  )
}
