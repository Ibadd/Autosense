import type { Database } from '@/lib/database.types'
import { toError } from '@/lib/errors'
import { requireSupabase } from '@/lib/supabase'
import { validateReceiptFile } from '@/features/maintenance/schemas'
import type { PartPurchaseFormValues } from '@/features/part-purchases/schemas'
import type { PartPurchase } from '@/types/domain'

type PartPurchaseRow = Database['public']['Tables']['part_purchases']['Row']

const RECEIPTS_BUCKET = 'receipts'

export function mapPartPurchaseRow(row: PartPurchaseRow): PartPurchase {
  return {
    id: row.id,
    userId: row.user_id,
    vehicleId: row.vehicle_id,
    itemName: row.item_name,
    category: row.category,
    purchaseDate: row.purchase_date,
    quantity: Number(row.quantity),
    unitPrice: Number(row.unit_price),
    totalCost: Number(row.total_cost),
    currencyCode: row.currency_code,
    vendorOrStore: row.vendor_or_store,
    brandOrPartNumber: row.brand_or_part_number,
    notes: row.notes,
    receiptUrl: row.receipt_url,
    linkedServiceRecordId: row.linked_service_record_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }
}

function sanitizeFilename(name: string): string {
  const cleaned = name.replace(/[^a-zA-Z0-9._-]/g, '_').replace(/_+/g, '_')
  return cleaned.slice(0, 80) || 'receipt'
}

async function uploadPartReceiptFile(
  userId: string,
  vehicleId: string,
  purchaseId: string,
  file: File,
): Promise<string> {
  const validationError = validateReceiptFile(file)
  if (validationError) {
    throw new Error(validationError)
  }

  const supabase = requireSupabase()
  const path = `${userId}/${vehicleId}/part-purchases/${purchaseId}/${Date.now()}-${sanitizeFilename(file.name)}`
  const { error } = await supabase.storage.from(RECEIPTS_BUCKET).upload(path, file, {
    contentType: file.type,
    upsert: false,
  })
  if (error) throw toError(error, 'Failed to upload purchase receipt.')
  return path
}

async function removePartReceiptFile(path: string | null | undefined): Promise<void> {
  if (!path) return
  const supabase = requireSupabase()
  await supabase.storage.from(RECEIPTS_BUCKET).remove([path])
}

export async function getPartPurchaseReceiptSignedUrl(path: string): Promise<string> {
  const supabase = requireSupabase()
  const { data, error } = await supabase.storage.from(RECEIPTS_BUCKET).createSignedUrl(path, 300)
  if (error) throw toError(error, 'Unable to open purchase receipt.')
  return data.signedUrl
}

export async function listPartPurchases(vehicleId: string): Promise<PartPurchase[]> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('part_purchases')
    .select('*')
    .eq('vehicle_id', vehicleId)
    .order('purchase_date', { ascending: false })
    .order('created_at', { ascending: false })

  if (error) throw toError(error, 'Unable to load self-purchased items.')
  return (data ?? []).map(mapPartPurchaseRow)
}

export async function createPartPurchase(
  userId: string,
  vehicleId: string,
  values: PartPurchaseFormValues,
  receiptFile?: File | null,
): Promise<PartPurchase> {
  const supabase = requireSupabase()
  const { data, error } = await supabase
    .from('part_purchases')
    .insert({
      user_id: userId,
      vehicle_id: vehicleId,
      item_name: values.itemName,
      category: values.category,
      purchase_date: values.purchaseDate,
      quantity: values.quantity,
      unit_price: values.unitPrice,
      total_cost: values.totalCost,
      currency_code: values.currencyCode,
      vendor_or_store: values.vendorOrStore ?? null,
      brand_or_part_number: values.brandOrPartNumber ?? null,
      notes: values.notes ?? null,
      linked_service_record_id: values.linkedServiceRecordId ?? null,
    })
    .select('*')
    .single()

  if (error) throw toError(error, 'Unable to save self-purchased item.')
  let purchase = mapPartPurchaseRow(data)

  if (receiptFile) {
    const receiptPath = await uploadPartReceiptFile(userId, vehicleId, purchase.id, receiptFile)
    const { data: updated, error: updateError } = await supabase
      .from('part_purchases')
      .update({ receipt_url: receiptPath })
      .eq('id', purchase.id)
      .select('*')
      .single()

    if (updateError) {
      await removePartReceiptFile(receiptPath)
      throw toError(updateError, 'Failed to attach uploaded receipt.')
    }
    purchase = mapPartPurchaseRow(updated)
  }

  return purchase
}

export async function updatePartPurchase(
  userId: string,
  existing: PartPurchase,
  values: PartPurchaseFormValues,
  options?: { receiptFile?: File | null; removeExistingReceipt?: boolean },
): Promise<PartPurchase> {
  const supabase = requireSupabase()

  let nextReceiptPath = existing.receiptUrl
  let uploadedNewPath: string | null = null

  if (options?.receiptFile) {
    uploadedNewPath = await uploadPartReceiptFile(
      userId,
      existing.vehicleId,
      existing.id,
      options.receiptFile,
    )
    nextReceiptPath = uploadedNewPath
  } else if (options?.removeExistingReceipt) {
    nextReceiptPath = null
  }

  const { data, error } = await supabase
    .from('part_purchases')
    .update({
      item_name: values.itemName,
      category: values.category,
      purchase_date: values.purchaseDate,
      quantity: values.quantity,
      unit_price: values.unitPrice,
      total_cost: values.totalCost,
      currency_code: values.currencyCode,
      vendor_or_store: values.vendorOrStore ?? null,
      brand_or_part_number: values.brandOrPartNumber ?? null,
      notes: values.notes ?? null,
      receipt_url: nextReceiptPath,
      linked_service_record_id: values.linkedServiceRecordId ?? null,
    })
    .eq('id', existing.id)
    .select('*')
    .single()

  if (error) {
    if (uploadedNewPath) {
      await removePartReceiptFile(uploadedNewPath)
    }
    throw toError(error, 'Unable to update self-purchased item.')
  }

  if (
    existing.receiptUrl &&
    (uploadedNewPath || options?.removeExistingReceipt) &&
    existing.receiptUrl !== nextReceiptPath
  ) {
    await removePartReceiptFile(existing.receiptUrl)
  }

  return mapPartPurchaseRow(data)
}

export async function deletePartPurchase(purchase: PartPurchase): Promise<void> {
  const supabase = requireSupabase()
  const { error } = await supabase.from('part_purchases').delete().eq('id', purchase.id)
  if (error) throw toError(error, 'Unable to delete self-purchased item.')
  if (purchase.receiptUrl) {
    await removePartReceiptFile(purchase.receiptUrl)
  }
}
