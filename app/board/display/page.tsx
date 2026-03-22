'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import CanvasBoard, { type CanvasBoardHandle } from '@/components/CanvasBoard';
import TouchController from '@/components/TouchController';
import FloatingToolbar from '@/components/FloatingToolbar';
import QRCodeBox from '@/components/QRCodeBox';
import { connectSocket, disconnectSocket } from '@/lib/socket-client';
import { saveSession, getStoredSession, clearStoredSession } from '@/lib/session';
import { DEFAULT_STROKE_STYLE } from '@/lib/rough-config';
import { SocketEvents, type StrokeStyle, type StrokePoint, type BoardElement } from '@/types/socket-events';
import { jsPDF } from 'jspdf';

// ─── Display Board Page ──────────────────────────────────────────────────

export default function DisplayBoardPage() {
  const canvasRef = useRef<CanvasBoardHandle>(null);
  const [sessionCode, setSessionCode] = useState('');
  const [isInputConnected, setIsInputConnected] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | 'connecting'>('connecting');
  const [currentStyle, setCurrentStyle] = useState<StrokeStyle>(DEFAULT_STROKE_STYLE);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const socketInitialized = useRef(false);
  const socketRef = useRef<ReturnType<typeof connectSocket> | null>(null);

  // ── Socket connection ────────────────────────────────────────────────

  useEffect(() => {
    if (socketInitialized.current) return;
    socketInitialized.current = true;

    const socket = connectSocket();
    socketRef.current = socket;

    socket.on('connect', () => {
      setConnectionStatus('connected');

      // Check for reconnect
      const stored = getStoredSession();
      if (stored && stored.role === 'display') {
        socket.emit(SocketEvents.RECONNECT_SESSION, {
          sessionCode: stored.code,
          role: 'display',
        });
      } else {
        socket.emit(SocketEvents.CREATE_SESSION, { 
          aspectRatio: window.innerWidth / window.innerHeight 
        });
      }
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
    });

    socket.on(SocketEvents.SESSION_CREATED, (data) => {
      setSessionCode(data.sessionCode);
      setIsInputConnected(data.isInputConnected);
      setTheme(data.theme);
      if (data.theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      saveSession(data.sessionCode, 'display');
    });

    socket.on(SocketEvents.INPUT_CONNECTED, () => {
      setIsInputConnected(true);
    });

    socket.on(SocketEvents.INPUT_DISCONNECTED, () => {
      setIsInputConnected(false);
    });

    socket.on(SocketEvents.SESSION_STATE, (data) => {
      canvasRef.current?.loadElements(data.elements);
    });

    // ── Live stroke rendering ──────────────────────────────────────

    socket.on(SocketEvents.STROKE_START, ({ strokeId, style }) => {
      canvasRef.current?.startStroke(strokeId, style);
    });

    socket.on(SocketEvents.STROKE_MOVE, ({ strokeId, point }) => {
      canvasRef.current?.addPointToStroke(strokeId, point);
    });

    socket.on(SocketEvents.STROKE_END, ({ strokeId }) => {
      canvasRef.current?.endStroke(strokeId);
    });

    socket.on(SocketEvents.UNDO_DONE, () => {
      canvasRef.current?.undo();
    });

    socket.on(SocketEvents.REDO_DONE, ({ element }) => {
      canvasRef.current?.redo(element);
    });

    socket.on(SocketEvents.ELEMENT_ADD, ({ element }) => {
      canvasRef.current?.addElement(element);
    });

    socket.on(SocketEvents.ELEMENT_UPDATE, ({ element }) => {
      canvasRef.current?.updateElement(element);
    });

    socket.on(SocketEvents.ELEMENT_DELETE, ({ elementId }) => {
      canvasRef.current?.removeElement(elementId);
    });

    socket.on(SocketEvents.CLEAR_DONE, () => {
      canvasRef.current?.clear();
    });

    socket.on(SocketEvents.ERROR, ({ message }) => {
      console.error('[Display] Socket error:', message);
      if (message === 'Session no longer exists.') {
        clearStoredSession();
        socket.emit(SocketEvents.CREATE_SESSION);
      }
    });

    return () => {
      disconnectSocket();
      socketInitialized.current = false;
    };
  }, []);

  // ── Stroke handlers ────────────────────────────────────────────────

  const handleStrokeStart = useCallback((strokeId: string, style: StrokeStyle) => {
    socketRef.current?.emit(SocketEvents.STROKE_START, { strokeId, style });
    canvasRef.current?.startStroke(strokeId, style);
  }, []);

  const handleStrokeMove = useCallback((strokeId: string, point: StrokePoint) => {
    socketRef.current?.emit(SocketEvents.STROKE_MOVE, { strokeId, point });
    canvasRef.current?.addPointToStroke(strokeId, point);
  }, []);

  const handleStrokeEnd = useCallback((strokeId: string) => {
    socketRef.current?.emit(SocketEvents.STROKE_END, { strokeId });
    canvasRef.current?.endStroke(strokeId);
  }, []);

  const handleElementAdd = useCallback((element: BoardElement) => {
    socketRef.current?.emit(SocketEvents.ELEMENT_ADD, { element });
    canvasRef.current?.addElement(element);
  }, []);

  const handleElementUpdate = useCallback((element: BoardElement) => {
    socketRef.current?.emit(SocketEvents.ELEMENT_UPDATE, { element });
    canvasRef.current?.updateElement(element);
  }, []);

  const handleElementDelete = useCallback((elementId: string) => {
    socketRef.current?.emit(SocketEvents.ELEMENT_DELETE, { elementId });
    canvasRef.current?.removeElement(elementId);
  }, []);

  // ── Tool actions ───────────────────────────────────────────────────

  const handleUndo = useCallback(() => {
    socketRef.current?.emit(SocketEvents.UNDO);
    canvasRef.current?.undo();
  }, []);

  const handleRedo = useCallback(() => {
    socketRef.current?.emit(SocketEvents.REDO);
  }, []);

  const handleClear = useCallback(() => {
    socketRef.current?.emit(SocketEvents.CLEAR);
    canvasRef.current?.clear();
  }, []);

  const handleStyleChange = useCallback((partial: Partial<StrokeStyle>) => {
    setCurrentStyle(prev => ({ ...prev, ...partial }));
  }, []);

  const handleThemeChange = useCallback((newTheme: 'light' | 'dark') => {
    setTheme(newTheme);
    if (newTheme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  }, []);

  // ── Export functions ───────────────────────────────────────────────

  const handleExportPNG = useCallback(() => {
    const canvas = canvasRef.current?.exportCanvas();
    if (!canvas) return;

    const link = document.createElement('a');
    link.download = `sketchsync-${sessionCode || 'board'}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  }, [sessionCode]);

  const handleExportPDF = useCallback(() => {
    const canvas = canvasRef.current?.exportCanvas();
    if (!canvas) return;

    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF({
      orientation: canvas.width > canvas.height ? 'landscape' : 'portrait',
      unit: 'px',
      format: [canvas.width, canvas.height],
    });
    pdf.addImage(imgData, 'PNG', 0, 0, canvas.width, canvas.height);
    pdf.save(`sketchsync-${sessionCode || 'board'}.pdf`);
  }, [sessionCode]);

  // ── Fullscreen Request ─────────────────────────────────────────────

  const handleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(console.error);
    } else {
      document.exitFullscreen();
    }
  }, []);

  // ── Render ─────────────────────────────────────────────────────────

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[var(--bg-primary)]" style={{ cursor: 'default' }}>
      {/* Canvas */}
      <CanvasBoard ref={canvasRef} theme={theme} />

      <TouchController
        currentStyle={currentStyle}
        onStrokeStart={handleStrokeStart}
        onStrokeMove={handleStrokeMove}
        onStrokeEnd={handleStrokeEnd}
        onElementAdd={handleElementAdd}
        onElementUpdate={handleElementUpdate}
        onElementDelete={handleElementDelete}
        getElements={() => canvasRef.current?.getElements() || []}
      />

      {/* Fullscreen Button */}
      <button 
        onClick={handleFullscreen}
        className="fixed bottom-6 right-6 z-40 bg-white/80 backdrop-blur-sm p-3 rounded-xl shadow-sm border border-gray-100 text-gray-600 hover:text-gray-900 transition-colors"
        title="Toggle Fullscreen"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
        </svg>
      </button>

      {/* QR Code Box */}
      {sessionCode && (
        <QRCodeBox
          sessionCode={sessionCode}
          isInputConnected={isInputConnected}
        />
      )}

      {/* Connected indicator */}
      {isInputConnected && (
        <div className="fixed top-6 right-6 z-40 animate-fadeIn">
          <div className="bg-white/95 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-100 px-5 py-3 flex items-center gap-3"
            style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.08)' }}
          >
            <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]" />
            <span className="text-sm text-gray-600 font-medium">Device connected</span>
          </div>
        </div>
      )}

      {/* Logo */}
      <div className="fixed top-6 left-6 z-40">
        <div className="bg-white/80 backdrop-blur-sm rounded-xl px-4 py-2 shadow-sm border border-gray-100">
          <span className="text-sm font-semibold text-gray-700 tracking-tight">
            Sketch<span className="text-[#1971c2]">Sync</span>
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <FloatingToolbar
        mode="display"
        currentStyle={currentStyle}
        onStyleChange={handleStyleChange}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClear={handleClear}
        onExportPNG={handleExportPNG}
        onExportPDF={handleExportPDF}
        connectionStatus={connectionStatus}
        sessionCode={sessionCode}
        theme={theme}
        onThemeChange={handleThemeChange}
      />
    </main>
  );
}
