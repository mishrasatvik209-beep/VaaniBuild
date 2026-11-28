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
import { DialogueTurn, MentorApiResponse, StudioSceneState } from './types/studio';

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
  const [showDimensions, setShowDimensions] = useState(false);
  const [showWireframe, setShowWireframe] = useState(false);
  const cadApiRef = useRef<ViewportCadApi | null>(null);
  const [showFollowUps, setShowFollowUps] = useState(true);
  const [shareCopied, setShareCopied] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [tappedElementLabel, setTappedElementLabel] = useState<string | null>(null);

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

    if (Array.isArray(res.follow_up_prompts) && res.follow_up_prompts.length > 0) {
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
    if (res.mode === 'design_update' && res.sceneElements.length > 0) {
      nextSceneSnapshot = {
        title: res.scene_title,
        summary: res.scene_summary,
        designLens: res.design_lens,
        atmosphere: res.atmosphere,
        elements: res.sceneElements,
      };
      setSceneState((prev) => {
        setUndoStack((stack) => [...stack.slice(-19), prev]);
        return nextSceneSnapshot!;
      });
    } else if (res.design_lens) {
      setSceneState((prev) => ({
        ...prev,
        designLens: res.design_lens,
      }));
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
    cancelAllVoice,
  } = useVoiceStudio({
    currentScene: sceneState,
    dialogue,
    continuousMode,
    isMuted,
    language,
    onMentorTurn: handleMentorTurn,
    onError: (msg) => setErrorBanner(msg),
  });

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
    setUndoStack((stack) => {
      if (stack.length === 0) return stack;
      const previous = stack[stack.length - 1];
      setSceneState(previous);
      return stack.slice(0, -1);
    });
  }, []);

  const handleReset = useCallback(() => {
    cancelAllVoice();
    setUndoStack([]);
    setSceneState(DEFAULT_SCENE);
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
        language={language}
        onSelectLanguage={handleSelectLanguage}
        isWisprFocused={isWisprFocused}
        onArmWisprFlow={armWisprFlow}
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
        selectedElementId={selectedElementId}
        onSelectElementId={setSelectedElementId}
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
      />
    </main>
  );
}
