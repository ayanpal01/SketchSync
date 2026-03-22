import type { StrokeStyle } from '@/types/socket-events';

// ─── RoughJS default options for Excalidraw-style sketching ──────────────

export interface RoughStrokeOptions {
  roughness: number;
  bowing: number;
  strokeWidth: number;
  stroke: string;
  curveFitting: number;
  seed: number;
}

export function getRoughOptions(style: StrokeStyle, seed?: number): RoughStrokeOptions {
  const isEraser = style.tool === 'eraser';
  return {
    roughness: isEraser ? 0 : style.roughness,
    bowing: isEraser ? 0 : 1.5,
    strokeWidth: style.width,
    stroke: isEraser ? '#FFFFFF' : style.color,
    curveFitting: 0.95,
    seed: seed ?? Math.floor(Math.random() * 2 ** 31),
  };
}

// ─── Default stroke style ────────────────────────────────────────────────

export const DEFAULT_STROKE_STYLE: StrokeStyle = {
  color: '#1e1e1e',
  width: 2,
  tool: 'pen',
  roughness: 1.2,
  fontFamily: '"Comic Sans MS", "Chalkboard SE", sans-serif',
};

// ─── Canvas background styling ───────────────────────────────────────────

export const CANVAS_BG_COLOR = '#FAFAFA';

export const GRID_CONFIG = {
  size: 30,
  color: 'rgba(0, 0, 0, 0.04)',
  dotSize: 1.5,
} as const;
