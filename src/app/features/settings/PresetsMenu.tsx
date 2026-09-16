import { useState } from 'react';
import { BookmarkPlus, ChevronDown, RotateCcw, Trash2 } from 'lucide-react';
import {
  Button,
  Dialog,
  DialogContent,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Input,
} from '@/app/components/ui';
import { DEFAULT_PARAMS, PRESETS, type StereogramParams } from '@/core/stereogram';
import { useStore } from '@/app/store';

export function PresetsMenu() {
  const presets = useStore((s) => s.presets);
  const applyPreset = useStore((s) => s.applyPreset);
  const setParams = useStore((s) => s.setParams);
  const savePreset = useStore((s) => s.savePreset);
  const deletePreset = useStore((s) => s.deletePreset);
  const dbReady = useStore((s) => s.dbStatus === 'ready');
  const [saveOpen, setSaveOpen] = useState(false);
  const [name, setName] = useState('');

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    await savePreset(trimmed);
    setName('');
    setSaveOpen(false);
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm">
            Presets
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-56">
          <DropdownMenuLabel>Built in</DropdownMenuLabel>
          {PRESETS.map((p) => (
            <DropdownMenuItem key={p.name} onSelect={() => applyPreset(p.params)}>
              <span className="flex flex-col">
                <span>{p.name}</span>
                <span className="text-[11px] text-muted">{p.description}</span>
              </span>
            </DropdownMenuItem>
          ))}
          {presets.length > 0 && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuLabel>Saved</DropdownMenuLabel>
              {presets.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  onSelect={() => applyPreset(JSON.parse(p.params) as Partial<StereogramParams>)}
                  className="group justify-between"
                >
                  <span>{p.name}</span>
                  <button
                    type="button"
                    aria-label={`Delete preset ${p.name}`}
                    className="rounded p-0.5 text-muted opacity-0 group-hover:opacity-100 hover:text-danger focus-visible:opacity-100"
                    onClick={(e) => {
                      e.stopPropagation();
                      e.preventDefault();
                      void deletePreset(p.id);
                    }}
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                </DropdownMenuItem>
              ))}
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setSaveOpen(true)} disabled={!dbReady}>
            <BookmarkPlus />
            Save current settings…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setParams(DEFAULT_PARAMS)}>
            <RotateCcw />
            Reset to defaults
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={saveOpen} onOpenChange={setSaveOpen}>
        <DialogContent title="Save preset" description="Keeps viewing, depth and texture settings. Output size is not part of a preset.">
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <Input autoFocus placeholder="Preset name" value={name} onChange={(e) => setName(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setSaveOpen(false)}>
                Cancel
              </Button>
              <Button variant="primary" type="submit" disabled={!name.trim()}>
                Save preset
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}
