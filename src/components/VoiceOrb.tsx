import { useEffect, useRef, useState } from 'react';
import { Mic, Loader2, Volume2, GripHorizontal } from 'lucide-react';
import { VoicePhase } from '../types/studio';
import { StudioTranslations } from '../lib/i18n/indianLanguages';

interface VoiceOrbProps {
  phase: VoicePhase;
  micLevel: number;
  t: StudioTranslations;
  onTap: () => void;
}

export function VoiceOrb({ phase, micLevel, t, onTap }: VoiceOrbProps) {
  const [pos, setPos] = useState<{ x: number; y: number }>(() => {
    if (typeof window === 'undefined') return { x: 28, y: 280 };
    return {
      x: 28,
      y: Math.max(96, window.innerHeight - 176),
    };
  });

  const dragRef = useRef<{
    active: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  }>({
    active: false,
    moved: false,
    startX: 0,
    startY: 0,
    origX: 0,
    origY: 0,
  });

  useEffect(() => {
    const handleResize = () => {
      setPos((prev) => ({
        x: Math.min(Math.max(12, prev.x), Math.max(12, window.innerWidth - 92)),
        y: Math.min(Math.max(72, prev.y), Math.max(72, window.innerHeight - 108)),
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const handlePointerDown = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = {
      active: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origX: pos.x,
      origY: pos.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    if (Math.hypot(dx, dy) > 8) {
      dragRef.current.moved = true;
    }
    if (dragRef.current.moved) {
      const nextX = Math.min(
        Math.max(12, dragRef.current.origX + dx),
        window.innerWidth - 92,
      );
      const nextY = Math.min(
        Math.max(72, dragRef.current.origY + dy),
        window.innerHeight - 108,
      );
      setPos({ x: nextX, y: nextY });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    const wasMoved = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasMoved) {
      onTap();
    }
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    dragRef.current.active = false;
    dragRef.current.moved = false;
  };

  const ringScale = phase === 'listening' ? 1 + micLevel * 0.28 : 1;

  const statusLabel =
    phase === 'listening'
      ? t.listeningTapToSend
      : phase === 'thinking'
        ? t.designing
        : phase === 'speaking'
          ? t.mentorSpeaking
          : t.tapToSpeak;

  return (
    <div
      style={{
        transform: `translate3d(${pos.x}px, ${pos.y}px, 0)`,
      }}
      className="fixed top-0 left-0 z-30 flex flex-col items-center gap-2 select-none pointer-events-none"
    >
      <div className="relative flex items-center justify-center pointer-events-auto">
        <div
          aria-hidden="true"
          style={{
            transform: `scale(${ringScale})`,
            transition: 'transform 120ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
          className={`absolute inset-0 rounded-full border transition-opacity duration-200 ${
            phase === 'listening'
              ? 'border-amber-400/70 bg-amber-500/15 opacity-100 -m-2.5'
              : phase === 'speaking'
                ? 'border-sky-400/60 bg-sky-500/12 opacity-100 -m-2'
                : phase === 'thinking'
                  ? 'border-amber-300/45 bg-amber-400/10 opacity-100 -m-1.5'
                  : 'border-white/10 opacity-0'
          }`}
        />

        <button
          type="button"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerCancel}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onTap();
            }
          }}
          aria-label={`Voice studio orb: ${statusLabel}`}
          title={statusLabel}
          className={`relative w-16 h-16 rounded-full flex flex-col items-center justify-center shadow-2xl border transition-colors duration-200 cursor-grab active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 ${
            phase === 'listening'
              ? 'bg-amber-500 text-slate-950 border-amber-300'
              : phase === 'speaking'
                ? 'bg-slate-900/95 text-sky-300 border-sky-400/50'
                : phase === 'thinking'
                  ? 'bg-slate-900/95 text-amber-300 border-amber-400/50'
                  : 'bg-slate-950/90 text-amber-400 border-white/20 hover:border-amber-400/60 hover:text-amber-300'
          }`}
        >
          {phase === 'thinking' ? (
            <Loader2 className="w-6 h-6 animate-spin" />
          ) : phase === 'speaking' ? (
            <div className="flex items-center gap-0.5 h-5" aria-hidden="true">
              <span className="w-1 h-4 bg-sky-300 rounded-full vaani-bar-1" />
              <span className="w-1 h-5 bg-sky-300 rounded-full vaani-bar-2" />
              <span className="w-1 h-3 bg-sky-300 rounded-full vaani-bar-3" />
              <span className="w-1 h-4 bg-sky-300 rounded-full vaani-bar-4" />
            </div>
          ) : phase === 'listening' ? (
            <div className="flex items-center gap-0.5 h-5" aria-hidden="true">
              <span className="w-1 h-3 bg-slate-950 rounded-full vaani-bar-1" />
              <span className="w-1 h-5 bg-slate-950 rounded-full vaani-bar-2" />
              <span className="w-1 h-4 bg-slate-950 rounded-full vaani-bar-3" />
              <span className="w-1 h-3 bg-slate-950 rounded-full vaani-bar-4" />
            </div>
          ) : (
            <Mic className="w-6 h-6" />
          )}

          <GripHorizontal
            aria-hidden="true"
            className={`w-3 h-3 mt-0.5 opacity-50 ${
              phase === 'listening' ? 'text-slate-950' : 'text-slate-400'
            }`}
          />
        </button>
      </div>

      <div className="px-2.5 py-1 rounded-full bg-slate-950/88 border border-white/12 text-[11px] font-medium text-slate-200 whitespace-nowrap shadow-lg flex items-center gap-1.5">
        {phase === 'speaking' && <Volume2 className="w-3 h-3 text-sky-300" />}
        <span>{statusLabel}</span>
      </div>
    </div>
  );
}
