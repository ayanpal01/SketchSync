'use client';

import React from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { formatSessionCode } from '@/lib/session';

// ─── Types ───────────────────────────────────────────────────────────────

interface QRCodeBoxProps {
  sessionCode: string;
  isInputConnected: boolean;
}

// ─── Component ───────────────────────────────────────────────────────────

export default function QRCodeBox({ sessionCode, isInputConnected }: QRCodeBoxProps) {
  const joinUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/board/input?code=${sessionCode}`
    : '';

  const formattedCode = formatSessionCode(sessionCode);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(sessionCode);
    } catch {
      // Fallback for insecure contexts
      const textArea = document.createElement('textarea');
      textArea.value = sessionCode;
      document.body.appendChild(textArea);
      textArea.select();
      document.execCommand('copy');
      document.body.removeChild(textArea);
    }
  };

  if (isInputConnected) {
    return null; // Hide QR when device is connected
  }

  return (
    <div className="fixed top-6 right-6 z-40 animate-fadeIn">
      <div className="bg-white/95 dark:bg-zinc-800/95 backdrop-blur-sm rounded-2xl shadow-lg border border-gray-100 dark:border-zinc-700 p-5 flex flex-col items-center gap-4 max-w-[220px]"
        style={{ boxShadow: '0 4px 24px rgba(0,0,0,0.08), 0 1px 3px rgba(0,0,0,0.06)' }}
      >
        {/* Title */}
        <div className="text-center">
          <p className="text-xs text-gray-400 dark:text-gray-500 uppercase tracking-wider font-medium mb-1">
            Scan to connect
          </p>
        </div>

        {/* QR Code */}
        <div className="bg-white rounded-xl p-3 border border-gray-50">
          <QRCodeSVG
            value={joinUrl}
            size={140}
            level="M"
            bgColor="#ffffff"
            fgColor="#1e1e1e"
            style={{ display: 'block' }}
          />
        </div>

        {/* Session Code */}
        <div className="text-center w-full">
          <p className="text-xs text-gray-400 dark:text-gray-500 mb-1.5">or enter code</p>
          <button
            onClick={handleCopyCode}
            className="group relative font-mono text-xl font-bold tracking-[0.2em] text-gray-800 dark:text-gray-200 bg-gray-50 dark:bg-zinc-900 hover:bg-gray-100 dark:hover:bg-zinc-800 rounded-xl px-4 py-2.5 w-full transition-all active:scale-95 border border-transparent dark:border-zinc-700"
            title="Click to copy"
          >
            {formattedCode}
            <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-[10px] text-gray-400 opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap">
              Click to copy
            </span>
          </button>
        </div>

        {/* Waiting indicator */}
        <div className="flex items-center gap-2 text-xs text-gray-400 dark:text-gray-500">
          <div className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse" />
          Waiting for device...
        </div>
      </div>
    </div>
  );
}
