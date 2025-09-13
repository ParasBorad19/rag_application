import React, { useState } from "react";
import { LoginPage } from "./pages/LoginPage";
import { SignupPage } from "./pages/SignupPage";
import { DashboardPage } from "./pages/DashboardPage";
import { AuthProvider, useAuth } from "./context/AuthContext";

function AppInner() {
  const { auth, isAuthenticated, login, logout } = useAuth();
  const [mode, setMode] = useState<"login" | "signup">("login");

  const handleLogin = (token: string) => {
    login(token);
  };

  const handleLogout = () => {
    logout();
    setMode("login");
  };

  if (!isAuthenticated) {
    if (mode === "signup") {
      return (
        <SignupPage
          onSignup={handleLogin}
          onSwitchToLogin={() => setMode("login")}
        />
      );
    }

    return (
      <LoginPage
        onLogin={handleLogin}
        onSwitchToSignup={() => setMode("signup")}
      />
    );
  }

  return <DashboardPage auth={auth} onLogout={handleLogout} />;
}

function App() {
  return (
    <AuthProvider>
      <AppInner />
    </AuthProvider>
  );
}

export type { /** backward compat for existing imports */ } from "./context/AuthContext";

export default App;
