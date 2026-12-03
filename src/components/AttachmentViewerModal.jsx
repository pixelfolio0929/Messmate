import { useState, useEffect } from 'react'
import { X, ChevronLeft, ChevronRight, FileText, Download, ExternalLink } from 'lucide-react'

export function AttachmentViewerModal({ isOpen, onClose, attachments = [], initialIndex = 0, title = 'Attachment' }) {
  const [index, setIndex] = useState(initialIndex)

  useEffect(() => {
    setIndex(initialIndex)
  }, [initialIndex, isOpen])

  useEffect(() => {
    if (!isOpen) return undefined
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight' && index < attachments.length - 1) setIndex((i) => i + 1)
      if (e.key === 'ArrowLeft' && index > 0) setIndex((i) => i - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, index, attachments.length, onClose])

  if (!isOpen || attachments.length === 0) return null

  const current = attachments[index] || attachments[0]
  const isPdf = current?.mime_type === 'application/pdf' || current?.file_name?.toLowerCase().endsWith('.pdf')

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-5 py-3.5">
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-[#111827]">{title}</h3>
            <p className="truncate text-xs text-[#64748B]">
              {current.file_name} ({index + 1} of {attachments.length})
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {current.url && (
              <a
                href={current.url}
                download={current.file_name}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 rounded-lg border border-[#E2E8F0] px-2.5 py-1.5 text-xs font-medium text-[#111827] hover:bg-slate-50"
              >
                {isPdf ? <ExternalLink className="h-3.5 w-3.5" /> : <Download className="h-3.5 w-3.5" />}
                <span>{isPdf ? 'Open' : 'Save'}</span>
              </a>
            )}
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg p-1.5 text-[#64748B] hover:bg-slate-100 hover:text-[#111827]"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="relative flex min-h-[340px] flex-1 items-center justify-center overflow-auto bg-slate-50 p-4">
          {isPdf ? (
            <div className="flex w-full flex-col items-center gap-3">
              <iframe
                src={current.url}
                title={current.file_name}
                className="h-[60vh] w-full rounded-xl border border-[#E2E8F0] bg-white"
              />
              <a
                href={current.url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 rounded-xl bg-[#16A34A] px-4 py-2 text-sm font-semibold text-white hover:bg-[#15803D]"
              >
                <FileText className="h-4 w-4" />
                Open PDF in new tab
              </a>
            </div>
          ) : (
            <img
              src={current.url}
              alt={current.file_name}
              className="max-h-[68vh] w-auto rounded-xl border border-[#E2E8F0] bg-white object-contain shadow-xs"
            />
          )}

          {attachments.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setIndex((i) => Math.max(0, i - 1))}
                disabled={index === 0}
                className="absolute left-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E2E8F0] bg-white/95 p-2 text-[#111827] shadow-md hover:bg-white disabled:opacity-30"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setIndex((i) => Math.min(attachments.length - 1, i + 1))}
                disabled={index === attachments.length - 1}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full border border-[#E2E8F0] bg-white/95 p-2 text-[#111827] shadow-md hover:bg-white disabled:opacity-30"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}
        </div>

        {attachments.length > 1 && (
          <div className="flex gap-2 overflow-x-auto border-t border-[#E2E8F0] bg-white px-4 py-2.5">
            {attachments.map((att, idx) => {
              const attPdf = att.mime_type === 'application/pdf' || att.file_name?.toLowerCase().endsWith('.pdf')
              return (
                <button
                  key={att.id || idx}
                  type="button"
                  onClick={() => setIndex(idx)}
                  className={`flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border-2 transition ${
                    idx === index ? 'border-[#16A34A]' : 'border-transparent opacity-65 hover:opacity-100'
                  }`}
                >
                  {attPdf ? (
                    <div className="flex h-full w-full items-center justify-center bg-slate-100 text-[#64748B]">
                      <FileText className="h-5 w-5" />
                    </div>
                  ) : (
                    <img src={att.url} alt="" className="h-full w-full object-cover" />
                  )}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
