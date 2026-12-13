import { useEffect, useState } from "react";

type Health = { status: string; database: string };

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    fetch("/api/health")
      .then((res) => res.json() as Promise<Health>)
      .then(setHealth)
      .catch(() => setError(true));
  }, []);

  return (
    <main style={{ fontFamily: "system-ui, sans-serif", padding: "2rem" }}>
      <h1>Summa</h1>
      {error && <p>No se pudo conectar con la API.</p>}
      {!error && !health && <p>Conectando con la API…</p>}
      {health && (
        <p>
          API: {health.status} · Base de datos: {health.database}
        </p>
      )}
    </main>
  );
}
