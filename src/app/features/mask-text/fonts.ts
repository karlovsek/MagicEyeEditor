export interface FontOption {
  family: string;
  label: string;
  /** Present for bundled variable fonts so the weight slider can be shown as continuous. */
  variable?: boolean;
}

/** Fonts that ship with the app plus families that exist on almost every system. */
export const CURATED_FONTS: FontOption[] = [
  { family: 'Inter Variable', label: 'Inter', variable: true },
  { family: 'Fraunces Variable', label: 'Fraunces', variable: true },
  { family: 'Arial', label: 'Arial' },
  { family: 'Arial Black', label: 'Arial Black' },
  { family: 'Impact', label: 'Impact' },
  { family: 'Verdana', label: 'Verdana' },
  { family: 'Trebuchet MS', label: 'Trebuchet' },
  { family: 'Georgia', label: 'Georgia' },
  { family: 'Times New Roman', label: 'Times New Roman' },
  { family: 'Courier New', label: 'Courier New' },
  { family: 'Comic Sans MS', label: 'Comic Sans' },
];

interface LocalFontData {
  family: string;
  fullName: string;
  style: string;
}

declare global {
  interface Window {
    queryLocalFonts?: () => Promise<LocalFontData[]>;
  }
}

export function canQueryLocalFonts(): boolean {
  return typeof window !== 'undefined' && typeof window.queryLocalFonts === 'function';
}

/** Asks the browser for installed font families (prompts for permission the first time). */
export async function loadLocalFonts(): Promise<FontOption[]> {
  if (!canQueryLocalFonts()) return [];
  const fonts = await window.queryLocalFonts!();
  const families = new Set<string>();
  for (const f of fonts) families.add(f.family);
  return [...families].sort((a, b) => a.localeCompare(b)).map((family) => ({ family, label: family }));
}

export function cssFont(family: string, weight: number, italic: boolean, sizePx: number): string {
  return `${italic ? 'italic ' : ''}${weight} ${sizePx}px "${family}"`;
}
