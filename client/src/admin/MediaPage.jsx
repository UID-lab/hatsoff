import { useState } from 'react';
import Icon from '../components/Icon.jsx';
import { adminApi } from './api.js';
import { useAuth } from './AuthContext.jsx';
import { fileSize } from './format.js';
import MediaLibrary from './MediaLibrary.jsx';
import { Button, ErrorBox, Modal, useToast } from './ui.jsx';

/** Admins: make the images already in the library web-sized (first see what would change). */
function OptimizeExisting({ onDone }) {
  const toast = useToast();
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(null); // 'check' | 'apply'
  const [error, setError] = useState(null);

  async function run(apply) {
    setBusy(apply ? 'apply' : 'check');
    setError(null);
    try {
      const res = await adminApi.post('/media/optimize', { apply });
      if (apply) {
        setReport(null);
        toast({
          message: res.changed.length
            ? `Made ${res.changed.length} image${res.changed.length === 1 ? '' : 's'} web-sized: ${fileSize(res.bytesBefore)} → ${fileSize(res.bytesAfter)}.`
            : 'All images were already web-sized.',
          duration: 10000,
        });
        onDone();
      } else {
        setReport(res);
      }
    } catch (err) {
      setError(err);
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <div className="mb-6 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-lime-100 text-navy-900">
          <Icon name="sparkles" className="h-5 w-5" />
        </span>
        <div className="min-w-[14rem] flex-1">
          <p className="font-semibold text-navy-950">Make existing images web-sized</p>
          <p className="text-sm text-slate-600">New uploads are resized automatically. This does the same for the images already here, without changing their names.</p>
        </div>
        <Button variant="secondary" onClick={() => run(false)} busy={busy === 'check'}>
          Check images
        </Button>
      </div>
      {error && !report && (
        <div className="mb-6">
          <ErrorBox error={error} />
        </div>
      )}
      {report && (
        <Modal
          open
          wide
          onClose={() => setReport(null)}
          title={report.changed.length ? `${report.changed.length} of ${report.checked} images can be made web-sized` : 'All images are already web-sized'}
          footer={
            <>
              <Button variant="secondary" onClick={() => setReport(null)} disabled={busy === 'apply'}>
                {report.changed.length ? 'Not now' : 'Close'}
              </Button>
              {report.changed.length > 0 && (
                <Button variant="accent" onClick={() => run(true)} busy={busy === 'apply'}>
                  Make them web-sized
                </Button>
              )}
            </>
          }
        >
          {error && <ErrorBox error={error} />}
          {report.changed.length > 0 ? (
            <>
              <p className="text-[15px] leading-relaxed text-slate-700">
                Together {fileSize(report.bytesBefore)} → {fileSize(report.bytesAfter)}. Large images are scaled down and photos re-compressed; small logos
                are left alone. Names stay the same, so nothing on the site needs changing. The originals are kept on the server (in{' '}
                <code className="rounded bg-slate-100 px-1">media/.originals</code>).
              </p>
              <ul className="mt-4 max-h-80 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200 text-sm">
                {report.changed.map((c) => (
                  <li key={c.path} className="flex flex-wrap items-center gap-x-3 px-3 py-2">
                    <span className="min-w-0 flex-1 truncate font-medium text-slate-800">{c.path.replace('/media/images/', '')}</span>
                    <span className="text-slate-500">
                      {c.resized ? `${c.from} → ${c.to}` : c.to}, {fileSize(c.before)} → {fileSize(c.after)}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-[15px] text-slate-700">Nothing needs doing: {report.checked} images checked.</p>
          )}
        </Modal>
      )}
    </>
  );
}

export default function MediaPage() {
  const { user } = useAuth();
  const [version, setVersion] = useState(0);
  return (
    <div>
      <p className="text-sm font-semibold uppercase tracking-wider text-lime-700">Tools</p>
      <h1 className="mt-1 font-display text-3xl font-bold text-navy-950">Media library</h1>
      <p className="mt-2 mb-6 max-w-3xl text-[15px] leading-relaxed text-slate-600">
        Images, PDFs and videos used on the website. Upload here, then choose the file in any image or link field (the “Choose…” and “File…” buttons), or copy
        its path. Renaming a file changes the links to it too; a file can only be deleted once nothing uses it.
      </p>
      {user?.role === 'admin' && <OptimizeExisting onDone={() => setVersion((v) => v + 1)} />}
      <MediaLibrary key={version} mode="page" />
    </div>
  );
}
