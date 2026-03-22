'use client';

import React, { useRef, useCallback, useEffect, useState } from 'react';
import { v4 as uuidv4 } from 'uuid';
import type { BoardElement, StrokePoint, StrokeStyle } from '@/types/socket-events';

// ─── Types ───────────────────────────────────────────────────────────────

interface TouchControllerProps {
  currentStyle: StrokeStyle;
  onStrokeStart: (strokeId: string, style: StrokeStyle) => void;
  onStrokeMove: (strokeId: string, point: StrokePoint) => void;
  onStrokeEnd: (strokeId: string) => void;
  onElementAdd?: (element: BoardElement) => void;
  onElementUpdate?: (element: BoardElement) => void;
  getElements?: () => BoardElement[];
  disabled?: boolean;
}

function isHit(el: BoardElement, coords: {x: number, y: number}): boolean {
  if (el.type === 'image') {
    const pad = 0.05;
    return coords.x >= (el.x || 0) - pad && coords.x <= (el.x || 0) + (el.width || 0) + pad &&
           coords.y >= (el.y || 0) - pad && coords.y <= (el.y || 0) + (el.height || 0) + pad;
  } else if (el.type === 'text') {
    // approx text box
    const approxWidth = Math.min(el.text.length * (el.fontSize / 1000) * 0.8, 0.9);
    const approxHeight = (el.fontSize / 1000) * 2.5;
    const pad = 0.05;
    return coords.x >= (el.x || 0) - pad && coords.x <= (el.x || 0) + approxWidth + pad &&
           coords.y >= (el.y || 0) - pad && coords.y <= (el.y || 0) + approxHeight + pad;
  } else if (el.type === 'stroke') {
    if (el.points.length === 0) return false;
    let minX = el.points[0].x, minY = el.points[0].y, maxX = el.points[0].x, maxY = el.points[0].y;
    for (const p of el.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    const pad = 0.02;
    return coords.x >= minX - pad && coords.x <= maxX + pad &&
           coords.y >= minY - pad && coords.y <= maxY + pad;
  }
  return false;
}

// ─── Component ───────────────────────────────────────────────────────────

export default function TouchController({
  currentStyle,
  onStrokeStart,
  onStrokeMove,
  onStrokeEnd,
  onElementAdd,
  onElementUpdate,
  getElements,
  disabled = false,
}: TouchControllerProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeStrokeRef = useRef<string | null>(null);
  const lastPointRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const imageCoordsRef = useRef<{ x: number; y: number } | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const dragStateRef = useRef<{ element: BoardElement; offsetX: number; offsetY: number } | null>(null);
  
  const [isDrawing, setIsDrawing] = useState(false);
  const [textInput, setTextInput] = useState({ visible: false, x: 0, y: 0, text: '' });

  // ── Normalize coordinates to 0–1 range ──────────────────────────────

  const normalizeCoords = useCallback((clientX: number, clientY: number): { x: number; y: number } => {
    const pad = padRef.current;
    if (!pad) return { x: 0, y: 0 };

    const rect = pad.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (clientY - rect.top) / rect.height)),
    };
  }, []);

  // ── Pointer event handlers ──────────────────────────────────────────

  const handlePointerDown = useCallback((e: React.PointerEvent) => {
    if (disabled) return;
    
    // Ignore down events if text input is active, so they can tap outside to blur
    if (textInput.visible && e.target !== textAreaRef.current) {
      return; 
    }

    e.preventDefault();
    const coords = normalizeCoords(e.clientX, e.clientY);

    // Handle Image Tool
    if (currentStyle.tool === 'image') {
      imageCoordsRef.current = coords;
      fileInputRef.current?.click();
      return;
    }

    // Handle Text Tool
    if (currentStyle.tool === 'text') {
      setTextInput({ visible: true, x: coords.x, y: coords.y, text: '' });
      setTimeout(() => textAreaRef.current?.focus(), 50);
      return;
    }

    // Handle Select Tool
    if (currentStyle.tool === 'select') {
      const allElements = getElements?.() || [];
      // hit test from top (end array) to bottom (start of array)
      for (let i = allElements.length - 1; i >= 0; i--) {
        const el = allElements[i];
        if (isHit(el, coords)) {
          dragStateRef.current = {
            element: { ...el },
            offsetX: coords.x - (el.x || 0),
            offsetY: coords.y - (el.y || 0),
          };
          const pad = padRef.current;
          if (pad) pad.setPointerCapture(e.pointerId);
          setIsDrawing(true);
          lastPointRef.current = { x: coords.x, y: coords.y, time: Date.now() };
          return;
        }
      }
      return; // click on empty space
    }

    // Handle Pen/Eraser
    const pad = padRef.current;
    if (pad) {
      pad.setPointerCapture(e.pointerId);
    }

    const strokeId = uuidv4();
    activeStrokeRef.current = strokeId;
    setIsDrawing(true);

    lastPointRef.current = { x: coords.x, y: coords.y, time: Date.now() };

    onStrokeStart(strokeId, currentStyle);

    const point: StrokePoint = {
      x: coords.x,
      y: coords.y,
      pressure: e.pressure || 0.5,
      timestamp: Date.now(),
    };
    onStrokeMove(strokeId, point);
  }, [disabled, currentStyle, normalizeCoords, onStrokeStart, onStrokeMove, textInput.visible, getElements]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (disabled) return;
    const coords = normalizeCoords(e.clientX, e.clientY);

    // Handle Selection Drag
    if (currentStyle.tool === 'select' && dragStateRef.current) {
      if (!lastPointRef.current) return;
      const state = dragStateRef.current;
      const dx = coords.x - state.offsetX;
      const dy = coords.y - state.offsetY;
      
      const newEl = { ...state.element } as BoardElement;
      if (newEl.type === 'stroke') {
         const deltaX = coords.x - lastPointRef.current.x;
         const deltaY = coords.y - lastPointRef.current.y;
         newEl.points = newEl.points.map(p => ({ ...p, x: p.x + deltaX, y: p.y + deltaY }));
      } else {
         newEl.x = dx;
         newEl.y = dy;
      }
      
      dragStateRef.current.element = newEl; 
      lastPointRef.current = { x: coords.x, y: coords.y, time: Date.now() };
      onElementUpdate?.(newEl);
      return;
    }

    if (!activeStrokeRef.current) return;
    e.preventDefault();

    // Throttle: skip if point is too close to last
    if (lastPointRef.current) {
      const dx = coords.x - lastPointRef.current.x;
      const dy = coords.y - lastPointRef.current.y;
      const dist = Math.sqrt(dx * dx + dy * dy);
      if (dist < 0.002) return; // Skip if too close (~2px on 1000px canvas)
    }

    lastPointRef.current = { x: coords.x, y: coords.y, time: Date.now() };

    const point: StrokePoint = {
      x: coords.x,
      y: coords.y,
      pressure: e.pressure || 0.5,
      timestamp: Date.now(),
    };
    onStrokeMove(activeStrokeRef.current, point);
  }, [disabled, currentStyle.tool, normalizeCoords, onElementUpdate, onStrokeMove]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      lastPointRef.current = null;
      setIsDrawing(false);
      return;
    }

    if (!activeStrokeRef.current) return;
    e.preventDefault();

    const pad = padRef.current;
    if (pad) {
      pad.releasePointerCapture(e.pointerId);
    }

    onStrokeEnd(activeStrokeRef.current);
    activeStrokeRef.current = null;
    lastPointRef.current = null;
    setIsDrawing(false);
  }, [onStrokeEnd]);

  const handlePointerCancel = useCallback((e: React.PointerEvent) => {
    if (dragStateRef.current) {
      dragStateRef.current = null;
      lastPointRef.current = null;
      setIsDrawing(false);
      return;
    }

    if (!activeStrokeRef.current) return;
    e.preventDefault();

    onStrokeEnd(activeStrokeRef.current);
    activeStrokeRef.current = null;
    lastPointRef.current = null;
    setIsDrawing(false);
  }, [onStrokeEnd]);

  // ── Handlers for Text & Image ──────────────────────────────────────

  const handleTextCommit = useCallback(() => {
    if (!textInput.visible || !onElementAdd) return;
    if (textInput.text.trim()) {
      onElementAdd({
        id: uuidv4(),
        type: 'text',
        text: textInput.text.trim(),
        x: textInput.x,
        y: textInput.y,
        color: currentStyle.color,
        fontSize: Math.max(16, currentStyle.width * 12),
        sessionId: '',
      });
    }
    setTextInput(prev => ({ ...prev, visible: false }));
  }, [textInput, currentStyle, onElementAdd]);

  const handleImageSelected = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !onElementAdd || !imageCoordsRef.current) return;

    // Read file as base64
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target?.result as string;
      
      // Get natural dimensions to maintain aspect ratio
      const img = new Image();
      img.onload = () => {
        const aspect = img.width / img.height;
        // Default width roughly 30% of canvas, calculate height based on aspect ratio
        const w = 0.3; 
        const h = w / aspect;

        onElementAdd({
          id: uuidv4(),
          type: 'image',
          dataUrl,
          x: imageCoordsRef.current!.x,
          y: imageCoordsRef.current!.y,
          width: w,
          height: h,
          sessionId: '',
        });
        
        // Reset
        if (fileInputRef.current) fileInputRef.current.value = '';
        imageCoordsRef.current = null;
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }, [onElementAdd]);

  // ── Paste Image ─────────────────────────────────────────────────────

  useEffect(() => {
    if (disabled || !onElementAdd) return;

    const handlePaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      
      const itemsArray = Array.from(items);
      for (const item of itemsArray) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (!file) continue;

          const reader = new FileReader();
          reader.onload = (event) => {
            const dataUrl = event.target?.result as string;
            if (!dataUrl) return;
            const img = new Image();
            img.onload = () => {
              const aspect = img.width / img.height;
              const w = 0.3; 
              const h = w / aspect;
              
              onElementAdd({
                id: uuidv4(),
                type: 'image',
                dataUrl,
                x: 0.1, // Offset from top left
                y: 0.1,
                width: w,
                height: h,
                sessionId: '',
              });
            };
            img.src = dataUrl;
          };
          reader.readAsDataURL(file);
          break; // Stop after first image found
        }
      }
    };
    
    // Bind to window, but also ensure document has focus
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [disabled, onElementAdd]);

  // ── Prevent default touch behavior ──────────────────────────────────

  useEffect(() => {
    const pad = padRef.current;
    if (!pad) return;

    function preventDefaultTouch(e: TouchEvent) {
      e.preventDefault();
    }

    pad.addEventListener('touchstart', preventDefaultTouch, { passive: false });
    pad.addEventListener('touchmove', preventDefaultTouch, { passive: false });
    pad.addEventListener('touchend', preventDefaultTouch, { passive: false });

    return () => {
      pad.removeEventListener('touchstart', preventDefaultTouch);
      pad.removeEventListener('touchmove', preventDefaultTouch);
      pad.removeEventListener('touchend', preventDefaultTouch);
    };
  }, []);

  // ── Render ──────────────────────────────────────────────────────────

  return (
    <div
      ref={padRef}
      className="absolute inset-0 z-10"
      style={{
        touchAction: 'none',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        background: currentStyle.tool === 'eraser'
          ? 'repeating-linear-gradient(45deg, transparent, transparent 10px, rgba(0,0,0,0.03) 10px, rgba(0,0,0,0.03) 20px)'
          : 'transparent',
        cursor: disabled ? 'not-allowed' : 'crosshair',
      }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerCancel}
    >
      {/* Visual feedback dot grid */}
      <svg className="absolute inset-0 w-full h-full opacity-[0.04] pointer-events-none" aria-hidden>
        <defs>
          <pattern id="touchGrid" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
            <circle cx="15" cy="15" r="1.5" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#touchGrid)" />
      </svg>

      {/* Center hint when not drawing */}
      {!isDrawing && !disabled && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="text-gray-300 text-lg font-light tracking-wide select-none flex flex-col items-center gap-2">
            <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" strokeLinejoin="round" className="opacity-40">
              <path d="M12 22c5.523 0 10-4.477 10-10S17.523 2 12 2 2 6.477 2 12s4.477 10 10 10z" />
              <path d="M12 18a6 6 0 100-12 6 6 0 000 12z" />
              <circle cx="12" cy="12" r="2" fill="currentColor" />
            </svg>
            <span>Draw here</span>
          </div>
        </div>
      )}

      {/* Hidden file input for images */}
      <input 
        type="file" 
        accept="image/*" 
        ref={fileInputRef} 
        style={{ display: 'none' }} 
        onChange={handleImageSelected} 
      />

      {/* Floating Text Area */}
      {textInput.visible && (
        <textarea
          ref={textAreaRef}
          value={textInput.text}
          onChange={(e) => setTextInput(prev => ({ ...prev, text: e.target.value }))}
          onBlur={handleTextCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleTextCommit();
            }
          }}
          className="absolute z-50 bg-transparent border border-dashed border-blue-400 outline-none resize-none p-1 pointer-events-auto shadow-sm"
          style={{
            left: `${textInput.x * 100}%`,
            top: `${textInput.y * 100}%`,
            width: '200px',
            minHeight: '40px',
            color: currentStyle.color,
            fontSize: `${Math.max(16, currentStyle.width * 12)}px`,
            fontFamily: '"Comic Sans MS", "Chalkboard SE", sans-serif',
          }}
          placeholder="Type here..."
        />
      )}
    </div>
  );
}
