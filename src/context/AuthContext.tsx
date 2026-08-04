import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from '../firebase';

export type UserRole = 'organizer' | 'admin' | 'staff';

interface AuthContextValue {
  user: User | null;
  role: UserRole | null;
  loading: boolean;
}

const AuthContext = createContext<AuthContextValue>({ user: null, role: null, loading: true });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Firebase confirma de forma asíncrona si hay una sesión activa.
    // Mientras tanto, "loading" evita que redirijamos a /login antes de tiempo.
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        // El custom claim "role" lo asigna el trigger assignDefaultRole al
        // crear la cuenta; puede tardar unos segundos en aparecer en cuentas
        // recién registradas, por eso forzamos refresco del token.
        const tokenResult = await firebaseUser.getIdTokenResult(true);
        setRole((tokenResult.claims.role as UserRole | undefined) ?? null);
      } else {
        setRole(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  return (
    <AuthContext.Provider value={{ user, role, loading }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
