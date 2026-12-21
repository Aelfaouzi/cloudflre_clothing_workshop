import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'
import { rolesOf, type EmployeeRole, type Tailor } from '@/types'

/**
 * Tap the people who worked on a batch. Nobody types a quantity per person:
 * the team shares the batch. People with the station's role come first; the others
 * (someone helping out at another station) are one tap away.
 */
export default function TeamPicker({
  employees,
  role,
  value,
  onChange,
  idPrefix,
  legend,
}: {
  employees: Tailor[]
  role: EmployeeRole | null
  value: string[]
  onChange: (ids: string[]) => void
  idPrefix: string
  /** Defaults to "Who worked on this batch" */
  legend?: string
}) {
  const { t } = useTranslation('common')
  const [showAll, setShowAll] = useState(false)
  const selected = new Set(value)

  const atStation = role ? employees.filter((e) => rolesOf(e).includes(role)) : employees
  const others = role ? employees.filter((e) => !rolesOf(e).includes(role)) : []
  // Someone picked from "others" stays visible even when the list is collapsed
  const shown = showAll ? [...atStation, ...others] : [...atStation, ...others.filter((e) => selected.has(e.id))]

  const toggle = (id: string) => onChange(selected.has(id) ? value.filter((v) => v !== id) : [...value, id])

  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-bold">
        {legend ?? t('team.whoWorked')}{' '}
        <span className="font-medium text-muted-foreground">
          {value.length > 0 ? t('team.selected', { n: value.length }) : t('team.optional')}
        </span>
      </legend>
      {employees.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('team.noEmployees')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {shown.map((e) => {
            const on = selected.has(e.id)
            return (
              <button
                key={e.id}
                id={`${idPrefix}-${e.id}`}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(e.id)}
                className={cn(
                  'inline-flex min-h-[44px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-bold transition-colors',
                  on ? 'border-primary bg-primary text-primary-foreground' : 'bg-card hover:bg-muted',
                )}
              >
                {on && <Check className="h-4 w-4" strokeWidth={3} />}
                {e.name}
              </button>
            )
          })}
          {others.length > 0 && (
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              className="min-h-[44px] rounded-full px-3 text-sm font-semibold text-primary underline-offset-2 hover:underline"
            >
              {showAll ? t('team.showStation') : t('team.showEveryone', { n: others.length })}
            </button>
          )}
          {value.length > 0 && (
            <button
              type="button"
              onClick={() => onChange([])}
              className="min-h-[44px] rounded-full px-3 text-sm font-semibold text-muted-foreground hover:text-foreground"
            >
              {t('team.clear')}
            </button>
          )}
        </div>
      )}
    </fieldset>
  )
}
