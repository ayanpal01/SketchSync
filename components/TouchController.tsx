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
  onElementDelete?: (elementId: string) => void;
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
    const pad = 0.05;
    return coords.x >= minX - pad && coords.x <= maxX + pad &&
           coords.y >= minY - pad && coords.y <= maxY + pad;
  }
  return false;
}

function getBoundingBox(el: BoardElement): {x: number, y: number, w: number, h: number} {
  if (el.type === 'image') return { x: el.x || 0, y: el.y || 0, w: el.width || 0, h: el.height || 0 };
  if (el.type === 'text') {
    const w = Math.min(el.text.length * (el.fontSize / 1000) * 0.8, 0.9);
    const h = (el.fontSize / 1000) * 2.5;
    return { x: el.x || 0, y: el.y || 0, w, h };
  }
  if (el.type === 'stroke') {
    if (el.points.length === 0) return {x: 0, y: 0, w: 0, h: 0};
    let minX = el.points[0].x, minY = el.points[0].y, maxX = el.points[0].x, maxY = el.points[0].y;
    for (const p of el.points) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
    }
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  return {x: 0, y: 0, w: 0, h: 0};
}

function getResizeHandleHit(el: BoardElement, coords: {x: number, y: number}): 'tl'|'tr'|'bl'|'br'|null {
  if (el.type !== 'image') return null;
  const hSize = 0.04; 
  const x = el.x || 0, y = el.y || 0, w = el.width || 0, h = el.height || 0;
  if (Math.abs(coords.x - x) < hSize && Math.abs(coords.y - y) < hSize) return 'tl';
  if (Math.abs(coords.x - (x + w)) < hSize && Math.abs(coords.y - y) < hSize) return 'tr';
  if (Math.abs(coords.x - x) < hSize && Math.abs(coords.y - (y + h)) < hSize) return 'bl';
  if (Math.abs(coords.x - (x + w)) < hSize && Math.abs(coords.y - (y + h)) < hSize) return 'br';
  return null;
}

// ─── Component ───────────────────────────────────────────────────────────

export default function TouchController({
  currentStyle,
  onStrokeStart,
  onStrokeMove,
  onStrokeEnd,
  onElementAdd,
  onElementUpdate,
  onElementDelete,
  getElements,
  disabled = false,
}: TouchControllerProps) {
  const padRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const activeStrokeRef = useRef<string | null>(null);
  const lastPointRef = useRef<{ x: number; y: number; time: number } | null>(null);
  const imageCoordsRef = useRef<{ x: number; y: number } | null>(null);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  
  type DragState = {
    action: 'move',
    startCoords: {x: number, y: number},
    originalElements: BoardElement[]
  } | {
    action: 'selectBox',
    startCoords: {x: number, y: number},
  } | {
    action: 'resize',
    startCoords: {x: number, y: number},
    element: BoardElement,
    originalBounds: {x: number, y: number, w: number, h: number},
    corner: 'tl' | 'tr' | 'bl' | 'br'
  } | {
    action: 'erase'
  };
  const dragStateRef = useRef<DragState | null>(null);
  
  const [textInput, setTextInput] = useState({ visible: false, x: 0, y: 0, text: '' });
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectionBox, setSelectionBox] = useState<{startX: number, startY: number, endX: number, endY: number} | null>(null);
  const [, forceRender] = useState(0);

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

    if (currentStyle.tool !== 'select') {
      setSelectedIds([]);
    }

    // Handle Text Tool
    if (currentStyle.tool === 'text') {
      setTextInput({ visible: true, x: coords.x, y: coords.y, text: '' });
      setTimeout(() => textAreaRef.current?.focus(), 50);
      return;
    }

    // Handle Eraser
    if (currentStyle.tool === 'eraser') {
      const allElements = getElements?.() || [];
      for (let i = allElements.length - 1; i >= 0; i--) {
        const el = allElements[i];
        if (isHit(el, coords)) {
          onElementDelete?.(el.id);
          setSelectedIds(prev => prev.filter(id => id !== el.id));
        }
      }
      dragStateRef.current = { action: 'erase' };
      const pad = padRef.current;
      if (pad) pad.setPointerCapture(e.pointerId);
      return;
    }

    // Handle Select Tool
    if (currentStyle.tool === 'select') {
      const allElements = getElements?.() || [];
      
      if (selectedIds.length === 1) {
        const target = allElements.find(e => e.id === selectedIds[0]);
        if (target && target.type === 'image') {
           const corner = getResizeHandleHit(target, coords);
           if (corner) {
             dragStateRef.current = { 
               action: 'resize', corner, element: { ...target }, startCoords: coords, 
               originalBounds: {x: target.x || 0, y: target.y || 0, w: target.width || 0, h: target.height || 0} 
             };
             const pad = padRef.current;
             if (pad) pad.setPointerCapture(e.pointerId);
             return;
           }
        }
      }

      let hitElement: BoardElement | null = null;
      for (let i = allElements.length - 1; i >= 0; i--) {
        const el = allElements[i];
        if (isHit(el, coords)) {
          hitElement = el;
          break;
        }
      }

      if (hitElement) {
        let activeSelection = selectedIds;
        if (!selectedIds.includes(hitElement.id)) {
           activeSelection = [hitElement.id];
           setSelectedIds(activeSelection);
        }
        const elementsToMove = allElements.filter(e => activeSelection.includes(e.id));
        dragStateRef.current = { action: 'move', originalElements: elementsToMove.map(e => ({...e})), startCoords: coords };
        const pad = padRef.current;
        if (pad) pad.setPointerCapture(e.pointerId);
        return;
      }
      
      setSelectedIds([]);
      setSelectionBox({startX: coords.x, startY: coords.y, endX: coords.x, endY: coords.y});
      dragStateRef.current = { action: 'selectBox', startCoords: coords };
      const pad = padRef.current;
      if (pad) pad.setPointerCapture(e.pointerId);
      return;
    }

    // Handle Pen/Eraser
    const pad = padRef.current;
    if (pad) {
      pad.setPointerCapture(e.pointerId);
    }

    const strokeId = uuidv4();
    activeStrokeRef.current = strokeId;

    lastPointRef.current = { x: coords.x, y: coords.y, time: Date.now() };

    onStrokeStart(strokeId, currentStyle);

    const point: StrokePoint = {
      x: coords.x,
      y: coords.y,
      pressure: e.pressure || 0.5,
      timestamp: Date.now(),
    };
    onStrokeMove(strokeId, point);
  }, [disabled, currentStyle, normalizeCoords, onStrokeStart, onStrokeMove, textInput.visible, getElements, onElementDelete, selectedIds]);

  const handlePointerMove = useCallback((e: React.PointerEvent) => {
    if (disabled) return;
    const coords = normalizeCoords(e.clientX, e.clientY);

    // Handle Selection Drag
    if (currentStyle.tool === 'select' && dragStateRef.current) {
      const state = dragStateRef.current;
      
      if (state.action === 'move') {
        const dx = coords.x - state.startCoords.x;
        const dy = coords.y - state.startCoords.y;
        
        for (const orig of state.originalElements) {
           const newEl = { ...orig } as BoardElement;
           if (newEl.type === 'stroke') {
              newEl.points = newEl.points.map(p => ({ ...p, x: p.x + dx, y: p.y + dy }));
           } else {
              newEl.x = (orig.x || 0) + dx;
              newEl.y = (orig.y || 0) + dy;
           }
           onElementUpdate?.(newEl);
        }
        forceRender(t => t+1);
        return;
      }
      
      if (state.action === 'selectBox') {
        setSelectionBox(prev => prev ? { ...prev, endX: coords.x, endY: coords.y } : null);
        return;
      }

      if (state.action === 'resize' && state.element.type === 'image') {
         const dx = coords.x - state.startCoords.x;
         const dy = coords.y - state.startCoords.y;
         const orig = state.originalBounds;
         const newEl = { ...state.element };
         
         if (state.corner === 'br') {
            newEl.width = Math.max(0.05, orig.w + dx);
            newEl.height = Math.max(0.05, orig.h + dy);
         } else if (state.corner === 'bl') {
            newEl.width = Math.max(0.05, orig.w - dx);
            newEl.height = Math.max(0.05, orig.h + dy);
            newEl.x = orig.x + orig.w - newEl.width;
         } else if (state.corner === 'tr') {
            newEl.width = Math.max(0.05, orig.w + dx);
            newEl.height = Math.max(0.05, orig.h - dy);
            newEl.y = orig.y + orig.h - newEl.height;
         } else if (state.corner === 'tl') {
            newEl.width = Math.max(0.05, orig.w - dx);
            newEl.height = Math.max(0.05, orig.h - dy);
            newEl.x = orig.x + orig.w - newEl.width;
            newEl.y = orig.y + orig.h - newEl.height;
         }
         onElementUpdate?.(newEl);
         forceRender(t => t+1);
         return;
      }
    }

    if (currentStyle.tool === 'eraser' && dragStateRef.current?.action === 'erase') {
      const allElements = getElements?.() || [];
      for (let i = allElements.length - 1; i >= 0; i--) {
        const el = allElements[i];
        if (isHit(el, coords)) {
          onElementDelete?.(el.id);
          setSelectedIds(prev => prev.filter(id => id !== el.id));
        }
      }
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
    onStrokeMove(activeStrokeRef.current!, point);
  }, [disabled, currentStyle.tool, normalizeCoords, onElementUpdate, onElementDelete, getElements, onStrokeMove]);

  const handlePointerUp = useCallback((e: React.PointerEvent) => {
    if (currentStyle.tool === 'select' && dragStateRef.current?.action === 'selectBox') {
      if (selectionBox) {
         const minX = Math.min(selectionBox.startX, selectionBox.endX);
         const maxX = Math.max(selectionBox.startX, selectionBox.endX);
         const minY = Math.min(selectionBox.startY, selectionBox.endY);
         const maxY = Math.max(selectionBox.startY, selectionBox.endY);
         
         const allElements = getElements?.() || [];
         const newSelected: string[] = [];
         for (const el of allElements) {
            const box = getBoundingBox(el);
            if (box.x < maxX && box.x + box.w > minX &&
                box.y < maxY && box.y + box.h > minY) {
               newSelected.push(el.id);
            }
         }
         setSelectedIds(newSelected);
      }
    }

    if (dragStateRef.current) {
      setSelectionBox(null);
      dragStateRef.current = null;
      lastPointRef.current = null;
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
  }, [onStrokeEnd, currentStyle.tool, selectionBox, getElements]);

  const handlePointerCancel = useCallback((e: React.PointerEvent) => {
    if (dragStateRef.current) {
      setSelectionBox(null);
      dragStateRef.current = null;
      lastPointRef.current = null;
      return;
    }

    if (!activeStrokeRef.current) return;
    e.preventDefault();

    onStrokeEnd(activeStrokeRef.current);
    activeStrokeRef.current = null;
    lastPointRef.current = null;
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
        fontFamily: currentStyle.fontFamily,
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
      <svg className="absolute inset-0 w-full h-full text-[var(--grid-color)] pointer-events-none" aria-hidden>
        <defs>
          <pattern id="touchGrid" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
            <circle cx="15" cy="15" r="1.2" fill="currentColor" />
          </pattern>
        </defs>
        <rect width="100%" height="100%" fill="url(#touchGrid)" />
      </svg>



      {/* Hidden file input for images */}
      <input 
        type="file" 
        accept="image/*" 
        ref={fileInputRef} 
        style={{ display: 'none' }} 
        onChange={handleImageSelected} 
      />

      {/* Selection Overlays */}
      {currentStyle.tool === 'select' && (
        <div className="absolute inset-0 pointer-events-none z-10">
           {selectedIds.map(id => {
             const el = getElements?.().find(e => e.id === id);
             if (!el) return null;
             const box = getBoundingBox(el);
             return (
               <div key={`sel-${id}`} style={{
                 position: 'absolute', border: '1.5px solid #1971c2',
                 left: `${box.x * 100}%`, top: `${box.y * 100}%`,
                 width: `${box.w * 100}%`, height: `${box.h * 100}%`
               }}>
                 {selectedIds.length === 1 && el.type === 'image' && (
                   <>
                    <div style={{position:'absolute', width: '14px', height: '14px', background: '#fff', border: '1.5px solid #1971c2', left: '-7px', top: '-7px', borderRadius: '50%', pointerEvents: 'auto'}} />
                    <div style={{position:'absolute', width: '14px', height: '14px', background: '#fff', border: '1.5px solid #1971c2', right: '-7px', top: '-7px', borderRadius: '50%', pointerEvents: 'auto'}} />
                    <div style={{position:'absolute', width: '14px', height: '14px', background: '#fff', border: '1.5px solid #1971c2', left: '-7px', bottom: '-7px', borderRadius: '50%', pointerEvents: 'auto'}} />
                    <div style={{position:'absolute', width: '14px', height: '14px', background: '#fff', border: '1.5px solid #1971c2', right: '-7px', bottom: '-7px', borderRadius: '50%', pointerEvents: 'auto'}} />
                   </>
                 )}
               </div>
             )
           })}
           {selectionBox && (
              <div style={{
                 position: 'absolute', background: 'rgba(25, 113, 194, 0.1)', border: '1px solid rgba(25, 113, 194, 0.5)',
                 left: `${Math.min(selectionBox.startX, selectionBox.endX) * 100}%`,
                 top: `${Math.min(selectionBox.startY, selectionBox.endY) * 100}%`,
                 width: `${Math.abs(selectionBox.endX - selectionBox.startX) * 100}%`,
                 height: `${Math.abs(selectionBox.endY - selectionBox.startY) * 100}%`,
              }} />
           )}
        </div>
      )}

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
            fontFamily: currentStyle.fontFamily,
          }}
          placeholder="Type here..."
        />
      )}
    </div>
  );
}
