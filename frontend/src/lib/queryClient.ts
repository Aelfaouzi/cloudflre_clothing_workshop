import { QueryClient } from '@tanstack/react-query'

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      retry: 1,
      refetchOnWindowFocus: true,
    },
    mutations: {
      retry: 0,
    },
  },
})

export const QUERY_KEYS = {
  fabrics: ['fabrics'] as const,
  fabric: (id: string) => ['fabrics', id] as const,
  lowStock: ['fabrics', 'low-stock'] as const,
  tailors: ['tailors'] as const,
  tailor: (id: string) => ['tailors', id] as const,
  designs: ['designs'] as const,
  orders: ['orders'] as const,
  order: (id: string) => ['orders', id] as const,
  payroll: ['payroll'] as const,
  payrollWeek: (date: string) => ['payroll', date] as const,
}
