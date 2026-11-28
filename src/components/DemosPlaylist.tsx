import { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ChevronRight,
  HelpCircle,
  MessageSquare,
  Mic,
  Pause,
  Play,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ARCHITECTURE_DEMOS } from '../lib/demoPlaylist';
import { ArchitectureDemo, DemoCategory, DemoStep } from '../types/studio';

interface DemosPlaylistProps {
  activeDemoId: string | null;
  activeStepIndex: number;
  isAutoPlaying: boolean;
  demoAudioActor: 'idle' | 'speaker' | 'mentor';
  isMuted: boolean;
  onStartDemo: (demo: ArchitectureDemo) => void;
  onRunDemoStep: (demo: ArchitectureDemo, stepIndex: number) => void;
  onToggleAutoPlay: (demo: ArchitectureDemo) => void;
  onTryVoiceCommand: (voiceCommand: string) => void;
}

type CategoryFilter = 'all' | DemoCategory;

const FILTER_OPTIONS: Array<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: 'All (14)' },
  { id: 'Courtyard & Vernacular', label: 'Courtyard' },
  { id: 'Structural Engineering', label: 'Engineering' },
  { id: 'Modern Pavilions', label: 'Modern' },
  { id: 'Climate & Lighting', label: 'Climate' },
];

function getStepTag(step: DemoStep): string {
  if (step.interactionKind === 'cross_question') return 'Cross-Q';
  if (step.interactionKind === 'reply_and_execute') return 'Reply';
  return 'Build';
}

export function DemosPlaylist({
  activeDemoId,
  activeStepIndex,
  isAutoPlaying,
  demoAudioActor,
  isMuted,
  onStartDemo,
  onRunDemoStep,
  onToggleAutoPlay,
  onTryVoiceCommand,
}: DemosPlaylistProps) {
  const [filter, setFilter] = useState<CategoryFilter>('all');

  const filteredDemos = useMemo(() => {
    if (filter === 'all') return ARCHITECTURE_DEMOS;
    return ARCHITECTURE_DEMOS.filter((d) => d.category === filter);
  }, [filter]);

  const activeDemo = useMemo(
    () => ARCHITECTURE_DEMOS.find((d) => d.id === activeDemoId) ?? null,
    [activeDemoId],
  );

  const currentStep: DemoStep | null = activeDemo
    ? activeDemo.steps[Math.min(activeStepIndex, activeDemo.steps.length - 1)] ?? null
    : null;
  const nextStep: DemoStep | null =
    activeDemo && activeStepIndex + 1 < activeDemo.steps.length
      ? activeDemo.steps[activeStepIndex + 1]
      : null;
  const hasNextStep = Boolean(nextStep);
  const isCrossQuestion = currentStep?.interactionKind === 'cross_question';
  const isReplyStep = currentStep?.interactionKind === 'reply_and_execute';

  return (
    <div className="flex-1 overflow-y-auto vaani-scroll px-4 py-3.5 space-y-4">
      {/* Guidance Intro */}
      <section className="space-y-1.5">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
          <BookOpen className="w-3.5 h-3.5 shrink-0" />
          <span>Guided Voice-to-Design Playlist</span>
        </div>
        <p className="text-[12.5px] leading-relaxed text-slate-300">
          Each demo models the live loop: speak to build, see VaaniCAD cross-question ambiguity without touching 3D, reply to resolve, and watch the design update.
        </p>
      </section>

      {/* Active Demo Conversational Player */}
      {activeDemo && currentStep && (
        <>
          <div className="h-px bg-white/8" />
          <section className="rounded-xl bg-white/5 border border-amber-400/25 p-3 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-white truncate">
                {activeDemo.number}. {activeDemo.title}
              </span>
              <span className="font-mono-tabular text-[11px] text-amber-300 shrink-0">
                Turn {activeStepIndex + 1}/{activeDemo.steps.length}
              </span>
            </div>

            {/* Interactive Step Flow Timeline */}
            <div className="grid grid-cols-4 gap-1">
              {activeDemo.steps.map((step, idx) => {
                const isCurrent = idx === activeStepIndex;
                const isPast = idx < activeStepIndex;
                const isCQ = step.interactionKind === 'cross_question';
                return (
                  <button
                    key={step.id}
                    type="button"
                    onClick={() => onRunDemoStep(activeDemo, idx)}
                    title={step.title}
                    className={`h-7 px-1.5 rounded-lg text-[10.5px] font-medium border transition-colors truncate ${
                      isCurrent
                        ? isCQ
                          ? 'bg-amber-500/25 border-amber-400 text-amber-100 font-semibold'
                          : 'bg-sky-500/22 border-sky-400 text-sky-100 font-semibold'
                        : isPast
                          ? 'bg-white/10 border-white/15 text-slate-200'
                          : 'bg-white/4 border-white/8 text-slate-400 hover:text-slate-200 hover:bg-white/8'
                    }`}
                  >
                    <span className="font-mono-tabular">{idx + 1}.</span> {getStepTag(step)}
                  </button>
                );
              })}
            </div>

            {/* Speaker Turn */}
            <div
              className={`rounded-lg px-2.5 py-2 space-y-0.5 border transition-colors ${
                demoAudioActor === 'speaker'
                  ? 'bg-amber-500/20 border-amber-400/60'
                  : 'bg-amber-500/10 border-amber-400/20'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5 text-[10.5px] font-semibold text-amber-200">
                <span className="flex items-center gap-1.5">
                  <MessageSquare className="w-3 h-3 shrink-0" />
                  <span>
                    {currentStep.speakerLabel ||
                      (isReplyStep ? 'Speaker Reply' : 'Speaker')}
                  </span>
                </span>
                {demoAudioActor === 'speaker' && (
                  <span className="inline-flex items-center gap-1 text-[10px] text-amber-300 font-medium">
                    <Volume2 className="w-3 h-3" />
                    Speaking
                  </span>
                )}
              </div>
              <p className="text-[12px] text-amber-50 leading-snug">
                &ldquo;{currentStep.voiceCommand}&rdquo;
              </p>
            </div>

            {/* VaaniCAD Answer / Cross-Question & Stage Status */}
            <div
              className={`rounded-lg px-2.5 py-2 border space-y-1.5 transition-colors ${
                demoAudioActor === 'mentor'
                  ? 'bg-sky-950/55 border-sky-400/60'
                  : isCrossQuestion
                    ? 'bg-amber-950/35 border-amber-400/35'
                    : 'bg-slate-900/70 border-white/10'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-[10.5px]">
                <span
                  className={`flex items-center gap-1 font-semibold ${
                    isCrossQuestion ? 'text-amber-300' : 'text-emerald-300'
                  }`}
                >
                  {isCrossQuestion ? (
                    <HelpCircle className="w-3 h-3 shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                  )}
                  <span>
                    {isCrossQuestion
                      ? 'VaaniCAD Cross-Questions (3D Unchanged)'
                      : isReplyStep
                        ? 'Resolved -> Design Updated'
                        : 'Understood -> Design Updated'}
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 font-mono-tabular text-slate-400 shrink-0">
                  {demoAudioActor === 'mentor' && (
                    <span className="inline-flex items-center gap-1 text-sky-300 font-sans font-medium">
                      <Volume2 className="w-3 h-3" />
                      Speaking
                    </span>
                  )}
                  <span>{Math.round(currentStep.pipelineTrace.confidence * 100)}%</span>
                </span>
              </div>

              <p className="text-[12px] text-slate-100 leading-snug">
                {currentStep.mentorNarration}
              </p>

              <p className="text-[11px] text-slate-400 leading-snug">
                <span className="text-slate-300 font-medium">Plan:</span>{' '}
                {currentStep.pipelineTrace.interpreted_plan}
              </p>
            </div>

            {isMuted && (
              <div className="flex items-center gap-1.5 text-[11px] text-amber-300/90">
                <VolumeX className="w-3.5 h-3.5 shrink-0" />
                <span>Audio is muted — unmute the top bar to hear Speaker &amp; Mentor live.</span>
              </div>
            )}

            {/* Interactive Cross-Question Reply Choices */}
            {isCrossQuestion &&
              currentStep.clarificationOptions &&
              currentStep.clarificationOptions.length > 0 && (
                <div className="space-y-1.5">
                  <div className="text-[11px] font-medium text-amber-200">
                    Choose speaker reply to execute the change:
                  </div>
                  <div className="space-y-1">
                    {currentStep.clarificationOptions.map((opt) => {
                      const matchesNextStep =
                        Boolean(nextStep) &&
                        opt.trim().toLowerCase() ===
                          nextStep!.voiceCommand.trim().toLowerCase();
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            if (matchesNextStep && nextStep) {
                              onRunDemoStep(activeDemo, activeStepIndex + 1);
                            } else {
                              onTryVoiceCommand(opt);
                            }
                          }}
                          className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-[11.5px] leading-snug transition-colors ${
                            matchesNextStep
                              ? 'bg-amber-500/18 hover:bg-amber-500/28 border-amber-400/45 text-amber-100 font-medium'
                              : 'bg-white/5 hover:bg-white/10 border-white/10 text-slate-300'
                          }`}
                        >
                          {matchesNextStep ? `Reply: "${opt}"` : `Try live: "${opt}"`}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

            {/* Player Controls */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => onToggleAutoPlay(activeDemo)}
                className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                {isAutoPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
                <span>{isAutoPlaying ? 'Pause' : 'Auto-Play'}</span>
              </button>

              {hasNextStep && (
                <button
                  type="button"
                  onClick={() => onRunDemoStep(activeDemo, activeStepIndex + 1)}
                  className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-medium bg-white/10 hover:bg-white/15 border border-white/12 text-slate-100 transition-colors whitespace-nowrap shrink-0"
                >
                  <SkipForward className="w-3 h-3" />
                  <span>{isCrossQuestion ? 'Speaker Replies' : 'Next Step'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onTryVoiceCommand(currentStep.voiceCommand)}
                className="h-7 px-2.5 rounded-lg inline-flex items-center gap-1 text-xs font-medium bg-sky-500/18 hover:bg-sky-500/28 border border-sky-400/35 text-sky-200 transition-colors whitespace-nowrap shrink-0"
              >
                <Mic className="w-3 h-3" />
                <span>Run via AI</span>
              </button>
            </div>
          </section>
        </>
      )}

      <div className="h-px bg-white/8" />

      {/* Category Filter Bar */}
      <div className="flex flex-wrap items-center gap-1">
        {FILTER_OPTIONS.map((opt) => {
          const active = filter === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              onClick={() => setFilter(opt.id)}
              className={`h-7 px-2.5 rounded-lg text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-white/16 text-white'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-white/8'
              }`}
            >
              {opt.label}
            </button>
          );
        })}
      </div>

      {/* Playlist Items */}
      <div className="space-y-2">
        {filteredDemos.map((demo) => {
          const isSelected = demo.id === activeDemoId;
          return (
            <button
              key={demo.id}
              type="button"
              onClick={() => onStartDemo(demo)}
              className={`w-full text-left px-3 py-2.5 rounded-xl border transition-colors ${
                isSelected
                  ? 'bg-amber-500/12 border-amber-400/40'
                  : 'bg-white/4 border-white/8 hover:bg-white/8'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-white truncate">
                  {demo.number}. {demo.title}
                </span>
                <ChevronRight
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isSelected ? 'text-amber-300' : 'text-slate-500'
                  }`}
                />
              </div>
              <div className="mt-0.5 text-[11px] text-slate-400 font-mono-tabular">
                {demo.category} · {demo.steps.length} turns (with cross-question)
              </div>
              <p className="mt-1 text-[12px] text-slate-300 leading-snug line-clamp-2">
                {demo.guidanceSummary}
              </p>
            </button>
          );
        })}
      </div>
    </div>
  );
}
