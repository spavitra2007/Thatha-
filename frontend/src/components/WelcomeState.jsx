const STARTER_PROMPTS = [
  {
    label: 'Everyday science',
    text: 'Explain why the sky looks blue in simple words.',
  },
  {
    label: 'Traditional recipe',
    text: 'How do I make good South Indian filter coffee at home?',
  },
  {
    label: 'Calm advice',
    text: 'I am feeling stressed before an exam. Give me gentle advice.',
  },
  {
    label: 'Short story',
    text: 'Tell me a short story with a good life lesson.',
  },
];

export default function WelcomeState({ onSelectPrompt, disabled }) {
  return (
    <section className="welcome-state" aria-label="Welcome">
      <div className="welcome-emblem" aria-hidden="true">
        த
      </div>
      <h2 className="welcome-title">Ask THATA anything</h2>
      <p className="welcome-description">
        Type your question in English or Tamil. THATA answers warmly in natural,
        conversational Tamil.
      </p>

      <div className="starter-grid" role="list">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt.text}
            type="button"
            className="starter-card"
            onClick={() => onSelectPrompt(prompt.text)}
            disabled={disabled}
            role="listitem"
          >
            <span className="starter-label">{prompt.label}</span>
            <span className="starter-text">{prompt.text}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
