import { Link } from "react-router";

export function NotFoundPage() {
  return (
    <div className="py-20 text-center">
      <h1 className="text-xl font-semibold">No encontramos esta página</h1>
      <p className="mt-2 text-ink-2">Puede que el enlace esté mal o que la cartola ya no exista.</p>
      <Link to="/cartolas" className="mt-6 inline-block font-medium text-accent underline-offset-4 hover:underline">
        Ir a las cartolas
      </Link>
    </div>
  );
}
