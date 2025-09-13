import React, { useState } from "react";
import { apiFetch } from "../api/client";
import type { AuthState } from "../context/AuthContext";

interface Props {
  onLogin: (token: string) => void;
  onSwitchToSignup: () => void;
}

export const LoginPage: React.FC<Props> = ({ onLogin, onSwitchToSignup }) => {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsLoading(true);

    try {
      const data = await apiFetch<{ access_token: string }>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      onLogin(data.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Login failed");
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100vh",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "radial-gradient(circle at top, #1d4ed8 0, #020617 55%)",
        padding: "1.5rem",
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          width: "100%",
          maxWidth: 420,
          backgroundColor: "#020617",
          borderRadius: 20,
          padding: "2rem 2.25rem",
          boxSizing: "border-box",
          boxShadow: "0 24px 60px rgba(15,23,42,0.7)",
          border: "1px solid rgba(148, 163, 184, 0.3)",
        }}
      >
        <div style={{ marginBottom: "1.75rem", textAlign: "center" }}>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              width: 40,
              height: 40,
              borderRadius: 999,
              background:
                "radial-gradient(circle at 30% 0, #22c55e 0, #22c55e 40%, transparent 60%), radial-gradient(circle at 70% 100%, #0ea5e9 0, #0ea5e9 35%, transparent 60%)",
              marginBottom: 12,
            }}
          >
            <span style={{ fontSize: 20, fontWeight: 700, color: "#0f172a" }}>Q</span>
          </div>
          <h1
            style={{
              margin: 0,
              fontSize: 24,
              fontWeight: 700,
              letterSpacing: 0.3,
              color: "#e5e7eb",
            }}
          >
            RAG File Q&A
          </h1>
          <p
            style={{
              margin: "0.35rem 0 0",
              fontSize: 13,
              color: "#9ca3af",
            }}
          >
            Sign in to continue to your workspace
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: "#e5e7eb" }}>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              style={{
                padding: "0.65rem 0.75rem",
                borderRadius: 999,
                border: "1px solid rgba(148, 163, 184, 0.6)",
                background: "rgba(15,23,42,0.8)",
                color: "#e5e7eb",
                fontSize: 13,
                outline: "none",
              }}
            />
          </label>

          <label style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: "#e5e7eb" }}>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              style={{
                padding: "0.65rem 0.75rem",
                borderRadius: 999,
                border: "1px solid rgba(148, 163, 184, 0.6)",
                background: "rgba(15,23,42,0.8)",
                color: "#e5e7eb",
                fontSize: 13,
                outline: "none",
              }}
            />
          </label>

          {error && (
            <div
              style={{
                padding: "0.5rem 0.75rem",
                borderRadius: 999,
                backgroundColor: "rgba(239, 68, 68, 0.12)",
                border: "1px solid rgba(248, 113, 113, 0.6)",
                color: "#fecaca",
                fontSize: 12,
              }}
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={isLoading}
            style={{
              marginTop: 4,
              width: "100%",
              padding: "0.7rem 1rem",
              borderRadius: 999,
              border: "none",
              background:
                "linear-gradient(135deg, rgba(56, 189, 248, 1), rgba(96, 165, 250, 1), rgba(52, 211, 153, 1))",
              fontSize: 14,
              fontWeight: 600,
              color: "#020617",
              cursor: isLoading ? "default" : "pointer",
              opacity: isLoading ? 0.75 : 1,
            }}
          >
            {isLoading ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <p
          style={{
            marginTop: "1.3rem",
            fontSize: 13,
            color: "#9ca3af",
            textAlign: "center",
          }}
        >
          Don't have an account?{" "}
          <button
            type="button"
            onClick={onSwitchToSignup}
            style={{
              border: "none",
              background: "none",
              color: "#3b82f6",
              cursor: "pointer",
              padding: 0,
              fontSize: 13,
              fontWeight: 500,
            }}
          >
            Sign up
          </button>
        </p>
      </div>
    </div>
  );
};
