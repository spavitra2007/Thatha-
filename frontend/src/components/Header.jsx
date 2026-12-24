const STATUS_LABELS = {
  checking: 'Checking API...',
  online: 'Backend online',
  offline: 'Backend offline',
};

export default function Header({
  healthStatus,
  voiceConfigured,
  autoSpeak,
  onToggleAutoSpeak,
  onRefreshHealth,
  onClearChat,
  hasMessages,
}) {
  const statusLabel = STATUS_LABELS[healthStatus] || STATUS_LABELS.checking;

  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-mark" aria-hidden="true">
          த
        </div>
        <div className="brand-text">
          <h1 className="brand-title">THATA</h1>
          <p className="brand-subtitle">Warm Tamil conversational AI</p>
        </div>
      </div>

      <div className="header-actions">
        <button
          type="button"
          className={`voice-toggle${autoSpeak ? ' is-active' : ''}`}
          onClick={onToggleAutoSpeak}
          disabled={!voiceConfigured}
          aria-pressed={autoSpeak}
          title={
            !voiceConfigured
              ? 'IndicF5 voice engine is not configured on the backend'
              : autoSpeak
                ? 'Auto-voice is on: replies will be spoken aloud automatically'
                : 'Auto-voice is off: click Listen on any reply to hear THATA'
          }
        >
          <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
            {autoSpeak ? (
              <>
                <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
              </>
            ) : (
              <>
                <line x1="23" y1="9" x2="17" y2="15" />
                <line x1="17" y1="9" x2="23" y2="15" />
              </>
            )}
          </svg>
          <span className="voice-toggle-label">
            {autoSpeak ? 'Auto-voice: On' : 'Auto-voice: Off'}
          </span>
        </button>

        <button
          type="button"
          className={`status-pill status-${healthStatus}`}
          onClick={onRefreshHealth}
          title="Click to check backend connection"
          aria-live="polite"
        >
          <span className="status-dot" aria-hidden="true" />
          <span className="status-label">{statusLabel}</span>
        </button>

        {hasMessages && (
          <button
            type="button"
            className="clear-button"
            onClick={onClearChat}
            title="Start a fresh conversation"
          >
            <svg
              width="15"
              height="15"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.9"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M3 6h18" />
              <path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" />
              <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
            </svg>
            <span>Clear</span>
          </button>
        )}
      </div>
    </header>
  );
}
