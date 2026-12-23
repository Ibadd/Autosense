import { useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { validateReceiptFile } from '@/features/maintenance/schemas'
import { PART_PURCHASE_CATEGORIES } from '@/features/part-purchases/constants'
import {
  partPurchaseSchema,
  type PartPurchaseFormInput,
  type PartPurchaseFormValues,
} from '@/features/part-purchases/schemas'
import { useLanguage } from '@/features/preferences/useLanguage'
import { usePwa } from '@/features/pwa/usePwa'
import { getErrorMessage } from '@/lib/errors'
import { formatDate, getTodayIsoDate } from '@/lib/format'
import type { MaintenanceRecord, PartPurchase } from '@/types/domain'

interface PartPurchaseFormDialogProps {
  open: boolean
  onClose: () => void
  maintenanceRecords: MaintenanceRecord[]
  defaultCurrency?: string
  editingPurchase?: PartPurchase | null
  onSubmit: (payload: {
    values: PartPurchaseFormValues
    receiptFile: File | null
    removeExistingReceipt: boolean
  }) => Promise<void>
}

function getDefaults(
  editingPurchase?: PartPurchase | null,
  defaultCurrency = 'USD',
): PartPurchaseFormInput {
  return {
    itemName: editingPurchase?.itemName ?? '',
    category: editingPurchase?.category ?? 'spare_part',
    purchaseDate: editingPurchase?.purchaseDate ?? getTodayIsoDate(),
    quantity: editingPurchase ? String(editingPurchase.quantity) : '1',
    unitPrice: editingPurchase ? String(editingPurchase.unitPrice) : '',
    totalCost: editingPurchase ? String(editingPurchase.totalCost) : '',
    currencyCode: editingPurchase?.currencyCode ?? defaultCurrency,
    vendorOrStore: editingPurchase?.vendorOrStore ?? '',
    brandOrPartNumber: editingPurchase?.brandOrPartNumber ?? '',
    notes: editingPurchase?.notes ?? '',
    linkedServiceRecordId: editingPurchase?.linkedServiceRecordId ?? '',
  }
}

function PartPurchaseFormContent({
  onClose,
  maintenanceRecords,
  defaultCurrency,
  editingPurchase,
  onSubmit,
}: Omit<PartPurchaseFormDialogProps, 'open'>) {
  const isEditing = Boolean(editingPurchase)
  const { language, t } = useLanguage()
  const { isOnline } = usePwa()
  const [serverError, setServerError] = useState<string | null>(null)
  const [receiptFile, setReceiptFile] = useState<File | null>(null)
  const [receiptError, setReceiptError] = useState<string | null>(null)
  const [removeExistingReceipt, setRemoveExistingReceipt] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<PartPurchaseFormInput, unknown, PartPurchaseFormValues>({
    resolver: zodResolver(partPurchaseSchema),
    defaultValues: getDefaults(editingPurchase, defaultCurrency),
  })

  const recalculateTotal = (nextQtyRaw?: string, nextUnitRaw?: string) => {
    const qtyVal = Number(nextQtyRaw ?? getValues('quantity'))
    const unitVal = Number(nextUnitRaw ?? getValues('unitPrice'))
    if (Number.isFinite(qtyVal) && qtyVal > 0 && Number.isFinite(unitVal) && unitVal >= 0) {
      const computed = Math.round(qtyVal * unitVal * 100) / 100
      setValue('totalCost', String(computed), { shouldValidate: true })
    }
  }

  const quantityField = register('quantity')
  const unitPriceField = register('unitPrice')

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0] ?? null
    setReceiptError(null)
    if (!selected) {
      setReceiptFile(null)
      return
    }
    const validationError = validateReceiptFile(selected)
    if (validationError) {
      setReceiptError(validationError)
      setReceiptFile(null)
      return
    }
    setReceiptFile(selected)
    setRemoveExistingReceipt(false)
  }

  const handleFormSubmit = async (values: PartPurchaseFormValues) => {
    setServerError(null)
    if (receiptError) return

    try {
      await onSubmit({
        values,
        receiptFile: isOnline ? receiptFile : null,
        removeExistingReceipt,
      })
      onClose()
    } catch (err) {
      setServerError(getErrorMessage(err, 'Unable to save self-purchased item.'))
    }
  }

  return (
    <>
      {!isOnline && !isEditing ? (
        <Alert variant="info" className="mb-4">
          {t.pwa.offlineWriteNotice}
        </Alert>
      ) : null}

      {serverError ? (
        <Alert variant="destructive" className="mb-4">
          {serverError}
        </Alert>
      ) : null}

      <form onSubmit={handleSubmit(handleFormSubmit)} className="space-y-4" noValidate>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="part-item-name">{t.expenses.itemNameLabel}</Label>
            <Input
              id="part-item-name"
              placeholder={t.expenses.itemNamePlaceholder}
              {...register('itemName')}
            />
            {errors.itemName ? (
              <p className="text-xs text-destructive">{errors.itemName.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="part-category">{t.maintenance.categoryLabel}</Label>
            <Select id="part-category" {...register('category')}>
              {PART_PURCHASE_CATEGORIES.map((category) => (
                <option key={category} value={category}>
                  {t.expenses.partCategories[category]}
                </option>
              ))}
            </Select>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="part-date">{t.expenses.purchaseDateLabel}</Label>
            <Input id="part-date" type="date" {...register('purchaseDate')} />
            {errors.purchaseDate ? (
              <p className="text-xs text-destructive">{errors.purchaseDate.message}</p>
            ) : null}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="part-currency">{t.maintenance.currencyLabel}</Label>
            <Input id="part-currency" placeholder="USD / IDR" {...register('currencyCode')} />
            {errors.currencyCode ? (
              <p className="text-xs text-destructive">{errors.currencyCode.message}</p>
            ) : null}
          </div>
        </div>

        <div className="space-y-3 rounded-xl border border-border/60 bg-muted/20 p-3.5 sm:p-4">
          <div className="grid gap-3.5 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="part-qty">{t.expenses.quantityLabel}</Label>
              <Input
                id="part-qty"
                inputMode="decimal"
                className="tabular-nums"
                placeholder="1"
                {...quantityField}
                onChange={(event) => {
                  quantityField.onChange(event)
                  recalculateTotal(event.target.value, undefined)
                }}
              />
              {errors.quantity ? (
                <p className="text-xs text-destructive">{errors.quantity.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="part-unit-price">{t.expenses.unitPriceLabel}</Label>
              <Input
                id="part-unit-price"
                inputMode="decimal"
                className="tabular-nums"
                placeholder="0"
                {...unitPriceField}
                onChange={(event) => {
                  unitPriceField.onChange(event)
                  recalculateTotal(undefined, event.target.value)
                }}
              />
              {errors.unitPrice ? (
                <p className="text-xs text-destructive">{errors.unitPrice.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="part-total-cost">{t.expenses.totalCostLabel}</Label>
              <Input
                id="part-total-cost"
                inputMode="decimal"
                className="font-medium tabular-nums"
                placeholder="0"
                {...register('totalCost')}
              />
              {errors.totalCost ? (
                <p className="text-xs text-destructive">{errors.totalCost.message}</p>
              ) : null}
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t.expenses.totalCostHint}</p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="part-vendor">{t.expenses.vendorLabel}</Label>
            <Input
              id="part-vendor"
              placeholder={t.expenses.vendorPlaceholder}
              {...register('vendorOrStore')}
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="part-brand">{t.expenses.brandPartNumberLabel}</Label>
            <Input
              id="part-brand"
              placeholder={t.expenses.brandPartNumberPlaceholder}
              {...register('brandOrPartNumber')}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="part-linked-service">{t.expenses.linkedServiceLabel}</Label>
          <Select id="part-linked-service" {...register('linkedServiceRecordId')}>
            <option value="">{t.expenses.linkedServiceNone}</option>
            {maintenanceRecords
              .filter((rec) => !rec.offlineMutationId)
              .map((rec) => (
                <option key={rec.id} value={rec.id}>
                  {formatDate(rec.serviceDate, language)} · {rec.title}
                  {rec.workshopName ? ` (${rec.workshopName})` : ''}
                </option>
              ))}
          </Select>
          <p className="text-xs text-muted-foreground">{t.expenses.linkedServiceHint}</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor="part-notes">{t.maintenance.additionalNotesLabel}</Label>
          <Textarea id="part-notes" placeholder={t.common.optional} {...register('notes')} />
        </div>

        <div className="space-y-2 border-t border-border pt-4">
          <Label htmlFor="part-receipt">{t.maintenance.receiptLabel}</Label>
          <Input
            id="part-receipt"
            type="file"
            accept="image/jpeg,image/png,image/webp,application/pdf"
            disabled={!isOnline}
            onChange={handleFileChange}
          />
          {!isOnline ? (
            <p className="text-xs text-status-soon-foreground rounded-lg border border-status-soon-foreground/15 bg-status-soon/70 px-3 py-2">
              {t.pwa.offlineReceiptDisabledHint}
            </p>
          ) : null}
          {receiptError ? <p className="text-xs text-destructive">{receiptError}</p> : null}
          {editingPurchase?.receiptUrl && !removeExistingReceipt && !receiptFile ? (
            <div className="flex items-center justify-between rounded-md bg-muted px-3 py-2 text-xs">
              <span className="text-muted-foreground">{t.maintenance.receiptAttached}</span>
              <Button variant="ghost" size="sm" onClick={() => setRemoveExistingReceipt(true)}>
                {t.maintenance.removeReceipt}
              </Button>
            </div>
          ) : null}
          {removeExistingReceipt ? (
            <p className="text-xs text-muted-foreground">{t.maintenance.receiptWillRemove}</p>
          ) : null}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" onClick={onClose} disabled={isSubmitting}>
            {t.common.cancel}
          </Button>
          <Button type="submit" disabled={isSubmitting}>
            {isSubmitting
              ? t.common.saving
              : isEditing
                ? t.garage.saveChanges
                : t.expenses.savePartBtn}
          </Button>
        </div>
      </form>
    </>
  )
}

export function PartPurchaseFormDialog({
  open,
  onClose,
  maintenanceRecords,
  defaultCurrency,
  editingPurchase,
  onSubmit,
}: PartPurchaseFormDialogProps) {
  const isEditing = Boolean(editingPurchase)
  const { t } = useLanguage()

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={isEditing ? t.expenses.partFormEditTitle : t.expenses.partFormAddTitle}
      description={t.expenses.partFormDesc}
      className="max-w-xl"
    >
      {open ? (
        <PartPurchaseFormContent
          key={editingPurchase?.id ?? 'new-part-purchase'}
          maintenanceRecords={maintenanceRecords}
          defaultCurrency={defaultCurrency}
          editingPurchase={editingPurchase}
          onClose={onClose}
          onSubmit={onSubmit}
        />
      ) : null}
    </Dialog>
  )
}
