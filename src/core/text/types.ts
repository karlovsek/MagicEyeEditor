export type TextAlign = 'left' | 'center' | 'right';

export interface TextLayoutOptions {
  fontSize: number;
  /** Multiplier of fontSize. */
  lineHeight: number;
  /** Extra pixels between characters. */
  letterSpacing: number;
  align: TextAlign;
  padding: number;
}

export interface LaidOutLine {
  text: string;
  x: number;
  baselineY: number;
  width: number;
}

export interface TextLayout {
  lines: LaidOutLine[];
  width: number;
  height: number;
}

export type DepthStyle =
  | { kind: 'flat'; level: number }
  | { kind: 'gradient'; direction: 'vertical' | 'horizontal'; from: number; to: number }
  | { kind: 'bevel'; radius: number; profile: 'linear' | 'round'; plateau: number };

export interface FontSpec {
  family: string;
  weight: number;
  italic: boolean;
}
