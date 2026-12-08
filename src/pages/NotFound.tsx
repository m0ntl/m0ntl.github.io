import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EmptyIllustration } from '../components/Controls';

export function NotFoundContent({ missingServiceId }: { missingServiceId?: string }) {
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  useEffect(() => {
    document.title = 'Not found – PQC-Azure';
    document.getElementById('page-title')?.focus();
  }, []);
  return (
    <div className="page-enter mx-auto grid max-w-xl justify-items-start gap-4 px-4 py-10">
      <EmptyIllustration />
      <h1 id="page-title" tabIndex={-1} className="outline-none">
        {missingServiceId ? 'Service not found' : 'Page not found'}
      </h1>
      <p>
        {missingServiceId ? (
          <>
            No service with the id <code>{missingServiceId}</code> exists in this dataset. Service ids never change, so the link
            may be mistyped.
          </>
        ) : (
          'This page does not exist.'
        )}
      </p>
      <form
        role="search"
        className="grid w-full gap-1"
        onSubmit={(e) => {
          e.preventDefault();
          navigate({ pathname: '/', search: q.trim() ? `?q=${encodeURIComponent(q.trim())}` : '' });
        }}
      >
        <label htmlFor="nf-search" className="text-sm font-semibold">
          Search services
        </label>
        <div className="flex gap-2">
          <input id="nf-search" className="input min-w-0 flex-1" value={q} onChange={(e) => setQ(e.target.value)} defaultValue={undefined} />
          <button type="submit" className="btn btn-primary">
            Search
          </button>
        </div>
      </form>
      <Link to="/" className="link">
        Back to all services
      </Link>
    </div>
  );
}

export default function NotFoundPage() {
  return <NotFoundContent />;
}
