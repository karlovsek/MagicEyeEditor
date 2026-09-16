import { useStore } from '@/app/store';
import { AssetGrid } from './AssetGrid';

export function PatternGallery() {
  const patterns = useStore((s) => s.patterns);
  const patternId = useStore((s) => s.patternId);
  const usePattern = useStore((s) => s.usePattern);
  return (
    <AssetGrid
      kind="patterns"
      assets={patterns}
      selectedId={patternId}
      onUse={(id) => void usePattern(id)}
      addLabel="Add pattern image"
      emptyText="No patterns match. Add a small, busy image tile with the + button, or drop one here."
      tiled
    />
  );
}
