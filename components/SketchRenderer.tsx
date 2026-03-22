'use client';

/**
 * SketchRenderer — utility module for converting stroke data to RoughJS paths.
 *
 * This module provides helper functions used by the CanvasBoard to render
 * strokes with the hand-drawn Excalidraw aesthetic. It encapsulates the
 * RoughJS curve generation and smoothing logic.
 */

import type { StrokeData, StrokePoint } from '@/types/socket-events';

// ─── Point smoothing (Catmull-Rom → Bezier control points) ───────────────

export function smoothPoints(points: StrokePoint[], tension = 0.5): StrokePoint[] {
  if (points.length < 3) return points;

  const smoothed: StrokePoint[] = [points[0]];

  for (let i = 1; i < points.length - 1; i++) {
    const prev = points[i - 1];
    const curr = points[i];
    const next = points[i + 1];

    smoothed.push({
      x: curr.x + (next.x - prev.x) * tension * 0.1,
      y: curr.y + (next.y - prev.y) * tension * 0.1,
      pressure: curr.pressure,
      timestamp: curr.timestamp,
    });
  }

  smoothed.push(points[points.length - 1]);
  return smoothed;
}

// ─── Simplify points (Ramer-Douglas-Peucker) ────────────────────────────

function perpendicularDist(
  point: StrokePoint,
  lineStart: StrokePoint,
  lineEnd: StrokePoint
): number {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const mag = Math.sqrt(dx * dx + dy * dy);
  if (mag === 0) return Math.sqrt((point.x - lineStart.x) ** 2 + (point.y - lineStart.y) ** 2);

  const u = ((point.x - lineStart.x) * dx + (point.y - lineStart.y) * dy) / (mag * mag);
  const closestX = lineStart.x + u * dx;
  const closestY = lineStart.y + u * dy;
  return Math.sqrt((point.x - closestX) ** 2 + (point.y - closestY) ** 2);
}

export function simplifyPoints(points: StrokePoint[], epsilon = 0.001): StrokePoint[] {
  if (points.length < 3) return points;

  let maxDist = 0;
  let maxIdx = 0;

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDist(points[i], points[0], points[points.length - 1]);
    if (dist > maxDist) {
      maxDist = dist;
      maxIdx = i;
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPoints(points.slice(0, maxIdx + 1), epsilon);
    const right = simplifyPoints(points.slice(maxIdx), epsilon);
    return [...left.slice(0, -1), ...right];
  }

  return [points[0], points[points.length - 1]];
}

// ─── Convert StrokeData to drawable curve points ─────────────────────────

export function strokeToCanvasPoints(
  stroke: StrokeData,
  canvasWidth: number,
  canvasHeight: number
): [number, number][] {
  const simplified = simplifyPoints(stroke.points, 0.001);
  const smoothed = smoothPoints(simplified);

  return smoothed.map(p => [p.x * canvasWidth, p.y * canvasHeight]);
}

// ─── Calculate stroke bounding box ───────────────────────────────────────

export function getStrokeBounds(
  stroke: StrokeData,
  canvasWidth: number,
  canvasHeight: number
): { minX: number; minY: number; maxX: number; maxY: number } {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const p of stroke.points) {
    const px = p.x * canvasWidth;
    const py = p.y * canvasHeight;
    minX = Math.min(minX, px);
    minY = Math.min(minY, py);
    maxX = Math.max(maxX, px);
    maxY = Math.max(maxY, py);
  }

  return { minX, minY, maxX, maxY };
}
