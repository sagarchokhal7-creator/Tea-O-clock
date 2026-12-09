import React, { createContext, useContext, useEffect, useState, ReactNode, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  ADMIN_EMAILS,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
  stripUndefined,
} from '../lib/firebase';
import { UserProfile } from '../types';

export interface AuthActionResult {
  verified: boolean;
  email: string;
  isAdmin: boolean;
}

interface AuthContextType {
  user: User | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  loading: boolean;
  signInWithGoogle: () => Promise<AuthActionResult>;
  signInWithEmail: (email: string, pass: string) => Promise<AuthActionResult>;
  signUpWithEmail: (email: string, pass: string, name?: string, phone?: string) => Promise<AuthActionResult>;
  sendResetEmail: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const checkIsAdminUser = (currentUser: User | null): boolean =>
  Boolean(
    currentUser &&
      currentUser.emailVerified &&
      currentUser.email &&
      ADMIN_EMAILS.includes(currentUser.email.toLowerCase())
  );

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [emailVerifiedState, setEmailVerifiedState] = useState<boolean>(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const isAdmin = Boolean(
    user &&
      emailVerifiedState &&
      user.email &&
      ADMIN_EMAILS.includes(user.email.toLowerCase())
  );

  const pendingSignupRef = React.useRef<{
    email: string;
    name?: string;
    phone?: string;
  } | null>(null);
  const inFlightSyncRef = React.useRef<{
    uid: string;
    promise: Promise<UserProfile | null>;
  } | null>(null);

  const syncUserProfile = useCallback(
    async (
      firebaseUser: User,
      extra?: { name?: string; phone?: string },
      throwOnError = false
    ): Promise<UserProfile | null> => {
      if (inFlightSyncRef.current && inFlightSyncRef.current.uid === firebaseUser.uid) {
        return inFlightSyncRef.current.promise;
      }

      const runSync = async (): Promise<UserProfile | null> => {
        const userRef = doc(db, 'users', firebaseUser.uid);
        const adminStatus = checkIsAdminUser(firebaseUser);
        const pendingMatch =
          pendingSignupRef.current &&
          firebaseUser.email &&
          pendingSignupRef.current.email.toLowerCase() === firebaseUser.email.toLowerCase()
            ? pendingSignupRef.current
            : null;

        const resolvedExtraName = (extra?.name ?? pendingMatch?.name ?? '').trim();
        const resolvedExtraPhone = (extra?.phone ?? pendingMatch?.phone ?? '').trim();

        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const existingData = snap.data() as Partial<UserProfile>;
          const nextName = (
            resolvedExtraName ||
            existingData.name ||
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Tea Lover'
          ).slice(0, 100);
          const nextPhone = (resolvedExtraPhone || existingData.phone || '').slice(0, 30);
          const nextPhoto = (existingData.photoURL || firebaseUser.photoURL || '').slice(0, 1000);
          const nextRole: UserProfile['role'] = adminStatus
            ? 'admin'
            : existingData.role === 'staff' || existingData.role === 'admin'
            ? existingData.role
            : 'customer';

          const needsSync =
            adminStatus
              ? existingData.role !== 'admin' ||
                existingData.name !== nextName ||
                (nextPhone && existingData.phone !== nextPhone) ||
                (nextPhoto && existingData.photoURL !== nextPhoto)
              : Boolean(
                  (resolvedExtraName && existingData.name !== nextName) ||
                    (resolvedExtraPhone && existingData.phone !== nextPhone) ||
                    (firebaseUser.photoURL && !existingData.photoURL)
                );

          if (needsSync) {
            if (adminStatus) {
              const sanitizedProfile: UserProfile = stripUndefined({
                uid: firebaseUser.uid,
                name: nextName,
                email: (firebaseUser.email || existingData.email || '').slice(0, 100),
                ...(nextPhone ? { phone: nextPhone } : {}),
                ...(nextPhoto ? { photoURL: nextPhoto } : {}),
                role: 'admin',
                ...(Array.isArray(existingData.wishlist)
                  ? { wishlist: existingData.wishlist.slice(0, 200) }
                  : {}),
                createdAt:
                  typeof existingData.createdAt === 'string' && existingData.createdAt
                    ? existingData.createdAt.slice(0, 50)
                    : new Date().toISOString(),
              });
              await setDoc(userRef, sanitizedProfile);
              setProfile(sanitizedProfile);
              return sanitizedProfile;
            }

            const customerUpdates: Partial<UserProfile> = stripUndefined({
              ...(resolvedExtraName && existingData.name !== nextName ? { name: nextName } : {}),
              ...(resolvedExtraPhone && existingData.phone !== nextPhone ? { phone: nextPhone } : {}),
              ...(firebaseUser.photoURL && !existingData.photoURL ? { photoURL: nextPhoto } : {}),
            });
            await setDoc(userRef, customerUpdates, { merge: true });
            const merged: UserProfile = {
              uid: firebaseUser.uid,
              name: nextName,
              email: existingData.email || firebaseUser.email || '',
              role: nextRole,
              createdAt: existingData.createdAt || new Date().toISOString(),
              ...existingData,
              ...customerUpdates,
            };
            setProfile(merged);
            return merged;
          }

          const hydrated: UserProfile = {
            uid: firebaseUser.uid,
            name: nextName,
            email: existingData.email || firebaseUser.email || '',
            role: nextRole,
            createdAt: existingData.createdAt || new Date().toISOString(),
            ...existingData,
          };
          setProfile(hydrated);
          return hydrated;
        }

        const newProfile: UserProfile = stripUndefined({
          uid: firebaseUser.uid,
          name: (
            resolvedExtraName ||
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Tea Lover'
          ).slice(0, 100),
          email: (firebaseUser.email || '').slice(0, 100),
          ...(resolvedExtraPhone ? { phone: resolvedExtraPhone.slice(0, 30) } : {}),
          ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 1000) } : {}),
          role: adminStatus ? 'admin' : 'customer',
          createdAt: new Date().toISOString(),
        });

        await setDoc(userRef, newProfile);
        setProfile(newProfile);
        return newProfile;
      };

      const promise = runSync().finally(() => {
        if (inFlightSyncRef.current?.promise === promise) {
          inFlightSyncRef.current = null;
        }
      });
      inFlightSyncRef.current = { uid: firebaseUser.uid, promise };

      try {
        return await promise;
      } catch (error) {
        if (throwOnError) {
          handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
        }
        try {
          handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
        } catch {
          // Structured error logged for diagnostics without unhandled rejection in listener
        }
        return null;
      }
    },
    []
  );

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser) {
        const isListedAdmin = Boolean(
          currentUser.email && ADMIN_EMAILS.includes(currentUser.email.toLowerCase())
        );

        let verified = currentUser.emailVerified;
        if (isListedAdmin) {
          try {
            if (!verified) {
              await currentUser.reload();
              verified = currentUser.emailVerified;
            }
            if (verified) {
              const tokenResult = await currentUser.getIdTokenResult();
              if (!tokenResult.claims.email_verified) {
                await currentUser.getIdToken(true);
              }
            }
          } catch {
            // Non-blocking if offline or reload fails
          }
        }

        if (!active) return;
        setUser(currentUser);
        setEmailVerifiedState(verified);
        await syncUserProfile(currentUser);
      } else {
        if (!active) return;
        setUser(null);
        setEmailVerifiedState(false);
        setProfile(null);
      }
      if (active) {
        setLoading(false);
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [syncUserProfile]);

  const signInWithGoogle = async (): Promise<AuthActionResult> => {
    const cred = await signInWithPopup(auth, googleProvider);
    if (!cred.user.emailVerified) {
      await signOut(auth);
      throw Object.assign(new Error('Email not verified'), { code: 'auth/email-not-verified' });
    }
    setUser(cred.user);
    setEmailVerifiedState(cred.user.emailVerified);
    await syncUserProfile(cred.user, undefined, true);
    return {
      verified: true,
      email: cred.user.email || '',
      isAdmin: checkIsAdminUser(cred.user),
    };
  };

  const signInWithEmail = async (email: string, pass: string): Promise<AuthActionResult> => {
    const trimmedEmail = email.trim();
    const cred = await signInWithEmailAndPassword(auth, trimmedEmail, pass);
    try {
      await cred.user.reload();
      if (cred.user.emailVerified) {
        await cred.user.getIdToken(true);
      }
    } catch {
      // Non-blocking if reload fails offline
    }

    setUser(cred.user);
    setEmailVerifiedState(cred.user.emailVerified);
    await syncUserProfile(cred.user, undefined, true);
    return {
      verified: cred.user.emailVerified,
      email: cred.user.email || trimmedEmail,
      isAdmin: checkIsAdminUser(cred.user),
    };
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    name?: string,
    phone?: string
  ): Promise<AuthActionResult> => {
    const trimmedEmail = email.trim();
    const trimmedName = name?.trim() || '';
    const trimmedPhone = phone?.trim() || '';

    pendingSignupRef.current = {
      email: trimmedEmail,
      name: trimmedName,
      phone: trimmedPhone,
    };

    try {
      const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, pass);
      const userEmail = cred.user.email || trimmedEmail;

      if (trimmedName) {
        try {
          await updateProfile(cred.user, { displayName: trimmedName });
        } catch {
          // non-blocking
        }
      }

      setUser(cred.user);
      setEmailVerifiedState(cred.user.emailVerified);
      await syncUserProfile(
        cred.user,
        { name: trimmedName, phone: trimmedPhone },
        true
      );

      // Send verification email in background so admin emails can verify and elevate role
      sendEmailVerification(cred.user).catch(() => {});

      return {
        verified: cred.user.emailVerified,
        email: userEmail,
        isAdmin: checkIsAdminUser(cred.user),
      };
    } finally {
      pendingSignupRef.current = null;
    }
  };

  const sendResetEmail = async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  };

  const resendVerification = async () => {
    if (auth.currentUser && !auth.currentUser.emailVerified) {
      await sendEmailVerification(auth.currentUser);
    }
  };

  const logout = async () => {
    await signOut(auth);
    setUser(null);
    setEmailVerifiedState(false);
    setProfile(null);
  };

  const refreshProfile = async () => {
    const current = auth.currentUser;
    const uid = current?.uid || user?.uid;
    if (!uid) return;
    try {
      if (current) {
        await current.reload();
        if (current.emailVerified) {
          await current.getIdToken(true);
        }
        setUser(current);
        setEmailVerifiedState(current.emailVerified);
        await syncUserProfile(current, undefined, true);
        return;
      }
      const snap = await getDoc(doc(db, 'users', uid));
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isAdmin,
        loading,
        signInWithGoogle,
        signInWithEmail,
        signUpWithEmail,
        sendResetEmail,
        resendVerification,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
