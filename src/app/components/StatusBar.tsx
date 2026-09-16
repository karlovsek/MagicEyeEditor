import { useStore } from '@/app/store';
import { viewingInfo } from '@/core/stereogram';

export function StatusBar() {
  const params = useStore((s) => s.params);
  const ms = useStore((s) => s.lastRenderMs);
  const scale = useStore((s) => s.previewScale);
  const mask = useStore((s) => s.effectiveMask);
  const dbStatus = useStore((s) => s.dbStatus);
  const persistence = useStore((s) => s.persistence);
  const info = viewingInfo(params);
  const storage =
    dbStatus === 'pending' ? 'Opening library…' : dbStatus === 'error' ? 'Library unavailable' : persistence === 'opfs' ? 'Library saved locally' : 'Library in memory (snapshot)';
  return (
    <footer className="flex h-6 shrink-0 items-center gap-4 border-t border-line bg-panel px-3 text-[11px] text-muted">
      <span>
        Output {params.width}×{params.height}
      </span>
      <span>
        Mask {mask.width}×{mask.height}
      </span>
      <span title="Distance between repeats of the background texture, and how far the nearest points shift between the eyes">
        Repeat {info.repeatPx} px ≈ {info.repeatCm.toFixed(1)} cm, disparity {info.disparityPx} px
      </span>
      <span className={dbStatus === 'error' ? 'text-danger' : undefined}>{storage}</span>
      {ms !== null && (
        <span className="ml-auto">
          Preview {scale < 1 ? `at ${Math.round(scale * 100)}%` : 'full size'}, {ms} ms
        </span>
      )}
    </footer>
  );
}
