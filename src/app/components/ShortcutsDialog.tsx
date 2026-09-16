import { Keyboard } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogTrigger, Tip } from '@/app/components/ui';

const GROUPS: { title: string; rows: [string, string][] }[] = [
  {
    title: 'Drawing',
    rows: [
      ['B / E / U', 'Brush, eraser, soften'],
      ['F / I', 'Fill, pick value'],
      ['R / O / P / G', 'Rectangle, ellipse, polygon, gradient'],
      ['H, or hold Space', 'Pan'],
      ['[ and ]', 'Smaller / larger brush'],
      ['X', 'Swap paint value with secondary'],
      ['Ctrl+Z, Ctrl+Y', 'Undo, redo'],
      ['Enter / Esc', 'Close / cancel polygon'],
      ['0', 'Fit the canvas'],
    ],
  },
  {
    title: 'Photo depth',
    rows: [
      ['Click', 'Add include point (Subject tool)'],
      ['Right-click or Alt-click', 'Add exclude point'],
      ['Double-click', 'Finish lasso'],
      ['Esc', 'Clear lasso or points'],
      ['Ctrl+V', 'Paste a photo'],
    ],
  },
  {
    title: 'Stereogram preview',
    rows: [
      ['1', 'View at 100 % (one output pixel per screen pixel)'],
      ['0', 'Fit the preview to the workspace'],
    ],
  },
  {
    title: 'Everywhere',
    rows: [
      ['Drop an image on the canvas', 'Use it as the mask'],
      ['Drop a MagicEyeEditor PNG', 'Restore its settings'],
    ],
  },
];

export function ShortcutsDialog() {
  return (
    <Dialog>
      <Tip content="Keyboard shortcuts" side="bottom">
        <DialogTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="Keyboard shortcuts">
            <Keyboard />
          </Button>
        </DialogTrigger>
      </Tip>
      <DialogContent title="Shortcuts">
        <div className="flex flex-col gap-4">
          {GROUPS.map((g) => (
            <section key={g.title} className="flex flex-col gap-1.5">
              <h3 className="text-sm font-medium">{g.title}</h3>
              <dl className="grid grid-cols-[minmax(0,11rem)_1fr] gap-x-3 gap-y-1 text-xs">
                {g.rows.map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="text-text">
                      <kbd className="rounded border border-line bg-raised px-1 py-0.5 font-sans text-[11px]">{k}</kbd>
                    </dt>
                    <dd className="text-muted">{v}</dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
