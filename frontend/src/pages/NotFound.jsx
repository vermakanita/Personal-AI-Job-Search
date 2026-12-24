import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-center">
      <p className="text-3xl font-semibold text-slate-800">404</p>
      <p className="mt-2 text-slate-500">That page doesn't exist.</p>
      <Link to="/" className="btn-primary mt-4">
        Back to dashboard
      </Link>
    </div>
  );
}
