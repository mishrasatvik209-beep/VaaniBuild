import { useCallback, useEffect, useRef, useState } from 'react';
import { ThreeViewport, ViewportCadApi } from './components/ThreeViewport';
import { StudioHud } from './components/StudioHud';
import { VoiceOrb } from './components/VoiceOrb';
import { DrawerTab, MentorDrawer } from './components/MentorDrawer';
import { useVoiceStudio } from './hooks/useVoiceStudio';
import { DEFAULT_SCENE } from './lib/defaultScene';
import { decodeSceneFromHash, encodeSceneToHash } from './lib/sceneShare';
import {
  DEFAULT_LANGUAGE,
  getLanguageByCode,
  LanguageCode,
} from './lib/i18n/indianLanguages';
import { LENS_I18N } from './lib/i18n/conversationalLens';
import { applySceneOps } from './lib/sceneDelta';
import { ARCHITECTURE_DEMOS } from './lib/demoPlaylist';
import { findMatchingElements } from './lib/findElements';
import {
  ArchitectureDemo,
  DialogueTurn,
  MentorApiResponse,
  StudioEngineMode,
  StudioSceneState,
} from './types/studio';

function buildWelcomeTurn(langCode: LanguageCode): DialogueTurn {
  const lang = getLanguageByCode(langCode);
  const lensI18n = LENS_I18N[lang.code] || LENS_I18N.en;
  return {
    id: 'welcome-mentor',
    role: 'mentor',
    text: lensI18n.welcomeQuestion,
    timestamp: Date.now(),
    architecturalInsight: lang.t.welcomeInsight,
    emotionDetected: 'welcoming',
    atmosphereNote: lang.t.welcomeAtmosphere,
    designLens: 'undecided',
    sceneSnapshot: DEFAULT_SCENE,
  };
}

function getStarterFollowUps(langCode: LanguageCode): string[] {
  const lensI18n = LENS_I18N[langCode] || LENS_I18N.en;
  return [lensI18n.starterMood, lensI18n.starterPrecision];
}

export default function App() {
  const [languageCode, setLanguageCode] = useState<LanguageCode>(() => {
    if (typeof window !== 'undefined') {
      const saved = window.localStorage.getItem('vaanicad_lang');
      if (saved) return getLanguageByCode(saved).code;
    }
    return DEFAULT_LANGUAGE.code;
  });

  const language = getLanguageByCode(languageCode);

  const [sceneState, setSceneState] = useState<StudioSceneState>(() => {
    if (typeof window !== 'undefined') {
      const shared = decodeSceneFromHash(window.location.hash);
      if (shared) return shared;
    }
    return DEFAULT_SCENE;
  });

  const [undoStack, setUndoStack] = useState<StudioSceneState[]>([]);
  const [dialogue, setDialogue] = useState<DialogueTurn[]>(() => [
    buildWelcomeTurn(languageCode),
  ]);
  const [followUpPrompts, setFollowUpPrompts] = useState<string[]>(() =>
    getStarterFollowUps(languageCode),
  );
  const [continuousMode, setContinuousMode] = useState(true);
  const [isMuted, setIsMuted] = useState(false);
  const [isDrawerOpen, setIsDrawerOpen] = useState(true);
  const [drawerTab, setDrawerTab] = useState<DrawerTab>('mentor');
  const [selectedElementId, setSelectedElementId] = useState<string | null>(null);
  const [highlightedElementIds, setHighlightedElementIds] = useState<string[]>([]);
  const [highlightLabel, setHighlightLabel] = useState<string | null>(null);
  const [showDimensions, setShowDimensions] = useState(false);
  const [showWireframe, setShowWireframe] = useState(false);
  const cadApiRef = useRef<ViewportCadApi | null>(null);
  const sceneStateRef = useRef(sceneState);
  sceneStateRef.current = sceneState;
  const [showFollowUps, setShowFollowUps] = useState(true);
  const [shareCopied, setShareCopied] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [tappedElementLabel, setTappedElementLabel] = useState<string | null>(null);
  const [engineMode, setEngineMode] = useState<StudioEngineMode>('gemini');
  const [liveUndoVisible, setLiveUndoVisible] = useState(false);
  const liveUndoTimerRef = useRef<number | null>(null);

  const [activeDemoId, setActiveDemoId] = useState<string | null>(null);
  const [activeDemoStepIndex, setActiveDemoStepIndex] = useState(0);
  const [isDemoAutoPlaying, setIsDemoAutoPlaying] = useState(false);
  const [demoAudioActor, setDemoAudioActor] = useState<'idle' | 'speaker' | 'mentor'>('idle');
  const demoTimerRef = useRef<number | null>(null);
  const demoPlaybackSeqRef = useRef<number>(0);
  const isDemoAutoPlayingRef = useRef<boolean>(false);
  const activeDemoIdRef = useRef<string | null>(null);
  const activeDemoStepIndexRef = useRef<number>(0);
  const isMutedRef = useRef<boolean>(isMuted);
  isMutedRef.current = isMuted;
  const languageNameRef = useRef<string>(language.name);
  languageNameRef.current = language.name;

  useEffect(() => {
    let active = true;
    fetch('/api/studio/capabilities')
      .then(async (res) => {
        const ct = res.headers.get('content-type') || '';
        if (!res.ok || !ct.includes('application/json')) return null;
        return res.json();
      })
      .then((data: { defaultEngine?: StudioEngineMode } | null) => {
        if (!active) return;
        if (data?.defaultEngine) {
          setEngineMode(data.defaultEngine);
        } else {
          setEngineMode('local');
        }
      })
      .catch(() => {
        if (active) {
          setEngineMode('local');
        }
      });
    return () => {
      active = false;
      demoPlaybackSeqRef.current += 1;
      isDemoAutoPlayingRef.current = false;
      if (liveUndoTimerRef.current) {
        window.clearTimeout(liveUndoTimerRef.current);
      }
      if (demoTimerRef.current) {
        window.clearTimeout(demoTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const onHashChange = () => {
      const shared = decodeSceneFromHash(window.location.hash);
      if (shared) {
        setSceneState(shared);
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const handleSelectLanguage = useCallback((nextCode: LanguageCode) => {
    setLanguageCode(nextCode);
    try {
      window.localStorage.setItem('vaanicad_lang', nextCode);
    } catch {
      // ignore storage quota errors
    }
    setDialogue((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-mentor') {
        setFollowUpPrompts(getStarterFollowUps(nextCode));
        return [buildWelcomeTurn(nextCode)];
      }
      return prev;
    });
  }, []);

  const handleMentorTurn = useCallback((res: MentorApiResponse) => {
    setErrorBanner(null);

    if (res.engineMode) {
      setEngineMode(res.engineMode);
    }

    if (res.needs_clarification && res.clarification_options && res.clarification_options.length > 0) {
      setFollowUpPrompts(res.clarification_options);
      setShowFollowUps(true);
    } else if (Array.isArray(res.follow_up_prompts) && res.follow_up_prompts.length > 0) {
      setFollowUpPrompts(res.follow_up_prompts);
    }

    if (res.viewport_action === 'toggle_dimensions') {
      setShowDimensions((v) => !v);
    } else if (res.viewport_action === 'toggle_wireframe') {
      setShowWireframe((v) => !v);
    } else if (res.viewport_action === 'focus_engineering') {
      setIsDrawerOpen(true);
      setDrawerTab('engineering');
    }

    let nextSceneSnapshot: StudioSceneState | undefined;
    if (res.mode === 'design_update' && !res.needs_clarification) {
      const prevScene = sceneStateRef.current;
      const applied =
        res.sceneElements && res.sceneElements.length > 0
          ? { elements: res.sceneElements, atmosphere: res.atmosphere }
          : res.sceneOps && res.sceneOps.length > 0
            ? applySceneOps(prevScene, res.sceneOps)
            : null;

      if (applied && applied.elements.length > 0) {
        nextSceneSnapshot = {
          title: res.scene_title,
          summary: res.scene_summary,
          designLens: res.design_lens,
          atmosphere: applied.atmosphere,
          elements: applied.elements,
        };
        setUndoStack((stack) => [...stack.slice(-19), prevScene]);
        setSceneState(nextSceneSnapshot);

        setLiveUndoVisible(true);
        if (liveUndoTimerRef.current) {
          window.clearTimeout(liveUndoTimerRef.current);
        }
        liveUndoTimerRef.current = window.setTimeout(() => {
          setLiveUndoVisible(false);
        }, 5000);
      }
    } else if (res.design_lens) {
      setSceneState((prev) => ({
        ...prev,
        designLens: res.design_lens,
      }));
    }

    const targetElements = nextSceneSnapshot?.elements ?? sceneStateRef.current.elements;
    const transcriptFind = findMatchingElements(res.student_transcript, targetElements);
    if (transcriptFind.isClearFind || res.highlight_query === '') {
      setHighlightedElementIds([]);
      setHighlightLabel(null);
    } else {
      const resolvedIds =
        res.highlighted_element_ids && res.highlighted_element_ids.length > 0
          ? res.highlighted_element_ids
          : transcriptFind.matchedIds;

      if (resolvedIds.length > 0) {
        const label =
          res.highlight_query?.trim() ||
          transcriptFind.matchLabel ||
          `${resolvedIds.length} element${resolvedIds.length > 1 ? 's' : ''}`;
        setHighlightedElementIds(resolvedIds);
        setHighlightLabel(label);

        if (transcriptFind.isExplicitFind || (res.mode === 'conversation' && res.highlight_query)) {
          cadApiRef.current?.focusElements(resolvedIds);
          if (resolvedIds.length === 1) {
            setSelectedElementId(resolvedIds[0]);
          }
        }
      }
    }

    const now = Date.now();
    const studentTurn: DialogueTurn = {
      id: `student-${now}`,
      role: 'student',
      text: res.student_transcript,
      timestamp: now,
    };
    const mentorTurn: DialogueTurn = {
      id: `mentor-${now + 1}`,
      role: 'mentor',
      text: res.spoken_reply,
      timestamp: now + 1,
      architecturalInsight: res.why_that_happened,
      emotionDetected: res.emotion_detected,
      atmosphereNote: res.atmosphere_adaptation,
      designLens: res.design_lens,
      spokenLanguageStyle: res.spoken_language_style,
      sceneSnapshot: nextSceneSnapshot,
      pipelineTrace: res.pipeline_trace,
      needsClarification: res.needs_clarification,
      clarificationOptions: res.clarification_options,
      highlightedElementIds:
        res.highlighted_element_ids && res.highlighted_element_ids.length > 0
          ? res.highlighted_element_ids
          : transcriptFind.matchedIds,
      highlightQuery: res.highlight_query || transcriptFind.matchLabel,
    };

    setDialogue((prev) => [...prev, studentTurn, mentorTurn]);
  }, []);

  const {
    phase,
    liveCaption,
    micLevel,
    isWisprFocused,
    hiddenTextareaRef,
    focusDictationInput,
    armWisprFlow,
    handleDictationInput,
    handleDictationPaste,
    handleDictationCompositionStart,
    handleDictationCompositionEnd,
    toggleVoiceOrb,
    triggerPrompt,
    speakUtterance,
    cancelAllVoice,
  } = useVoiceStudio({
    currentScene: sceneState,
    dialogue,
    continuousMode,
    isMuted,
    language,
    selectedElementId,
    onMentorTurn: handleMentorTurn,
    onError: (msg) => setErrorBanner(msg),
  });

  // Real-time Find highlight while speaking: as user mentions an element name or type, highlight it live in 3D
  useEffect(() => {
    if (phase !== 'listening' || !liveCaption.trim()) return;
    const liveMatch = findMatchingElements(liveCaption, sceneStateRef.current.elements);
    if (liveMatch.isClearFind) {
      setHighlightedElementIds([]);
      setHighlightLabel(null);
    } else if (liveMatch.matchedIds.length > 0) {
      setHighlightedElementIds(liveMatch.matchedIds);
      setHighlightLabel(liveMatch.matchLabel);
    }
  }, [liveCaption, phase]);

  const handleFindByQuery = useCallback(
    (query: string, focusCamera = false) => {
      const trimmed = query.trim();
      if (!trimmed) {
        setHighlightedElementIds([]);
        setHighlightLabel(null);
        return;
      }
      const match = findMatchingElements(trimmed, sceneStateRef.current.elements);
      if (match.isClearFind || match.matchedIds.length === 0) {
        setHighlightedElementIds([]);
        setHighlightLabel(null);
        return;
      }
      setHighlightedElementIds(match.matchedIds);
      setHighlightLabel(match.matchLabel);
      if (focusCamera) {
        cadApiRef.current?.focusElements(match.matchedIds);
        if (match.matchedIds.length === 1) {
          setSelectedElementId(match.matchedIds[0]);
        }
      }
    },
    [],
  );

  const handleCanvasTap = useCallback(
    (label?: string, elementId?: string) => {
      focusDictationInput(true);
      setSelectedElementId(elementId ?? null);
      if (label) {
        const el = elementId
          ? sceneState.elements.find((item) => item.id === elementId)
          : undefined;
        const dimSuffix = el
          ? ` (${el.scale[0].toFixed(1)}×${el.scale[1].toFixed(1)}×${el.scale[2].toFixed(1)}m)`
          : '';
        const display = `${label}${dimSuffix}`;
        setTappedElementLabel(display);
        window.setTimeout(() => {
          setTappedElementLabel((curr) => (curr === display ? null : curr));
        }, 3000);
      }
    },
    [focusDictationInput, sceneState.elements],
  );

  const handleUndo = useCallback(() => {
    if (liveUndoTimerRef.current) {
      window.clearTimeout(liveUndoTimerRef.current);
      liveUndoTimerRef.current = null;
    }
    setLiveUndoVisible(false);
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setSceneState(previous);
      return stack.slice(0, -1);
    });
  }, []);

  const inferStepDialect = (speakerLabel: string | undefined, fallbackName: string): string => {
    const label = (speakerLabel || '').toLowerCase();
    if (label.includes('hinglish')) return 'Hinglish';
    if (label.includes('benglish')) return 'Benglish';
    if (label.includes('tanglish')) return 'Tanglish';
    return fallbackName;
  };

  const runDemoStep = useCallback(
    async (demo: ArchitectureDemo, stepIndex: number) => {
      const clampedIndex = Math.max(0, Math.min(stepIndex, demo.steps.length - 1));
      const step = demo.steps[clampedIndex];
      if (!step) return;

      const seqId = ++demoPlaybackSeqRef.current;
      if (demoTimerRef.current) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      cancelAllVoice();

      const prevDemoId = activeDemoIdRef.current;
      const prevStepIndex = activeDemoStepIndexRef.current;
      const isCrossQuestion = step.interactionKind === 'cross_question';

      activeDemoIdRef.current = demo.id;
      activeDemoStepIndexRef.current = clampedIndex;
      setActiveDemoId(demo.id);
      setActiveDemoStepIndex(clampedIndex);
      setSelectedElementId(null);

      // If jumping non-sequentially, establish the pre-step 3D scene before the speaker finishes
      if (prevDemoId !== demo.id || clampedIndex !== prevStepIndex + 1) {
        let baseScene: StudioSceneState = DEFAULT_SCENE;
        for (let i = 0; i < clampedIndex; i += 1) {
          const prevStep = demo.steps[i];
          if (prevStep.ops.length > 0) {
            const applied = applySceneOps(baseScene, prevStep.ops);
            baseScene = {
              title: prevStep.sceneTitle || baseScene.title || demo.title,
              summary: prevStep.sceneSummary || baseScene.summary || demo.guidanceSummary,
              designLens: prevStep.designLens || baseScene.designLens,
              atmosphere: applied.atmosphere,
              elements: applied.elements,
            };
          }
        }
        setSceneState(baseScene);
        sceneStateRef.current = baseScene;
      }

      const studentNow = Date.now();
      setDialogue((prev) => [
        ...prev,
        {
          id: `demo-cmd-${studentNow}`,
          role: 'student',
          text: step.voiceCommand,
          timestamp: studentNow,
        },
      ]);

      const dialect = inferStepDialect(step.speakerLabel, languageNameRef.current);

      // 1. Live Speaker Voice
      setDemoAudioActor('speaker');
      const speakerStart = performance.now();
      const speakerDone = await speakUtterance(step.voiceCommand, {
        role: 'student',
        spokenLanguageStyle: dialect,
        captionPrefix: step.speakerLabel || 'Speaker',
      });
      if (demoPlaybackSeqRef.current !== seqId || !speakerDone) {
        if (demoPlaybackSeqRef.current === seqId) setDemoAudioActor('idle');
        return;
      }

      if (isMutedRef.current || performance.now() - speakerStart < 260) {
        await new Promise<void>((resolve) => {
          demoTimerRef.current = window.setTimeout(resolve, 800);
        });
        if (demoPlaybackSeqRef.current !== seqId) {
          setDemoAudioActor('idle');
          return;
        }
      }

      // 2. Execute 3D Design Change right as Speaker finishes (or hold steady if Cross-Question)
      const beforeChangeScene = sceneStateRef.current;
      let targetSnapshot: StudioSceneState = beforeChangeScene;
      let didMutateScene = false;

      if (!isCrossQuestion && step.ops.length > 0) {
        const applied = applySceneOps(beforeChangeScene, step.ops);
        targetSnapshot = {
          title: step.sceneTitle || beforeChangeScene.title || demo.title,
          summary: step.sceneSummary || beforeChangeScene.summary || demo.guidanceSummary,
          designLens: step.designLens || beforeChangeScene.designLens,
          atmosphere: applied.atmosphere,
          elements: applied.elements,
        };
        didMutateScene = true;
        setUndoStack((stack) => [...stack.slice(-19), beforeChangeScene]);
        setSceneState(targetSnapshot);
        sceneStateRef.current = targetSnapshot;
      }

      if (step.viewportAction === 'toggle_dimensions') {
        setShowDimensions(true);
      } else if (step.viewportAction === 'toggle_wireframe') {
        setShowWireframe(true);
      }

      if (isCrossQuestion && step.clarificationOptions && step.clarificationOptions.length > 0) {
        setFollowUpPrompts(step.clarificationOptions);
        setShowFollowUps(true);
      }

      // 3. Append Mentor Turn & Speak Live Mentor Voice explaining the change or cross-question
      const mentorNow = Date.now();
      setDialogue((prev) => [
        ...prev,
        {
          id: `demo-mentor-${mentorNow}`,
          role: 'mentor',
          text: step.mentorNarration,
          timestamp: mentorNow,
          architecturalInsight: step.architecturalInsight,
          emotionDetected: isCrossQuestion ? 'curious' : 'encouraging',
          atmosphereNote: targetSnapshot.atmosphere.moodLabel,
          designLens: targetSnapshot.designLens,
          sceneSnapshot: didMutateScene ? targetSnapshot : undefined,
          pipelineTrace: step.pipelineTrace,
          needsClarification: isCrossQuestion,
          clarificationOptions: step.clarificationOptions,
        },
      ]);

      setDemoAudioActor('mentor');
      const mentorStart = performance.now();
      const mentorDone = await speakUtterance(step.mentorNarration, {
        role: 'mentor',
        emotion: isCrossQuestion ? 'curious' : 'encouraging',
        spokenLanguageStyle: dialect,
        captionPrefix: 'VaaniCAD Mentor',
      });
      if (demoPlaybackSeqRef.current !== seqId || !mentorDone) {
        if (demoPlaybackSeqRef.current === seqId) setDemoAudioActor('idle');
        return;
      }

      setDemoAudioActor('idle');

      // 4. Advance Auto-Play smoothly after both voices finish
      if (isDemoAutoPlayingRef.current && demoPlaybackSeqRef.current === seqId) {
        if (clampedIndex + 1 < demo.steps.length) {
          const pauseMs =
            isMutedRef.current || performance.now() - mentorStart < 260 ? 1800 : 650;
          demoTimerRef.current = window.setTimeout(() => {
            if (demoPlaybackSeqRef.current === seqId && isDemoAutoPlayingRef.current) {
              void runDemoStep(demo, clampedIndex + 1);
            }
          }, pauseMs);
        } else {
          isDemoAutoPlayingRef.current = false;
          setIsDemoAutoPlaying(false);
        }
      }
    },
    [cancelAllVoice, speakUtterance],
  );

  const handleStartDemo = useCallback(
    (demo: ArchitectureDemo) => {
      isDemoAutoPlayingRef.current = false;
      setIsDemoAutoPlaying(false);
      setErrorBanner(null);
      setShowDimensions(false);
      setShowWireframe(false);
      void runDemoStep(demo, 0);
    },
    [runDemoStep],
  );

  const handleRunManualDemoStep = useCallback(
    (demo: ArchitectureDemo, stepIndex: number) => {
      isDemoAutoPlayingRef.current = false;
      setIsDemoAutoPlaying(false);
      void runDemoStep(demo, stepIndex);
    },
    [runDemoStep],
  );

  const handleToggleDemoAutoPlay = useCallback(
    (demo: ArchitectureDemo) => {
      if (isDemoAutoPlayingRef.current) {
        isDemoAutoPlayingRef.current = false;
        setIsDemoAutoPlaying(false);
        demoPlaybackSeqRef.current += 1;
        if (demoTimerRef.current) {
          window.clearTimeout(demoTimerRef.current);
          demoTimerRef.current = null;
        }
        cancelAllVoice();
        setDemoAudioActor('idle');
        return;
      }

      isDemoAutoPlayingRef.current = true;
      setIsDemoAutoPlaying(true);

      const startIndex =
        activeDemoIdRef.current === demo.id &&
        activeDemoStepIndexRef.current < demo.steps.length - 1
          ? activeDemoStepIndexRef.current + 1
          : 0;

      if (startIndex === 0) {
        setShowDimensions(false);
        setShowWireframe(false);
      }
      void runDemoStep(demo, startIndex);
    },
    [cancelAllVoice, runDemoStep],
  );

  const handleTryDemoVoiceCommand = useCallback(
    (voiceCommand: string) => {
      demoPlaybackSeqRef.current += 1;
      isDemoAutoPlayingRef.current = false;
      setIsDemoAutoPlaying(false);
      setDemoAudioActor('idle');
      if (demoTimerRef.current) {
        window.clearTimeout(demoTimerRef.current);
        demoTimerRef.current = null;
      }
      setDrawerTab('mentor');
      triggerPrompt(voiceCommand);
    },
    [triggerPrompt],
  );

  const handleReset = useCallback(() => {
    demoPlaybackSeqRef.current += 1;
    isDemoAutoPlayingRef.current = false;
    activeDemoIdRef.current = null;
    activeDemoStepIndexRef.current = 0;
    cancelAllVoice();
    if (liveUndoTimerRef.current) {
      window.clearTimeout(liveUndoTimerRef.current);
      liveUndoTimerRef.current = null;
    }
    if (demoTimerRef.current) {
      window.clearTimeout(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    setIsDemoAutoPlaying(false);
    setDemoAudioActor('idle');
    setActiveDemoId(null);
    setActiveDemoStepIndex(0);
    setLiveUndoVisible(false);
    setUndoStack([]);
    setSelectedElementId(null);
    setHighlightedElementIds([]);
    setHighlightLabel(null);
    setSceneState(DEFAULT_SCENE);
    sceneStateRef.current = DEFAULT_SCENE;
    setDialogue([buildWelcomeTurn(languageCode)]);
    setFollowUpPrompts(getStarterFollowUps(languageCode));
    setErrorBanner(null);
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname + window.location.search);
    }
    focusDictationInput(true);
  }, [cancelAllVoice, focusDictationInput, languageCode]);

  const handlePublishShare = useCallback(async () => {
    const hash = encodeSceneToHash(sceneState);
    const fullUrl = `${window.location.origin}${window.location.pathname}${window.location.search}${hash}`;
    history.replaceState(null, '', hash);
    try {
      await navigator.clipboard.writeText(fullUrl);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2400);
    } catch {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2400);
    }
  }, [sceneState]);

  const handleRevertToSnapshot = useCallback(
    (snapshot: StudioSceneState, turnId: string) => {
      setSceneState((prev) => {
        setUndoStack((stack) => [...stack.slice(-19), prev]);
        return snapshot;
      });
      setDialogue((prev) => [
        ...prev,
        {
          id: `revert-${Date.now()}`,
          role: 'mentor',
          text: `Restored "${snapshot.title}" (${turnId.slice(-4)}).`,
          timestamp: Date.now(),
          architecturalInsight: snapshot.summary,
          emotionDetected: 'supportive',
          atmosphereNote: snapshot.atmosphere.moodLabel,
          designLens: snapshot.designLens,
          sceneSnapshot: snapshot,
        },
      ]);
    },
    [],
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      {/* Visually hidden, in-viewport auto-focused textarea for Wispr Flow / OS dictation */}
      <textarea
        ref={hiddenTextareaRef}
        aria-label="Wispr Flow voice dictation capture"
        tabIndex={0}
        onChange={(e) => handleDictationInput(e.target.value)}
        onPaste={handleDictationPaste}
        onCompositionStart={handleDictationCompositionStart}
        onCompositionEnd={handleDictationCompositionEnd}
        className="opacity-0 pointer-events-none fixed bottom-0 left-1/2 w-2 h-2 overflow-hidden resize-none -z-10"
      />

      {/* 100% Full-Viewport 3D Architectural & Engineering CAD Canvas */}
      <ThreeViewport
        sceneState={sceneState}
        selectedElementId={selectedElementId}
        highlightedElementIds={highlightedElementIds}
        showWireframe={showWireframe}
        showDimensions={showDimensions}
        onCanvasTap={handleCanvasTap}
        onRegisterCadApi={(api) => {
          cadApiRef.current = api;
        }}
      />

      {/* Sleek Translucent HUD Overlays */}
      <StudioHud
        canUndo={undoStack.length > 0}
        onUndo={handleUndo}
        onReset={handleReset}
        onPublishShare={handlePublishShare}
        shareCopied={shareCopied}
        continuousMode={continuousMode}
        onToggleContinuous={() => setContinuousMode((v) => !v)}
        isMuted={isMuted}
        onToggleMute={() => setIsMuted((v) => !v)}
        isDrawerOpen={isDrawerOpen}
        onToggleDrawer={() => setIsDrawerOpen((v) => !v)}
        liveCaption={liveCaption}
        phase={phase}
        errorBanner={errorBanner}
        onDismissError={() => setErrorBanner(null)}
        showFollowUps={showFollowUps}
        onDismissFollowUps={() => setShowFollowUps(false)}
        followUpPrompts={followUpPrompts}
        onSelectFollowUp={triggerPrompt}
        tappedElementLabel={tappedElementLabel}
        highlightedCount={highlightedElementIds.length}
        highlightLabel={highlightLabel}
        onFocusHighlighted={() => cadApiRef.current?.focusElements(highlightedElementIds)}
        onClearHighlight={() => {
          setHighlightedElementIds([]);
          setHighlightLabel(null);
        }}
        language={language}
        onSelectLanguage={handleSelectLanguage}
        isWisprFocused={isWisprFocused}
        onArmWisprFlow={armWisprFlow}
        liveUndoAvailable={liveUndoVisible && undoStack.length > 0}
      />

      {/* Draggable Floating Voice Orb */}
      <VoiceOrb phase={phase} micLevel={micLevel} t={language.t} onTap={toggleVoiceOrb} />

      {/* Collapsible Glass Mentor & Engineering CAD Drawer (Right Edge) */}
      <MentorDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        activeTab={drawerTab}
        onSelectTab={setDrawerTab}
        dialogue={dialogue}
        currentScene={sceneState}
        language={language}
        engineMode={engineMode}
        selectedElementId={selectedElementId}
        highlightedElementIds={highlightedElementIds}
        onFindElements={handleFindByQuery}
        onSelectElementId={(id) => {
          setSelectedElementId(id);
          if (id) {
            setHighlightedElementIds([id]);
            const foundEl = sceneStateRef.current.elements.find((e) => e.id === id);
            setHighlightLabel(foundEl?.label ?? id);
            cadApiRef.current?.focusElements([id]);
          }
        }}
        showDimensions={showDimensions}
        onToggleDimensions={() => setShowDimensions((v) => !v)}
        showWireframe={showWireframe}
        onToggleWireframe={() => setShowWireframe((v) => !v)}
        onResetCamera={() => cadApiRef.current?.resetCamera()}
        onExportGLB={() => {
          void cadApiRef.current?.exportGLB(sceneState.title).catch((err) => {
            setErrorBanner(err instanceof Error ? err.message : 'GLB export failed.');
          });
        }}
        onExportOBJ={() => {
          try {
            cadApiRef.current?.exportOBJ(sceneState.title);
          } catch (err) {
            setErrorBanner(err instanceof Error ? err.message : 'OBJ export failed.');
          }
        }}
        onRevertToSnapshot={handleRevertToSnapshot}
        onSelectClarificationOption={(opt) => triggerPrompt(opt)}
        activeDemoId={activeDemoId}
        activeDemoStepIndex={activeDemoStepIndex}
        isDemoAutoPlaying={isDemoAutoPlaying}
        demoAudioActor={demoAudioActor}
        isMuted={isMuted}
        onStartDemo={handleStartDemo}
        onRunDemoStep={handleRunManualDemoStep}
        onToggleDemoAutoPlay={handleToggleDemoAutoPlay}
        onTryDemoVoiceCommand={handleTryDemoVoiceCommand}
        onSubmitCommand={(cmd) => triggerPrompt(cmd)}
        isThinking={phase === 'thinking'}
      />
    </main>
  );
}
