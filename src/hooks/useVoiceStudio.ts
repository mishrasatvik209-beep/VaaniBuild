import { useCallback, useEffect, useRef, useState } from 'react';
import { DialogueTurn, MentorApiResponse, StudioSceneState, VoicePhase } from '../types/studio';
import { LanguageConfig } from '../lib/i18n/indianLanguages';
import { runLocalCadParserTurn } from '../lib/localCadEngine';

interface UseVoiceStudioOptions {
  currentScene: StudioSceneState;
  dialogue: DialogueTurn[];
  continuousMode: boolean;
  isMuted: boolean;
  language: LanguageConfig;
  selectedElementId?: string | null;
  onMentorTurn: (res: MentorApiResponse) => void;
  onError: (msg: string) => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Could not encode audio recording.'));
    reader.readAsDataURL(blob);
  });
}

function pickBestBrowserVoice(
  speechLang: string,
  spokenLanguageStyle?: string,
): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;

  const styleLower = (spokenLanguageStyle || '').toLowerCase();
  const preferredLocales: string[] = [];
  if (styleLower.includes('benglish') || styleLower.includes('bengal')) {
    preferredLocales.push('bn-in', 'en-in');
  } else if (
    styleLower.includes('hinglish') ||
    styleLower.includes('bhojpuri') ||
    styleLower.includes('awadhi') ||
    styleLower.includes('maithili')
  ) {
    preferredLocales.push('hi-in', 'en-in');
  } else if (styleLower.includes('tanglish') || styleLower.includes('tamil')) {
    preferredLocales.push('ta-in', 'en-in');
  } else if (styleLower.includes('marath')) {
    preferredLocales.push('mr-in', 'en-in');
  } else if (styleLower.includes('telugu')) {
    preferredLocales.push('te-in', 'en-in');
  } else if (styleLower.includes('kannada')) {
    preferredLocales.push('kn-in', 'en-in');
  } else if (styleLower.includes('malayalam')) {
    preferredLocales.push('ml-in', 'en-in');
  } else if (styleLower.includes('gujarat')) {
    preferredLocales.push('gu-in', 'en-in');
  } else if (styleLower.includes('punjab')) {
    preferredLocales.push('pa-in', 'hi-in', 'en-in');
  } else if (styleLower.includes('dakkhini') || styleLower.includes('urdu')) {
    preferredLocales.push('ur-in', 'hi-in', 'en-in');
  }

  for (const loc of preferredLocales) {
    const match = voices.find((v) => v.lang.toLowerCase() === loc);
    if (match) return match;
  }

  const baseLang = speechLang.split('-')[0].toLowerCase();
  const exactLangMatch = voices.find((v) => v.lang.toLowerCase() === speechLang.toLowerCase());
  if (exactLangMatch) return exactLangMatch;

  const baseLangMatch = voices.find((v) => v.lang.toLowerCase().startsWith(baseLang));
  if (baseLangMatch) return baseLangMatch;

  const preferredPatterns = [
    /Google.*India|en-IN/i,
    /Rishi|Veena|Neerja|Heera|Lekha|Swara|Madhur/i,
    /Google\s+(UK|US).*English/i,
    /Samantha|Daniel|Karen|Natural/i,
  ];
  for (const pat of preferredPatterns) {
    const match = voices.find((v) => pat.test(v.name) || pat.test(v.lang));
    if (match) return match;
  }
  return voices[0];
}

export function useVoiceStudio({
  currentScene,
  dialogue,
  continuousMode,
  isMuted,
  language,
  selectedElementId,
  onMentorTurn,
  onError,
}: UseVoiceStudioOptions) {
  const [phase, setPhase] = useState<VoicePhase>('idle');
  const [liveCaption, setLiveCaption] = useState<string>('');
  const [micLevel, setMicLevel] = useState<number>(0);
  const [isWisprFocused, setIsWisprFocused] = useState<boolean>(false);

  const hiddenTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const debounceTimerRef = useRef<number | null>(null);
  const isComposingRef = useRef<boolean>(false);

  const currentSceneRef = useRef(currentScene);
  currentSceneRef.current = currentScene;

  const dialogueRef = useRef(dialogue);
  dialogueRef.current = dialogue;

  const continuousRef = useRef(continuousMode);
  continuousRef.current = continuousMode;

  const isMutedRef = useRef(isMuted);
  isMutedRef.current = isMuted;

  const languageRef = useRef(language);
  languageRef.current = language;

  const selectedElementIdRef = useRef<string | null>(selectedElementId ?? null);
  selectedElementIdRef.current = selectedElementId ?? null;

  const phaseRef = useRef<VoicePhase>('idle');
  const setStudioPhase = useCallback((next: VoicePhase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const meterRafRef = useRef<number>(0);
  const speechRecRef = useRef<SpeechRecognitionLike | null>(null);
  const recognizedTextRef = useRef<string>('');
  const audioChunksRef = useRef<Blob[]>([]);
  const speechDetectedRef = useRef<boolean>(false);
  const manualStopRef = useRef<boolean>(false);
  const micFailureReasonRef = useRef<string | null>(null);
  const activeAudioElRef = useRef<HTMLAudioElement | null>(null);
  const abortPlaybackRef = useRef<boolean>(false);
  const playbackTokenRef = useRef<number>(0);
  const playbackCancelResolveRef = useRef<(() => void) | null>(null);
  const echoLockUntilRef = useRef<number>(0);
  const startListeningRef = useRef<() => void>(() => {});

  const focusDictationInput = useCallback((force = false) => {
    const el = hiddenTextareaRef.current;
    if (!el) return;
    if (!force) {
      const active = document.activeElement;
      if (active && active !== document.body && active !== el) {
        if (active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'INPUT') {
          return;
        }
      }
    }
    try {
      el.focus({ preventScroll: true });
      setIsWisprFocused(document.activeElement === el);
    } catch {
      el.focus();
      setIsWisprFocused(document.activeElement === el);
    }
  }, []);

  const stopPlayback = useCallback(() => {
    abortPlaybackRef.current = true;
    playbackTokenRef.current += 1;
    if (playbackCancelResolveRef.current) {
      const resolvePending = playbackCancelResolveRef.current;
      playbackCancelResolveRef.current = null;
      resolvePending();
    }
    if (activeAudioElRef.current) {
      activeAudioElRef.current.pause();
      activeAudioElRef.current.src = '';
      activeAudioElRef.current = null;
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    if (phaseRef.current === 'speaking') {
      setStudioPhase('idle');
    }
  }, [setStudioPhase]);

  const cleanupMicResources = useCallback(() => {
    cancelAnimationFrame(meterRafRef.current);
    setMicLevel(0);
    if (speechRecRef.current) {
      try {
        speechRecRef.current.onend = null;
        speechRecRef.current.stop();
      } catch {
        // ignore stop errors
      }
      speechRecRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    mediaRecorderRef.current = null;
  }, []);

  const speakMentorReply = useCallback(
    async (text: string, emotion?: string, spokenLanguageStyle?: string) => {
      if (isMutedRef.current || !text.trim()) {
        setStudioPhase('idle');
        if (continuousRef.current && !isMutedRef.current) {
          window.setTimeout(() => startListeningRef.current(), 350);
        }
        return;
      }

      abortPlaybackRef.current = false;
      cleanupMicResources();
      setStudioPhase('speaking');
      setLiveCaption(text);

      const handleFinished = () => {
        if (abortPlaybackRef.current) return;
        echoLockUntilRef.current = performance.now() + 280;
        setStudioPhase('idle');
        window.setTimeout(() => {
          setLiveCaption((prev) => (prev === text ? '' : prev));
        }, 2400);
        if (continuousRef.current && !isMutedRef.current) {
          window.setTimeout(() => {
            if (
              !abortPlaybackRef.current &&
              phaseRef.current === 'idle' &&
              performance.now() >= echoLockUntilRef.current - 15
            ) {
              startListeningRef.current();
            }
          }, 295);
        }
      };

      try {
        const res = await fetch('/api/studio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text,
            emotion,
            languageName: languageRef.current.name,
            spokenLanguageStyle: spokenLanguageStyle || languageRef.current.name,
          }),
        });
        if (res.ok && !abortPlaybackRef.current) {
          const data = (await res.json()) as {
            audioBase64?: string;
            mimeType?: string;
            fallbackToBrowserSpeech?: boolean;
          };
          if (data.audioBase64 && !data.fallbackToBrowserSpeech) {
            const audioUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
            const audio = new Audio(audioUrl);
            activeAudioElRef.current = audio;
            await new Promise<void>((resolve, reject) => {
              audio.onended = () => resolve();
              audio.onerror = () => reject(new Error('Audio element playback error'));
              audio.play().catch(reject);
            });
            activeAudioElRef.current = null;
            handleFinished();
            return;
          }
        }
      } catch {
        // Fallback to browser SpeechSynthesis below
      }

      if (abortPlaybackRef.current) return;

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(text);
          const bestVoice = pickBestBrowserVoice(
            languageRef.current.speechLang,
            spokenLanguageStyle,
          );
          utter.lang = bestVoice?.lang || languageRef.current.speechLang;
          if (bestVoice) utter.voice = bestVoice;
          utter.rate = 0.96;
          utter.pitch = 1.02;
          utter.onend = () => handleFinished();
          utter.onerror = () => handleFinished();
          window.speechSynthesis.speak(utter);
          return;
        } catch {
          // ignore
        }
      }

      handleFinished();
    },
    [cleanupMicResources, setStudioPhase],
  );

  const speakUtterance = useCallback(
    async (
      text: string,
      options?: {
        role?: 'student' | 'mentor';
        emotion?: string;
        spokenLanguageStyle?: string;
        captionPrefix?: string;
      },
    ): Promise<boolean> => {
      const clean = text.trim();
      if (isMutedRef.current || !clean) {
        return true;
      }

      stopPlayback();
      const token = ++playbackTokenRef.current;
      abortPlaybackRef.current = false;
      cleanupMicResources();
      setStudioPhase('speaking');
      const caption = options?.captionPrefix ? `${options.captionPrefix}: ${clean}` : clean;
      setLiveCaption(caption);

      const finish = (completed: boolean): boolean => {
        playbackCancelResolveRef.current = null;
        if (playbackTokenRef.current === token) {
          echoLockUntilRef.current = performance.now() + 220;
          setStudioPhase('idle');
          window.setTimeout(() => {
            setLiveCaption((prev) => (prev === caption ? '' : prev));
          }, 1800);
        }
        return completed && !abortPlaybackRef.current && playbackTokenRef.current === token;
      };

      const role: 'student' | 'mentor' = options?.role === 'student' ? 'student' : 'mentor';

      try {
        const res = await fetch('/api/studio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: clean,
            role,
            emotion: options?.emotion,
            languageName: languageRef.current.name,
            spokenLanguageStyle: options?.spokenLanguageStyle || languageRef.current.name,
          }),
        });
        if (abortPlaybackRef.current || playbackTokenRef.current !== token) {
          return finish(false);
        }
        if (res.ok) {
          const data = (await res.json()) as {
            audioBase64?: string;
            mimeType?: string;
            fallbackToBrowserSpeech?: boolean;
          };
          if (abortPlaybackRef.current || playbackTokenRef.current !== token) {
            return finish(false);
          }
          if (data.audioBase64 && !data.fallbackToBrowserSpeech) {
            const audioUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
            const audio = new Audio(audioUrl);
            activeAudioElRef.current = audio;
            const completed = await new Promise<boolean>((resolve) => {
              let settled = false;
              const settle = (ok: boolean) => {
                if (settled) return;
                settled = true;
                resolve(ok);
              };
              playbackCancelResolveRef.current = () => settle(false);
              audio.onended = () => settle(true);
              audio.onerror = () => settle(false);
              audio.play().catch(() => settle(false));
            });
            activeAudioElRef.current = null;
            if (completed) {
              return finish(true);
            }
            if (abortPlaybackRef.current || playbackTokenRef.current !== token) {
              return finish(false);
            }
          }
        }
      } catch {
        // Fallback to browser SpeechSynthesis below
      }

      if (abortPlaybackRef.current || playbackTokenRef.current !== token) {
        return finish(false);
      }

      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        try {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(clean);
          const bestVoice = pickBestBrowserVoice(
            languageRef.current.speechLang,
            options?.spokenLanguageStyle,
          );
          utter.lang = bestVoice?.lang || languageRef.current.speechLang;
          if (bestVoice) utter.voice = bestVoice;
          utter.rate = role === 'student' ? 1.02 : 0.96;
          utter.pitch = role === 'student' ? 0.9 : 1.06;

          const completed = await new Promise<boolean>((resolve) => {
            let settled = false;
            const settle = (ok: boolean) => {
              if (settled) return;
              settled = true;
              resolve(ok);
            };
            playbackCancelResolveRef.current = () => settle(false);
            utter.onend = () => settle(true);
            utter.onerror = () => settle(true);
            window.speechSynthesis.speak(utter);
          });
          return finish(completed);
        } catch {
          // ignore
        }
      }

      return finish(true);
    },
    [cleanupMicResources, setStudioPhase, stopPlayback],
  );

  const submitToMentor = useCallback(
    async (payload: { transcript?: string; audioBase64?: string; audioMimeType?: string }) => {
      if (phaseRef.current === 'thinking') return;
      stopPlayback();
      setStudioPhase('thinking');
      if (payload.transcript) {
        setLiveCaption(payload.transcript);
      } else {
        setLiveCaption('Understanding & interpreting...');
      }

      try {
        const recentHistory = dialogueRef.current.slice(-8).map((turn) => ({
          role: turn.role,
          text: turn.text,
        }));

        let mentorRes: MentorApiResponse | null = null;

        try {
          const res = await fetch('/api/studio/turn', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              ...payload,
              history: recentHistory,
              currentScene: currentSceneRef.current,
              selectedElementId: selectedElementIdRef.current,
              language: {
                code: languageRef.current.code,
                name: languageRef.current.name,
                nativeName: languageRef.current.nativeName,
              },
            }),
          });

          const contentType = res.headers.get('content-type') || '';
          if (res.ok && contentType.includes('application/json')) {
            mentorRes = (await res.json()) as MentorApiResponse;
          } else if (res.status === 404 || res.status === 405 || !contentType.includes('application/json')) {
            // Static host (e.g. GitHub Pages) with no Node backend — execute directly in browser via Local CAD Engine
            mentorRes = null;
          } else {
            const errData = contentType.includes('application/json') ? await res.json().catch(() => null) : null;
            throw new Error(errData?.error || 'Studio mentor request failed.');
          }
        } catch (fetchErr) {
          // If network/backend route is unavailable (static deployment), fall back cleanly to in-browser CAD parser
          if (fetchErr instanceof TypeError) {
            mentorRes = null;
          } else {
            throw fetchErr;
          }
        }

        if (!mentorRes) {
          const fallbackTranscript = payload.transcript?.trim() || '';
          if (!fallbackTranscript) {
            throw new Error(
              'Static browser mode needs live speech captions or typed/dictated text. Please speak using Chrome/Edge or type a command.',
            );
          }
          mentorRes = runLocalCadParserTurn({
            transcript: fallbackTranscript,
            currentScene: currentSceneRef.current,
            languageName: languageRef.current.name,
            languageNativeName: languageRef.current.nativeName,
            selectedElementId: selectedElementIdRef.current,
          });
        }

        // Apply 3D scene delta immediately in parallel with voice playback
        onMentorTurn(mentorRes);
        void speakMentorReply(
          mentorRes.spoken_reply,
          mentorRes.emotion_detected,
          mentorRes.spoken_language_style,
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Unable to reach VaaniCAD mentor.';
        onError(message);
        setStudioPhase('idle');
      }
    },
    [onError, onMentorTurn, setStudioPhase, speakMentorReply, stopPlayback],
  );

  const scheduleDictationSubmit = useCallback(
    (value: string) => {
      setLiveCaption(value);
      if (debounceTimerRef.current) {
        window.clearTimeout(debounceTimerRef.current);
      }
      const trimmed = value.trim();
      if (!trimmed || isComposingRef.current) return;

      debounceTimerRef.current = window.setTimeout(() => {
        const finalStr = (hiddenTextareaRef.current?.value ?? value).trim();
        if (hiddenTextareaRef.current) {
          hiddenTextareaRef.current.value = '';
        }
        if (finalStr) {
          void submitToMentor({ transcript: finalStr });
        }
      }, 1200);
    },
    [submitToMentor],
  );

  const handleDictationInput = useCallback(
    (value: string) => {
      scheduleDictationSubmit(value);
    },
    [scheduleDictationSubmit],
  );

  const handleDictationPaste = useCallback(
    (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
      const pasted = e.clipboardData?.getData('text');
      if (pasted) {
        window.setTimeout(() => {
          const val = hiddenTextareaRef.current?.value ?? pasted;
          scheduleDictationSubmit(val);
        }, 0);
      }
    },
    [scheduleDictationSubmit],
  );

  const handleDictationCompositionStart = useCallback(() => {
    isComposingRef.current = true;
  }, []);

  const handleDictationCompositionEnd = useCallback(
    (e: React.CompositionEvent<HTMLTextAreaElement>) => {
      isComposingRef.current = false;
      scheduleDictationSubmit(e.currentTarget.value);
    },
    [scheduleDictationSubmit],
  );

  const stopListeningAndSend = useCallback(
    (isAutoVad = false) => {
      if (phaseRef.current !== 'listening') return;
      manualStopRef.current = !isAutoVad;

      const mr = mediaRecorderRef.current;
      if (mr && mr.state !== 'inactive') {
        try {
          mr.stop();
          return;
        } catch {
          // fall through to transcript/cleanup
        }
      }

      const transcriptFallback = recognizedTextRef.current.trim();
      cleanupMicResources();
      if (transcriptFallback) {
        void submitToMentor({ transcript: transcriptFallback });
      } else {
        setStudioPhase('idle');
        setLiveCaption('');
      }
    },
    [cleanupMicResources, setStudioPhase, submitToMentor],
  );

  const startListening = useCallback(async (userInitiated = false) => {
    if (phaseRef.current === 'thinking') return;
    if (!userInitiated && performance.now() < echoLockUntilRef.current) {
      return;
    }
    if (phaseRef.current === 'speaking') {
      if (!userInitiated) return;
      stopPlayback();
    }
    if (phaseRef.current === 'listening') {
      stopListeningAndSend(false);
      return;
    }

    recognizedTextRef.current = '';
    audioChunksRef.current = [];
    speechDetectedRef.current = false;
    manualStopRef.current = false;
    micFailureReasonRef.current = null;
    setStudioPhase('listening');
    setLiveCaption(languageRef.current.t.listeningPrompt);

    const win = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const SpeechRecCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    const startSpeechRecognition = (soloFallback: boolean) => {
      if (!SpeechRecCtor) return false;
      try {
        const rec = new SpeechRecCtor();
        rec.continuous = true;
        rec.interimResults = true;
        rec.lang = languageRef.current.speechLang;
        rec.onresult = (event) => {
          let finalPart = '';
          let interimPart = '';
          for (let i = 0; i < event.results.length; i += 1) {
            const piece = event.results[i][0]?.transcript?.trim() || '';
            if (!piece) continue;
            if (event.results[i].isFinal) {
              finalPart = finalPart ? `${finalPart} ${piece}` : piece;
            } else {
              interimPart = interimPart ? `${interimPart} ${piece}` : piece;
            }
          }
          const combined = [finalPart, interimPart].filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
          if (combined) {
            recognizedTextRef.current = combined;
            setLiveCaption(combined);
          }
        };
        rec.onerror = (ev) => {
          if (soloFallback && phaseRef.current === 'listening') {
            cleanupMicResources();
            setStudioPhase('idle');
            setLiveCaption('');
            const code = ev?.error || '';
            if (code === 'not-allowed' || code === 'service-not-allowed') {
              onError(
                'Microphone access is blocked. Allow microphone permission in your browser settings, or type a command in the Mentor drawer.',
              );
            } else if (code === 'audio-capture') {
              onError(
                micFailureReasonRef.current ||
                  'No working microphone was detected. Check your mic device or type a command in the Mentor drawer.',
              );
            } else if (code !== 'no-speech' && code !== 'aborted') {
              onError(
                micFailureReasonRef.current ||
                  `Speech capture stopped (${code}). You can also type commands in the Mentor drawer.`,
              );
            }
          }
        };
        rec.onend = () => {
          if (soloFallback && phaseRef.current === 'listening') {
            const text = recognizedTextRef.current.trim();
            cleanupMicResources();
            if (text) {
              void submitToMentor({ transcript: text });
            } else {
              setStudioPhase('idle');
              setLiveCaption('');
            }
          }
        };
        rec.start();
        speechRecRef.current = rec;
        return true;
      } catch {
        return false;
      }
    };

    if (navigator.mediaDevices?.getUserMedia && typeof MediaRecorder !== 'undefined') {
      try {
        // Hardware WebRTC noise suppression, echo cancellation, and AGC for noisy rooms
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
            channelCount: 1,
          },
        });
        if ((phaseRef.current as VoicePhase) !== 'listening') {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        mediaStreamRef.current = stream;

        // Web Audio Speech-Band DSP analyser ONLY for accurate VAD & live mic ring
        // while keeping MediaRecorder directly on the hardware-denoised stream for max browser reliability
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

        let analyser: AnalyserNode | null = null;
        if (AudioCtx) {
          try {
            const ctx = new AudioCtx();
            if (ctx.state === 'suspended') {
              await ctx.resume().catch(() => {});
            }
            audioCtxRef.current = ctx;
            const source = ctx.createMediaStreamSource(stream);

            const highPass = ctx.createBiquadFilter();
            highPass.type = 'highpass';
            highPass.frequency.value = 95;
            highPass.Q.value = 0.7;

            const lowPass = ctx.createBiquadFilter();
            lowPass.type = 'lowpass';
            lowPass.frequency.value = 4200;
            lowPass.Q.value = 0.7;

            analyser = ctx.createAnalyser();
            analyser.fftSize = 512;

            source.connect(highPass);
            highPass.connect(lowPass);
            lowPass.connect(analyser);
          } catch {
            analyser = null;
          }
        }

        const preferredMime =
          typeof MediaRecorder.isTypeSupported === 'function'
            ? MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
              ? 'audio/webm;codecs=opus'
              : MediaRecorder.isTypeSupported('audio/webm')
                ? 'audio/webm'
                : MediaRecorder.isTypeSupported('audio/mp4')
                  ? 'audio/mp4'
                  : ''
            : '';

        let recorder: MediaRecorder;
        try {
          recorder = preferredMime
            ? new MediaRecorder(stream, { mimeType: preferredMime })
            : new MediaRecorder(stream);
        } catch {
          recorder = new MediaRecorder(stream);
        }

        recorder.ondataavailable = (ev) => {
          if (ev.data && ev.data.size > 0) {
            audioChunksRef.current.push(ev.data);
          }
        };

        recorder.onstop = async () => {
          const chunks = audioChunksRef.current;
          const mime = recorder.mimeType || 'audio/webm';
          const transcriptHint = recognizedTextRef.current.trim();
          const heardForegroundSpeech = speechDetectedRef.current;
          const wasManualStop = manualStopRef.current;
          cleanupMicResources();

          if (chunks.length === 0) {
            if (transcriptHint) {
              void submitToMentor({ transcript: transcriptHint });
            } else {
              setStudioPhase('idle');
              setLiveCaption('');
            }
            return;
          }

          const audioBlob = new Blob(chunks, { type: mime });
          // Only skip if auto-VAD/empty AND tiny silence; manual tap-to-send always delivers unless virtually 0 bytes
          if (
            !wasManualStop &&
            !heardForegroundSpeech &&
            !transcriptHint &&
            audioBlob.size < 4500
          ) {
            setStudioPhase('idle');
            setLiveCaption('');
            return;
          }
          if (wasManualStop && !transcriptHint && audioBlob.size < 600) {
            setStudioPhase('idle');
            setLiveCaption('');
            return;
          }

          try {
            const base64 = await blobToBase64(audioBlob);
            // Send noise-filtered audio + live browser transcript hint (supports both Gemini multimodal & zero-key clone backup)
            void submitToMentor({
              audioBase64: base64,
              audioMimeType: mime,
              transcript: transcriptHint || undefined,
            });
          } catch {
            if (transcriptHint) {
              void submitToMentor({ transcript: transcriptHint });
            } else {
              setStudioPhase('idle');
              onError('Could not read recorded audio.');
            }
          }
        };

        recorder.start(250);
        mediaRecorderRef.current = recorder;

        // Live preview captions only (does not override Gemini's multilingual audio decoding)
        startSpeechRecognition(false);

        if (analyser) {
          const timeData = new Uint8Array(analyser.fftSize);
          const freqData = new Uint8Array(analyser.frequencyBinCount);
          const sampleRate = analyser.context.sampleRate || 48000;
          const binHz = sampleRate / analyser.fftSize;
          const vocalMinBin = Math.max(1, Math.floor(220 / binHz));
          const vocalMaxBin = Math.min(freqData.length - 1, Math.ceil(3600 / binHz));

          let noiseFloorRms = 0.008;
          let speechFrames = 0;
          let silenceStart = 0;
          const listenStart = performance.now();

          const sampleLoop = () => {
            if (phaseRef.current !== 'listening') return;
            analyser!.getByteTimeDomainData(timeData);
            analyser!.getByteFrequencyData(freqData);

            let sumSq = 0;
            for (let i = 0; i < timeData.length; i += 1) {
              const norm = (timeData[i] - 128) / 128;
              sumSq += norm * norm;
            }
            const rms = Math.sqrt(sumSq / timeData.length);

            let vocalSum = 0;
            for (let b = vocalMinBin; b <= vocalMaxBin; b += 1) {
              vocalSum += freqData[b];
            }
            const vocalAvg = vocalSum / Math.max(1, vocalMaxBin - vocalMinBin + 1);

            const now = performance.now();
            const dynamicThreshold = Math.max(0.012, noiseFloorRms * 1.9);
            const isActiveSpeech = rms > dynamicThreshold && vocalAvg > 10;

            if (!isActiveSpeech && now - listenStart < 1200) {
              noiseFloorRms = noiseFloorRms * 0.9 + rms * 0.1;
            } else if (!isActiveSpeech && !speechDetectedRef.current) {
              noiseFloorRms = noiseFloorRms * 0.96 + rms * 0.04;
            }

            const level = Math.min(1, Math.max(0, (rms - noiseFloorRms * 0.6) * 8));
            setMicLevel(level);

            if (isActiveSpeech) {
              speechFrames += 1;
              if (speechFrames >= 2) {
                speechDetectedRef.current = true;
              }
              silenceStart = 0;
            } else if (speechDetectedRef.current) {
              if (!silenceStart) {
                silenceStart = now;
              } else if (now - silenceStart > 850 && continuousRef.current) {
                stopListeningAndSend(true);
                return;
              }
            }
            meterRafRef.current = requestAnimationFrame(sampleLoop);
          };
          meterRafRef.current = requestAnimationFrame(sampleLoop);
        }
        return;
      } catch (err) {
        const errName = err instanceof Error ? err.name : '';
        if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
          micFailureReasonRef.current =
            'Microphone access is blocked. Allow microphone permission in your browser/tab bar, or type your command in the Mentor drawer.';
        } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
          micFailureReasonRef.current =
            'No microphone was found on this device. Connect a mic or type your command in the Mentor drawer.';
        } else if (errName === 'NotReadableError') {
          micFailureReasonRef.current =
            'Your microphone is currently busy in another app or browser tab.';
        } else if (!window.isSecureContext) {
          micFailureReasonRef.current =
            'Microphone capture requires HTTPS or http://localhost:3000.';
        } else {
          micFailureReasonRef.current =
            'Could not access the microphone. Check browser mic permissions or type a command in the Mentor drawer.';
        }
      }
    } else if (!window.isSecureContext) {
      micFailureReasonRef.current =
        'Microphone capture requires HTTPS or http://localhost:3000.';
    }

    const startedFallback = startSpeechRecognition(true);
    if (!startedFallback) {
      cleanupMicResources();
      setStudioPhase('idle');
      setLiveCaption('');
      onError(
        micFailureReasonRef.current ||
          'Microphone access unavailable. Allow mic permission in your browser or type a command in the Mentor drawer.',
      );
    }
  }, [cleanupMicResources, onError, setStudioPhase, stopListeningAndSend, stopPlayback, submitToMentor]);

  startListeningRef.current = () => {
    void startListening();
  };

  useEffect(() => {
    if (isMuted) {
      stopPlayback();
    }
  }, [isMuted, stopPlayback]);

  useEffect(() => {
    focusDictationInput(true);
    const onWindowFocus = () => focusDictationInput(false);
    const onFocusChange = () => {
      setIsWisprFocused(document.activeElement === hiddenTextareaRef.current);
    };
    window.addEventListener('focus', onWindowFocus);
    document.addEventListener('focusin', onFocusChange);
    document.addEventListener('focusout', onFocusChange);
    return () => {
      window.removeEventListener('focus', onWindowFocus);
      document.removeEventListener('focusin', onFocusChange);
      document.removeEventListener('focusout', onFocusChange);
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      cleanupMicResources();
      stopPlayback();
    };
  }, [cleanupMicResources, focusDictationInput, stopPlayback]);

  return {
    phase,
    liveCaption,
    micLevel,
    isWisprFocused,
    hiddenTextareaRef,
    focusDictationInput,
    armWisprFlow: () => focusDictationInput(true),
    handleDictationInput,
    handleDictationPaste,
    handleDictationCompositionStart,
    handleDictationCompositionEnd,
    toggleVoiceOrb: () => {
      if (phaseRef.current === 'listening') {
        stopListeningAndSend();
      } else if (phaseRef.current === 'speaking') {
        stopPlayback();
        void startListening(true);
      } else if (phaseRef.current === 'idle') {
        void startListening(true);
      }
    },
    triggerPrompt: (promptText: string) => {
      void submitToMentor({ transcript: promptText });
    },
    narrateText: (text: string, emotion?: string, style?: string) => {
      void speakMentorReply(text, emotion, style);
    },
    speakUtterance,
    cancelAllVoice: () => {
      cleanupMicResources();
      stopPlayback();
      setStudioPhase('idle');
      setLiveCaption('');
    },
  };
}
