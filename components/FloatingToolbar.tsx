'use client';

import React, { useState } from 'react';
import type { DrawingTool, StrokeStyle } from '@/types/socket-events';
import { COLOR_PALETTE, STROKE_WIDTHS } from '@/types/socket-events';

// ─── Icon components (inline SVG, Excalidraw-style) ──────────────────────

function PenIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? '#1971c2' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 19l7-7 3 3-7 7-3-3z" />
      <path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z" />
      <path d="M2 2l7.586 7.586" />
      <circle cx="11" cy="11" r="2" />
    </svg>
  );
}

function EraserIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? '#e03131' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20 20H7L3 16c-.8-.8-.8-2 0-2.8L14.8 1.4c.8-.8 2-.8 2.8 0L21 4.8c.8.8.8 2 0 2.8L11 18" />
      <path d="M6 15l4 4" />
    </svg>
  );
}

function SelectIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? '#1971c2' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M3 3l7.07 16.97 2.51-7.39 7.39-2.51L3 3z" />
      <path d="M13 13l6 6" />
    </svg>
  );
}

function TextIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? '#1971c2' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="4 7 4 4 20 4 20 7" />
      <line x1="9" y1="20" x2="15" y2="20" />
      <line x1="12" y1="4" x2="12" y2="20" />
    </svg>
  );
}

function ImageIcon({ active }: { active: boolean }) {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? '#1971c2' : 'currentColor'} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="2" ry="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function UndoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="1 4 1 10 7 10" />
      <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
    </svg>
  );
}

function RedoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="23 4 23 10 17 10" />
      <path d="M20.49 15a9 9 0 1 1-2.13-9.36L23 10" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <polyline points="3 6 5 6 21 6" />
      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <polyline points="7 10 12 15 17 10" />
      <line x1="12" y1="15" x2="12" y2="3" />
    </svg>
  );
}

// ─── Types ───────────────────────────────────────────────────────────────

interface FloatingToolbarProps {
  mode: 'display' | 'input';
  currentStyle: StrokeStyle;
  onStyleChange: (style: Partial<StrokeStyle>) => void;
  onUndo: () => void;
  onRedo: () => void;
  onClear: () => void;
  onExportPNG?: () => void;
  onExportPDF?: () => void;
  connectionStatus: 'connected' | 'disconnected' | 'connecting';
  sessionCode?: string;
}

// ─── Component ───────────────────────────────────────────────────────────

export default function FloatingToolbar({
  mode,
  currentStyle,
  onStyleChange,
  onUndo,
  onRedo,
  onClear,
  onExportPNG,
  onExportPDF,
  connectionStatus,
  sessionCode,
}: FloatingToolbarProps) {
  const [showColors, setShowColors] = useState(false);
  const [showWidths, setShowWidths] = useState(false);
  const [showExport, setShowExport] = useState(false);

  const isInput = mode === 'input';

  const handleToolChange = (tool: DrawingTool) => {
    onStyleChange({ tool });
    setShowColors(false);
    setShowWidths(false);
  };

  return (
    <div className="fixed z-50 select-none" style={{
      bottom: isInput ? '20px' : '20px',
      left: '50%',
      transform: 'translateX(-50%)',
    }}>
      {/* Color picker popup */}
      {showColors && isInput && (
        <div
          className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-lg border border-gray-100 p-3 flex gap-2 animate-fadeIn"
          style={{ animation: 'fadeIn 0.15s ease-out' }}
        >
          {COLOR_PALETTE.map((color) => (
            <button
              key={color}
              onClick={() => { onStyleChange({ color }); setShowColors(false); }}
              className="w-8 h-8 rounded-full border-2 transition-all hover:scale-110 active:scale-95"
              style={{
                backgroundColor: color,
                borderColor: currentStyle.color === color ? '#1971c2' : 'transparent',
                boxShadow: currentStyle.color === color ? '0 0 0 2px #1971c2' : 'none',
              }}
              aria-label={`Color ${color}`}
            />
          ))}
        </div>
      )}

      {/* Stroke width popup */}
      {showWidths && isInput && (
        <div
          className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-lg border border-gray-100 p-3 flex gap-3 items-center animate-fadeIn"
          style={{ animation: 'fadeIn 0.15s ease-out' }}
        >
          {STROKE_WIDTHS.map((w) => (
            <button
              key={w}
              onClick={() => { onStyleChange({ width: w }); setShowWidths(false); }}
              className="flex items-center justify-center w-10 h-10 rounded-lg transition-all hover:bg-gray-50 active:scale-95"
              style={{
                background: currentStyle.width === w ? '#e7f5ff' : 'transparent',
                border: currentStyle.width === w ? '2px solid #1971c2' : '2px solid transparent',
              }}
              aria-label={`Stroke width ${w}`}
            >
              <div
                className="rounded-full bg-gray-800"
                style={{ width: `${Math.max(4, w * 3)}px`, height: `${Math.max(4, w * 3)}px` }}
              />
            </button>
          ))}
        </div>
      )}

      {/* Export popup */}
      {showExport && mode === 'display' && (
        <div
          className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-lg border border-gray-100 p-2 flex flex-col gap-1 min-w-[140px] animate-fadeIn"
          style={{ animation: 'fadeIn 0.15s ease-out' }}
        >
          <button
            onClick={() => { onExportPNG?.(); setShowExport(false); }}
            className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg text-left transition-colors"
          >
            Export as PNG
          </button>
          <button
            onClick={() => { onExportPDF?.(); setShowExport(false); }}
            className="px-4 py-2 text-sm text-gray-700 hover:bg-gray-50 rounded-lg text-left transition-colors"
          >
            Export as PDF
          </button>
        </div>
      )}

      {/* Main toolbar */}
      <div className="flex items-center gap-1 bg-white/95 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-100 px-2 py-1.5"
        style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)' }}
      >
        <>
            {/* Select tool */}
            <button
              onClick={() => handleToolChange('select')}
              className={`p-2.5 rounded-xl transition-all active:scale-95 ${
                currentStyle.tool === 'select' ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'
              }`}
              title="Select & Move Tool"
            >
              <SelectIcon active={currentStyle.tool === 'select'} />
            </button>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Pen tool */}
            <button
              onClick={() => handleToolChange('pen')}
              className={`p-2.5 rounded-xl transition-all active:scale-95 ${
                currentStyle.tool === 'pen' ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'
              }`}
              aria-label="Pen tool"
            >
              <PenIcon active={currentStyle.tool === 'pen'} />
            </button>

            {/* Eraser tool */}
            <button
              onClick={() => handleToolChange('eraser')}
              className={`p-2.5 rounded-xl transition-all active:scale-95 ${
                currentStyle.tool === 'eraser' ? 'bg-red-50 text-red-500' : 'text-gray-500 hover:bg-gray-50'
              }`}
              aria-label="Eraser tool"
            >
              <EraserIcon active={currentStyle.tool === 'eraser'} />
            </button>

            {/* Text tool */}
            <button
              onClick={() => handleToolChange('text')}
              className={`p-2.5 rounded-xl transition-all active:scale-95 ${
                currentStyle.tool === 'text' ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'
              }`}
              aria-label="Text tool"
            >
              <TextIcon active={currentStyle.tool === 'text'} />
            </button>

            {/* Image tool */}
            <button
              onClick={() => handleToolChange('image')}
              className={`p-2.5 rounded-xl transition-all active:scale-95 ${
                currentStyle.tool === 'image' ? 'bg-blue-50 text-blue-600' : 'text-gray-500 hover:bg-gray-50'
              }`}
              aria-label="Image tool"
            >
              <ImageIcon active={currentStyle.tool === 'image'} />
            </button>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Color picker trigger */}
            <button
              onClick={() => { setShowColors(!showColors); setShowWidths(false); }}
              className="p-2.5 rounded-xl transition-all hover:bg-gray-50 active:scale-95"
              aria-label="Color picker"
            >
              <div
                className="w-5 h-5 rounded-full border-2 border-gray-200"
                style={{ backgroundColor: currentStyle.color }}
              />
            </button>

            {/* Stroke width trigger */}
            <button
              onClick={() => { setShowWidths(!showWidths); setShowColors(false); }}
              className="p-2.5 rounded-xl transition-all hover:bg-gray-50 active:scale-95"
              aria-label="Stroke width"
            >
              <div className="flex items-center justify-center w-5 h-5">
                <div
                  className="rounded-full bg-gray-700"
                  style={{ width: `${Math.max(4, currentStyle.width * 2.5)}px`, height: `${Math.max(4, currentStyle.width * 2.5)}px` }}
                />
              </div>
            </button>

            <div className="w-px h-6 bg-gray-200 mx-1" />

            {/* Undo */}
            <button
              onClick={onUndo}
              className="p-2.5 rounded-xl text-gray-500 transition-all hover:bg-gray-50 active:scale-95"
              aria-label="Undo"
            >
              <UndoIcon />
            </button>

            {/* Redo */}
            <button
              onClick={onRedo}
              className="p-2.5 rounded-xl text-gray-500 transition-all hover:bg-gray-50 active:scale-95"
              aria-label="Redo"
            >
              <RedoIcon />
            </button>

            {/* Clear */}
            <button
              onClick={onClear}
              className="p-2.5 rounded-xl text-gray-500 transition-all hover:bg-gray-50 hover:text-red-500 active:scale-95"
              aria-label="Clear board"
            >
              <TrashIcon />
            </button>
          </>
        
        {mode === 'display' && (
          <>
            {/* Export */}
            <button
              onClick={() => setShowExport(!showExport)}
              className="p-2.5 rounded-xl text-gray-500 transition-all hover:bg-gray-50 active:scale-95"
              aria-label="Export"
            >
              <DownloadIcon />
            </button>

            <div className="w-px h-6 bg-gray-200 mx-1" />
          </>
        )}

        {/* Connection status */}
        <div className="flex items-center gap-2 px-2 py-1">
          <div className={`w-2 h-2 rounded-full ${
            connectionStatus === 'connected' ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.6)]' :
            connectionStatus === 'connecting' ? 'bg-amber-400 animate-pulse' :
            'bg-red-400'
          }`} />
          {sessionCode && mode === 'display' && (
            <span className="text-xs text-gray-400 font-mono tracking-wider">
              {sessionCode.slice(0, 3)}-{sessionCode.slice(3)}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
