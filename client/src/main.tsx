import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Component, StrictMode, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import "./theme.css";

const queryClient = new QueryClient();

// Rede de segurança: erro de renderização mostra tela de recuperação com
// detalhe técnico — nunca uma tela preta silenciosa.
class ErrorBoundary extends Component<
  { children: ReactNode },
  { error: Error | null }
> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override componentDidCatch(error: Error) {
    console.error("[BoxFactory] Erro de renderização:", error);
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div
        style={{
          minHeight: "100vh",
          background: "#1c1f24",
          color: "#ffffff",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "24px",
          fontFamily: "Verdana, Geneva, system-ui, sans-serif",
          textAlign: "center",
        }}
      >
        <div style={{ maxWidth: "480px" }}>
          <h1 style={{ fontSize: "24px", margin: "0 0 8px" }}>
            A fábrica tropeçou por um instante
          </h1>
          <p style={{ color: "#a8adb5", lineHeight: 1.6 }}>
            Algo deu errado ao montar esta tela. Seu mundo está guardado
            neste aparelho — recarregue a página para continuar.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              marginTop: "20px",
              background: "#c9a227",
              color: "#000000",
              border: "none",
              borderRadius: "8px",
              padding: "14px 28px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            RECARREGAR O JOGO
          </button>
          <p
            style={{
              marginTop: "24px",
              color: "#a8adb5",
              fontSize: "12px",
              wordBreak: "break-word",
            }}
          >
            Detalhe técnico para relatar o problema: {this.state.error.message}
          </p>
        </div>
      </div>
    );
  }
}

const rootEl = document.getElementById("root");
if (!rootEl) throw new Error("missing root element");

// Cache offline defensivo: HTML sempre da rede primeiro; se o registro
// falhar, o jogo funciona normalmente online.
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

createRoot(rootEl).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
