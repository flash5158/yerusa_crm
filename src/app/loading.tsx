export default function Loading() {
  return (
    <main style={{ padding: "32px 24px", maxWidth: 960, margin: "0 auto" }}>
      <div className="page-header" style={{ marginBottom: 20 }}>
        <div>
          <div
            style={{
              height: 26,
              width: 220,
              borderRadius: 6,
              backgroundColor: "rgba(15, 23, 42, 0.08)",
              marginBottom: 8,
            }}
          />
          <div
            style={{
              height: 14,
              width: 320,
              borderRadius: 4,
              backgroundColor: "rgba(15, 23, 42, 0.06)",
            }}
          />
        </div>
      </div>

      <div className="card">
        <div className="card-body" style={{ display: "grid", gap: 12 }}>
          <div
            style={{
              height: 18,
              width: "60%",
              borderRadius: 4,
              backgroundColor: "rgba(15, 23, 42, 0.07)",
            }}
          />
          <div
            style={{
              height: 14,
              width: "85%",
              borderRadius: 4,
              backgroundColor: "rgba(15, 23, 42, 0.05)",
            }}
          />
          <div
            style={{
              height: 14,
              width: "75%",
              borderRadius: 4,
              backgroundColor: "rgba(15, 23, 42, 0.05)",
            }}
          />
        </div>
      </div>
    </main>
  );
}
