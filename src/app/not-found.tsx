import Link from "next/link";

export default function NotFound() {
  return (
    <main style={{ padding: "48px 24px", maxWidth: 560, margin: "0 auto" }}>
      <div className="card">
        <div className="card-body" style={{ display: "grid", gap: 16 }}>
          <div className="page-header" style={{ marginBottom: 0 }}>
            <div>
              <h1>Página no encontrada</h1>
              <p>La ruta solicitada no existe o fue movida.</p>
            </div>
          </div>

          <div>
            <Link href="/" className="btn btn-primary">
              Volver al inicio
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
