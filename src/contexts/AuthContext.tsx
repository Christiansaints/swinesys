import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import { toast } from 'sonner';
import { authErrorMessage, authRetryAfter, onSessionEnded, restoreSession, signIn, signOut, type AuthUser } from '../services/api';

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const loginAttempt = useRef(0);

  useEffect(() => {
    let mounted = true;
    const initialAttempt = loginAttempt.current;
    try {
      localStorage.removeItem('token');
    } catch {
      // Session restoration uses the refresh cookie when browser storage is restricted.
    }
    const unsubscribe = onSessionEnded(() => setUser(null));
    restoreSession()
      .then(restored => { if (mounted && loginAttempt.current === initialAttempt) setUser(restored); })
      .catch(error => {
        if (mounted && authRetryAfter(error)) {
          toast.error(authErrorMessage(error, 'Too many requests. Please try again shortly.'), { id: 'auth-rate-limit' });
        }
      })
      .finally(() => { if (mounted) setLoading(false); });
    return () => {
      mounted = false;
      unsubscribe();
    };
  }, []);

  const login = async (username: string, password: string) => {
    loginAttempt.current++;
    const userData = await signIn(username, password);
    setUser(userData);
    return userData;
  };

  const logout = async () => {
    try {
      await signOut();
    } catch (error) {
      toast.error(authErrorMessage(error, 'Could not sign out. Please try again.'));
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used within AuthProvider');
  return context;
};
