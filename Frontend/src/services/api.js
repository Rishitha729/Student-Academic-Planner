const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:8080/api'

export class ApiError extends Error {
  constructor(message, status) {
    super(message)
    this.status = status
  }
}

export async function api(path, options = {}) {
  const token = localStorage.getItem('plannerToken')
  const headers = { 'Content-Type': 'application/json', ...options.headers }
  if (token) headers.Authorization = `Bearer ${token}`
  let response
  try {
    response = await fetch(`${API_BASE}${path}`, { ...options, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) })
  } catch {
    throw new ApiError('Cannot reach the planner server. Make sure the backend and MongoDB are running.', 0)
  }
  const result = await response.json().catch(() => ({}))
  if (!response.ok) throw new ApiError(result.message || 'Something went wrong.', response.status)
  return result
}
