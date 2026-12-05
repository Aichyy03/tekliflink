import { Link } from 'react-router-dom';

export default function NotFound() {
  return (
    <div className="rounded-lg border border-line bg-white px-6 py-14 text-center">
      <h1 className="text-lg font-semibold">Sayfa bulunamadı</h1>
      <p className="mt-2 text-sm text-muted">Adres hatalı olabilir.</p>
      <Link to="/" className="btn btn-secondary mt-6">
        Tekliflerime dön
      </Link>
    </div>
  );
}
