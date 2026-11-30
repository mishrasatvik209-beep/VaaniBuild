import { useEffect, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  Compass,
  Globe,
  MessageSquareText,
  Mic,
  RotateCcw,
  Search,
  Share2,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { VoicePhase } from '../types/studio';
import {
  INDIAN_LANGUAGES,
  LanguageCode,
  LanguageConfig,
} from '../lib/i18n/indianLanguages';

interface StudioHudProps {
  canUndo: boolean;
  onUndo: () => void;
  onReset: () => void;
  onPublishShare: () => void;
  shareCopied: boolean;
  continuousMode: boolean;
  onToggleContinuous: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  isDrawerOpen: boolean;
  onToggleDrawer: () => void;
  liveCaption: string;
  phase: VoicePhase;
  errorBanner: string | null;
  onDismissError: () => void;
  showFollowUps: boolean;
  onDismissFollowUps: () => void;
  followUpPrompts: string[];
  onSelectFollowUp: (prompt: string) => void;
  tappedElementLabel: string | null;
  highlightedCount?: number;
  highlightLabel?: string | null;
  onFocusHighlighted?: () => void;
  onClearHighlight?: () => void;
  language: LanguageConfig;
  onSelectLanguage: (code: LanguageCode) => void;
  isWisprFocused: boolean;
  onArmWisprFlow: () => void;
  liveUndoAvailable?: boolean;
}

export function StudioHud({
  canUndo,
  onUndo,
  onReset,
  onPublishShare,
  shareCopied,
  continuousMode,
  onToggleContinuous,
  isMuted,
  onToggleMute,
  isDrawerOpen,
  onToggleDrawer,
  liveCaption,
  phase,
  errorBanner,
  onDismissError,
  showFollowUps,
  onDismissFollowUps,
  followUpPrompts,
  onSelectFollowUp,
  tappedElementLabel,
  highlightedCount = 0,
  highlightLabel = null,
  onFocusHighlighted,
  onClearHighlight,
  language,
  onSelectLanguage,
  isWisprFocused,
  onArmWisprFlow,
  liveUndoAvailable = false,
}: StudioHudProps) {
  const [langMenuOpen, setLangMenuOpen] = useState(false);
  const langPopoverRef = useRef<HTMLDivElement | null>(null);
  const { t } = language;

  useEffect(() => {
    if (!langMenuOpen) return;
    const onDown = (e: MouseEvent) => {
      if (langPopoverRef.current && !langPopoverRef.current.contains(e.target as Node)) {
        setLangMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [langMenuOpen]);

  return (
    <>
      {/* Top-Left Pill: Clean Brand, Undo, Reset, Publish & Share */}
      <div className="fixed top-4 left-4 z-20 flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-slate-950/86 border border-white/12 shadow-xl text-slate-100">
        <div className="flex items-center gap-2 pl-1.5 pr-2 border-r border-white/12">
          <Compass className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="font-display text-sm font-semibold tracking-tight text-white whitespace-nowrap shrink-0">
            VaaniCAD
          </span>
        </div>

        <button
          type="button"
          onClick={onUndo}
          disabled={!canUndo}
          aria-label={t.undo}
          className="h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 disabled:opacity-35 disabled:pointer-events-none transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <Undo2 className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t.undo}</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          aria-label={t.reset}
          className="h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">{t.reset}</span>
        </button>

        <button
          type="button"
          onClick={onPublishShare}
          aria-label={t.publishShare}
          className="h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-semibold bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-300"
        >
          {shareCopied ? (
            <>
              <Check className="w-3.5 h-3.5" />
              <span>{t.linkCopied}</span>
            </>
          ) : (
            <>
              <Share2 className="w-3.5 h-3.5" />
              <span>{t.publishShare}</span>
            </>
          )}
        </button>
      </div>

      {/* Top-Right Minimal Pill: Language, Continuous, Mute, Mentor & Why */}
      <div
        ref={langPopoverRef}
        className="fixed top-4 right-4 z-30 flex flex-col items-end gap-2"
      >
        <div className="flex items-center gap-1 px-2 py-1.5 rounded-full bg-slate-950/86 border border-white/12 shadow-xl text-slate-100">
          <button
            type="button"
            onClick={() => setLangMenuOpen((v) => !v)}
            aria-expanded={langMenuOpen}
            aria-label="Select studio language across 22 Indian languages"
            className="h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium text-slate-100 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <Globe className="w-3.5 h-3.5 text-amber-400" />
            <span>{language.nativeName}</span>
            <ChevronDown className="w-3 h-3 text-slate-400" />
          </button>

          <button
            type="button"
            onClick={onToggleContinuous}
            aria-pressed={continuousMode}
            aria-label={t.continuous}
            className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
              continuousMode
                ? 'bg-amber-500/20 text-amber-200 border border-amber-400/40'
                : 'text-slate-300 hover:bg-white/10 border border-transparent'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span className="hidden md:inline">{t.continuous}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-pressed={isMuted}
            aria-label={isMuted ? t.muted : t.voiceOn}
            className={`h-8 px-2.5 rounded-full inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
              isMuted
                ? 'bg-rose-500/20 text-rose-200 border border-rose-400/35'
                : 'text-slate-200 hover:bg-white/10 border border-transparent'
            }`}
          >
            {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">{isMuted ? t.muted : t.voiceOn}</span>
          </button>

          <button
            type="button"
            onClick={onToggleDrawer}
            aria-expanded={isDrawerOpen}
            aria-label={t.mentorWhy}
            className={`h-8 px-3 rounded-full inline-flex items-center gap-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400 ${
              isDrawerOpen
                ? 'bg-white/16 text-white border border-white/20'
                : 'text-slate-200 hover:bg-white/10 border border-transparent'
            }`}
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>{t.mentorWhy}</span>
          </button>
        </div>

        {/* 22 Scheduled Indian Languages + English Popover */}
        {langMenuOpen && (
          <div
            role="listbox"
            aria-label="Indian Languages"
            className="w-[330px] sm:w-[400px] max-h-[68vh] overflow-y-auto vaani-scroll rounded-2xl bg-slate-950/95 border border-white/15 shadow-2xl p-3"
          >
            <div className="px-1 pb-2 mb-2 border-b border-white/10 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-slate-200">
                  22 Scheduled Indian Languages + English
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onArmWisprFlow();
                    setLangMenuOpen(false);
                  }}
                  className="text-[11px] text-emerald-300 hover:text-emerald-200 underline-offset-2 hover:underline"
                >
                  {isWisprFocused ? t.wisprReady : t.wisprClickToArm}
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-snug">
                Or just speak in Hinglish, Benglish, Tanglish, or any regional dialect—the mentor replies in your voice style.
              </p>
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              {INDIAN_LANGUAGES.map((item) => {
                const active = item.code === language.code;
                return (
                  <button
                    key={item.code}
                    type="button"
                    role="option"
                    aria-selected={active}
                    onClick={() => {
                      onSelectLanguage(item.code);
                      setLangMenuOpen(false);
                    }}
                    className={`flex items-center justify-between px-2.5 py-2 rounded-xl text-left border transition-colors focus-visible:outline-2 focus-visible:outline-amber-400 ${
                      active
                        ? 'bg-amber-500/18 border-amber-400/50 text-amber-100'
                        : 'bg-white/4 border-white/8 text-slate-200 hover:bg-white/10'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold truncate">{item.nativeName}</div>
                      <div className="text-[11px] text-slate-400 truncate">{item.name}</div>
                    </div>
                    {active && <Check className="w-3.5 h-3.5 text-amber-400 shrink-0 ml-1" />}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Bottom-Center Floating Captions + Dynamic Conversational Follow-Ups */}
      <div
        dir={language.rtl ? 'rtl' : 'ltr'}
        className="fixed bottom-4 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center gap-2.5 max-w-[min(92vw,820px)] pointer-events-none"
      >
        {errorBanner && (
          <div className="pointer-events-auto flex items-center gap-2 px-3.5 py-2 rounded-xl bg-rose-950/92 border border-rose-400/35 text-xs text-rose-100 shadow-xl">
            <span>{errorBanner}</span>
            <button
              type="button"
              onClick={onDismissError}
              aria-label="Dismiss notice"
              className="p-0.5 rounded hover:bg-white/10 text-rose-200"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {highlightedCount > 0 && (
          <div className="pointer-events-auto flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-950/90 border border-cyan-400/45 text-xs text-cyan-100 shadow-lg whitespace-nowrap">
            <Search className="w-3.5 h-3.5 text-cyan-300 shrink-0" />
            <span>
              Highlighted {highlightedCount}
              {highlightLabel ? `: ${highlightLabel}` : ''}
            </span>
            {onFocusHighlighted && (
              <button
                type="button"
                onClick={onFocusHighlighted}
                className="px-2 py-0.5 rounded-full bg-cyan-400/20 hover:bg-cyan-400/35 text-[11px] font-medium text-cyan-100 transition-colors"
              >
                Focus
              </button>
            )}
            {onClearHighlight && (
              <button
                type="button"
                onClick={onClearHighlight}
                aria-label="Clear Find highlight"
                className="p-0.5 rounded-full hover:bg-white/10 text-cyan-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}

        {tappedElementLabel && !liveCaption && (
          <div className="px-3 py-1.5 rounded-full bg-slate-950/84 border border-white/12 text-xs text-amber-200 shadow-lg whitespace-nowrap">
            {t.selectedPart} {tappedElementLabel}
          </div>
        )}

        {liveCaption && (
          <div
            aria-live="polite"
            className="pointer-events-auto flex items-center gap-2.5 px-4 py-2 rounded-2xl bg-slate-950/90 border border-white/15 text-sm text-slate-100 shadow-2xl max-w-xl leading-snug"
          >
            <div className="text-center flex-1">
              <span className="text-amber-300 font-medium mr-1.5">
                {phase === 'speaking'
                  ? t.mentorLabel
                  : phase === 'thinking'
                    ? t.studioLabel
                    : t.hearingLabel}
              </span>
              <span>{liveCaption}</span>
            </div>
            {liveUndoAvailable && canUndo && (
              <button
                type="button"
                onClick={onUndo}
                className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/10 hover:bg-amber-500/25 border border-white/15 hover:border-amber-400/50 text-xs font-medium text-amber-200 transition-colors whitespace-nowrap focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                <Undo2 className="w-3 h-3" />
                <span>{t.undo}</span>
              </button>
            )}
          </div>
        )}

        {showFollowUps && followUpPrompts.length > 0 && (
          <div className="pointer-events-auto flex items-center flex-wrap justify-center gap-1.5 px-2 py-1">
            {followUpPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={phase === 'thinking'}
                onClick={() => onSelectFollowUp(prompt)}
                className="px-3.5 py-1.5 rounded-full bg-slate-950/82 hover:bg-slate-900 border border-white/14 hover:border-amber-400/50 text-xs text-slate-200 hover:text-amber-100 transition-colors whitespace-nowrap shrink-0 shadow-md disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-amber-400"
              >
                {prompt}
              </button>
            ))}
            <button
              type="button"
              onClick={onDismissFollowUps}
              aria-label="Hide conversational suggestions"
              title="Hide suggestions"
              className="w-7 h-7 rounded-full inline-flex items-center justify-center bg-slate-950/75 hover:bg-slate-900 border border-white/12 text-slate-400 hover:text-white transition-colors shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    </>
  );
}
