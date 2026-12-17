import { cn } from '@/lib/utils'

export default function BrandMark({ className, small }: { className?: string; small?: boolean }) {
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <div
        className={cn(
          'flex shrink-0 items-center justify-center rounded-lg bg-sidebar-brand font-extrabold text-white',
          small ? 'h-8 w-8 text-xs' : 'h-9 w-9 text-sm',
        )}
        aria-hidden="true"
      >
        MF
      </div>
      <span className={cn('font-extrabold text-sidebar-accent', small ? 'text-sm' : 'text-base')} dir="ltr">
        Mansoujat Faouzi
      </span>
    </div>
  )
}
