import type {
  Fabric,
  Tailor,
  Design,
  CreateFabricInput,
  UpdateFabricInput,
  CreateTailorInput,
  UpdateTailorInput,
  OrderListItem,
  OrderDetail,
  CreateOrderInput,
  UpdateOrderInput,
  SaveFabricInput,
  SaveCuttingInput,
  LogProgressInput,
  CostInput,
  DeliveryInput,
  PayrollWeek,
  ApiResponse,
} from '@/types'

const BASE_URL = import.meta.env.VITE_API_URL ?? ''

let getTokenFn: (() => Promise<string | null>) | null = null

export function setAuthTokenGetter(fn: () => Promise<string | null>) {
  getTokenFn = fn
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const token = getTokenFn ? await getTokenFn() : null

  const res = await fetch(`${BASE_URL}/api${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers ?? {}),
    },
  })

  // 204 No Content — DELETE endpoints return an empty body
  if (res.status === 204) {
    return undefined as T
  }

  const body = await res.json() as ApiResponse<T> | { success: false; error: { message: string; code: string } }

  if (!res.ok || !body.success) {
    const errBody = body as { success: false; error: { message: string; code: string } }
    throw new Error(errBody.error?.message ?? `Request failed: ${res.status}`)
  }

  return (body as ApiResponse<T>).data
}

// Fabrics
export const fabricsApi = {
  list: () => request<Fabric[]>('/fabrics'),
  getById: (id: string) => request<Fabric>(`/fabrics/${id}`),
  lowStock: () => request<Fabric[]>('/fabrics/low-stock'),
  create: (data: CreateFabricInput) => request<Fabric>('/fabrics', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: UpdateFabricInput) => request<Fabric>(`/fabrics/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => request<void>(`/fabrics/${id}`, { method: 'DELETE' }),
}

// Tailors
export const tailorsApi = {
  list: () => request<Tailor[]>('/tailors'),
  active: () => request<Tailor[]>('/tailors/active'),
  getById: (id: string) => request<Tailor>(`/tailors/${id}`),
  create: (data: CreateTailorInput) => request<Tailor>('/tailors', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: UpdateTailorInput) => request<Tailor>(`/tailors/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  delete: (id: string) => request<void>(`/tailors/${id}`, { method: 'DELETE' }),
}

// Designs
export const designsApi = {
  list: () => request<Design[]>('/designs'),
  create: (data: { name: string; targetAudience?: string }) => request<Design>('/designs', { method: 'POST', body: JSON.stringify(data) }),
}

// Store orders — every call that changes an order returns the whole saved order
const json = (body: unknown) => ({ body: JSON.stringify(body) })
export const ordersApi = {
  list: () => request<OrderListItem[]>('/orders'),
  get: (id: string) => request<OrderDetail>(`/orders/${id}`),
  create: (data: CreateOrderInput) => request<OrderDetail>('/orders', { method: 'POST', ...json(data) }),
  update: (id: string, data: UpdateOrderInput) => request<OrderDetail>(`/orders/${id}`, { method: 'PATCH', ...json(data) }),
  delete: (id: string) => request<void>(`/orders/${id}`, { method: 'DELETE' }),
  saveFabrics: (id: string, fabrics: SaveFabricInput[]) =>
    request<OrderDetail>(`/orders/${id}/fabrics`, { method: 'PUT', ...json({ fabrics }) }),
  saveCutting: (id: string, data: SaveCuttingInput) =>
    request<OrderDetail>(`/orders/${id}/cutting`, { method: 'PUT', ...json(data) }),
  logProgress: (id: string, data: LogProgressInput) =>
    request<OrderDetail>(`/orders/${id}/progress`, { method: 'POST', ...json(data) }),
  deleteProgress: (id: string, logId: string) =>
    request<OrderDetail>(`/orders/${id}/progress/${logId}`, { method: 'DELETE' }),
  addCost: (id: string, data: CostInput) => request<OrderDetail>(`/orders/${id}/costs`, { method: 'POST', ...json(data) }),
  updateCost: (id: string, costId: string, data: Partial<CostInput>) =>
    request<OrderDetail>(`/orders/${id}/costs/${costId}`, { method: 'PATCH', ...json(data) }),
  deleteCost: (id: string, costId: string) => request<OrderDetail>(`/orders/${id}/costs/${costId}`, { method: 'DELETE' }),
  /** Team on the order (any station). The API keeps its original /tailors path. */
  addTeamMember: (id: string, employeeId: string, daysWorked = 0) =>
    request<OrderDetail>(`/orders/${id}/tailors`, { method: 'POST', ...json({ tailorId: employeeId, daysWorked }) }),
  updateTeamDays: (id: string, otId: string, daysWorked: number) =>
    request<OrderDetail>(`/orders/${id}/tailors/${otId}`, { method: 'PATCH', ...json({ daysWorked }) }),
  removeTeamMember: (id: string, otId: string) => request<OrderDetail>(`/orders/${id}/tailors/${otId}`, { method: 'DELETE' }),
  addDelivery: (id: string, data: DeliveryInput) =>
    request<OrderDetail>(`/orders/${id}/deliveries`, { method: 'POST', ...json(data) }),
  deleteDelivery: (id: string, deliveryId: string) =>
    request<OrderDetail>(`/orders/${id}/deliveries/${deliveryId}`, { method: 'DELETE' }),
}

// Weekly pay
export const payrollApi = {
  week: (date?: string) => request<PayrollWeek>(`/payroll/week${date ? `?date=${date}` : ''}`),
  pay: (date?: string) => request<PayrollWeek>('/payroll/week/pay', { method: 'POST', ...json({ date }) }),
  giveAdvance: (data: { tailorId: string; amount: number; note?: string | null; givenAt?: string }) =>
    request<PayrollWeek>('/payroll/advances', { method: 'POST', ...json(data) }),
  deleteAdvance: (id: string) => request<void>(`/payroll/advances/${id}`, { method: 'DELETE' }),
}
