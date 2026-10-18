// Обёртка над fetch к нашему API: cookie сессии уходит автоматически (тот же origin через proxy Vite).
export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public body: Record<string, unknown>,
  ) {
    super(message);
  }
}

type Options = { method?: string; body?: unknown; form?: FormData };

export async function api<T = unknown>(path: string, { method, body, form }: Options = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: method ?? (body || form ? 'POST' : 'GET'),
    headers: body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    credentials: 'same-origin',
  });
  const data = res.headers.get('content-type')?.includes('application/json') ? await res.json() : {};
  if (!res.ok) {
    throw new ApiError(res.status, data.error ?? 'error', data.message ?? `Ошибка ${res.status}`, data);
  }
  return data as T;
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Что-то пошло не так');
