import { useStore } from '@/app/store';
import { AssetGrid } from './AssetGrid';
import { SampleMasks } from './SampleMasks';

export function MaskGallery() {
  const masks = useStore((s) => s.libraryMasks);
  const maskId = useStore((s) => s.maskId);
  const useLibraryMask = useStore((s) => s.useLibraryMask);
  const filter = useStore((s) => s.libraryFilter);
  const query = useStore((s) => s.libraryQuery);
  return (
    <AssetGrid
      kind="masks"
      assets={masks}
      selectedId={maskId}
      onUse={(id) => void useLibraryMask(id)}
      addLabel="Add mask image"
      emptyText="No masks match. Make one with the Text, Draw, 3D model or Photo depth tools, or drop a grayscale image here."
    >
      {filter === 'all' && !query.trim() && <SampleMasks />}
    </AssetGrid>
  );
}
