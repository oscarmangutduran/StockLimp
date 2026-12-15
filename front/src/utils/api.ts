import { Platform } from 'react-native';

// Almacenamiento en memoria compartido entre todas las rutas (funciona en Android APK, iOS y Web)
let memoryToken: string | null = null;
let memoryUser: any | null = null;

/**
 * Guarda la sesión activa en memoria (todas las plataformas) y en sessionStorage (Web)
 */
export function setAuthSession(user: any | null, token?: string | null): void {
  const resolvedToken = token || user?.token || user?.api_token || memoryToken || null;
  memoryUser = user ? { ...user, ...(resolvedToken ? { token: resolvedToken } : {}) } : null;
  memoryToken = user ? resolvedToken : null;

  if (Platform.OS === 'web') {
    try {
      if (memoryUser) {
        sessionStorage.setItem('user', JSON.stringify(memoryUser));
        if (memoryToken) {
          sessionStorage.setItem('token', memoryToken);
        }
      } else {
        sessionStorage.removeItem('user');
        sessionStorage.removeItem('token');
      }
    } catch (e) {
      console.error('Error al guardar sesión en sessionStorage:', e);
    }
  }
}

/**
 * Limpia la sesión activa en memoria y en sessionStorage (Web)
 */
export function clearAuthSession(): void {
  memoryToken = null;
  memoryUser = null;
  if (Platform.OS === 'web') {
    try {
      sessionStorage.removeItem('user');
      sessionStorage.removeItem('token');
    } catch (e) {
      console.error('Error al limpiar sesión de sessionStorage:', e);
    }
  }
}

/**
 * Obtiene el usuario autenticado actual (memoria en móvil/web o sessionStorage en web)
 */
export function getSessionUser(): any | null {
  if (memoryUser) return memoryUser;
  if (Platform.OS === 'web') {
    try {
      const userStr = sessionStorage.getItem('user');
      if (userStr) {
        const parsed = JSON.parse(userStr);
        memoryUser = parsed;
        if (!memoryToken) {
          memoryToken = sessionStorage.getItem('token') || parsed.token || parsed.api_token || null;
        }
        return parsed;
      }
    } catch (e) {
      console.error('Error al obtener usuario de sessionStorage:', e);
    }
  }
  return null;
}

/**
 * Obtiene el token de autenticación actual almacenado en la sesión (Android APK, iOS y Web)
 */
export function getAuthToken(): string | null {
  if (memoryToken) return memoryToken;
  if (memoryUser?.token || memoryUser?.api_token) {
    memoryToken = memoryUser.token || memoryUser.api_token;
    return memoryToken;
  }
  if (Platform.OS !== 'web') return null;
  try {
    const directToken = sessionStorage.getItem('token');
    if (directToken) {
      memoryToken = directToken;
      return directToken;
    }

    const userStr = sessionStorage.getItem('user');
    if (userStr) {
      const parsed = JSON.parse(userStr);
      const token = parsed.token || parsed.api_token || null;
      if (token) memoryToken = token;
      return token;
    }
  } catch (e) {
    console.error('Error al obtener token de autenticación:', e);
  }
  return null;
}

/**
 * Genera cabeceras HTTP estándar incluyendo Authorization Bearer si el usuario está autenticado
 */
export function getAuthHeaders(customHeaders: Record<string, string> = {}): Record<string, string> {
  const headers: Record<string, string> = {
    'Accept': 'application/json',
    'Content-Type': 'application/json',
    ...customHeaders,
  };

  const token = getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  return headers;
}

/**
 * Wrapper sobre fetch para inyectar automáticamente el Bearer token
 */
export async function authFetch(url: string, options: RequestInit = {}): Promise<Response> {
  const headers = getAuthHeaders((options.headers as Record<string, string>) || {});

  if (typeof FormData !== 'undefined' && options.body instanceof FormData) {
    delete headers['Content-Type'];
  }

  return fetch(url, {
    ...options,
    headers,
  });
}

/**
 * Añade ?api_token=... a URLs que se abren externamente (window.open / Linking.openURL)
 */
export function withAuthTokenUrl(url: string): string {
  const token = getAuthToken();
  if (!token) return url;
  const separator = url.includes('?') ? '&' : '?';
  return `${url}${separator}api_token=${encodeURIComponent(token)}`;
}
