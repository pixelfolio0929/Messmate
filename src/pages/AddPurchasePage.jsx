import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Camera,
  ImagePlus,
  Receipt,
  X,
  FileText,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { dataService } from '../services/dataService'
import { Avatar } from '../components/Avatar'
import {
  ALLOWED_IMAGE_TYPES,
  ALLOWED_RECEIPT_TYPES,
  MAX_GROCERY_PHOTOS,
  MAX_RECEIPTS,
  toLocalDateTimeInputValue,
  toMonthKey,
  validateFiles,
} from '../lib/format'

const purchaseSchema = z.object({
  amount: z
    .string()
    .min(1, 'Please enter the total amount')
    .refine((v) => !Number.isNaN(Number(v)) && Number(v) > 0, {
      message: 'Amount must be greater than 0',
    }),
  description: z.string().max(400, 'Note must be 400 characters or fewer').optional(),
  purchaseDate: z.string().min(1, 'Date is required'),
})

export function AddPurchasePage() {
  const { user, profile, activeHousehold, activeHouseholdId, refreshNotifications } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const [groceryFiles, setGroceryFiles] = useState([]) // { file, previewUrl }
  const [receiptFiles, setReceiptFiles] = useState([]) // { file, previewUrl, isPdf }
  const [fileError, setFileError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [isSelectedMonthFinalized, setIsSelectedMonthFinalized] = useState(false)

  // Prevent accidental duplicate submissions
  const submitLockRef = useRef(false)
  const requestIdRef = useRef(
    crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
  )

  const currency = activeHousehold?.currency || 'SAR'

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({
    resolver: zodResolver(purchaseSchema),
    defaultValues: {
      amount: '',
      description: '',
      purchaseDate: toLocalDateTimeInputValue(new Date()),
    },
  })

  const watchedDate = watch('purchaseDate')

  useEffect(() => {
    let active = true
    if (!activeHouseholdId || !watchedDate) return undefined
    ;(async () => {
      try {
        const monthKey = toMonthKey(watchedDate)
        const state = await dataService.getMonthSettlementState(activeHouseholdId, monthKey)
        if (active) {
          setIsSelectedMonthFinalized(state.period?.status === 'finalized')
        }
      } catch {
        if (active) setIsSelectedMonthFinalized(false)
      }
    })()
    return () => {
      active = false
    }
  }, [activeHouseholdId, watchedDate])

  useEffect(() => {
    return () => {
      groceryFiles.forEach((item) => URL.revokeObjectURL(item.previewUrl))
      receiptFiles.forEach((item) => item.previewUrl && URL.revokeObjectURL(item.previewUrl))
    }
  }, [])

  const handleGroceryChange = (e) => {
    setFileError('')
    const { valid, errors: errs } = validateFiles(
      e.target.files,
      ALLOWED_IMAGE_TYPES,
      MAX_GROCERY_PHOTOS,
      groceryFiles.length,
    )
    if (errs.length > 0) {
      setFileError(errs[0])
      toast.error(errs[0])
    }
    if (valid.length > 0) {
      const next = valid.map((file) => ({
        file,
        previewUrl: URL.createObjectURL(file),
      }))
      setGroceryFiles((prev) => [...prev, ...next])
    }
    e.target.value = ''
  }

  const handleReceiptChange = (e) => {
    setFileError('')
    const { valid, errors: errs } = validateFiles(
      e.target.files,
      ALLOWED_RECEIPT_TYPES,
      MAX_RECEIPTS,
      receiptFiles.length,
    )
    if (errs.length > 0) {
      setFileError(errs[0])
      toast.error(errs[0])
    }
    if (valid.length > 0) {
      const next = valid.map((file) => ({
        file,
        isPdf: file.type === 'application/pdf',
        previewUrl: file.type === 'application/pdf' ? null : URL.createObjectURL(file),
      }))
      setReceiptFiles((prev) => [...prev, ...next])
    }
    e.target.value = ''
  }

  const removeGroceryFile = (index) => {
    setGroceryFiles((prev) => {
      const copy = [...prev]
      const removed = copy.splice(index, 1)[0]
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl)
      return copy
    })
  }

  const removeReceiptFile = (index) => {
    setReceiptFiles((prev) => {
      const copy = [...prev]
      const removed = copy.splice(index, 1)[0]
      if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl)
      return copy
    })
  }

  const onSubmit = async (values) => {
    if (submitLockRef.current || submitting) return
    if (isSelectedMonthFinalized) {
      toast.error('This month is finalized. Ask your admin to reopen it first.')
      return
    }

    submitLockRef.current = true
    setSubmitting(true)
    try {
      await dataService.createPurchase({
        householdId: activeHouseholdId,
        userId: user.id,
        amount: values.amount,
        description: values.description,
        purchaseDate: values.purchaseDate,
        groceryFiles: groceryFiles.map((g) => g.file),
        receiptFiles: receiptFiles.map((r) => r.file),
        clientRequestId: requestIdRef.current,
      })

      await refreshNotifications()
      toast.success('Purchase added successfully!', 'Your roommates have been notified.')
      navigate('/')
    } catch (err) {
      toast.error(err.message || 'Could not save purchase')
      requestIdRef.current = crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`
    } finally {
      submitLockRef.current = false
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      {/* Simple Page Header */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-[#111827]">
            Add Purchase
          </h1>
          <p className="mt-0.5 text-sm text-[#64748B]">
            Share what you bought with {activeHousehold?.name}
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-full border border-[#E2E8F0] bg-white py-1.5 pl-1.5 pr-3">
          <Avatar name={profile?.full_name} src={profile?.avatar_url} size="xs" />
          <span className="text-xs font-semibold text-[#111827]">{profile?.full_name}</span>
        </div>
      </div>

      {isSelectedMonthFinalized && (
        <div className="flex items-start gap-2.5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
          <div>
            <p className="font-bold">This month is already closed</p>
            <p className="mt-0.5 text-xs">
              Ask your household admin to reopen this month in Settlement before adding new purchases.
            </p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        {/* STEP 1 – Add Grocery Photos */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                Step 1
              </span>
              <h2 className="text-base font-bold text-[#111827]">Add Grocery Photos</h2>
            </div>
            {groceryFiles.length > 0 && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-[#15803D]">
                {groceryFiles.length} added
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-sm font-semibold text-[#111827] transition hover:border-[#16A34A] hover:bg-emerald-50/40">
              <Camera className="h-4 w-4 text-[#16A34A]" />
              <span>Take Photo</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                capture="environment"
                onChange={handleGroceryChange}
                className="hidden"
              />
            </label>

            <label className="flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-3 py-3 text-sm font-semibold text-[#111827] transition hover:border-[#16A34A] hover:bg-emerald-50/40">
              <ImagePlus className="h-4 w-4 text-[#16A34A]" />
              <span>From Gallery</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                onChange={handleGroceryChange}
                className="hidden"
              />
            </label>
          </div>

          {groceryFiles.length > 0 && (
            <div className="mt-3.5 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
              {groceryFiles.map((item, idx) => (
                <div
                  key={idx}
                  className="relative aspect-square overflow-hidden rounded-xl border border-[#E2E8F0] bg-slate-50"
                >
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="h-full w-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => removeGroceryFile(idx)}
                    aria-label="Remove grocery photo"
                    className="absolute right-1.5 top-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-slate-900/75 text-white hover:bg-[#DC2626]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* STEP 2 – Add Bill */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
                Step 2
              </span>
              <h2 className="text-base font-bold text-[#111827]">Add Bill</h2>
            </div>
            <span className="text-xs text-[#64748B]">Photo or PDF</span>
          </div>

          <label className="flex min-h-[56px] cursor-pointer items-center justify-center gap-2.5 rounded-xl border-2 border-dashed border-[#E2E8F0] bg-[#F8FAFC] px-4 py-4 text-sm font-semibold text-[#111827] transition hover:border-[#16A34A] hover:bg-emerald-50/30">
            <Receipt className="h-5 w-5 text-[#16A34A]" />
            <span>Upload Supermarket Receipt</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp,application/pdf"
              multiple
              onChange={handleReceiptChange}
              className="hidden"
            />
          </label>

          {receiptFiles.length > 0 && (
            <div className="mt-3 space-y-2.5">
              {receiptFiles.map((item, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {item.isPdf ? (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#DC2626]">
                        <FileText className="h-6 w-6" />
                      </div>
                    ) : (
                      <img
                        src={item.previewUrl}
                        alt={item.file.name}
                        className="h-12 w-12 shrink-0 rounded-lg border border-[#E2E8F0] object-cover"
                      />
                    )}
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-[#111827]">
                        {item.file.name}
                      </p>
                      <p className="text-xs text-[#64748B]">
                        {(item.file.size / 1024).toFixed(0)} KB
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeReceiptFile(idx)}
                    aria-label="Remove receipt"
                    className="rounded-xl p-2 text-[#64748B] hover:bg-red-50 hover:text-[#DC2626]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>

        {fileError && (
          <p className="px-1 text-sm font-medium text-[#DC2626]">{fileError}</p>
        )}

        {/* STEP 3 – Enter Amount */}
        <section className="rounded-2xl border border-[#E2E8F0] bg-white p-5 space-y-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-wider text-[#16A34A]">
              Step 3
            </span>
            <h2 className="text-base font-bold text-[#111827]">Enter Amount</h2>
          </div>

          <div>
            <label htmlFor="amount-input" className="sr-only">
              Total Amount ({currency})
            </label>
            <div className="relative">
              <input
                id="amount-input"
                type="number"
                step="0.01"
                min="0.01"
                inputMode="decimal"
                placeholder="0"
                {...register('amount')}
                className="w-full rounded-xl border border-[#E2E8F0] bg-[#F8FAFC] px-4 py-3.5 pr-16 font-display text-2xl font-extrabold text-[#111827] focus:border-[#16A34A] focus:bg-white focus:outline-none"
              />
              <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 rounded-lg bg-emerald-50 px-2.5 py-1 text-sm font-bold text-[#15803D]">
                {currency}
              </span>
            </div>
            {errors.amount && (
              <p className="mt-1.5 text-sm font-medium text-[#DC2626]">{errors.amount.message}</p>
            )}
          </div>

          {/* Optional Note & Date kept clean and unobtrusive */}
          <div className="grid gap-3 pt-1 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64748B]">
                What did you buy? (Optional)
              </label>
              <input
                type="text"
                placeholder="e.g. Rice, chicken, milk, bread"
                {...register('description')}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
              />
              {errors.description && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.description.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-[#64748B]">
                Purchase Date
              </label>
              <input
                type="datetime-local"
                {...register('purchaseDate')}
                className="w-full rounded-xl border border-[#E2E8F0] px-3.5 py-2.5 text-sm text-[#111827] focus:border-[#16A34A] focus:outline-none"
              />
              {errors.purchaseDate && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.purchaseDate.message}</p>
              )}
            </div>
          </div>
        </section>

        {/* STEP 4 – Submit */}
        <section className="pt-1">
          <button
            type="submit"
            disabled={submitting || isSelectedMonthFinalized}
            className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#16A34A] py-3.5 text-base font-bold text-white shadow-sm transition hover:bg-[#15803D] disabled:cursor-not-allowed disabled:opacity-55"
          >
            <CheckCircle2 className="h-5 w-5" />
            <span>{submitting ? 'Saving Purchase...' : 'Submit Purchase'}</span>
          </button>
        </section>
      </form>
    </div>
  )
}
