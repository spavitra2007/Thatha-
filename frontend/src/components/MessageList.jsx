import { useEffect, useState } from 'react';

function formatTime(isoString) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    }).format(new Date(isoString));
  } catch {
    return '';
  }
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  }

  return (
    <button
      type="button"
      className={`copy-button${copied ? ' is-copied' : ''}`}
      onClick={handleCopy}
      aria-label={copied ? 'Copied answer' : 'Copy answer'}
    >
      {copied ? (
        <>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
          <span>Copied</span>
        </>
      ) : (
        <>
          <svg
            width="13"
            height="13"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.9"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
          </svg>
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

function VoiceButton({
  message,
  voiceConfigured,
  isGenerating,
  isPlaying,
  isBlockedByOther,
  onPlay,
  onStop,
}) {
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const hasCachedAudio = Boolean(message.audioUrl);

  useEffect(() => {
    if (!isGenerating) {
      setElapsedSeconds(0);
      return undefined;
    }
    const startedAt = Date.now();
    const id = window.setInterval(() => {
      setElapsedSeconds(Math.floor((Date.now() - startedAt) / 1000));
    }, 1000);
    return () => window.clearInterval(id);
  }, [isGenerating]);

  if (isGenerating) {
    return (
      <button
        type="button"
        className="voice-button is-generating"
        onClick={onStop}
        title="Click to cancel voice generation"
      >
        <span className="voice-spinner" aria-hidden="true" />
        <span>
          Generating voice{elapsedSeconds > 0 ? ` (${elapsedSeconds}s)` : '...'}
        </span>
      </button>
    );
  }

  if (isPlaying) {
    return (
      <button
        type="button"
        className="voice-button is-playing"
        onClick={onStop}
        aria-label="Stop THATA's voice"
      >
        <svg
          width="13"
          height="13"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <rect x="6" y="6" width="12" height="12" rx="2" />
        </svg>
        <span>Stop</span>
      </button>
    );
  }

  const disabled = (!voiceConfigured && !hasCachedAudio) || isBlockedByOther;
  const label = hasCachedAudio ? 'Replay' : 'Listen';

  return (
    <button
      type="button"
      className="voice-button"
      onClick={onPlay}
      disabled={disabled}
      title={
        !voiceConfigured && !hasCachedAudio
          ? 'Voice engine is not configured'
          : isBlockedByOther
            ? 'Another voice clip is currently being generated'
            : hasCachedAudio
              ? "Replay THATA's voice"
              : "Generate and play THATA's voice (runs locally on CPU)"
      }
      aria-label={label}
    >
      <svg
        width="13"
        height="13"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
        <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
        <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
      </svg>
      <span>{label}</span>
    </button>
  );
}

export default function MessageList({
  messages,
  isLoading,
  voiceConfigured,
  voiceEngine,
  generatingVoiceId,
  playingVoiceId,
  onPlayVoice,
  onStopVoice,
  onRetry,
}) {
  return (
    <div className="message-list" role="log" aria-live="polite" aria-label="Conversation">
      {messages.map((message) => {
        const isUser = message.role === 'user';
        const isError = message.role === 'error';

        if (isError) {
          return (
            <article key={message.id} className="message-row message-row-error">
              <div className="error-card" role="alert">
                <div className="error-content">
                  <span className="error-title">Could not get a reply</span>
                  <p className="error-text">{message.content}</p>
                </div>
                {message.retryQuestion && (
                  <button
                    type="button"
                    className="retry-button"
                    onClick={() => onRetry(message.id, message.retryQuestion)}
                    disabled={isLoading}
                  >
                    Retry
                  </button>
                )}
              </div>
            </article>
          );
        }

        const isGeneratingVoice = generatingVoiceId === message.id;
        const isPlayingVoice = playingVoiceId === message.id;
        const isBlockedByOther =
          Boolean(generatingVoiceId) && generatingVoiceId !== message.id && !message.audioUrl;

        return (
          <article
            key={message.id}
            className={`message-row ${isUser ? 'message-row-user' : 'message-row-assistant'}`}
          >
            {!isUser && (
              <div className="assistant-avatar" aria-hidden="true">
                த
              </div>
            )}

            <div className="message-group">
              <div className={`message-meta ${isUser ? 'meta-user' : ''}`}>
                <span className="message-sender">{isUser ? 'You' : 'THATA'}</span>
                <time className="message-time" dateTime={message.createdAt}>
                  {formatTime(message.createdAt)}
                </time>
              </div>

              <div
                className={`message-bubble ${isUser ? 'bubble-user' : 'bubble-assistant'}`}
                lang={!isUser ? message.language || 'ta' : undefined}
              >
                {message.content}
              </div>

              {!isUser && (
                <>
                  <div className="message-actions">
                    <VoiceButton
                      message={message}
                      voiceConfigured={voiceConfigured}
                      isGenerating={isGeneratingVoice}
                      isPlaying={isPlayingVoice}
                      isBlockedByOther={isBlockedByOther}
                      onPlay={() => onPlayVoice(message)}
                      onStop={onStopVoice}
                    />
                    <CopyButton text={message.content} />
                  </div>
                  {isGeneratingVoice && (
                    <p className="voice-hint">
                      {voiceEngine === 'indicf5-remote'
                        ? "Generating THATA's voice on the remote GPU..."
                        : 'Running IndicF5 locally on CPU — longer replies can take a couple of minutes. Click the button to cancel.'}
                    </p>
                  )}
                  {message.voiceError && (
                    <p className="voice-error-note" role="alert">
                      {message.voiceError}
                    </p>
                  )}
                </>
              )}
            </div>
          </article>
        );
      })}

      {isLoading && (
        <article className="message-row message-row-assistant" aria-label="THATA is thinking">
          <div className="assistant-avatar" aria-hidden="true">
            த
          </div>
          <div className="message-group">
            <div className="message-meta">
              <span className="message-sender">THATA</span>
            </div>
            <div className="message-bubble bubble-assistant bubble-thinking">
              <span className="thinking-dots" aria-hidden="true">
                <span />
                <span />
                <span />
              </span>
              <span className="thinking-label">Thinking...</span>
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
