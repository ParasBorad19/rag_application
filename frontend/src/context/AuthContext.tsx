import React, { createContext, useContext, useEffect, useMemo, useState } from "react";

export interface AuthState {
  token: string | null;
}

interface AuthContextValue {
  auth: AuthState;
  isAuthenticated: boolean;
  login: (token: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [auth, setAuth] = useState<AuthState>(() => {
    const saved = localStorage.getItem("auth_token");
    return { token: saved || null };
  });

  useEffect(() => {
    if (auth.token) {
      localStorage.setItem("auth_token", auth.token);
    } else {
      localStorage.removeItem("auth_token");
    }
  }, [auth.token]);

  const value = useMemo<AuthContextValue>(
    () => ({
      auth,
      isAuthenticated: !!auth.token,
      login: (token: string) => setAuth({ token }),
      logout: () => setAuth({ token: null }),
    }),
    [auth],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return ctx;
}
