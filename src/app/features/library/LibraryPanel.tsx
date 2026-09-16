import { useState } from 'react';
import { Segmented } from '@/app/components/ui';
import { PatternGallery } from './PatternGallery';
import { MaskGallery } from './MaskGallery';
import { ProjectsPanel } from './ProjectsPanel';

type Section = 'masks' | 'patterns' | 'projects';

export function LibraryPanel() {
  const [section, setSection] = useState<Section>('patterns');
  return (
    <div className="flex flex-col">
      <div className="px-4 pt-3">
        <Segmented<Section>
          value={section}
          onValueChange={setSection}
          options={[
            { value: 'patterns', label: 'Patterns' },
            { value: 'masks', label: 'Masks' },
            { value: 'projects', label: 'Projects' },
          ]}
          size="sm"
          className="w-full"
          aria-label="Library section"
        />
      </div>
      {section === 'patterns' && <PatternGallery />}
      {section === 'masks' && <MaskGallery />}
      {section === 'projects' && <ProjectsPanel />}
    </div>
  );
}
