import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';

// Global Error Boundary for Startup Crashes
class ErrorBoundary extends React.Component<{children: React.ReactNode}, {hasError: boolean, error: Error | null}> {
  constructor(props: {children: React.ReactNode}) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: 20, backgroundColor: '#000', color: '#fff', height: '100vh', display: 'flex', flexDirection: 'column', justifyContent: 'center', alignItems: 'center', textAlign: 'center' }}>
          <h1 style={{ color: '#ef4444', fontSize: '24px', marginBottom: '10px' }}>Erro Fatal</h1>
          <p style={{ color: '#9ca3af', marginBottom: '20px' }}>O aplicativo encontrou um erro inesperado.</p>
          <pre style={{ backgroundColor: '#1f2937', padding: '15px', borderRadius: '8px', overflow: 'auto', maxWidth: '100%', fontSize: '12px', color: '#f87171' }}>
            {this.state.error?.toString()}
          </pre>
          <button onClick={() => window.location.reload()} style={{ marginTop: '20px', padding: '12px 24px', backgroundColor: '#fff', color: '#000', border: 'none', borderRadius: '8px', fontWeight: 'bold' }}>
            Tentar Novamente
          </button>
        </div>
      );
    }

    return this.props.children; 
  }
}

// Compatibility Check
const checkCompatibility = () => {
  const errors = [];
  if (!window.crypto || !window.crypto.subtle) errors.push("Web Crypto API não suportada (Contexto Seguro necessário)");
  if (!window.indexedDB) errors.push("IndexedDB não suportado");
  if (!window.localStorage) errors.push("LocalStorage não suportado");
  
  if (errors.length > 0) {
    document.body.innerHTML = `
      <div style="padding: 20px; background: #000; color: #fff; height: 100vh; display: flex; flex-direction: column; justify-content: center; text-align: center;">
        <h1 style="color: #ef4444">Dispositivo Incompatível</h1>
        <ul style="text-align: left; display: inline-block; margin: 20px auto;">
          ${errors.map(e => `<li>${e}</li>`).join('')}
        </ul>
        <p>Por favor, use um navegador moderno (Chrome, Safari, Firefox) atualizado.</p>
      </div>
    `;
    throw new Error("Incompatible Environment");
  }
};

try {
  checkCompatibility();
  
  const rootElement = document.getElementById('root');
  if (!rootElement) {
    throw new Error("Could not find root element to mount to");
  }

  const root = ReactDOM.createRoot(rootElement);
  root.render(
    <React.StrictMode>
      <ErrorBoundary>
        <App />
      </ErrorBoundary>
    </React.StrictMode>
  );
} catch (e) {
  console.error("Startup failed", e);
}