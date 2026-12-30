import type { Profile } from '../../shared/profile';

export interface User {
  id: number;
  email: string;
  displayName: string;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

/** GET when no body is given, JSON POST otherwise. */
export async function api<T = { ok: true }>(path: string, body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Mất kết nối, kiểm tra mạng rồi thử lại');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new ApiError(response.status, data.error ?? 'Có lỗi xảy ra');
  return data as T;
}

export interface Session {
  user: User;
  profile: Profile;
}

export interface ScreenProps {
  session: Session;
  setProfile: (profile: Profile) => void;
  toast: (message: string) => void;
  back: () => void;
}
