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
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState<boolean>(true);

  const isAdmin = checkIsAdminUser(user);

  const syncUserProfile = useCallback(
    async (firebaseUser: User, extra?: { name?: string; phone?: string }): Promise<UserProfile | null> => {
      if (!firebaseUser.emailVerified) return null;
      const userRef = doc(db, 'users', firebaseUser.uid);
      const adminStatus = checkIsAdminUser(firebaseUser);

      try {
        const snap = await getDoc(userRef);
        if (snap.exists()) {
          const existingData = snap.data() as Partial<UserProfile>;
          const nextName = (
            extra?.name?.trim() ||
            existingData.name ||
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Tea Lover'
          ).slice(0, 100);
          const nextPhone = (extra?.phone?.trim() || existingData.phone || '').slice(0, 30);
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
                  (extra?.name?.trim() && !existingData.name) ||
                    (extra?.phone?.trim() && !existingData.phone) ||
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
              ...(extra?.name?.trim() && !existingData.name ? { name: nextName } : {}),
              ...(extra?.phone?.trim() && !existingData.phone ? { phone: nextPhone } : {}),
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
            extra?.name?.trim() ||
            firebaseUser.displayName ||
            firebaseUser.email?.split('@')[0] ||
            'Tea Lover'
          ).slice(0, 100),
          email: (firebaseUser.email || '').slice(0, 100),
          ...(extra?.phone?.trim() ? { phone: extra.phone.trim().slice(0, 30) } : {}),
          ...(firebaseUser.photoURL ? { photoURL: firebaseUser.photoURL.slice(0, 1000) } : {}),
          role: adminStatus ? 'admin' : 'customer',
          createdAt: new Date().toISOString(),
        });

        await setDoc(userRef, newProfile);
        setProfile(newProfile);
        return newProfile;
      } catch (error) {
        console.warn('User profile sync skipped or denied:', error);
        return null;
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (currentUser) => {
      if (currentUser && currentUser.emailVerified) {
        setUser(currentUser);
        await syncUserProfile(currentUser);
      } else {
        setUser(null);
        setProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, [syncUserProfile]);

  const signInWithGoogle = async (): Promise<AuthActionResult> => {
    const cred = await signInWithPopup(auth, googleProvider);
    if (!cred.user.emailVerified) {
      await signOut(auth);
      throw Object.assign(new Error('Email not verified'), { code: 'auth/email-not-verified' });
    }
    setUser(cred.user);
    await syncUserProfile(cred.user);
    return {
      verified: true,
      email: cred.user.email || '',
      isAdmin: checkIsAdminUser(cred.user),
    };
  };

  const signInWithEmail = async (email: string, pass: string): Promise<AuthActionResult> => {
    const trimmedEmail = email.trim();
    const cred = await signInWithEmailAndPassword(auth, trimmedEmail, pass);
    await cred.user.reload();

    if (!cred.user.emailVerified) {
      const userEmail = cred.user.email || trimmedEmail;
      try {
        await sendEmailVerification(cred.user);
      } catch {
        // Ignore rate-limit errors if verification email was recently sent
      }
      await signOut(auth);
      setUser(null);
      setProfile(null);
      return { verified: false, email: userEmail, isAdmin: false };
    }

    setUser(cred.user);
    await syncUserProfile(cred.user);
    return {
      verified: true,
      email: cred.user.email || trimmedEmail,
      isAdmin: checkIsAdminUser(cred.user),
    };
  };

  const signUpWithEmail = async (
    email: string,
    pass: string,
    name?: string
  ): Promise<AuthActionResult> => {
    const trimmedEmail = email.trim();
    const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, pass);
    const userEmail = cred.user.email || trimmedEmail;

    if (name?.trim()) {
      try {
        await updateProfile(cred.user, { displayName: name.trim() });
      } catch {
        // non-blocking
      }
    }

    try {
      await sendEmailVerification(cred.user);
    } finally {
      await signOut(auth);
      setUser(null);
      setProfile(null);
    }

    return { verified: false, email: userEmail, isAdmin: false };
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
    setProfile(null);
  };

  const refreshProfile = async () => {
    if (!user) return;
    try {
      const snap = await getDoc(doc(db, 'users', user.uid));
      if (snap.exists()) {
        setProfile(snap.data() as UserProfile);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `users/${user.uid}`);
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
