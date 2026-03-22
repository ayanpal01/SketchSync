'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import TouchController from '@/components/TouchController';
import CanvasBoard, { type CanvasBoardHandle } from '@/components/CanvasBoard';
import FloatingToolbar from '@/components/FloatingToolbar';
import { connectSocket, disconnectSocket } from '@/lib/socket-client';
import { saveSession, getStoredSession, clearStoredSession } from '@/lib/session';
import { DEFAULT_STROKE_STYLE } from '@/lib/rough-config';
import { SocketEvents, type BoardElement, type StrokeStyle, type StrokePoint } from '@/types/socket-events';

// ─── Input Controller Content ────────────────────────────────────────────

export default function InputControllerContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const canvasRef = useRef<CanvasBoardHandle>(null);
  const [connectionStatus, setConnectionStatus] = useState<'connected' | 'disconnected' | 'connecting'>('connecting');
  const [currentStyle, setCurrentStyle] = useState<StrokeStyle>(DEFAULT_STROKE_STYLE);
  const [isJoined, setIsJoined] = useState(false);
  const [displayAspectRatio, setDisplayAspectRatio] = useState<number | null>(null);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [error, setError] = useState('');
  const socketInitialized = useRef(false);
  const socketRef = useRef<ReturnType<typeof connectSocket> | null>(null);

  // ── Socket connection ────────────────────────────────────────────────

  useEffect(() => {
    if (socketInitialized.current) return;
    socketInitialized.current = true;

    const socket = connectSocket();
    socketRef.current = socket;

    const code = searchParams.get('code');

    socket.on('connect', () => {
      setConnectionStatus('connected');

      // Try reconnecting first
      const stored = getStoredSession();
      if (stored && stored.role === 'input') {
        socket.emit(SocketEvents.RECONNECT_SESSION, {
          sessionCode: stored.code,
          role: 'input',
        });
      } else if (code) {
        socket.emit(SocketEvents.JOIN_SESSION, { sessionCode: code.toUpperCase() });
      }
    });

    socket.on('disconnect', () => {
      setConnectionStatus('disconnected');
    });

    socket.on(SocketEvents.SESSION_JOINED, (data) => {
      setIsJoined(true);
      setError('');
      setDisplayAspectRatio(data.displayAspectRatio);
      setTheme(data.theme);
      if (data.theme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
      saveSession(data.sessionCode, 'input');
    });

    socket.on(SocketEvents.SESSION_STATE, (data) => {
      canvasRef.current?.loadElements(data.elements);
    });

    socket.on(SocketEvents.ERROR, ({ message }) => {
      setError(message);
      console.error('[Input] Socket error:', message);
      if (message === 'Session no longer exists.' || message === 'Session not found. Check your code and try again.') {
        clearStoredSession();
        setTimeout(() => router.push('/'), 2000);
      }
    });

    // ── Listen to strokes from OTHER devices ───────────────────────
    
    socket.on(SocketEvents.STROKE_START, ({ strokeId, style }) => {
      canvasRef.current?.startStroke(strokeId, style);
    });

    socket.on(SocketEvents.STROKE_MOVE, ({ strokeId, point }) => {
      canvasRef.current?.addPointToStroke(strokeId, point);
    });

    socket.on(SocketEvents.STROKE_END, ({ strokeId }) => {
      canvasRef.current?.endStroke(strokeId);
    });

    // ── Mirror actions ───────────────────────────────────────────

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

    socket.on(SocketEvents.THEME_CHANGE, ({ theme: newTheme }) => {
      setTheme(newTheme);
      if (newTheme === 'dark') {
        document.documentElement.classList.add('dark');
      } else {
        document.documentElement.classList.remove('dark');
      }
    });

    return () => {
      disconnectSocket();
      socketInitialized.current = false;
    };
  }, [searchParams, router]);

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
    // Note: Redo usually needs the stroke data from server if multiple inputs
    // but here we just optimize for single input primarily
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
    socketRef.current?.emit(SocketEvents.THEME_CHANGE, { theme: newTheme });
  }, []);

  // ── Fullscreen Request ─────────────────────────────────────────────

  const handleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().then(() => {
        // @ts-expect-error ScreenOrientation is not fully typed
        if (screen.orientation && screen.orientation.lock) {
          // @ts-expect-error ScreenOrientation is not fully typed
          screen.orientation.lock('landscape').catch(console.error);
        }
      }).catch(console.error);
    } else {
      document.exitFullscreen();
    }
  }, []);

  // ── Not connected state ────────────────────────────────────────────

  if (!isJoined) {
    return (
      <div className="min-h-screen flex items-center justify-center px-6" style={{ background: '#fafafa' }}>
        <div className="text-center animate-slideUp">
          {connectionStatus === 'connecting' && (
            <>
              <div
                className="w-12 h-12 border-[3px] border-gray-200 rounded-full animate-spin mx-auto mb-4"
                style={{ borderTopColor: '#1971c2' }}
              />
              <p className="text-gray-500 text-sm">Connecting to session...</p>
            </>
          )}
          {connectionStatus === 'connected' && !error && (
            <>
              <div
                className="w-12 h-12 border-[3px] border-gray-200 rounded-full animate-spin mx-auto mb-4"
                style={{ borderTopColor: '#1971c2' }}
              />
              <p className="text-gray-500 text-sm">Joining session...</p>
            </>
          )}
          {connectionStatus === 'disconnected' && (
            <>
              <div className="w-12 h-12 rounded-full bg-red-50 flex items-center justify-center mx-auto mb-4">
                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#e03131" strokeWidth="2">
                  <circle cx="12" cy="12" r="10" />
                  <line x1="15" y1="9" x2="9" y2="15" />
                  <line x1="9" y1="9" x2="15" y2="15" />
                </svg>
              </div>
              <p className="text-gray-700 font-medium mb-1">Connection lost</p>
              <p className="text-gray-400 text-sm">Trying to reconnect...</p>
            </>
          )}
          {error && (
            <div className="mt-4 bg-red-50 text-red-600 text-sm px-4 py-3 rounded-xl animate-fadeIn">
              {error}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ── Connected – show drawing pad ───────────────────────────────────
 
  return (
    <main className="relative w-screen h-screen bg-[var(--bg-primary)] flex items-center justify-center overflow-hidden">
      
      {/* Portrait Mode Warning Overlay */}
      <div className="hidden portrait:flex fixed inset-0 z-[100] bg-gray-900 flex-col items-center justify-center text-white p-8 md:hidden">
        <svg className="w-16 h-16 animate-bounce mb-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M12 18h.01M8 21h8a2 2 0 002-2V5a2 2 0 00-2-2H8a2 2 0 00-2 2v14a2 2 0 002 2z" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M4 12a8 8 0 018-8 8 8 0 018 8 8 8 0 01-8 8" />
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" d="M14 6l-2-2m0 0l-2 2m2-2v8" />
        </svg>
        <h2 className="text-2xl font-bold mb-3 text-center tracking-tight">Rotate Device</h2>
        <p className="text-gray-400 text-center text-base mb-8 max-w-[250px]">
          Please turn your phone to landscape mode for the best drawing experience.
        </p>
      </div>

      {/* Fullscreen Button */}
      <button 
        onClick={handleFullscreen}
        className="fixed top-4 right-4 z-40 bg-white/90 backdrop-blur-sm p-2 rounded-xl shadow-sm border border-gray-100 text-gray-600 hover:text-gray-900"
        title="Toggle Fullscreen"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3" />
        </svg>
      </button>

      <div 
        className="relative bg-white shadow-lg overflow-hidden"
        style={{
          width: displayAspectRatio ? `min(100vw, calc(100vh * ${displayAspectRatio}))` : '100vw',
          height: displayAspectRatio ? `min(100vh, calc(100vw / ${displayAspectRatio}))` : '100vh',
          margin: 'auto',
          boxShadow: '0 10px 40px rgba(0,0,0,0.1)'
        }}
      >
        {/* Canvas visibility on device */}
        <CanvasBoard ref={canvasRef} theme={theme} />

        {/* Touch drawing surface */}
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
      </div>

      {/* Current tool indicator */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-40">
        <div className="bg-white/90 backdrop-blur-sm rounded-full px-4 py-1.5 shadow-sm border border-gray-100 flex items-center gap-2">
          <div
            className="w-3 h-3 rounded-full border-2"
            style={{
              backgroundColor: currentStyle.tool === 'eraser' ? '#f3f4f6' : currentStyle.color,
              borderColor: currentStyle.tool === 'eraser' ? '#d1d5db' : currentStyle.color,
            }}
          />
          <span className="text-xs text-gray-500 font-medium capitalize">
            {currentStyle.tool}
            {currentStyle.tool === 'pen' && ` · ${currentStyle.width}px`}
          </span>
        </div>
      </div>

      {/* Toolbar */}
      <FloatingToolbar
        mode="input"
        currentStyle={currentStyle}
        onStyleChange={handleStyleChange}
        onUndo={handleUndo}
        onRedo={handleRedo}
        onClear={handleClear}
        connectionStatus={connectionStatus}
        theme={theme}
        onThemeChange={handleThemeChange}
      />
    </main>
  );
}
