// The dark full-screen frame with a white card, shared by the log-in, forgot-password and
// reset-password screens.
export default function AuthScreen({ title, intro, onSubmit, children }) {
  return (
    <div className="grid min-h-screen place-items-center bg-navy-950 px-4 py-12">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(60rem_40rem_at_80%_-10%,rgba(179,203,21,0.16),transparent),radial-gradient(50rem_30rem_at_0%_110%,rgba(44,109,143,0.45),transparent)]"
      />
      <div className="relative w-full max-w-md">
        <p className="mb-6 text-center">
          <span className="font-display text-3xl font-bold tracking-wide text-white">HATSOFF</span>
          <span className="ml-2 rounded bg-lime-500 px-2 py-0.5 align-middle text-xs font-bold uppercase tracking-wider text-navy-950">Admin</span>
        </p>
        <form onSubmit={onSubmit} className="space-y-5 rounded-2xl bg-white p-8 shadow-2xl">
          <div>
            <h1 className="font-display text-2xl font-bold text-navy-950">{title}</h1>
            {intro && <p className="mt-1 text-sm leading-relaxed text-slate-600">{intro}</p>}
          </div>
          {children}
        </form>
        <p className="mt-6 text-center text-sm">
          <a href="/" className="font-semibold text-navy-100 hover:text-white">
            ← Back to the website
          </a>
        </p>
      </div>
    </div>
  );
}
