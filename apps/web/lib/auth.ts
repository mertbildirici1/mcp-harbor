import { api, ApiError } from './api';
import type { Operator } from './types';

export async function ensureOperatorSession(): Promise<Operator> {
  try {
    return await api<Operator>('/api/v1/auth/me');
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) {
      throw error;
    }
  }

  try {
    const mode = await api<{ localOpenUi: boolean }>('/api/v1/auth/mode');
    if (mode.localOpenUi) {
      await api('/api/v1/auth/local', { method: 'POST', json: {} });
      return await api<Operator>('/api/v1/auth/me');
    }
  } catch {
    // Fall through to password login.
  }

  throw new ApiError('Operator session required', 401, 'unauthenticated');
}
