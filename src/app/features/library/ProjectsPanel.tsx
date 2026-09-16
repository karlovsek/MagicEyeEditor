import { useEffect, useState } from 'react';
import { FolderOpen, Save, Trash2 } from 'lucide-react';
import { Button, Input } from '@/app/components/ui';
import { useStore } from '@/app/store';

/** Saved combinations of mask, pattern and render parameters. */
export function ProjectsPanel() {
  const projects = useStore((s) => s.projects);
  const refreshProjects = useStore((s) => s.refreshProjects);
  const saveProject = useStore((s) => s.saveProject);
  const loadProject = useStore((s) => s.loadProject);
  const deleteProject = useStore((s) => s.deleteProject);
  const dbReady = useStore((s) => s.dbStatus === 'ready');
  const maskName = useStore((s) => s.maskName);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<string | null>(null);

  useEffect(() => {
    if (dbReady) void refreshProjects();
  }, [dbReady, refreshProjects]);

  const save = async () => {
    setBusy('save');
    try {
      await saveProject(name.trim() || maskName);
      setName('');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 p-4">
      <p className="text-xs text-muted">A project remembers the mask, the pattern and every render setting. The mask is saved to the library if it is not there yet.</p>
      <div className="flex gap-2">
        <Input placeholder={`Name (default “${maskName}”)`} value={name} onChange={(e) => setName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && void save()} />
        <Button size="sm" variant="primary" onClick={save} disabled={!dbReady || busy !== null}>
          <Save /> Save
        </Button>
      </div>
      {projects.length === 0 ? (
        <p className="rounded-md border border-dashed border-line p-4 text-center text-xs text-muted">No projects yet. Save the current setup to come back to it later.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {projects.map((p) => (
            <li key={p.id} className="flex items-center gap-1 rounded-md border border-line px-2 py-1.5 text-xs">
              <button type="button" className="flex min-w-0 flex-1 flex-col text-left" onClick={() => void loadProject(p.id)} title="Open project">
                <span className="truncate">{p.name}</span>
                <span className="text-[11px] text-muted">{new Date(p.updated_at).toLocaleString()}</span>
              </button>
              <Button size="icon-sm" variant="ghost" aria-label={`Open ${p.name}`} onClick={() => void loadProject(p.id)}>
                <FolderOpen />
              </Button>
              <Button
                size="icon-sm"
                variant={confirm === p.id ? 'danger' : 'ghost'}
                aria-label={confirm === p.id ? 'Confirm delete' : `Delete ${p.name}`}
                onClick={() => {
                  if (confirm === p.id) {
                    void deleteProject(p.id);
                    setConfirm(null);
                  } else setConfirm(p.id);
                }}
                onBlur={() => setConfirm(null)}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
