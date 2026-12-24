import { useCallback, useEffect, useRef, useState } from 'react';
import { askThatha, cancelSpeak, checkHealth, speakText } from './api/thata.js';
import Composer from './components/Composer.jsx';
import Header from './components/Header.jsx';
import MessageList from './components/MessageList.jsx';
import WelcomeState from './components/WelcomeState.jsx';

function makeId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [healthStatus, setHealthStatus] = useState('checking');
  const [voiceConfigured, setVoiceConfigured] = useState(false);
  const [voiceEngine, setVoiceEngine] = useState('indicf5-local');
  const [autoSpeak, setAutoSpeak] = useState(false);
  const [generatingVoiceId, setGeneratingVoiceId] = useState(null);
  const [playingVoiceId, setPlayingVoiceId] = useState(null);

  const bottomRef = useRef(null);
  const activeRequestRef = useRef(null);
  const voiceAbortRef = useRef(null);
  const audioRef = useRef(null);
  const audioUrlsRef = useRef(new Map());

  const revokeAllAudioUrls = useCallback(() => {
    for (const url of audioUrlsRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    audioUrlsRef.current.clear();
  }, []);

  const stopVoice = useCallback(() => {
    const wasGenerating = Boolean(voiceAbortRef.current);
    voiceAbortRef.current?.abort();
    voiceAbortRef.current = null;
    if (wasGenerating) {
      void cancelSpeak();
    }
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setGeneratingVoiceId(null);
    setPlayingVoiceId(null);
  }, []);

  const playAudioUrl = useCallback((messageId, url) => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }

    const audio = new Audio(url);
    audioRef.current = audio;
    setPlayingVoiceId(messageId);

    audio.onended = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setPlayingVoiceId((current) => (current === messageId ? null : current));
    };

    audio.onerror = () => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setPlayingVoiceId((current) => (current === messageId ? null : current));
      setMessages((prev) =>
        prev.map((item) =>
          item.id === messageId
            ? { ...item, voiceError: 'Could not play the generated audio.' }
            : item
        )
      );
    };

    audio.play().catch(() => {
      if (audioRef.current === audio) {
        audioRef.current = null;
      }
      setPlayingVoiceId((current) => (current === messageId ? null : current));
      setMessages((prev) =>
        prev.map((item) =>
          item.id === messageId
            ? {
                ...item,
                voiceError: 'Audio is ready. Click Replay to play it.',
              }
            : item
        )
      );
    });
  }, []);

  const handlePlayVoice = useCallback(
    async (message) => {
      const cachedUrl = audioUrlsRef.current.get(message.id) || message.audioUrl;
      if (cachedUrl) {
        setMessages((prev) =>
          prev.map((item) =>
            item.id === message.id ? { ...item, voiceError: null } : item
          )
        );
        playAudioUrl(message.id, cachedUrl);
        return;
      }

      stopVoice();
      setMessages((prev) =>
        prev.map((item) =>
          item.id === message.id ? { ...item, voiceError: null } : item
        )
      );

      const controller = new AbortController();
      voiceAbortRef.current = controller;
      setGeneratingVoiceId(message.id);

      try {
        const audioBlob = await speakText(message.content, {
          signal: controller.signal,
        });
        const objectUrl = URL.createObjectURL(audioBlob);
        audioUrlsRef.current.set(message.id, objectUrl);

        setMessages((prev) =>
          prev.map((item) =>
            item.id === message.id
              ? { ...item, audioUrl: objectUrl, voiceError: null }
              : item
          )
        );

        if (voiceAbortRef.current === controller) {
          voiceAbortRef.current = null;
        }
        setGeneratingVoiceId(null);
        playAudioUrl(message.id, objectUrl);
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setMessages((prev) =>
          prev.map((item) =>
            item.id === message.id
              ? {
                  ...item,
                  voiceError:
                    err?.message || 'Could not generate voice audio right now.',
                }
              : item
          )
        );
      } finally {
        if (voiceAbortRef.current === controller) {
          voiceAbortRef.current = null;
          setGeneratingVoiceId(null);
        }
      }
    },
    [playAudioUrl, stopVoice]
  );

  const refreshHealth = useCallback(async () => {
    setHealthStatus('checking');
    try {
      const data = await checkHealth();
      setHealthStatus(data?.status === 'ok' ? 'online' : 'offline');
      setVoiceConfigured(Boolean(data?.voice?.configured));
      if (data?.voice?.engine) {
        setVoiceEngine(data.voice.engine);
      }
    } catch {
      setHealthStatus('offline');
      setVoiceConfigured(false);
    }
  }, []);

  useEffect(() => {
    refreshHealth();
    const intervalId = window.setInterval(refreshHealth, 30000);
    return () => window.clearInterval(intervalId);
  }, [refreshHealth]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages, isLoading]);

  useEffect(() => {
    return () => {
      activeRequestRef.current?.abort();
      stopVoice();
      revokeAllAudioUrls();
    };
  }, [revokeAllAudioUrls, stopVoice]);

  const sendQuestion = useCallback(
    async (rawQuestion, { appendUserMessage = true, removeErrorId = null } = {}) => {
      const question = rawQuestion.trim();
      if (!question || isLoading) return;

      if (removeErrorId) {
        setMessages((prev) => prev.filter((item) => item.id !== removeErrorId));
      }

      if (appendUserMessage) {
        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: 'user',
            content: question,
            createdAt: new Date().toISOString(),
          },
        ]);
        setInput('');
      }

      setIsLoading(true);
      const controller = new AbortController();
      activeRequestRef.current = controller;

      try {
        const result = await askThatha(question, { signal: controller.signal });
        setHealthStatus('online');
        const assistantMessage = {
          id: makeId(),
          role: 'assistant',
          content: result.answer,
          language: result.language,
          createdAt: new Date().toISOString(),
          audioUrl: null,
          voiceError: null,
        };
        setMessages((prev) => [...prev, assistantMessage]);

        if (autoSpeak && voiceConfigured) {
          void handlePlayVoice(assistantMessage);
        }
      } catch (err) {
        if (err?.name === 'AbortError') return;

        setMessages((prev) => [
          ...prev,
          {
            id: makeId(),
            role: 'error',
            content: err?.message || 'Something went wrong. Please try again.',
            retryQuestion: question,
            createdAt: new Date().toISOString(),
          },
        ]);
        refreshHealth();
      } finally {
        if (activeRequestRef.current === controller) {
          activeRequestRef.current = null;
        }
        setIsLoading(false);
      }
    },
    [autoSpeak, handlePlayVoice, isLoading, refreshHealth, voiceConfigured]
  );

  function handleClearChat() {
    activeRequestRef.current?.abort();
    activeRequestRef.current = null;
    stopVoice();
    revokeAllAudioUrls();
    setIsLoading(false);
    setMessages([]);
    setInput('');
  }

  return (
    <div className="app-shell">
      <Header
        healthStatus={healthStatus}
        voiceConfigured={voiceConfigured}
        autoSpeak={autoSpeak}
        onToggleAutoSpeak={() => setAutoSpeak((prev) => !prev)}
        onRefreshHealth={refreshHealth}
        onClearChat={handleClearChat}
        hasMessages={messages.length > 0}
      />

      <main className="chat-main">
        <div className="chat-container">
          {messages.length === 0 ? (
            <WelcomeState
              onSelectPrompt={(promptText) => sendQuestion(promptText)}
              disabled={isLoading}
            />
          ) : (
            <MessageList
              messages={messages}
              isLoading={isLoading}
              voiceConfigured={voiceConfigured}
              voiceEngine={voiceEngine}
              generatingVoiceId={generatingVoiceId}
              playingVoiceId={playingVoiceId}
              onPlayVoice={handlePlayVoice}
              onStopVoice={stopVoice}
              onRetry={(errorId, question) =>
                sendQuestion(question, {
                  appendUserMessage: false,
                  removeErrorId: errorId,
                })
              }
            />
          )}
          <div ref={bottomRef} />
        </div>
      </main>

      <Composer
        value={input}
        onChange={setInput}
        onSubmit={() => sendQuestion(input)}
        isLoading={isLoading}
      />
    </div>
  );
}
