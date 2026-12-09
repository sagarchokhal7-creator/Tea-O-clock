import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { doc, getDocFromServer, getFirestore } from 'firebase/firestore';

export const ADMIN_EMAIL = 'teaoclockpokhara@gmail.com';
export const ADMIN_EMAILS = ['teaoclockpokhara@gmail.com', 'teaoclockpkr@gmail.com'];

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || 'AIzaSyD3bgKCvLmzDHNobr5nzEB3Qccy3_MjIe4',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 'tea-o-clock.firebaseapp.com',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || 'tea-o-clock',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 'tea-o-clock.firebasestorage.app',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '43517995058',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '1:43517995058:web:bdf2aad78c2c4ce931742b',
};

export const app = initializeApp(firebaseConfig);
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
  if (lower.includes('permission-denied') || lower.includes('missing or insufficient permissions')) {
    const currentEmail = auth.currentUser?.email?.toLowerCase() || '';
    if (currentEmail && ADMIN_EMAILS.includes(currentEmail)) {
      if (!auth.currentUser?.emailVerified) {
        return 'Please verify your admin email address first (check your inbox or Profile page), then try again.';
      }
      return `Firestore denied this save on project "${firebaseConfig.projectId}". Publish firestore.rules in Firebase Console -> Firestore Database -> Rules.`;
    }
    return 'You do not have permission to perform this action.';
  }
  if (lower.includes('unauthenticated')) {
    return 'Please sign in to continue.';
  }
  if (lower.includes('resource-exhausted')) {
    return 'Too many requests right now. Please try again in a moment.';
  }
  if (lower.includes('unavailable') || lower.includes('network-request-failed')) {
    return 'Service temporarily unavailable. Please check your connection and try again.';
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

async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (
      import.meta.env.DEV &&
      error instanceof Error &&
      error.message.includes('the client is offline')
    ) {
      console.error('Please check your Firebase configuration.');
    }
  }
}

testConnection();
