import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { EmployeeRole, TailorLevel } from '@/types'

const STYLE: Record<TailorLevel, string> = {
  junior: 'bg-warn-soft text-warn',
  experienced: 'bg-info-soft text-info',
  senior: 'bg-ok-soft text-ok',
}

export function LevelPill({ level }: { level: TailorLevel }) {
  const { t } = useTranslation('common')
  return (
    <span className={cn('inline-flex rounded-full px-2.5 py-0.5 text-xs font-extrabold', STYLE[level] ?? STYLE.junior)}>
      {t(`levels.${level}`)}
    </span>
  )
}

/** A station an employee works at */
export function RolePill({ role }: { role: EmployeeRole }) {
  const { t } = useTranslation('common')
  return (
    <span className="inline-flex rounded-md border bg-muted px-2 py-0.5 text-xs font-bold text-muted-foreground">
      {t(`roles.${role}`)}
    </span>
  )
}
