'use client';

import React, { Suspense } from 'react';
import InputControllerContent from './InputControllerContent';

// ─── Suspense wrapper for useSearchParams ────────────────────────────────

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center" style={{ background: '#fafafa' }}>
      <div className="text-center">
        <div
          className="w-12 h-12 border-[3px] border-gray-200 rounded-full animate-spin mx-auto mb-4"
          style={{ borderTopColor: '#1971c2' }}
        />
        <p className="text-gray-400 text-sm">Loading...</p>
      </div>
    </div>
  );
}

export default function InputControllerPage() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <InputControllerContent />
    </Suspense>
  );
}
