import { useState } from 'react';
import { Settings } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogTrigger, Field, Segmented, SimpleSelect, Tip } from '@/app/components/ui';
import { depthModelOptions, depthModels, offeredDtypes, pickDtype } from '@/core/depth';
import { useDepthStore } from '@/app/features/mask-depth/depthStore';
import { useStore, type AppSettings, type Theme } from '@/app/store';

const DTYPE_HINTS: Record<string, string> = {
  q4f16: 'Smallest download, good quality',
  fp16: 'Larger download, best quality on GPU',
};

export function SettingsDialog() {
  const settings = useStore((s) => s.settings);
  const setSetting = useStore((s) => s.setSetting);
  const persistence = useStore((s) => s.persistence);
  const dbStatus = useStore((s) => s.dbStatus);
  const resetLibrary = useStore((s) => s.resetLibrary);
  const [armed, setArmed] = useState(false);

  const models = depthModels();
  const modelsState = useDepthStore((s) => s.manifest);
  const checkModels = useDepthStore((s) => s.checkModels);
  const manifest = typeof modelsState === 'object' ? modelsState : null;
  const dtypes = offeredDtypes(models.find((m) => m.repo === settings.depthModel) ?? models[0], manifest);

  const persistenceText =
    dbStatus === 'pending'
      ? 'Opening the library…'
      : dbStatus === 'error'
        ? 'The library could not be opened. Changes will not be saved.'
        : persistence === 'opfs'
          ? 'Library stored in this browser’s private file system (OPFS).'
          : 'Private file storage is unavailable here; the library is kept in memory and snapshotted to IndexedDB after each change.';

  return (
    <Dialog
      onOpenChange={(open) => {
        setArmed(false);
        if (open && modelsState === 'unknown') void checkModels();
      }}
    >
      <Tip content="Settings" side="bottom">
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Settings">
            <Settings />
          </Button>
        </DialogTrigger>
      </Tip>
      <DialogContent title="Settings">
        <div className="flex flex-col gap-5">
          <Field label="Appearance">
            <Segmented<Theme>
              value={settings.theme}
              onValueChange={(theme) => setSetting('theme', theme)}
              options={[
                { value: 'dark', label: 'Dark' },
                { value: 'light', label: 'Light' },
              ]}
              size="sm"
            />
          </Field>

          <Field label="Depth model" hint="Used by Photo depth. Weights are loaded from this site, never downloaded at run time.">
            <SimpleSelect value={settings.depthModel} options={depthModelOptions(settings.depthDtype, manifest)} onValueChange={(v) => setSetting('depthModel', v)} />
          </Field>
          <Field label="Model precision">
            <SimpleSelect
              value={pickDtype(dtypes, settings.depthDtype)}
              options={dtypes.map((t) => ({ value: t as AppSettings['depthDtype'], label: t, description: DTYPE_HINTS[t] }))}
              onValueChange={(v) => setSetting('depthDtype', v)}
            />
          </Field>

          <div className="flex flex-col gap-2 border-t border-line pt-4">
            <h3 className="text-sm font-medium">Storage</h3>
            <p className="text-xs text-muted">{persistenceText}</p>
            <div className="flex items-center justify-between gap-3 pt-1">
              <span className="text-xs text-muted">Remove every saved mask, pattern, preset and project.</span>
              <Button
                variant={armed ? 'danger' : 'outline'}
                size="sm"
                disabled={dbStatus !== 'ready'}
                onClick={async () => {
                  if (!armed) return setArmed(true);
                  await resetLibrary();
                  setArmed(false);
                }}
              >
                {armed ? 'Click again to erase' : 'Reset library'}
              </Button>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
