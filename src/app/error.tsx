"use client";

import Link from "next/link";

export default function Error({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main style={{ padding: "48px 24px", maxWidth: 560, margin: "0 auto" }}>
      <div className="card">
        <div className="card-body" style={{ display: "grid", gap: 16 }}>
          <div className="page-header" style={{ marginBottom: 0 }}>
            <div>
              <h1>Algo salió mal</h1>
              <p>Ocurrió un error inesperado al cargar esta vista.</p>
            </div>
          </div>

          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <button type="button" className="btn btn-primary" onClick={() => reset()}>
              Reintentar
            </button>
            <Link href="/" className="btn btn-outline">
              Volver al inicio
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
