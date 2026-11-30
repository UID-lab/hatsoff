import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icon.jsx';
import { resolveUrl } from '../lib/api.js';
import { adminApi } from './api.js';
import { fileSize, timeAgo } from './format.js';
import { Badge, Button, ErrorBox, Loading, Modal, TextInput, useConfirm, useToast } from './ui.jsx';

const FILTERS = [
  ['all', 'All files'],
  ['images', 'Images'],
  ['pdf', 'PDFs'],
  ['video', 'Videos'],
];

/** What happened to an upload, e.g. "resized from 4032×3024 to 2000×1500 (3.1 MB → 412 KB)". */
function uploadMessage(f) {
  if (f.resized) {
    return `Uploaded ${f.name}, resized from ${f.originalWidth}×${f.originalHeight} to ${f.width}×${f.height} (${fileSize(f.originalSize)} → ${fileSize(f.size)})`;
  }
  if (f.optimized && f.size < f.originalSize) return `Uploaded ${f.name}, made smaller (${fileSize(f.originalSize)} → ${fileSize(f.size)})`;
  return `Uploaded ${f.name}`;
}

const extOf = (name) => name.slice(name.lastIndexOf('.'));
const stemOf = (name) => name.slice(0, name.lastIndexOf('.'));

/** "Pages › Facilities (Header photo)" lines, linking to the table. */
function UsageList({ uses }) {
  return (
    <ul className="mt-3 max-h-60 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3 text-sm">
      {uses.map((u, i) => (
        <li key={i}>
          <Link to={`/admin/t/${u.table}`} className="font-semibold text-navy-600 hover:underline">
            {u.tableLabel} › {u.title}
          </Link>{' '}
          <span className="text-slate-500">({u.columnLabel})</span>
        </li>
      ))}
    </ul>
  );
}

/** Rename one file; links to it in the content are changed too. */
function RenameDialog({ file, onClose, onRenamed }) {
  const [name, setName] = useState(stemOf(file.name));
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    try {
      onRenamed(await adminApi.post('/media/rename', { path: file.path, name: `${name}${extOf(file.name)}` }));
    } catch (err) {
      setError(err);
      setBusy(false);
    }
  }
  return (
    <Modal
      open
      onClose={onClose}
      title={`Rename ${file.name}`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="accent" onClick={submit} busy={busy}>
            Rename
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        <ErrorBox error={error} />
        <div className="flex items-end gap-2">
          <TextInput label="New name" className="flex-1" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <span className="pb-2.5 font-mono text-sm text-slate-500">{extOf(file.name)}</span>
        </div>
        <p className="text-sm leading-relaxed text-slate-600">
          Letters, numbers and hyphens; spaces become hyphens.{' '}
          {file.uses
            ? `The ${file.uses} place${file.uses === 1 ? '' : 's'} on the site that use this file are changed to the new name at the same time, so nothing breaks.`
            : 'Nothing on the site uses this file yet.'}
        </p>
      </form>
    </Modal>
  );
}

/**
 * The media library: browse, search, upload, rename and delete files.
 * mode "page" shows the file actions; mode "picker" calls onPick(path) when a file is chosen.
 */
export default function MediaLibrary({ mode = 'page', only = 'all', onPick }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [files, setFiles] = useState(null);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState(only);
  const [search, setSearch] = useState('');
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [fresh, setFresh] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [blocked, setBlocked] = useState(null); // { file, uses } when a delete isn't possible yet
  const input = useRef(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setFiles(await adminApi.get('/media'));
    } catch (err) {
      setError(err);
    }
  }, []);
  useEffect(() => {
    load();
  }, [load]);

  async function upload(list) {
    const chosen = Array.from(list || []);
    if (!chosen.length) return;
    setUploading(true);
    let last = null;
    for (const file of chosen) {
      try {
        last = await adminApi.upload(file);
        toast({ message: uploadMessage(last), duration: 9000 });
      } catch (err) {
        toast({ message: `${file.name}: ${err.message}`, tone: 'error' });
      }
    }
    setUploading(false);
    if (last) {
      setFresh(last.path);
      await load();
    }
  }

  async function remove(f) {
    if (f.uses) {
      try {
        setBlocked({ file: f, uses: (await adminApi.get(`/media/usage?path=${encodeURIComponent(f.path)}`)).uses });
      } catch (err) {
        toast({ message: err.message, tone: 'error' });
      }
      return;
    }
    const ok = await confirm({
      title: `Delete ${f.name}?`,
      message: 'Nothing on the site uses it. It is kept in the trash for 30 days, so you can undo this from the message that appears.',
      confirmLabel: 'Delete',
      danger: true,
    });
    if (!ok) return;
    try {
      const res = await adminApi.del(`/media?path=${encodeURIComponent(f.path)}`);
      await load();
      toast({
        message: `Deleted ${f.name}`,
        duration: 12000,
        action: {
          label: 'Undo',
          onClick: async () => {
            try {
              await adminApi.post('/media/restore', { trashId: res.trashId });
              toast({ message: `Restored ${f.name}` });
              await load();
            } catch (err) {
              toast({ message: err.message, tone: 'error' });
            }
          },
        },
      });
    } catch (err) {
      toast({ message: err.message, tone: 'error', duration: 12000 });
      await load();
    }
  }

  function renamed(res) {
    setRenaming(null);
    setFresh(res.path);
    load();
    toast({
      message: `Renamed to ${res.name}${res.linksChanged ? `. ${res.linksChanged} link${res.linksChanged === 1 ? '' : 's'} on the site changed with it` : ''}.`,
      duration: 12000,
      action: {
        label: 'Undo',
        onClick: async () => {
          try {
            const back = await adminApi.post('/media/rename', { path: res.path, name: res.previousName, exact: true });
            setFresh(back.path);
            toast({ message: `Renamed back to ${back.name}` });
            await load();
          } catch (err) {
            toast({ message: err.message, tone: 'error' });
          }
        },
      },
    });
  }

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (files || []).filter((f) => (filter === 'all' || f.type === filter) && (!q || f.path.toLowerCase().includes(q)));
  }, [files, filter, search]);

  const action = 'inline-flex items-center gap-1 rounded px-1.5 py-1 text-xs font-semibold hover:bg-slate-100';

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        upload(e.dataTransfer.files);
      }}
      className={`rounded-xl ${dragging ? 'ring-4 ring-lime-400' : ''}`}
    >
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex rounded-lg bg-slate-100 p-1">
          {FILTERS.filter(([key]) => only === 'all' || key === only).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setFilter(key)}
              className={`rounded-md px-3 py-1.5 text-sm font-semibold ${filter === key ? 'bg-white text-navy-950 shadow-sm' : 'text-slate-600'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <label className="relative min-w-[12rem] flex-1">
          <span className="sr-only">Search files</span>
          <Icon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name…"
            className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-3 text-sm"
          />
        </label>
        <input
          ref={input}
          type="file"
          multiple
          accept={only === 'images' ? 'image/jpeg,image/png,image/webp,image/gif' : '.jpg,.jpeg,.png,.webp,.gif,.pdf,.mp4,.webm'}
          className="hidden"
          onChange={(e) => {
            upload(e.target.files);
            e.target.value = '';
          }}
        />
        <Button variant="accent" onClick={() => input.current?.click()} busy={uploading}>
          <Icon name="upload" className="h-4 w-4" strokeWidth={2.2} /> Upload
        </Button>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        JPG, PNG, WebP, GIF, PDF, MP4 or WebM. You can also drag files onto this area. Large photos are made web-sized and turned upright
        automatically, and hidden camera and GPS details are removed. Files are never overwritten: a number is added if the name exists.
      </p>

      <div className="mt-4">
        {error && <ErrorBox error={error} onRetry={load} />}
        {!files && !error && <Loading label="Loading files…" />}
        {files && !shown.length && <p className="py-10 text-center text-slate-500">No files match.</p>}
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {shown.map((f) => (
            <li
              key={f.path}
              className={`group flex flex-col overflow-hidden rounded-xl border bg-white ${f.path === fresh ? 'border-lime-500 ring-2 ring-lime-400' : 'border-slate-200'}`}
            >
              <button
                type="button"
                onClick={() => (mode === 'picker' ? onPick?.(f.path) : window.open(resolveUrl(f.path), '_blank', 'noopener'))}
                className="block w-full text-left"
                title={mode === 'picker' ? `Use ${f.name}` : `Open ${f.name}`}
              >
                <div className="grid aspect-[4/3] place-items-center overflow-hidden bg-slate-100">
                  {f.type === 'images' ? (
                    <img src={resolveUrl(f.path)} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <Icon name={f.type === 'video' ? 'video' : 'file'} className="h-10 w-10 text-slate-400" />
                  )}
                </div>
                <div className="px-3 py-2">
                  <p className="truncate text-sm font-medium text-slate-800">{f.name}</p>
                  <p className="text-xs text-slate-500">
                    {f.folder} · {fileSize(f.size)} · {timeAgo(f.modified)}
                  </p>
                </div>
              </button>
              {mode === 'page' && (
                <div className="mt-auto flex flex-wrap items-center gap-x-1 gap-y-1 border-t border-slate-100 px-2 py-1.5">
                  {f.uses ? <Badge tone="blue">Used ×{f.uses}</Badge> : <Badge tone="slate">Not used</Badge>}
                  <span className="ml-auto flex">
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(f.path);
                        toast({ message: `Copied ${f.path}` });
                      }}
                      className={`${action} text-navy-600`}
                      title={`Copy ${f.path}`}
                    >
                      <Icon name="copy" className="h-3.5 w-3.5" />
                      <span className="sr-only">Copy path of {f.name}</span>
                    </button>
                    <button type="button" onClick={() => setRenaming(f)} className={`${action} text-slate-700`} title="Rename">
                      <Icon name="edit" className="h-3.5 w-3.5" />
                      <span className="sr-only">Rename {f.name}</span>
                    </button>
                    <button type="button" onClick={() => remove(f)} className={`${action} text-red-700`} title="Delete">
                      <Icon name="trash" className="h-3.5 w-3.5" />
                      <span className="sr-only">Delete {f.name}</span>
                    </button>
                  </span>
                </div>
              )}
              {mode === 'picker' && f.path === fresh && (
                <div className="px-3 pb-2">
                  <Badge tone="green">Just uploaded</Badge>
                </div>
              )}
            </li>
          ))}
        </ul>
      </div>

      {renaming && <RenameDialog file={renaming} onClose={() => setRenaming(null)} onRenamed={renamed} />}
      {blocked && (
        <Modal
          open
          onClose={() => setBlocked(null)}
          title={`${blocked.file.name} is still in use`}
          footer={
            <Button variant="secondary" onClick={() => setBlocked(null)}>
              OK
            </Button>
          }
        >
          <p className="text-[15px] leading-relaxed text-slate-700">
            Deleting it would leave a broken image or link in {blocked.uses.length} place{blocked.uses.length === 1 ? '' : 's'}. Change{' '}
            {blocked.uses.length === 1 ? 'it' : 'them'} to another file first, then delete it:
          </p>
          <UsageList uses={blocked.uses} />
        </Modal>
      )}
    </div>
  );
}
