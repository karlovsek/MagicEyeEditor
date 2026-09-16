import type { SqlDriver } from './driver';
import { migrate } from './migrate';
import { AssetRepo } from './repos/assets';
import { PresetsRepo } from './repos/presets';
import { ProjectsRepo } from './repos/projects';
import { SettingsRepo } from './repos/settings';

export type { SqlDriver, SqlValue } from './driver';
export { migrate, currentVersion } from './migrate';
export { SCHEMA_VERSION, MIGRATIONS } from './schema';
export { newId, type IdPrefix } from './ids';
export { SettingsRepo } from './repos/settings';
export { PresetsRepo, type PresetRow } from './repos/presets';
export {
  AssetRepo,
  type AssetKind,
  type AssetOrigin,
  type AssetRow,
  type AssetSummary,
  type AssetInput,
  type AssetPatch,
  type AssetQuery,
} from './repos/assets';
export { ProjectsRepo, type ProjectRow, type ProjectInput } from './repos/projects';

/** All repositories over one connection. Runs migrations on construction. */
export class Library {
  readonly settings: SettingsRepo;
  readonly presets: PresetsRepo;
  readonly masks: AssetRepo;
  readonly patterns: AssetRepo;
  readonly projects: ProjectsRepo;

  constructor(
    readonly db: SqlDriver,
    now: () => number = () => Date.now(),
  ) {
    migrate(db);
    this.settings = new SettingsRepo(db);
    this.presets = new PresetsRepo(db, now);
    this.masks = new AssetRepo(db, 'masks', now);
    this.patterns = new AssetRepo(db, 'patterns', now);
    this.projects = new ProjectsRepo(db, now);
  }
}
