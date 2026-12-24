import { useEffect, useRef } from 'react';
import { MAX_QUESTION_LENGTH } from '../api/thata.js';

export default function Composer({ value, onChange, onSubmit, isLoading }) {
  const textareaRef = useRef(null);
  const trimmedLength = value.trim().length;
  const charCount = value.length;
  const showCounter = charCount >= MAX_QUESTION_LENGTH * 0.75;
  const isOverLimit = charCount > MAX_QUESTION_LENGTH;
  const canSend = trimmedLength > 0 && !isOverLimit && !isLoading;

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 168)}px`;
  }, [value]);

  function handleKeyDown(event) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (canSend) {
        onSubmit();
      }
    }
  }

  function handleFormSubmit(event) {
    event.preventDefault();
    if (canSend) {
      onSubmit();
    }
  }

  return (
    <footer className="composer-region">
      <form className="composer-form" onSubmit={handleFormSubmit}>
        <div className={`composer-box${isOverLimit ? ' is-invalid' : ''}`}>
          <textarea
            ref={textareaRef}
            className="composer-input"
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask THATA in English or Tamil..."
            rows={1}
            maxLength={MAX_QUESTION_LENGTH + 50}
            aria-label="Your question for THATA"
            disabled={isLoading}
          />

          <button
            type="submit"
            className="send-button"
            disabled={!canSend}
            aria-label="Send message"
            title="Send message"
          >
            {isLoading ? (
              <span className="send-spinner" aria-hidden="true" />
            ) : (
              <svg
                width="18"
                height="18"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.1"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <line x1="12" y1="19" x2="12" y2="5" />
                <polyline points="5 12 12 5 19 12" />
              </svg>
            )}
          </button>
        </div>

        <div className="composer-footer">
          <span className="composer-hint">
            Enter to send · Shift + Enter for new line
          </span>
          {showCounter && (
            <span className={`char-counter${isOverLimit ? ' is-over' : ''}`}>
              {charCount}/{MAX_QUESTION_LENGTH}
            </span>
          )}
        </div>
      </form>
    </footer>
  );
}
