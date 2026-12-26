import { useRef, useState } from 'react';
import { ChevronDown, Database, Download, FileImage, Layers2, Upload } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/app/components/ui';
import { encodeStereogramPng, type StereogramMetadata } from '@/core/stereogram';
import { encodeDepthPng16, encodeMaskPng, encodeRgbaPng } from '@/core/png';
import { depthToMask16 } from '@/core/depth';
import { useStore } from '@/app/store';
import { rgbaToBlob } from '@/app/lib/imageio';
import { downloadBytes, timestampSlug } from '@/app/lib/download';
import { errorMessage } from '@/app/lib/errors';
import { useDepthStore } from '@/app/features/mask-depth/depthStore';

const slug = (s: string) => s.replace(/[^\w.-]+/g, '_').replace(/^_+|_+$/g, '') || 'export';

export function ExportMenu() {
  const renderFull = useStore((s) => s.renderFull);
  const params = useStore((s) => s.params);
  const maskId = useStore((s) => s.maskId);
  const patternId = useStore((s) => s.patternId);
  const maskName = useStore((s) => s.maskName);
  const maskSource = useStore((s) => s.maskSource);
  const effectiveMask = useStore((s) => s.effectiveMask);
  const pattern = useStore((s) => s.pattern);
  const patternName = useStore((s) => s.patternName);
  const exportLibrary = useStore((s) => s.exportLibrary);
  const importLibrary = useStore((s) => s.importLibrary);
  const dbReady = useStore((s) => s.dbStatus === 'ready');
  const depth = useDepthStore((s) => s.depth);
  const depthNear = useDepthStore((s) => s.near);
  const depthFar = useDepthStore((s) => s.far);
  const depthInvert = useDepthStore((s) => s.invert);
  const [busy, setBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    setNotice(null);
    try {
      await fn();
    } catch (e) {
      setNotice(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const metadata = (): StereogramMetadata => ({
    app: 'MagicEyeEditor',
    version: 1,
    params,
    maskId,
    patternId,
    maskName,
    createdAt: new Date().toISOString(),
  });

  const exportPng = () =>
    run('Rendering…', async () => {
      const img = await renderFull();
      downloadBytes(encodeStereogramPng(img, metadata()), `stereogram-${timestampSlug()}.png`, 'image/png');
    });

  const exportJpeg = () =>
    run('Rendering…', async () => {
      const img = await renderFull();
      downloadBytes(await rgbaToBlob(img, 'image/jpeg', 0.92), `stereogram-${timestampSlug()}.jpg`, 'image/jpeg');
    });

  const exportMask = () => run('Exporting…', async () => downloadBytes(encodeMaskPng(effectiveMask), `${slug(maskName)}-mask.png`, 'image/png'));

  const exportDepth16 = () =>
    run('Exporting…', async () => {
      if (!depth) return;
      downloadBytes(
        encodeDepthPng16(depthToMask16(depth, { near: depthNear, far: depthFar, invert: depthInvert })),
        `${slug(maskName)}-depth16.png`,
        'image/png',
      );
    });

  const exportPattern = () =>
    run('Exporting…', async () => {
      if (pattern) downloadBytes(encodeRgbaPng(pattern), `${slug(patternName ?? 'pattern')}.png`, 'image/png');
    });

  const backup = () => run('Exporting…', exportLibrary);

  const onImportFile = (file: File) =>
    run('Importing…', async () => {
      const s = await importLibrary(file);
      setNotice(`Imported ${s.masks} masks, ${s.patterns} patterns, ${s.presets} presets, ${s.projects} projects.`);
    });

  return (
    <div className="flex items-center gap-2">
      {notice && <span className="max-w-72 truncate text-xs text-muted">{notice}</span>}
      <Button variant="primary" size="sm" onClick={exportPng} disabled={busy !== null}>
        <Download />
        {busy ?? 'Export PNG'}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="secondary" size="icon" aria-label="More export options" disabled={busy !== null}>
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-60">
          <DropdownMenuLabel>Stereogram</DropdownMenuLabel>
          <DropdownMenuItem onSelect={exportPng}>
            <FileImage /> PNG with settings embedded
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={exportJpeg}>
            <FileImage /> JPEG
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Sources</DropdownMenuLabel>
          <DropdownMenuItem onSelect={exportMask}>
            <Layers2 /> Mask PNG (8-bit)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={exportDepth16} disabled={!depth || maskSource !== 'depth'}>
            <Layers2 /> Depth PNG (16-bit)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={exportPattern} disabled={!pattern}>
            <FileImage /> Pattern PNG
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuLabel>Library</DropdownMenuLabel>
          <DropdownMenuItem onSelect={backup} disabled={!dbReady}>
            <Database /> Back up library (.sqlite)
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => fileRef.current?.click()} disabled={!dbReady}>
            <Upload /> Import library backup…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <input
        ref={fileRef}
        type="file"
        accept=".sqlite,.sqlite3,.db,application/vnd.sqlite3,application/octet-stream"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void onImportFile(f);
          e.target.value = '';
        }}
      />
    </div>
  );
}
