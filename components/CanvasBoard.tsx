'use client';

import React, { useRef, useEffect, useCallback, useState, useImperativeHandle, forwardRef } from 'react';
import rough from 'roughjs';
import type { BoardElement, StrokePoint, StrokeStyle } from '@/types/socket-events';
import { getRoughOptions } from '@/lib/rough-config';

// ─── Types ───────────────────────────────────────────────────────────────

interface ActiveStroke {
  points: StrokePoint[];
  style: StrokeStyle;
}

export interface CanvasBoardHandle {
  startStroke: (strokeId: string, style: StrokeStyle) => void;
  addPointToStroke: (strokeId: string, point: StrokePoint) => void;
  endStroke: (strokeId: string) => void;
  addElement: (element: BoardElement) => void;
  updateElement: (element: BoardElement) => void;
  removeElement: (elementId: string) => void;
  undo: () => void;
  redo: (element: BoardElement) => void;
  clear: () => void;
  loadElements: (elements: BoardElement[]) => void;
  exportCanvas: () => HTMLCanvasElement | null;
  getElements: () => BoardElement[];
}

interface CanvasBoardProps {
  className?: string;
  theme?: 'light' | 'dark';
}

// ─── Component ───────────────────────────────────────────────────────────

const CanvasBoard = forwardRef<CanvasBoardHandle, CanvasBoardProps>(({ className = '', theme = 'light' }, ref) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [elements, setElements] = useState<BoardElement[]>([]);
  const activeStrokesRef = useRef<Map<string, ActiveStroke>>(new Map());
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const animFrameRef = useRef<number>(0);
  const scheduleRedrawRef = useRef<() => void>(() => {});
  const [dimensions, setDimensions] = useState({ width: 0, height: 0 });

  // ── Resize handling ─────────────────────────────────────────────────

  useEffect(() => {
    function handleResize() {
      if (canvasRef.current && canvasRef.current.parentElement) {
        setDimensions({
          width: canvasRef.current.parentElement.clientWidth,
          height: canvasRef.current.parentElement.clientHeight,
        });
      } else {
        setDimensions({
          width: window.innerWidth,
          height: window.innerHeight,
        });
      }
    }
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // ── Draw dot grid background ────────────────────────────────────────

  const drawGrid = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const step = 30;
    ctx.beginPath();
    // Get grid color from CSS variable
    const gridColor = getComputedStyle(document.body).getPropertyValue('--grid-color') || 'rgba(0,0,0,0.05)';
    ctx.fillStyle = gridColor;
    for (let x = 0; x < w; x += step) {
      for (let y = 0; y < h; y += step) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }, []);

  // ── Render a single stroke using RoughJS ────────────────────────────

  const renderStroke = useCallback((
    ctx: CanvasRenderingContext2D,
    rc: ReturnType<typeof rough.canvas>,
    points: StrokePoint[],
    style: StrokeStyle,
    canvasWidth: number,
    canvasHeight: number,
  ) => {
    if (points.length < 2) return;

    const opts = getRoughOptions(style);

    if (style.tool === 'eraser') {
      ctx.save();
      ctx.globalCompositeOperation = 'destination-out';
      ctx.strokeStyle = 'rgba(0,0,0,1)';
      ctx.lineWidth = style.width * 3;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      points.forEach((p, i) => {
        const x = p.x * canvasWidth;
        const y = p.y * canvasHeight;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
      return;
    }

    const curvePoints: [number, number][] = points.map(p => [
      p.x * canvasWidth,
      p.y * canvasHeight,
    ]);

    try {
      const drawable = rc.curve(curvePoints, {
        ...opts,
        roughness: opts.roughness * 0.6,
        strokeWidth: opts.strokeWidth * (1 + (points[0]?.pressure || 0.5) * 0.4),
      });
      rc.draw(drawable);
    } catch {
      ctx.save();
      ctx.strokeStyle = style.color;
      ctx.lineWidth = style.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      curvePoints.forEach(([x, y], i) => {
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.restore();
    }
  }, []);

  const getAdaptiveColor = useCallback((color: string, theme?: 'light' | 'dark') => {
    if (!theme) return color;
    const inkBlack = '#1e1e1e'.toLowerCase();
    const inkWhite = '#ffffff'.toLowerCase();
    const target = color.toLowerCase();
    
    if (theme === 'dark') {
      if (target === inkBlack) return '#ffffff';
    } else {
      if (target === inkWhite) return '#1e1e1e';
    }
    return color;
  }, []);

  // ── Full canvas redraw ──────────────────────────────────────────────

  const redrawCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const w = canvas.width / dpr;
    const h = canvas.height / dpr;

    ctx.save();
    ctx.scale(dpr, dpr);

    // Get background color from CSS variable
    const bgColor = getComputedStyle(document.body).getPropertyValue('--bg-primary') || '#fafafa';
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, w, h);
    drawGrid(ctx, w, h);

    const rc = rough.canvas(canvas);

    // Draw elements from state
    for (const el of elements) {
      if (el.type === 'stroke') {
        const adaptiveStyle = { ...el.style, color: getAdaptiveColor(el.style.color, theme) };
        renderStroke(ctx, rc, el.points, adaptiveStyle, w, h);
      } else if (el.type === 'text') {
        ctx.save();
        ctx.fillStyle = getAdaptiveColor(el.color, theme);
        const font = el.fontFamily || '"Comic Sans MS", "Chalkboard SE", sans-serif';
        ctx.font = `${el.fontSize}px ${font}`;
        ctx.textBaseline = 'top';
        ctx.fillText(el.text, el.x * w, el.y * h);
        ctx.restore();
      } else if (el.type === 'image') {
        let img = imageCacheRef.current.get(el.id);
        if (!img) {
          img = new Image();
          img.src = el.dataUrl;
          img.onload = () => scheduleRedrawRef.current?.();
          imageCacheRef.current.set(el.id, img);
        }
        if (img.complete && img.naturalHeight !== 0) {
          ctx.drawImage(img, el.x * w, el.y * h, el.width * w, el.height * h);
        }
      }
    }

    // Draw active strokes from ref
    for (const [, activeStroke] of activeStrokesRef.current) {
      const adaptiveStyle = { ...activeStroke.style, color: getAdaptiveColor(activeStroke.style.color, theme) };
      renderStroke(ctx, rc, activeStroke.points, adaptiveStyle, w, h);
    }

    ctx.restore();
  }, [drawGrid, renderStroke, elements, getAdaptiveColor, theme]);

  // ── Canvas setup with DPI scaling ───────────────────────────────────

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || dimensions.width === 0) return;

    const dpr = window.devicePixelRatio || 1;
    canvas.width = dimensions.width * dpr;
    canvas.height = dimensions.height * dpr;
    canvas.style.width = `${dimensions.width}px`;
    canvas.style.height = `${dimensions.height}px`;

    redrawCanvas();
  }, [dimensions, redrawCanvas]);

  // Trigger redraw on theme change
  useEffect(() => {
    redrawCanvas();
  }, [theme, redrawCanvas]);

  // ── Animation loop for active strokes ───────────────────────────────

  const scheduleRedraw = useCallback(() => {
    if (animFrameRef.current) return;
    animFrameRef.current = requestAnimationFrame(() => {
      animFrameRef.current = 0;
      redrawCanvas();
    });
  }, [redrawCanvas]);

  useEffect(() => {
    scheduleRedrawRef.current = scheduleRedraw;
  }, [scheduleRedraw]);

  useEffect(() => {
    return () => {
      if (animFrameRef.current) {
        cancelAnimationFrame(animFrameRef.current);
      }
    };
  }, []);

  // ── Imperative API ──────────────────────────────────────────────────

  useImperativeHandle(ref, () => ({

    startStroke(strokeId: string, style: StrokeStyle) {
      activeStrokesRef.current.set(strokeId, { points: [], style });
      // Minor optimization: don't redraw on start if no points yet
    },

    addPointToStroke(strokeId: string, point: StrokePoint) {
      const active = activeStrokesRef.current.get(strokeId);
      if (active) {
        active.points.push(point);
        scheduleRedraw();
      }
    },

    endStroke(strokeId: string) {
      const active = activeStrokesRef.current.get(strokeId);
      if (active && active.points.length > 0) {
        const strokeEl: BoardElement = {
          id: strokeId,
          type: 'stroke',
          points: [...active.points],
          style: { ...active.style },
          sessionId: '',
        };
        setElements(prev => [...prev, strokeEl]);
      }
      activeStrokesRef.current.delete(strokeId);
    },

    addElement(element: BoardElement) {
      setElements(prev => [...prev, element]);
    },

    updateElement(element: BoardElement) {
      setElements(prev => prev.map(e => e.id === element.id ? element : e));
    },

    removeElement(elementId: string) {
      setElements(prev => prev.filter(e => e.id !== elementId));
    },

    undo() {
      setElements(prev => prev.slice(0, -1));
    },

    redo(element: BoardElement) {
      setElements(prev => [...prev, element]);
    },

    clear() {
      setElements([]);
      activeStrokesRef.current.clear();
      imageCacheRef.current.clear();
    },

    loadElements(elementsList: BoardElement[]) {
      setElements([...elementsList]);
    },

    exportCanvas() {
      return canvasRef.current;
    },

    getElements() {
      return elements;
    },
  }), [scheduleRedraw, elements]);

  // ── Render ──────────────────────────────────────────────────────────

  return (
    <canvas
      ref={canvasRef}
      className={`absolute inset-0 block ${className}`}
      style={{
        touchAction: 'none',
        cursor: 'default',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        zIndex: 0,
      }}
    />
  );
});

CanvasBoard.displayName = 'CanvasBoard';

export default CanvasBoard;
