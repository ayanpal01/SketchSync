'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { normalizeSessionCode } from '@/lib/session';

// ─── Decorative sketch illustration ──────────────────────────────────────

function HeroIllustration() {
  return (
    <div className="relative w-72 h-56 mx-auto mb-8 animate-float">
      <svg viewBox="0 0 300 240" fill="none" className="w-full h-full">
        {/* Laptop */}
        <rect x="40" y="30" width="160" height="110" rx="8" stroke="#d1d5db" strokeWidth="2" fill="#fafafa" />
        <rect x="50" y="40" width="140" height="85" rx="4" fill="#f3f4f6" />
        {/* Screen content - sketch lines */}
        <path d="M70 70 Q90 55, 110 75 T150 65" stroke="#1971c2" strokeWidth="2.5" fill="none" strokeLinecap="round" style={{ strokeDasharray: 100, animation: 'drawLine 2s ease-in-out infinite alternate' }} />
        <path d="M80 90 Q100 80, 120 95 T160 85" stroke="#e03131" strokeWidth="2" fill="none" strokeLinecap="round" style={{ strokeDasharray: 100, animation: 'drawLine 2.5s ease-in-out infinite alternate' }} />
        <circle cx="130" cy="105" r="8" stroke="#2f9e44" strokeWidth="2" fill="none" />
        {/* Laptop base */}
        <path d="M30 140 L210 140 L220 155 L20 155 Z" fill="#e5e7eb" stroke="#d1d5db" strokeWidth="1.5" />

        {/* Phone */}
        <rect x="215" y="60" width="55" height="95" rx="8" stroke="#d1d5db" strokeWidth="2" fill="#fafafa" />
        <rect x="221" y="70" width="43" height="75" rx="3" fill="#f3f4f6" />
        {/* Finger drawing */}
        <path d="M232 95 Q240 85, 250 100 T255 110" stroke="#1971c2" strokeWidth="2" fill="none" strokeLinecap="round" style={{ strokeDasharray: 50, animation: 'drawLine 1.5s ease-in-out infinite alternate' }} />
        {/* Touch indicator */}
        <circle cx="245" cy="105" r="6" fill="#1971c2" opacity="0.15" />
        <circle cx="245" cy="105" r="3" fill="#1971c2" opacity="0.3" />

        {/* Connection line */}
        <path d="M200 95 Q210 90, 215 95" stroke="#1971c2" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.5" />
        <path d="M200 105 Q210 100, 215 105" stroke="#1971c2" strokeWidth="1.5" strokeDasharray="4 3" opacity="0.5" />

        {/* Wifi waves */}
        <path d="M205 85 Q208 80, 212 85" stroke="#1971c2" strokeWidth="1.2" fill="none" opacity="0.3" />
        <path d="M203 80 Q208 73, 214 80" stroke="#1971c2" strokeWidth="1.2" fill="none" opacity="0.2" />
      </svg>
    </div>
  );
}

function FeatureCard({ title, desc, icon }: { title: string, desc: string, icon: React.ReactNode }) {
  return (
    <div 
      className="bg-white p-6 border-2 border-gray-200 transition-all hover:-translate-y-1 hover:shadow-[4px_4px_0px_#1971c2]" 
      style={{ borderRadius: '255px 15px 225px 15px/15px 225px 15px 255px' }}
    >
      <div 
        className="w-12 h-12 bg-[#e7f5ff] text-[#1971c2] flex items-center justify-center mb-4 border-2 border-[#1971c2]" 
        style={{ borderRadius: '15px 225px 15px 255px/255px 15px 225px 15px' }}
      >
        {icon}
      </div>
      <h3 className="text-xl font-bold text-gray-800 mb-2 font-['Comic_Sans_MS',sans-serif]">{title}</h3>
      <p className="text-gray-500 leading-relaxed text-sm">{desc}</p>
    </div>
  );
}

// ─── Landing Page ────────────────────────────────────────────────────────

export default function LandingPage() {
  const router = useRouter();
  const [joinCode, setJoinCode] = useState('');
  const [showJoinInput, setShowJoinInput] = useState(false);
  const [error, setError] = useState('');

  const handleCreateBoard = () => {
    router.push('/board/display');
  };

  const handleJoinBoard = () => {
    const normalized = normalizeSessionCode(joinCode);
    if (normalized.length !== 6) {
      setError('Please enter a valid 6-character code');
      return;
    }
    setError('');
    router.push(`/board/input?code=${normalized}`);
  };

  const handleCodeInput = (value: string) => {
    const clean = value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    setJoinCode(clean);
    setError('');
  };

  return (
    <div className="h-screen w-full flex flex-col bg-[#fafafa] selection:bg-[#1971c2] selection:text-white relative overflow-x-hidden overflow-y-auto">
      {/* Dot grid background */}
      <div className="fixed inset-0 pointer-events-none opacity-[0.03]">
        <svg width="100%" height="100%">
          <defs>
            <pattern id="landingGrid" x="0" y="0" width="30" height="30" patternUnits="userSpaceOnUse">
              <circle cx="15" cy="15" r="1.5" fill="currentColor" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#landingGrid)" />
        </svg>
      </div>

      {/* Header */}
      <header className="px-6 py-5 flex items-center justify-between relative z-20 max-w-6xl w-full mx-auto">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 bg-[#1971c2] flex items-center justify-center text-white font-bold text-xl border-2 border-transparent shadow-sm" style={{ borderRadius: '255px 15px 225px 15px/15px 225px 15px 255px', transform: 'rotate(-3deg)' }}>
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/></svg>
          </div>
          <span className="font-bold text-2xl tracking-tight text-gray-900 font-['Comic_Sans_MS',sans-serif]">
            Sketch<span className="text-[#1971c2]">Sync</span>
          </span>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-12 relative z-10 w-full">
        <div className="max-w-md w-full text-center animate-slideUp">
          <HeroIllustration />

          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-gray-900 mb-4">
            Think, draw, and <span className="text-[#1971c2] relative inline-block">
              create
              <svg className="absolute -bottom-2 left-0 w-full h-3 text-red-500 opacity-60" viewBox="0 0 100 10" preserveAspectRatio="none"><path d="M0 5 Q 50 10 100 5" stroke="currentColor" strokeWidth="3" fill="none" strokeLinecap="round"/></svg>
            </span>
          </h1>

          <p className="text-gray-500 text-lg sm:text-xl leading-relaxed mb-10 mx-auto">
            Use your phone as a wireless pen tablet. Draw on mobile — see it on desktop, instantly.
          </p>

          {/* Actions */}
          <div className="space-y-4 max-w-sm mx-auto">
            <button
              onClick={handleCreateBoard}
              className="w-full flex items-center justify-center gap-2 bg-[#1971c2] text-white px-6 py-4 rounded-xl font-bold text-lg border-2 border-transparent transition-all hover:bg-[#1864ab] hover:-translate-y-1 hover:shadow-[4px_4px_0px_#0b2b4d]"
              style={{ borderRadius: '255px 15px 225px 15px/15px 225px 15px 255px' }}
              id="create-board-btn"
            >
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/></svg>
              Start specific Board
            </button>

            {!showJoinInput ? (
              <button
                onClick={() => setShowJoinInput(true)}
                className="w-full flex items-center justify-center gap-2 bg-white text-gray-800 px-6 py-4 rounded-xl font-bold text-lg border-2 border-gray-200 transition-all hover:bg-gray-50 hover:-translate-y-1 hover:shadow-[4px_4px_0px_#d1d5db]"
                style={{ borderRadius: '15px 225px 15px 255px/255px 15px 225px 15px' }}
                id="join-board-btn"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>
                Join an existing Board
              </button>
            ) : (
              <div className="animate-fadeIn w-full flex flex-col gap-2">
                <div className="flex gap-2 w-full">
                  <input
                    type="text"
                    value={joinCode}
                    onChange={(e) => handleCodeInput(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && handleJoinBoard()}
                    placeholder="ENTER CODE"
                    maxLength={6}
                    autoFocus
                    className="flex-1 px-4 py-4 bg-white border-2 border-gray-200 font-mono text-xl tracking-[0.2em] text-center uppercase focus:outline-none focus:border-[#1971c2] transition-colors placeholder:text-gray-300 placeholder:tracking-normal placeholder:font-sans placeholder:text-lg"
                    style={{ borderRadius: '15px 225px 15px 255px/255px 15px 225px 15px' }}
                    id="join-code-input"
                  />
                </div>
                {error && <p className="text-red-500 text-sm animate-fadeIn">{error}</p>}
                <button
                  onClick={handleJoinBoard}
                  className="w-full bg-gray-800 text-white px-6 py-3 font-bold text-lg border-2 border-transparent transition-all hover:bg-black hover:shadow-[4px_4px_0px_#d1d5db]"
                  style={{ borderRadius: '255px 15px 225px 15px/15px 225px 15px 255px' }}
                  id="join-submit-btn"
                >
                  Join Board
                </button>
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Features Section */}
      <section className="bg-white/50 border-t border-gray-200 w-full relative z-10 py-20 px-6 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto">
          <div className="text-center mb-14">
            <h2 className="text-3xl sm:text-4xl font-extrabold text-gray-900 mb-4 font-['Comic_Sans_MS',sans-serif]">
              Just like Excalidraw,<br/>but using your phone as a tablet.
            </h2>
            <p className="text-lg text-gray-500 max-w-2xl mx-auto">
              Our unique cross-device architecture lets you use the precision of a mobile touchscreen while viewing the infinite canvas on your desktop display.
            </p>
          </div>
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-8">
            <FeatureCard 
              title="Touch & Draw" 
              desc="Draw smoothly with RoughJS on your mobile device. Instantly rendered with a beautiful hand-drawn aesthetic on the display." 
              icon={<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/></svg>} 
            />
            <FeatureCard 
              title="Text & Images" 
              desc="Populate your whiteboard! Click to add text annotations, or upload images directly into your drawing space from both devices." 
              icon={<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>} 
            />
            <FeatureCard 
              title="Real-Time WebSockets" 
              desc="Zero latency bi-directional syncing. Everything happens instantly, creating a magical feeling of a connected ecosystem." 
              icon={<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z"/></svg>} 
            />
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full py-6 text-center text-sm text-gray-400 font-medium z-10 relative bg-white/50">
        No login required · No app install · Built for modern browsers
      </footer>
    </div>
  );
}
