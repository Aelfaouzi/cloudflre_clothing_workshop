import { useTranslation } from 'react-i18next'
import { Plus, Trash2 } from 'lucide-react'
import { fmtNum, parseNum } from '@/lib/format'
import { cn } from '@/lib/utils'
import { SIZES, type OrderLine, type Size } from '@/types'
import { NumberField, tableCls } from './parts'

export interface DraftLine {
  key: string
  color: string
  sizes: Record<Size, string>
}

const emptySizes = (): Record<Size, string> => Object.fromEntries(SIZES.map((s) => [s, ''])) as Record<Size, string>

export function newDraftLine(color = ''): DraftLine {
  return { key: Math.random().toString(36).slice(2), color, sizes: emptySizes() }
}

export function draftFromLines(lines: OrderLine[]): DraftLine[] {
  return lines.map((l) => ({
    ...newDraftLine(l.color),
    sizes: Object.fromEntries(SIZES.map((s) => [s, l.sizes[s] ? String(l.sizes[s]) : ''])) as Record<Size, string>,
  }))
}

export function linesFromDraft(draft: DraftLine[]): OrderLine[] {
  return draft.map((d) => ({
    color: d.color.trim(),
    sizes: Object.fromEntries(
      SIZES.map((s) => [s, Math.max(0, Math.round(parseNum(d.sizes[s])))]).filter(([, n]) => (n as number) > 0),
    ),
  }))
}

export function lineSum(sizes: Partial<Record<Size, number>>): number {
  return SIZES.reduce((s, k) => s + (sizes[k] ?? 0), 0)
}

/** Editable color × size grid used by "New order" and "Edit order". */
export function SizeGridEditor({ value, onChange }: { value: DraftLine[]; onChange: (v: DraftLine[]) => void }) {
  const { t } = useTranslation('common')
  const lines = linesFromDraft(value)
  const sizeTotals = SIZES.map((s) => lines.reduce((sum, l) => sum + (l.sizes[s] ?? 0), 0))
  const grand = lines.reduce((s, l) => s + lineSum(l.sizes), 0)

  const update = (key: string, patch: Partial<DraftLine>) =>
    onChange(value.map((d) => (d.key === key ? { ...d, ...patch } : d)))

  return (
    <div className="space-y-3">
      <div className={tableCls.wrap}>
        <table className={cn(tableCls.table, 'min-w-[720px]')}>
          <thead>
            <tr>
              <th scope="col" className={cn(tableCls.th, 'w-44')}>{t('newOrder.color')}</th>
              {SIZES.map((s) => (
                <th key={s} scope="col" className={cn(tableCls.th, 'text-center')}>{s}</th>
              ))}
              <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('newOrder.total')}</th>
              <th scope="col" className={cn(tableCls.th, 'w-12')}><span className="sr-only">{t('common.actions')}</span></th>
            </tr>
          </thead>
          <tbody>
            {value.map((d, i) => (
              <tr key={d.key}>
                <td className={tableCls.td}>
                  <input
                    value={d.color}
                    onChange={(e) => update(d.key, { color: e.target.value })}
                    placeholder={t('newOrder.colorPlaceholder')}
                    aria-label={`${t('newOrder.color')} ${i + 1}`}
                    className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  />
                </td>
                {SIZES.map((s) => (
                  <td key={s} className={cn(tableCls.td, 'px-1.5')}>
                    <NumberField
                      value={d.sizes[s]}
                      onChange={(e) => update(d.key, { sizes: { ...d.sizes, [s]: e.target.value } })}
                      aria-label={`${d.color || t('newOrder.color')} ${s}`}
                      className="px-2 text-center"
                      placeholder="0"
                    />
                  </td>
                ))}
                <td className={cn(tableCls.td, 'text-end text-base font-extrabold tabular')}>{fmtNum(lineSum(lines[i]?.sizes ?? {}))}</td>
                <td className={cn(tableCls.td, 'px-1')}>
                  <button
                    type="button"
                    onClick={() => onChange(value.filter((x) => x.key !== d.key))}
                    disabled={value.length === 1}
                    aria-label={t('newOrder.removeColor', { color: d.color || i + 1 })}
                    className="flex h-11 w-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-danger-soft hover:text-danger disabled:opacity-30"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <th scope="row" className={cn(tableCls.tfoot, 'text-start')}>{t('newOrder.allColors')}</th>
              {sizeTotals.map((n, i) => (
                <td key={SIZES[i]} className={cn(tableCls.tfoot, 'text-center tabular')}>{fmtNum(n)}</td>
              ))}
              <td className={cn(tableCls.tfoot, 'text-end text-base tabular')}>{fmtNum(grand)}</td>
              <td className={tableCls.tfoot} />
            </tr>
          </tfoot>
        </table>
      </div>
      <button
        type="button"
        onClick={() => onChange([...value, newDraftLine()])}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-lg border border-input bg-card px-4 text-sm font-bold hover:bg-muted"
      >
        <Plus className="h-4 w-4" />
        {t('newOrder.addColor')}
      </button>
    </div>
  )
}

/** Read-only color × size table (step 2 of an order). */
export function SizeGridView({ lines }: { lines: OrderLine[] }) {
  const { t } = useTranslation('common')
  const sizeTotals = SIZES.map((s) => lines.reduce((sum, l) => sum + (l.sizes[s] ?? 0), 0))
  return (
    <div className={tableCls.wrap}>
      <table className={cn(tableCls.table, 'min-w-[560px]')}>
        <thead>
          <tr>
            <th scope="col" className={tableCls.th}>{t('newOrder.color')}</th>
            {SIZES.map((s) => (
              <th key={s} scope="col" className={cn(tableCls.th, 'text-end')}>{s}</th>
            ))}
            <th scope="col" className={cn(tableCls.th, 'text-end')}>{t('newOrder.total')}</th>
          </tr>
        </thead>
        <tbody>
          {lines.map((l) => (
            <tr key={l.color}>
              <th scope="row" className={cn(tableCls.td, 'text-start font-bold')}>{l.color}</th>
              {SIZES.map((s) => (
                <td key={s} className={cn(tableCls.td, 'text-end tabular', !l.sizes[s] && 'text-muted-foreground')}>
                  {l.sizes[s] ? fmtNum(l.sizes[s]!) : '—'}
                </td>
              ))}
              <td className={cn(tableCls.td, 'text-end font-extrabold tabular')}>{fmtNum(lineSum(l.sizes))}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" className={cn(tableCls.tfoot, 'text-start')}>{t('newOrder.allColors')}</th>
            {sizeTotals.map((n, i) => (
              <td key={SIZES[i]} className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(n)}</td>
            ))}
            <td className={cn(tableCls.tfoot, 'text-end tabular')}>{fmtNum(sizeTotals.reduce((a, b) => a + b, 0))}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  )
}
