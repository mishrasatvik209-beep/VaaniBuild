import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Box,
  Compass,
  Download,
  HeartHandshake,
  History,
  Layers,
  RotateCcw,
  Ruler,
  Search,
  Send,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import {
  ArchitectureDemo,
  DialogueTurn,
  StudioEngineMode,
  StudioSceneState,
} from '../types/studio';
import { LanguageConfig } from '../lib/i18n/indianLanguages';
import { LENS_I18N } from '../lib/i18n/conversationalLens';
import { analyzeEngineeringScene, inferMaterialClass } from '../lib/engineeringAnalysis';
import { DemosPlaylist } from './DemosPlaylist';

export type DrawerTab = 'mentor' | 'engineering' | 'demos';

interface MentorDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  activeTab: DrawerTab;
  onSelectTab: (tab: DrawerTab) => void;
  dialogue: DialogueTurn[];
  currentScene: StudioSceneState;
  language: LanguageConfig;
  engineMode?: StudioEngineMode;
  selectedElementId: string | null;
  highlightedElementIds?: string[];
  onFindElements?: (query: string, focusCamera?: boolean) => void;
  onSelectElementId: (id: string | null) => void;
  showDimensions: boolean;
  onToggleDimensions: () => void;
  showWireframe: boolean;
  onToggleWireframe: () => void;
  onResetCamera: () => void;
  onExportGLB: () => void;
  onExportOBJ: () => void;
  onRevertToSnapshot: (snapshot: StudioSceneState, turnId: string) => void;
  onSelectClarificationOption?: (option: string) => void;
  activeDemoId: string | null;
  activeDemoStepIndex: number;
  isDemoAutoPlaying: boolean;
  demoAudioActor: 'idle' | 'speaker' | 'mentor';
  isMuted: boolean;
  onStartDemo: (demo: ArchitectureDemo) => void;
  onRunDemoStep: (demo: ArchitectureDemo, stepIndex: number) => void;
  onToggleDemoAutoPlay: (demo: ArchitectureDemo) => void;
  onTryDemoVoiceCommand: (voiceCommand: string) => void;
  onSubmitCommand?: (text: string) => void;
  isThinking?: boolean;
}

export function MentorDrawer({
  isOpen,
  onClose,
  activeTab,
  onSelectTab,
  dialogue,
  currentScene,
  language,
  engineMode = 'gemini',
  selectedElementId,
  highlightedElementIds = [],
  onFindElements,
  onSelectElementId,
  showDimensions,
  onToggleDimensions,
  showWireframe,
  onToggleWireframe,
  onResetCamera,
  onExportGLB,
  onExportOBJ,
  onRevertToSnapshot,
  onSelectClarificationOption,
  activeDemoId,
  activeDemoStepIndex,
  isDemoAutoPlaying,
  demoAudioActor,
  isMuted,
  onStartDemo,
  onRunDemoStep,
  onToggleDemoAutoPlay,
  onTryDemoVoiceCommand,
  onSubmitCommand,
  isThinking = false,
}: MentorDrawerProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [commandInput, setCommandInput] = useState('');
  const [findInput, setFindInput] = useState('');
  const { t } = language;
  const lensText = LENS_I18N[language.code] || LENS_I18N.en;

  const report = useMemo(() => analyzeEngineeringScene(currentScene), [currentScene]);
  const highlightedSet = useMemo(() => new Set(highlightedElementIds), [highlightedElementIds]);
  const filteredChecks = useMemo(() => {
    if (!findInput.trim()) return report.structuralSummary.checks;
    return report.structuralSummary.checks.filter((item) =>
      highlightedSet.has(item.elementId),
    );
  }, [findInput, highlightedSet, report.structuralSummary.checks]);
  const selectedElement = useMemo(
    () => currentScene.elements.find((e) => e.id === selectedElementId) ?? null,
    [currentScene.elements, selectedElementId],
  );

  useEffect(() => {
    if (isOpen && activeTab === 'mentor' && scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [dialogue.length, isOpen, activeTab]);

  if (!isOpen) return null;

  const latestMentorTurn = [...dialogue]
    .reverse()
    .find((turn) => turn.role === 'mentor');

  const lensLabel = lensText.lensLabels[currentScene.designLens] || lensText.lensLabels.undecided;
  const engineLabel =
    engineMode === 'ollama'
      ? 'Ollama Backup'
      : engineMode === 'local'
        ? 'Local CAD Backup'
        : 'Gemini';

  return (
    <aside
      dir={language.rtl ? 'rtl' : 'ltr'}
      aria-label={t.mentorWhy}
      className="fixed top-18 right-4 bottom-20 z-20 w-[348px] max-w-[calc(100vw-2rem)] flex flex-col rounded-2xl bg-slate-950/90 border border-white/12 shadow-2xl text-slate-100 overflow-hidden"
    >
      {/* Clean Header with unboxed typographic metadata + segmented tab switcher */}
      <div className="px-4 pt-3 pb-2.5 border-b border-white/10 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="font-display text-sm font-semibold text-white truncate">
              {currentScene.title}
            </h2>
            <p className="text-xs text-slate-400 truncate">
              {lensLabel} · {engineLabel} · {currentScene.elements.length} {t.elementsCountLabel} ·{' '}
              {currentScene.atmosphere.moodLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Collapse Mentor drawer"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10 transition-colors shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/5 border border-white/8">
          <button
            type="button"
            onClick={() => onSelectTab('mentor')}
            className={`h-7 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'mentor'
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            Mentor
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('engineering')}
            className={`h-7 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'engineering'
                ? 'bg-sky-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            CAD Audit
          </button>
          <button
            type="button"
            onClick={() => onSelectTab('demos')}
            className={`h-7 px-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'demos'
                ? 'bg-amber-400 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white hover:bg-white/8'
            }`}
          >
            Demos (14)
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      {activeTab === 'demos' ? (
        <DemosPlaylist
          activeDemoId={activeDemoId}
          activeStepIndex={activeDemoStepIndex}
          isAutoPlaying={isDemoAutoPlaying}
          demoAudioActor={demoAudioActor}
          isMuted={isMuted}
          onStartDemo={onStartDemo}
          onRunDemoStep={onRunDemoStep}
          onToggleAutoPlay={onToggleDemoAutoPlay}
          onTryVoiceCommand={onTryDemoVoiceCommand}
        />
      ) : activeTab === 'mentor' ? (
        <div ref={scrollRef} className="flex-1 overflow-y-auto vaani-scroll px-4 py-3.5 space-y-5">
          {/* 1. Why That Happened Architectural Insight */}
          <section className="space-y-1.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-300">
              <Compass className="w-3.5 h-3.5 shrink-0" />
              <span>{t.whyThatHappened}</span>
            </div>
            <p className="text-[13px] leading-relaxed text-slate-200">
              {latestMentorTurn?.architecturalInsight || t.welcomeInsight}
            </p>
          </section>

          <div className="h-px bg-white/8" />

          {/* 2. Adaptive Emotion & Atmosphere Detector */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-sky-300">
                <HeartHandshake className="w-3.5 h-3.5 shrink-0" />
                <span>{t.atmospherePacing}</span>
              </span>
              <span className="text-slate-300 capitalize">
                {latestMentorTurn?.emotionDetected || 'welcoming'}
              </span>
            </div>
            <p className="text-[12.5px] leading-relaxed text-slate-300">
              {latestMentorTurn?.atmosphereNote || currentScene.atmosphere.moodLabel}
            </p>
          </section>

          <div className="h-px bg-white/8" />

          {/* 3. Live Back-and-Forth Voice Dialogue (Read-Only) */}
          <section className="space-y-2.5">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-300">
              <History className="w-3.5 h-3.5 shrink-0" />
              <span>{t.voiceDialogue}</span>
            </div>

            <div className="space-y-3">
              {dialogue.map((turn) => (
                <div
                  key={turn.id}
                  className={`rounded-xl px-3 py-2.5 text-[13px] leading-relaxed border ${
                    turn.role === 'student'
                      ? 'bg-amber-500/10 border-amber-400/20 text-amber-50 ml-3'
                      : 'bg-white/5 border-white/10 text-slate-100 mr-2'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-1 text-[11px] text-slate-400">
                    <span className="font-medium text-slate-300">
                      {turn.role === 'student' ? t.youLabel : t.mentorName}
                      {turn.role === 'mentor' && turn.spokenLanguageStyle
                        ? ` · ${turn.spokenLanguageStyle}`
                        : ''}
                    </span>
                    <span className="font-mono-tabular">
                      {new Date(turn.timestamp).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>

                  <p>{turn.text}</p>

                  {turn.role === 'mentor' && turn.pipelineTrace && (
                    <div className="mt-2 pt-1.5 border-t border-white/8 space-y-0.5 text-[11px] text-slate-400">
                      <div className="truncate">
                        <span className="text-slate-300 font-medium">Understood:</span>{' '}
                        {turn.pipelineTrace.understood_intent}
                      </div>
                      <div className="truncate">
                        <span className="text-slate-300 font-medium">Interpreted:</span>{' '}
                        {turn.pipelineTrace.interpreted_plan}
                      </div>
                      <div className="font-mono-tabular text-[10.5px] text-slate-400">
                        {turn.pipelineTrace.stage_status === 'clarifying'
                          ? 'Needs clarification'
                          : turn.pipelineTrace.stage_status === 'executed'
                            ? 'Executed'
                            : 'Guidance'}{' '}
                        · {Math.round(turn.pipelineTrace.confidence * 100)}% confidence
                      </div>
                    </div>
                  )}

                  {turn.role === 'mentor' &&
                    turn.needsClarification &&
                    turn.clarificationOptions &&
                    turn.clarificationOptions.length > 0 &&
                    onSelectClarificationOption && (
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {turn.clarificationOptions.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            onClick={() => onSelectClarificationOption(opt)}
                            className="px-2.5 py-1 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-[11px] font-medium text-amber-100 transition-colors text-left"
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                    )}

                  {turn.role === 'mentor' && turn.sceneSnapshot && (
                    <button
                      type="button"
                      onClick={() => onRevertToSnapshot(turn.sceneSnapshot!, turn.id)}
                      className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white/8 hover:bg-amber-500/20 border border-white/10 hover:border-amber-400/40 text-[11px] font-medium text-amber-200 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-amber-400"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span>{t.revertState}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto vaani-scroll px-4 py-3.5 space-y-4">
          {/* CAD Viewport Controls */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleDimensions}
                aria-pressed={showDimensions}
                className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  showDimensions
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Ruler className="w-3.5 h-3.5" />
                <span>Dimensions</span>
              </button>

              <button
                type="button"
                onClick={onToggleWireframe}
                aria-pressed={showWireframe}
                className={`h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                  showWireframe
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                <span>Wireframe</span>
              </button>

              <button
                type="button"
                onClick={onResetCamera}
                className="h-8 px-2.5 rounded-lg inline-flex items-center gap-1.5 text-xs font-medium bg-white/5 border border-white/10 text-slate-300 hover:bg-white/10 transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset View</span>
              </button>
            </div>
          </section>

          <div className="h-px bg-white/8" />

          {/* Spatial Envelope & Solar Vector */}
          <section className="space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-300">
              <span className="flex items-center gap-1.5">
                <Ruler className="w-3.5 h-3.5" />
                <span>Spatial Envelope & Solar</span>
              </span>
              <span className="font-mono-tabular text-slate-300 font-normal">
                {report.envelope.footprintSqM.toFixed(1)} m²
              </span>
            </div>

            <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Span (X×Z)</span>
                <span className="font-mono-tabular text-slate-100">
                  {report.envelope.widthM.toFixed(1)}×{report.envelope.depthM.toFixed(1)} m
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Height</span>
                <span className="font-mono-tabular text-slate-100">
                  {report.envelope.heightM.toFixed(1)} m
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400">Volume</span>
                <span className="font-mono-tabular text-slate-100">
                  {report.envelope.builtVolumeCuM.toFixed(1)} m³
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1">
                  <Sun className="w-3 h-3 text-amber-300" />
                  Solar
                </span>
                <span className="font-mono-tabular text-slate-100">
                  {report.solar.altitudeDeg}° {report.solar.compassLabel}
                </span>
              </div>
            </div>
          </section>

          {/* Selected Element Inspector */}
          {selectedElement && (
            <>
              <div className="h-px bg-white/8" />
              <section className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-amber-300 truncate">
                    {selectedElement.label}
                  </span>
                  <button
                    type="button"
                    onClick={() => onSelectElementId(null)}
                    className="text-[11px] text-slate-400 hover:text-white"
                  >
                    Clear
                  </button>
                </div>
                <p className="font-mono-tabular text-xs text-slate-200">
                  {selectedElement.scale[0].toFixed(2)} × {selectedElement.scale[1].toFixed(2)} ×{' '}
                  {selectedElement.scale[2].toFixed(2)} m · {inferMaterialClass(selectedElement)}
                </p>
                {selectedElement.engineeringSpec && (
                  <p className="text-xs text-slate-300">{selectedElement.engineeringSpec}</p>
                )}
              </section>
            </>
          )}

          <div className="h-px bg-white/8" />

          {/* Find Architectural Elements + Structural Bearing Audit */}
          <section className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-200">Find & Structural Audit</span>
              <span
                className={`font-mono-tabular ${
                  report.structuralSummary.warningCount > 0
                    ? 'text-amber-300'
                    : 'text-emerald-300'
                }`}
              >
                {report.structuralSummary.warningCount > 0
                  ? `${report.structuralSummary.warningCount} check`
                  : 'All grounded'}
              </span>
            </div>

            {onFindElements && (
              <div className="relative flex items-center">
                <Search className="w-3.5 h-3.5 text-cyan-300 absolute left-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={findInput}
                  onChange={(e) => {
                    const val = e.target.value;
                    setFindInput(val);
                    onFindElements(val, false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && findInput.trim()) {
                      e.preventDefault();
                      onFindElements(findInput, true);
                    }
                  }}
                  placeholder="Find by name or type (e.g. wall, column)..."
                  aria-label="Find architectural elements by name or type"
                  className="w-full h-8 pl-8 pr-7 rounded-lg bg-slate-900/90 border border-white/12 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400/60"
                />
                {findInput && (
                  <button
                    type="button"
                    onClick={() => {
                      setFindInput('');
                      onFindElements('', false);
                    }}
                    aria-label="Clear element search"
                    className="absolute right-2 p-0.5 text-slate-400 hover:text-white"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}

            <div className="space-y-1.5 max-h-40 overflow-y-auto vaani-scroll pr-1">
              {filteredChecks.length === 0 ? (
                <p className="text-[11px] text-slate-400 py-1">
                  No elements matched "{findInput}". Try wall, column, roof, water, or truss.
                </p>
              ) : (
                filteredChecks.map((item) => {
                  const isHighlighted = highlightedSet.has(item.elementId);
                  return (
                    <button
                      key={item.elementId}
                      type="button"
                      onClick={() => onSelectElementId(item.elementId)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border transition-colors ${
                        selectedElementId === item.elementId
                          ? 'bg-amber-500/15 border-amber-400/45'
                          : isHighlighted
                            ? 'bg-cyan-500/15 border-cyan-400/45'
                            : 'bg-white/4 border-white/8 hover:bg-white/8'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-slate-200 truncate">{item.label}</span>
                        <span
                          className={`text-[11px] capitalize shrink-0 ${
                            item.status === 'warning'
                              ? 'text-amber-300'
                              : item.status === 'cantilever'
                                ? 'text-sky-300'
                                : 'text-emerald-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 font-mono-tabular leading-snug mt-0.5">
                        {item.detail}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </section>

          <div className="h-px bg-white/8" />

          {/* Material Quantity Take-Off */}
          <section className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Layers className="w-3.5 h-3.5 text-slate-400" />
                <span>Material Take-Off</span>
              </span>
              <span className="font-mono-tabular text-slate-300">
                ~{report.totalMassTonnes.toFixed(1)} t
              </span>
            </div>
            <div className="space-y-1 text-xs">
              {report.materials.slice(0, 5).map((row) => (
                <div
                  key={row.material}
                  className="flex items-center justify-between text-slate-300"
                >
                  <span className="capitalize">
                    {row.material} ({row.count})
                  </span>
                  <span className="font-mono-tabular text-slate-200">
                    {row.volumeCuM.toFixed(1)} m³ · {row.estimatedTonnes.toFixed(1)} t
                  </span>
                </div>
              ))}
            </div>
          </section>

          <div className="h-px bg-white/8" />

          {/* Real 3D CAD Export */}
          <section className="space-y-2">
            <div className="text-xs font-semibold text-slate-200">Export 3D CAD Model</div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={onExportGLB}
                className="h-8 px-3 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold bg-sky-400 hover:bg-sky-300 text-slate-950 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .GLB</span>
              </button>
              <button
                type="button"
                onClick={onExportOBJ}
                className="h-8 px-3 rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-medium bg-white/8 hover:bg-white/14 border border-white/12 text-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export .OBJ</span>
              </button>
            </div>
          </section>
        </div>
      )}

      {/* Command Input (Mentor tab fallback) + Quiet Footer Cue */}
      {activeTab === 'mentor' && onSubmitCommand ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const trimmed = commandInput.trim();
            if (!trimmed || isThinking) return;
            onSubmitCommand(trimmed);
            setCommandInput('');
          }}
          className="px-3 py-2.5 border-t border-white/10 bg-slate-900/75 flex items-center gap-2"
        >
          <input
            type="text"
            value={commandInput}
            onChange={(e) => setCommandInput(e.target.value)}
            placeholder="Speak via orb or type command..."
            disabled={isThinking}
            aria-label="Type architectural or engineering voice command"
            className="flex-1 min-w-0 h-8 px-3 rounded-lg bg-slate-950/90 border border-white/15 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400/60"
          />
          <button
            type="submit"
            disabled={isThinking || !commandInput.trim()}
            aria-label="Send command"
            className="h-8 px-2.5 rounded-lg inline-flex items-center justify-center bg-amber-500 hover:bg-amber-400 disabled:opacity-40 text-slate-950 transition-colors shrink-0"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </form>
      ) : (
        <div className="px-4 py-2.5 border-t border-white/10 bg-slate-900/70 flex items-center justify-between text-[11px] text-slate-400">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3 h-3 text-amber-400" />
            <span>{t.voiceFirstFooter}</span>
          </span>
        </div>
      )}
    </aside>
  );
}
