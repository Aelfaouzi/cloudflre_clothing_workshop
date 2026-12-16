import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ordersApi } from '@/lib/api'
import { QUERY_KEYS } from '@/lib/queryClient'
import { useAuthEnabled } from './useAuthEnabled'
import type { CreateOrderInput, OrderDetail } from '@/types'

export function useOrders() {
  const enabled = useAuthEnabled()
  return useQuery({ queryKey: QUERY_KEYS.orders, queryFn: ordersApi.list, enabled })
}

export function useOrder(id: string) {
  const enabled = useAuthEnabled()
  return useQuery({ queryKey: QUERY_KEYS.order(id), queryFn: () => ordersApi.get(id), enabled: enabled && !!id })
}

export function useCreateOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateOrderInput) => ordersApi.create(data),
    onSuccess: (order) => {
      qc.setQueryData(QUERY_KEYS.order(order.id), order)
      void qc.invalidateQueries({ queryKey: QUERY_KEYS.orders, exact: true })
    },
  })
}

export function useDeleteOrder() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => ordersApi.delete(id),
    onSuccess: (_, id) => {
      qc.removeQueries({ queryKey: QUERY_KEYS.order(id) })
      void qc.invalidateQueries({ queryKey: QUERY_KEYS.orders, exact: true })
    },
  })
}

/**
 * Saves one piece of work on an order. The server answers with the whole saved order,
 * which replaces the cached copy, so the page always shows what is really stored.
 */
export function useOrderAction(orderId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (save: () => Promise<OrderDetail>) => save(),
    onSuccess: (order) => {
      qc.setQueryData(QUERY_KEYS.order(orderId), order)
      void qc.invalidateQueries({ queryKey: QUERY_KEYS.orders, exact: true })
      // Cutting takes meters from stock; sewing changes the week's pay
      void qc.invalidateQueries({ queryKey: QUERY_KEYS.fabrics })
      void qc.invalidateQueries({ queryKey: QUERY_KEYS.payroll })
    },
  })
}
