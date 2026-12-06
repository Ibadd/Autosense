import { useRef, useState } from 'react'
import { BookmarkPlus, CheckSquare, Download, Trash2, Upload } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Dialog } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLanguage } from '@/features/preferences/useLanguage'
import {
  useApplyMaintenanceTemplate,
  useCreateMaintenanceTemplate,
  useDeleteMaintenanceTemplate,
  useMaintenanceTemplates,
} from '@/features/templates/hooks'
import { getErrorMessage } from '@/lib/errors'
import {
  BLANK_STARTER_TEMPLATE_ITEMS,
  buildTemplateItemsFromSchedules,
  parseTemplateJson,
  serializeTemplateJson,
} from '@/lib/templates'
import type {
  MaintenanceSchedule,
  MaintenanceTemplate,
  MaintenanceTemplateItem,
  Vehicle,
} from '@/types/domain'

interface TemplatesDialogProps {
  open: boolean
  onClose: () => void
  vehicle: Vehicle
  schedules: MaintenanceSchedule[]
}

interface EditableDraftItem extends MaintenanceTemplateItem {
  selected: boolean
  intervalKmText: string
  intervalMonthsText: string
}

function toDraftItems(items: ReadonlyArray<MaintenanceTemplateItem>): EditableDraftItem[] {
  return items.map((item) => ({
    ...item,
    selected: true,
    intervalKmText: item.intervalKm !== null ? String(item.intervalKm) : '',
    intervalMonthsText: item.intervalMonths !== null ? String(item.intervalMonths) : '',
  }))
}

function parseOptionalPosInt(text: string): number | null {
  const trimmed = text.trim()
  if (!trimmed) return null
  const num = Number(trimmed)
  if (!Number.isInteger(num) || num <= 0) return null
  return num
}

export function TemplatesDialog({
  open,
  onClose,
  vehicle,
  schedules,
}: TemplatesDialogProps) {
  const { t } = useLanguage()
  const { data: savedTemplates = [], isLoading } = useMaintenanceTemplates()
  const createTemplate = useCreateMaintenanceTemplate()
  const deleteTemplate = useDeleteMaintenanceTemplate()
  const applyTemplate = useApplyMaintenanceTemplate(vehicle.id)

  const [tab, setTab] = useState<'apply' | 'save'>('apply')
  const [selectedSourceId, setSelectedSourceId] = useState<string>('blank_starter')
  const [draftItems, setDraftItems] = useState<EditableDraftItem[]>(() =>
    toDraftItems(BLANK_STARTER_TEMPLATE_ITEMS),
  )
  const [activeSourceRef, setActiveSourceRef] = useState<string>(
    'User-entered checklist (verify intervals against your owner’s manual)',
  )
  const [verifiedChecked, setVerifiedChecked] = useState(false)
  const [applyError, setApplyError] = useState<string | null>(null)
  const [applySuccess, setApplySuccess] = useState<string | null>(null)

  // Save current schedules form
  const [tplName, setTplName] = useState(
    `${vehicle.make} ${vehicle.model}${vehicle.modelYear ? ` ${vehicle.modelYear}` : ''}`,
  )
  const [tplYearRange, setTplYearRange] = useState(
    vehicle.modelYear ? String(vehicle.modelYear) : '',
  )
  const [tplSourceRef, setTplSourceRef] = useState('')
  const [saveError, setSaveError] = useState<string | null>(null)
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const selectTemplateSource = (id: string) => {
    setSelectedSourceId(id)
    setVerifiedChecked(false)
    setApplyError(null)
    setApplySuccess(null)
    if (id === 'blank_starter') {
      setDraftItems(toDraftItems(BLANK_STARTER_TEMPLATE_ITEMS))
      setActiveSourceRef(
        'User-entered checklist (verify intervals against your owner’s manual)',
      )
      return
    }
    const found = savedTemplates.find((tpl) => tpl.id === id)
    if (found) {
      setDraftItems(toDraftItems(found.items))
      setActiveSourceRef(found.sourceReference)
    }
  }

  const handleImportJson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setApplyError(null)
    setApplySuccess(null)
    try {
      const text = await file.text()
      const parsed = parseTemplateJson(text)
      setSelectedSourceId('imported_json')
      setDraftItems(toDraftItems(parsed.items))
      setActiveSourceRef(parsed.sourceReference)
      setVerifiedChecked(false)
    } catch (err) {
      setApplyError(getErrorMessage(err, 'Unable to import template JSON.'))
    }
  }

  const handleExportTemplate = (tpl: MaintenanceTemplate) => {
    const json = serializeTemplateJson(tpl)
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${tpl.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'autosense-template'}.json`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }

  const handleApplySelected = async () => {
    setApplyError(null)
    setApplySuccess(null)
    const chosen = draftItems.filter((item) => item.selected)
    if (chosen.length === 0) {
      setApplyError(t.phase6.templatesSelectAtLeastOne)
      return
    }
    if (!verifiedChecked) {
      setApplyError(t.phase6.templatesVerifyRequired)
      return
    }

    const existingNames = new Set(schedules.map((s) => s.itemName.trim().toLowerCase()))
    const itemsToInsert: MaintenanceTemplateItem[] = []
    for (const item of chosen) {
      if (existingNames.has(item.itemName.trim().toLowerCase())) continue
      itemsToInsert.push({
        itemName: item.itemName,
        category: item.category,
        intervalKm: parseOptionalPosInt(item.intervalKmText),
        intervalMonths: parseOptionalPosInt(item.intervalMonthsText),
        dueSoonThresholdKm: item.dueSoonThresholdKm,
        dueSoonThresholdDays: item.dueSoonThresholdDays,
        scheduleSourceNote: item.scheduleSourceNote ?? activeSourceRef,
      })
    }

    if (itemsToInsert.length === 0) {
      setApplyError(t.phase6.templatesAllExist)
      return
    }

    try {
      const count = await applyTemplate.mutateAsync({
        items: itemsToInsert,
        sourceReference: activeSourceRef,
      })
      setApplySuccess(`${count} ${t.phase6.templatesAppliedNotice}`)
    } catch (err) {
      setApplyError(getErrorMessage(err, 'Unable to apply template.'))
    }
  }

  const handleSaveCurrentAsTemplate = async (event: React.FormEvent) => {
    event.preventDefault()
    setSaveError(null)
    setSaveSuccess(null)

    if (schedules.length === 0) {
      setSaveError(t.phase6.templatesNoSchedulesToSave)
      return
    }
    if (!tplName.trim()) {
      setSaveError(t.phase6.templatesNameRequired)
      return
    }
    if (!tplSourceRef.trim()) {
      setSaveError(t.phase6.templatesSourceRequired)
      return
    }

    try {
      await createTemplate.mutateAsync({
        name: tplName.trim(),
        vehicleMake: vehicle.make,
        vehicleModel: vehicle.model,
        yearRange: tplYearRange.trim() || null,
        engineNotes: vehicle.engine,
        sourceReference: tplSourceRef.trim(),
        items: buildTemplateItemsFromSchedules(schedules),
      })
      setSaveSuccess(t.phase6.templatesSavedNotice)
      setTplSourceRef('')
    } catch (err) {
      setSaveError(getErrorMessage(err, 'Unable to save maintenance template.'))
    }
  }

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={t.phase6.templatesTitle}
      description={t.phase6.templatesDesc}
    >
      <div className="space-y-4">
        <div className="flex flex-wrap gap-2 border-b border-border pb-3">
          <Button
            size="sm"
            variant={tab === 'apply' ? 'default' : 'ghost'}
            onClick={() => setTab('apply')}
          >
            <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
            {t.phase6.templatesApplyTab}
          </Button>
          <Button
            size="sm"
            variant={tab === 'save' ? 'default' : 'ghost'}
            onClick={() => setTab('save')}
          >
            <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
            {t.phase6.templatesSaveTab} ({savedTemplates.length})
          </Button>
        </div>

        {tab === 'apply' ? (
          <div className="space-y-4">
            <Alert variant="warning">{t.phase6.templatesSafetyNotice}</Alert>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Button
                  size="sm"
                  variant={selectedSourceId === 'blank_starter' ? 'default' : 'outline'}
                  onClick={() => selectTemplateSource('blank_starter')}
                >
                  {t.phase6.blankStarterLabel}
                </Button>
                {savedTemplates.map((tpl) => (
                  <Button
                    key={tpl.id}
                    size="sm"
                    variant={selectedSourceId === tpl.id ? 'default' : 'outline'}
                    onClick={() => selectTemplateSource(tpl.id)}
                  >
                    {tpl.name} ({tpl.items.length})
                  </Button>
                ))}
              </div>

              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json,.json"
                  className="hidden"
                  onChange={(e) => void handleImportJson(e)}
                />
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  {t.phase6.importJsonBtn}
                </Button>
              </div>
            </div>

            <div className="rounded-md border border-border bg-muted/20 px-3 py-2 text-xs">
              <span className="font-medium text-foreground">{t.phase6.sourceRefLabel}: </span>
              <span className="text-muted-foreground">{activeSourceRef}</span>
            </div>

            <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
              {draftItems.map((item, idx) => (
                <div
                  key={`${item.itemName}-${idx}`}
                  className="grid gap-2 rounded-md border border-border p-2.5 text-xs sm:grid-cols-[1fr_92px_92px] sm:items-center"
                >
                  <label className="flex items-center gap-2 font-medium text-foreground">
                    <input
                      type="checkbox"
                      className="h-4 w-4 rounded border-input"
                      checked={item.selected}
                      onChange={(e) => {
                        const checked = e.target.checked
                        setDraftItems((prev) =>
                          prev.map((row, i) => (i === idx ? { ...row, selected: checked } : row)),
                        )
                      }}
                    />
                    <span className="truncate">{item.itemName}</span>
                    {item.category ? (
                      <Badge variant="outline" className="hidden sm:inline-flex">
                        {item.category}
                      </Badge>
                    ) : null}
                  </label>

                  <Input
                    aria-label={`${item.itemName} km interval`}
                    className="h-8 text-xs"
                    inputMode="numeric"
                    placeholder="km"
                    value={item.intervalKmText}
                    onChange={(e) => {
                      const val = e.target.value
                      setDraftItems((prev) =>
                        prev.map((row, i) => (i === idx ? { ...row, intervalKmText: val } : row)),
                      )
                    }}
                  />

                  <Input
                    aria-label={`${item.itemName} months interval`}
                    className="h-8 text-xs"
                    inputMode="numeric"
                    placeholder={t.phase6.monthsPlaceholder}
                    value={item.intervalMonthsText}
                    onChange={(e) => {
                      const val = e.target.value
                      setDraftItems((prev) =>
                        prev.map((row, i) =>
                          i === idx ? { ...row, intervalMonthsText: val } : row,
                        ),
                      )
                    }}
                  />
                </div>
              ))}
            </div>

            <label className="flex items-start gap-2 rounded-md border border-border bg-muted/20 p-2.5 text-xs text-foreground">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-input"
                checked={verifiedChecked}
                onChange={(e) => setVerifiedChecked(e.target.checked)}
              />
              <span>{t.phase6.templatesVerifyCheckbox}</span>
            </label>

            {applyError ? <Alert variant="destructive">{applyError}</Alert> : null}
            {applySuccess ? <Alert variant="success">{applySuccess}</Alert> : null}

            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={onClose}>
                {t.common.close}
              </Button>
              <Button
                disabled={applyTemplate.isPending || !verifiedChecked}
                onClick={() => void handleApplySelected()}
              >
                {applyTemplate.isPending ? t.common.saving : t.phase6.applySelectedBtn}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            <form onSubmit={(e) => void handleSaveCurrentAsTemplate(e)} className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="tpl-name">{t.phase6.templateNameLabel}</Label>
                  <Input
                    id="tpl-name"
                    value={tplName}
                    onChange={(e) => setTplName(e.target.value)}
                    placeholder="e.g. Honda Civic 1.5T Severe Service"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="tpl-year">{t.phase6.yearRangeLabel}</Label>
                  <Input
                    id="tpl-year"
                    value={tplYearRange}
                    onChange={(e) => setTplYearRange(e.target.value)}
                    placeholder="e.g. 2016-2021"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <Label htmlFor="tpl-source">{t.phase6.sourceRefLabel}</Label>
                <Input
                  id="tpl-source"
                  value={tplSourceRef}
                  onChange={(e) => setTplSourceRef(e.target.value)}
                  placeholder={t.phase6.sourceRefPlaceholder}
                />
              </div>

              {saveError ? <Alert variant="destructive">{saveError}</Alert> : null}
              {saveSuccess ? <Alert variant="success">{saveSuccess}</Alert> : null}

              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">
                  {schedules.length} {t.phase6.schedulesWillBeSnapshotted}
                </span>
                <Button type="submit" size="sm" disabled={createTemplate.isPending}>
                  <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {createTemplate.isPending ? t.common.saving : t.phase6.saveTemplateBtn}
                </Button>
              </div>
            </form>

            <div className="border-t border-border pt-3">
              <p className="mb-2 text-xs font-semibold text-foreground">
                {t.phase6.savedTemplatesHeading}
              </p>
              {isLoading ? (
                <p className="text-xs text-muted-foreground">{t.common.loading}</p>
              ) : savedTemplates.length === 0 ? (
                <p className="text-xs text-muted-foreground">{t.phase6.noSavedTemplates}</p>
              ) : (
                <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border text-xs">
                  {savedTemplates.map((tpl) => (
                    <li
                      key={tpl.id}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-medium text-foreground">{tpl.name}</p>
                        <p className="truncate text-[11px] text-muted-foreground">
                          {tpl.items.length} items · {tpl.sourceReference}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Export ${tpl.name}`}
                          onClick={() => handleExportTemplate(tpl)}
                        >
                          <Download className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          aria-label={`Delete ${tpl.name}`}
                          onClick={() => void deleteTemplate.mutateAsync(tpl.id)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                        </Button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>
    </Dialog>
  )
}
