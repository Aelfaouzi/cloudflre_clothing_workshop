import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { fmtMeters, fmtNum, parseNum } from '@/lib/format'
import { MODEL_TYPES, type CreateOrderInput, type ModelType, type OrderDetail } from '@/types'
import { FieldLabel, NumberField, SaveError, TextField } from './parts'
import { SizeGridEditor, draftFromLines, linesFromDraft, lineSum, newDraftLine, type DraftLine } from './SizeGrid'

interface FormState {
  storeName: string
  modelType: ModelType
  designName: string
  dueDate: string
  metersPerPiece: string
  notes: string
  lines: DraftLine[]
}

function initialState(order?: OrderDetail): FormState {
  if (order) {
    return {
      storeName: order.storeName,
      modelType: order.modelType,
      designName: order.designName,
      dueDate: order.dueDate ?? '',
      metersPerPiece: order.metersPerPiece ? String(order.metersPerPiece) : '',
      notes: order.notes ?? '',
      lines: draftFromLines(order.lines),
    }
  }
  return {
    storeName: '',
    modelType: 'JELABA',
    designName: '',
    dueDate: '',
    metersPerPiece: '',
    notes: '',
    lines: [newDraftLine()],
  }
}

/** Reads a half-filled form kept on this device, if any. */
function readDraft(key: string): FormState | null {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const parsed = JSON.parse(raw) as FormState
    return Array.isArray(parsed.lines) && parsed.lines.length > 0 ? parsed : null
  } catch {
    return null
  }
}

interface Props {
  order?: OrderDetail
  /** Keep the unsent form on this device under this key, so nothing typed is lost. */
  draftKey?: string
  submitLabel: (pieces: number) => string
  onSubmit: (input: CreateOrderInput) => Promise<void>
  onCancel?: () => void
  pending: boolean
  error: unknown
}

export default function OrderForm({ order, draftKey, submitLabel, onSubmit, onCancel, pending, error }: Props) {
  const { t } = useTranslation('common')
  const [form, setForm] = useState<FormState>(() => (draftKey && readDraft(draftKey)) || initialState(order))
  const [problem, setProblem] = useState<string | null>(null)

  useEffect(() => {
    if (!draftKey) return
    try {
      localStorage.setItem(draftKey, JSON.stringify(form))
    } catch {
      /* storage unavailable: the form still works, it just isn't kept */
    }
  }, [draftKey, form])

  const set = <K extends keyof FormState>(k: K, v: FormState[K]) => setForm((f) => ({ ...f, [k]: v }))

  const lines = linesFromDraft(form.lines)
  const pieces = lines.reduce((s, l) => s + lineSum(l.sizes), 0)
  const mpp = parseNum(form.metersPerPiece)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const names = lines.map((l) => l.color.toLowerCase())
    if (names.some((n) => !n) || new Set(names).size !== names.length) {
      setProblem(t('newOrder.errorColors'))
      return
    }
    if (pieces === 0) {
      setProblem(t('newOrder.errorEmpty'))
      return
    }
    setProblem(null)
    try {
      await onSubmit({
        storeName: form.storeName.trim(),
        modelType: form.modelType,
        designName: form.designName.trim(),
        dueDate: form.dueDate || null,
        metersPerPiece: mpp,
        notes: form.notes.trim() || null,
        lines,
      })
    } catch {
      return // shown through `error`; the draft stays so nothing is lost
    }
    if (draftKey) {
      try {
        localStorage.removeItem(draftKey)
      } catch {
        /* ignore */
      }
    }
  }

  const clear = () => {
    setForm(initialState(order))
    setProblem(null)
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="space-y-1.5">
          <FieldLabel htmlFor="of-store">{t('newOrder.store')} *</FieldLabel>
          <TextField
            id="of-store"
            required
            value={form.storeName}
            onChange={(e) => set('storeName', e.target.value)}
            placeholder={t('newOrder.storePlaceholder')}
          />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="of-model">{t('newOrder.model')}</FieldLabel>
          <select
            id="of-model"
            value={form.modelType}
            onChange={(e) => set('modelType', e.target.value as ModelType)}
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            {MODEL_TYPES.map((m) => (
              <option key={m} value={m}>{t(`models.${m}`)}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="of-design">{t('newOrder.design')} *</FieldLabel>
          <TextField
            id="of-design"
            required
            value={form.designName}
            onChange={(e) => set('designName', e.target.value)}
            placeholder={t('newOrder.designPlaceholder')}
          />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="of-due">{t('newOrder.due')}</FieldLabel>
          <TextField id="of-due" type="date" value={form.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="of-mpp">{t('newOrder.metersPerPiece')}</FieldLabel>
          <NumberField
            id="of-mpp"
            decimal
            value={form.metersPerPiece}
            onChange={(e) => set('metersPerPiece', e.target.value)}
            placeholder="2.10"
          />
        </div>
        <div className="space-y-1.5">
          <FieldLabel htmlFor="of-notes">{t('newOrder.notes')}</FieldLabel>
          <TextField id="of-notes" value={form.notes} onChange={(e) => set('notes', e.target.value)} />
        </div>
      </div>

      <div className="space-y-3">
        <h2 className="text-lg font-extrabold">{t('newOrder.grid')}</h2>
        <SizeGridEditor value={form.lines} onChange={(v) => set('lines', v)} />
        {mpp > 0 && pieces > 0 && (
          <p className="rounded-lg bg-secondary px-3 py-2 text-sm font-semibold text-secondary-foreground">
            {t('newOrder.fabricNeeded', { pieces: fmtNum(pieces), meters: fmtNum(mpp, 2), total: fmtMeters(pieces * mpp) })}
          </p>
        )}
      </div>

      {problem && <SaveError error={problem} />}
      <SaveError error={error} />

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {draftKey && (
          <p className="text-xs text-muted-foreground sm:me-auto">{t('newOrder.draftSaved')}</p>
        )}
        {draftKey && (
          <Button type="button" variant="outline" className="min-h-[48px]" onClick={clear}>
            {t('newOrder.clearDraft')}
          </Button>
        )}
        {onCancel && (
          <Button type="button" variant="outline" className="min-h-[48px]" onClick={onCancel}>
            {t('common.cancel')}
          </Button>
        )}
        <Button type="submit" className="min-h-[48px] px-6 text-base font-bold" disabled={pending}>
          {pending ? t('common.saving') : submitLabel(pieces)}
        </Button>
      </div>
    </form>
  )
}
