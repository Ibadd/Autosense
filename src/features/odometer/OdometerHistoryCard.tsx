import { useState } from 'react'
import { Gauge, Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  useCreateOdometerReading,
  useDeleteOdometerReading,
  useOdometerReadings,
  useUpdateOdometerReading,
} from '@/features/odometer/hooks'
import { OdometerFormDialog } from '@/features/odometer/OdometerFormDialog'
import {
  getLatestOdometerReading,
  sortOdometerReadingsDescending,
  type OdometerFormValues,
} from '@/features/odometer/validation'
import { useLanguage } from '@/features/preferences/useLanguage'
import { PendingSyncBadge } from '@/features/pwa/PendingSyncBadge'
import { usePwa } from '@/features/pwa/usePwa'
import { getErrorMessage } from '@/lib/errors'
import { formatDate, formatOdometer } from '@/lib/format'
import type { OdometerReading } from '@/types/domain'

interface OdometerHistoryCardProps {
  vehicleId: string
  limit?: number
}

export function OdometerHistoryCard({ vehicleId, limit }: OdometerHistoryCardProps) {
  const { language, t } = useLanguage()
  const { discardQueuedItem } = usePwa()
  const readingsQuery = useOdometerReadings(vehicleId)
  const readings = readingsQuery.data ?? []
  const { isLoading, error } = readingsQuery
  const createReading = useCreateOdometerReading(vehicleId)
  const updateReading = useUpdateOdometerReading(vehicleId)
  const deleteReading = useDeleteOdometerReading(vehicleId)

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingReading, setEditingReading] = useState<OdometerReading | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [deleteError, setDeleteError] = useState<string | null>(null)

  const sortedReadings = sortOdometerReadingsDescending(readings)
  const visibleReadings = limit ? sortedReadings.slice(0, limit) : sortedReadings
  const latest = getLatestOdometerReading(readings)

  const openCreate = () => {
    setEditingReading(null)
    setDialogOpen(true)
  }

  const openEdit = (reading: OdometerReading) => {
    setEditingReading(reading)
    setDialogOpen(true)
  }

  const handleSubmit = async (values: OdometerFormValues) => {
    if (editingReading) {
      await updateReading.mutateAsync({ readingId: editingReading.id, values })
    } else {
      await createReading.mutateAsync(values)
    }
  }

  const handleDelete = async (reading: OdometerReading) => {
    setDeleteError(null)
    setDeletingId(reading.id)
    try {
      if (reading.offlineMutationId) {
        await discardQueuedItem(reading.offlineMutationId)
      } else {
        await deleteReading.mutateAsync(reading.id)
      }
    } catch (err) {
      setDeleteError(getErrorMessage(err, 'Unable to delete odometer reading.'))
    } finally {
      setDeletingId(null)
    }
  }

  return (
    <>
      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>{t.odometer.title}</CardTitle>
            <CardDescription className="tabular-nums">
              {latest
                ? `${t.odometer.latestReadingPrefix} ${formatOdometer(latest.odometerKm, language)} ${t.odometer.onDate} ${formatDate(latest.readingDate, language)}`
                : t.odometer.noReadingsYet}
            </CardDescription>
          </div>
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" aria-hidden="true" />
            {t.odometer.updateOdometer}
          </Button>
        </CardHeader>

        <CardContent>
          {error ? (
            <Alert
              variant="destructive"
              className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
            >
              <span>{getErrorMessage(error, 'Failed to load odometer readings.')}</span>
              <Button variant="outline" size="sm" onClick={() => void readingsQuery.refetch()}>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                {t.common.retry}
              </Button>
            </Alert>
          ) : null}

          {deleteError ? (
            <Alert variant="destructive" className="mb-4">
              {deleteError}
            </Alert>
          ) : null}

          {isLoading ? (
            <p className="py-6 text-sm text-muted-foreground">{t.odometer.loading}</p>
          ) : visibleReadings.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-md border border-dashed border-border px-4 py-8 text-center">
              <Gauge className="mb-2 h-6 w-6 text-muted-foreground" aria-hidden="true" />
              <p className="text-sm font-medium text-foreground">{t.odometer.emptyTitle}</p>
              <p className="mt-1 max-w-sm text-xs text-muted-foreground">{t.odometer.emptyDesc}</p>
            </div>
          ) : (
            <>
              {/* Mobile stacked cards */}
              <div className="divide-y divide-border/60 md:hidden">
                {visibleReadings.map((reading) => (
                  <div
                    key={reading.id}
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-foreground tabular-nums">
                          {formatOdometer(reading.odometerKm, language)}
                        </span>
                        <Badge variant="secondary">{reading.source.replace('_', ' ')}</Badge>
                        <PendingSyncBadge status={reading.pendingSyncStatus} />
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {formatDate(reading.readingDate, language)}
                      </p>
                      {reading.notes ? (
                        <p className="text-xs text-muted-foreground">{reading.notes}</p>
                      ) : null}
                    </div>
                    <div className="inline-flex shrink-0 items-center gap-1">
                      {!reading.offlineMutationId ? (
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`${t.common.edit} ${formatDate(reading.readingDate, language)}`}
                          onClick={() => openEdit(reading)}
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      ) : null}
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`${t.common.delete} ${formatDate(reading.readingDate, language)}`}
                        disabled={deletingId === reading.id}
                        onClick={() => void handleDelete(reading)}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-destructive" />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop table */}
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-border text-xs text-muted-foreground">
                      <th className="pb-2 pr-4 font-medium">{t.odometer.date}</th>
                      <th className="pb-2 pr-4 font-medium">{t.odometer.odometer}</th>
                      <th className="pb-2 pr-4 font-medium">{t.odometer.source}</th>
                      <th className="pb-2 pr-4 font-medium">{t.odometer.notes}</th>
                      <th className="pb-2 text-right font-medium">{t.odometer.actions}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/60">
                    {visibleReadings.map((reading) => (
                      <tr
                        key={reading.id}
                        className="align-middle transition-colors duration-150 hover:bg-muted/35"
                      >
                        <td className="py-2.5 pr-4 whitespace-nowrap text-foreground tabular-nums">
                          {formatDate(reading.readingDate, language)}
                        </td>
                        <td className="py-2.5 pr-4 whitespace-nowrap font-medium text-foreground tabular-nums">
                          {formatOdometer(reading.odometerKm, language)}
                        </td>
                        <td className="py-2.5 pr-4 whitespace-nowrap">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant="secondary">{reading.source.replace('_', ' ')}</Badge>
                            <PendingSyncBadge status={reading.pendingSyncStatus} />
                          </div>
                        </td>
                        <td className="py-2.5 pr-4 text-muted-foreground">
                          {reading.notes ?? '—'}
                        </td>
                        <td className="py-2.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            {!reading.offlineMutationId ? (
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`${t.common.edit} ${formatDate(reading.readingDate, language)}`}
                                onClick={() => openEdit(reading)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            ) : null}
                            <Button
                              variant="ghost"
                              size="icon"
                              aria-label={`${t.common.delete} ${formatDate(reading.readingDate, language)}`}
                              disabled={deletingId === reading.id}
                              onClick={() => void handleDelete(reading)}
                            >
                              <Trash2 className="h-3.5 w-3.5 text-destructive" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <OdometerFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        existingReadings={readings}
        editingReading={editingReading}
        onSubmit={handleSubmit}
      />
    </>
  )
}
