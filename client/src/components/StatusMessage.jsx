import { Link } from 'react-router-dom';

export function Loading() {
  return (
    <div role="status" className="container-site min-h-[80vh] py-24">
      <div className="animate-pulse space-y-4">
        <div className="h-4 w-32 rounded bg-slate-200" />
        <div className="h-8 w-2/3 rounded bg-slate-200" />
        <div className="h-4 w-full rounded bg-slate-100" />
        <div className="h-4 w-5/6 rounded bg-slate-100" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  );
}

export function ErrorMessage({ error, title = 'Unable to load content' }) {
  const notFound = error?.status === 404;
  return (
    <div role="alert" className="container-site py-24 text-center">
      <p className="font-display text-6xl font-bold text-navy-100">{notFound ? '404' : '!'}</p>
      <h1 className="mt-4 text-2xl font-bold">{notFound ? 'Page not found' : title}</h1>
      <p className="mx-auto mt-2 max-w-md text-slate-500">{error?.message}</p>
      <Link to="/" className="btn-primary mt-8">
        Back to home
      </Link>
    </div>
  );
}
