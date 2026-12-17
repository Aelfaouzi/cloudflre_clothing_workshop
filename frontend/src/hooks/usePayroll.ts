import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { payrollApi } from '@/lib/api'
import { QUERY_KEYS } from '@/lib/queryClient'
import { useAuthEnabled } from './useAuthEnabled'

/** `date` is any day of the wanted week (YYYY-MM-DD); empty means this week. */
export function usePayrollWeek(date: string) {
  const enabled = useAuthEnabled()
  return useQuery({
    queryKey: QUERY_KEYS.payrollWeek(date || 'current'),
    queryFn: () => payrollApi.week(date || undefined),
    enabled,
  })
}

export function usePayWeek() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (date: string) => payrollApi.pay(date || undefined),
    onSuccess: () => void qc.invalidateQueries({ queryKey: QUERY_KEYS.payroll }),
  })
}

export function useGiveAdvance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: payrollApi.giveAdvance,
    onSuccess: () => void qc.invalidateQueries({ queryKey: QUERY_KEYS.payroll }),
  })
}

export function useDeleteAdvance() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: payrollApi.deleteAdvance,
    onSuccess: () => void qc.invalidateQueries({ queryKey: QUERY_KEYS.payroll }),
  })
}
