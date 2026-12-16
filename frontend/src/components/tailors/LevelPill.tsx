import { useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'
import type { TailorLevel } from '@/types'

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
