import { getApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

export const ADMIN_EMAIL = 'teaoclockpokhara@gmail.com';
export const ADMIN_EMAILS = [ADMIN_EMAIL];

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyD3bgKCvLmzDHNobr5nzEB3Qccy3_MjIe4',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'tea-o-clock.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'tea-o-clock',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'tea-o-clock.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '43517995058',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:43517995058:web:bdf2aad78c2c4ce931742b',
};

export const ACTIVE_FIREBASE_PROJECT_ID = firebaseConfig.projectId;
export const ACTIVE_FIREBASE_DATABASE_ID = import.meta.env.VITE_FIREBASE_DATABASE_ID || '(default)';
export const app = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
export const db = import.meta.env.VITE_FIREBASE_DATABASE_ID
  ? getFirestore(app, import.meta.env.VITE_FIREBASE_DATABASE_ID)
  : getFirestore(app);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

// Activate Firebase App Check automatically when a reCAPTCHA v3 site key is configured
const configuredSiteKey = import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY || '';

if (typeof window !== 'undefined' && configuredSiteKey.trim()) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(configuredSiteKey.trim()),
      isTokenAutoRefreshEnabled: true,
    });
  } catch {
    // Prevent blocking app startup if App Check provider is unavailable
  }
}

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export interface AdminSessionDiagnostics {
  projectId: string;
  databaseId: string;
  signedInEmail: string | null;
  emailVerified: boolean;
  tokenEmailClaim: string | null;
  tokenEmailVerifiedClaim: boolean;
}

export async function getAdminSessionDiagnostics(): Promise<AdminSessionDiagnostics> {
  const currentUser = auth.currentUser;
  let tokenEmailClaim: string | null = null;
  let tokenEmailVerifiedClaim = false;

  if (currentUser) {
    try {
      const tokenResult = await currentUser.getIdTokenResult(false);
      tokenEmailClaim =
        typeof tokenResult.claims.email === 'string' ? tokenResult.claims.email : null;
      tokenEmailVerifiedClaim = tokenResult.claims.email_verified === true;
    } catch {
      // ignore if token lookup fails
    }
  }

  return {
    projectId: ACTIVE_FIREBASE_PROJECT_ID,
    databaseId: ACTIVE_FIREBASE_DATABASE_ID,
    signedInEmail: currentUser?.email || null,
    emailVerified: Boolean(currentUser?.emailVerified),
    tokenEmailClaim,
    tokenEmailVerifiedClaim,
  };
}

/**
 * Ensures the currently signed-in user is the verified admin (teaoclockpokhara@gmail.com)
 * and has a fresh ID token with email_verified claims before any admin Firestore write.
 */
export async function ensureVerifiedAdminSession(forceRefreshToken = false): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw Object.assign(new Error('unauthenticated: Please sign in first.'), {
      code: 'unauthenticated',
    });
  }

  if (!currentUser.emailVerified || forceRefreshToken) {
    try {
      await currentUser.reload();
    } catch {
      // Ignore reload failure if offline; check cached state below
    }
  }

  const email = currentUser.email?.toLowerCase() || '';
  if (email !== ADMIN_EMAIL) {
    throw Object.assign(new Error('permission-denied: Admin account required.'), {
      code: 'permission-denied',
    });
  }

  if (!currentUser.emailVerified) {
    throw Object.assign(
      new Error('permission-denied: Verify your admin email address before saving.'),
      { code: 'permission-denied' }
    );
  }

  let tokenResult = await currentUser.getIdTokenResult(forceRefreshToken);
  if (!tokenResult.claims.email_verified) {
    await currentUser.getIdToken(true);
    tokenResult = await currentUser.getIdTokenResult(false);
  }
  if (!tokenResult.claims.email_verified) {
    throw Object.assign(
      new Error(
        'auth/requires-recent-login: Your login token does not show email_verified yet. Click Refresh Session or sign out and back in.'
      ),
      { code: 'auth/requires-recent-login' }
    );
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  if (import.meta.env.DEV) {
    console.error('Firestore Error: ', JSON.stringify(errInfo));
  }
  throw new Error(JSON.stringify(errInfo));
}

function mapFirebaseCodeToSafeMessage(text: string): string {
  const lower = text.toLowerCase();
  if (lower.startsWith('settings validation failed:')) {
    return text;
  }
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    const currentEmail = auth.currentUser?.email?.toLowerCase() || '';
    if (!auth.currentUser) {
      return 'Your session expired. Please sign in again and retry.';
    }
    if (currentEmail === ADMIN_EMAIL) {
      if (!auth.currentUser?.emailVerified) {
        return 'Please verify your admin email address first (check your inbox or Profile page), then try again.';
      }
      return `Firestore denied this save on project "${firebaseConfig.projectId}" (database: ${ACTIVE_FIREBASE_DATABASE_ID}). Confirm you replaced all rules in Firebase Console -> Firestore Database -> Rules with the latest Copy Rules text, clicked Publish (not just edited), and that App Check enforcement is off unless configured.`;
    }
    return 'You do not have permission to perform this action.';
  }
  if (
    lower.includes('unauthenticated') ||
    lower.includes('auth/user-token-expired') ||
    lower.includes('auth/requires-recent-login')
  ) {
    return 'Your sign-in session expired or needs a fresh token. Click Refresh Session or sign out and back in.';
  }
  if (lower.includes('resource-exhausted') || lower.includes('quota-exceeded')) {
    return 'Firebase quota limit reached or too many requests right now. Please wait a moment and try again.';
  }
  if (
    lower.includes('unavailable') ||
    lower.includes('network-request-failed') ||
    lower.includes('client is offline') ||
    lower.includes('deadline-exceeded')
  ) {
    return 'Network error or service temporarily unavailable. Check your internet connection and try again.';
  }
  if (lower.includes('failed-precondition')) {
    return 'This request could not be completed in the current state.';
  }
  if (lower.includes('not-found')) {
    return 'The requested record could not be found.';
  }
  if (lower.includes('invalid-argument')) {
    return 'Please check the entered information and try again.';
  }
  return 'Something went wrong while saving or loading data. Please try again.';
}

export function getReadableFirestoreError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  try {
    const parsed = JSON.parse(raw) as Partial<FirestoreErrorInfo>;
    if (parsed && parsed.error) {
      return mapFirebaseCodeToSafeMessage(parsed.error);
    }
  } catch {
    // not JSON
  }
  return mapFirebaseCodeToSafeMessage(raw);
}

export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const cleaned: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        cleaned[k] = stripUndefined(v);
      }
    }
    return cleaned as T;
  }
  return value;
}
