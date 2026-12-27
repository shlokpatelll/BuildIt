import React, { useEffect, useRef, useState } from 'react';
import './voice.css';

function MicrophoneIcon({ recording }) {
  return recording ? (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" />
    </svg>
  ) : (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
      <rect x="9" y="3" width="6" height="12" rx="3" />
      <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-3 0h6" />
    </svg>
  );
}

const suggestions = ['Make the base wider', 'What can I build with these parts?'];

export default function VoicePanel({ onCommand, busy }) {
  const [draft, setDraft] = useState('');
  const [listening, setListening] = useState(false);
  const [error, setError] = useState('');
  const recognitionRef = useRef(null);
  const inputRef = useRef(null);
  const latestProps = useRef({ onCommand, busy });
  latestProps.current = { onCommand, busy };

  const SpeechRecognition =
    typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);

  useEffect(() => {
    return () => {
      const recognition = recognitionRef.current;
      if (!recognition) return;
      recognition.onend = null;
      recognition.onerror = null;
      recognition.onresult = null;
      recognition.abort();
    };
  }, []);

  function sendCommand(command) {
    const value = command.trim();
    if (!value || latestProps.current.busy) return false;
    setDraft('');
    setError('');
    latestProps.current.onCommand(value);
    return true;
  }

  function submit(event) {
    event.preventDefault();
    if (!listening) sendCommand(draft);
  }

  function startListening() {
    if (!SpeechRecognition || latestProps.current.busy || recognitionRef.current) return;

    let recognition;
    let finalTranscript = '';
    let interimTranscript = '';
    let failed = false;
    const previousDraft = draft;

    try {
      recognition = new SpeechRecognition();
      recognitionRef.current = recognition;
      recognition.lang = document.documentElement.lang || 'en-US';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onresult = (event) => {
        const final = [];
        const interim = [];
        for (const result of Array.from(event.results)) {
          const transcript = result[0]?.transcript || '';
          if (result.isFinal) final.push(transcript);
          else interim.push(transcript);
        }
        finalTranscript = final.join(' ').trim();
        interimTranscript = interim.join(' ').trim();
        setDraft([finalTranscript, interimTranscript].filter(Boolean).join(' '));
      };

      recognition.onerror = (event) => {
        failed = true;
        const messages = {
          'not-allowed': 'Microphone access is blocked. Allow microphone access in your browser or type a command.',
          'service-not-allowed': 'Speech recognition is unavailable. You can type your command below.',
          'no-speech': 'No speech detected. Try again or type a command.',
          'audio-capture': 'No microphone is available. Check your device or type a command.',
          network: 'Speech recognition could not connect. You can still type a command.',
        };
        setError(messages[event.error] || 'Could not recognize speech. Try again or type a command.');
      };

      recognition.onend = () => {
        if (recognitionRef.current !== recognition) return;
        recognitionRef.current = null;
        setListening(false);
        // Keep provisional text editable if recognition was interrupted.
        if (failed || !finalTranscript || !sendCommand(finalTranscript)) {
          setDraft([finalTranscript, interimTranscript].filter(Boolean).join(' ') || previousDraft);
        }
        if (!failed && !finalTranscript && !interimTranscript) {
          setError('No speech captured. Try speaking again.');
        }
      };

      setListening(true);
      setError('');
      recognition.start();
    } catch {
      recognitionRef.current = null;
      setListening(false);
      setError('Could not start the microphone. Try typing a command.');
    }
  }

  function toggleListening() {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // A browser may be finishing recognition already. Leave onend to settle the state.
      }
    } else {
      startListening();
    }
  }

  function useSuggestion(suggestion) {
    setDraft(suggestion);
    inputRef.current?.focus();
  }

  return (
    <section className="hb-voice" aria-labelledby="hb-voice-title">
      <div className="hb-voice-header">
        <div>
          <h2 id="hb-voice-title">Voice command</h2>
          <p>Describe your idea or make a change.</p>
        </div>
        <span className={listening ? 'hb-voice-state hb-voice-live' : 'hb-voice-state'}>
          <span className="hb-voice-dot" />
          {listening ? 'Listening' : busy ? 'Working' : 'Ready'}
        </span>
      </div>
      <form onSubmit={submit} className="hb-voice-form">
        <button
          type="button"
          className={listening ? 'hb-voice-mic hb-voice-mic-active' : 'hb-voice-mic'}
          aria-label={listening ? 'Stop listening and send voice command' : 'Speak a command'}
          aria-pressed={listening}
          onClick={toggleListening}
          disabled={!SpeechRecognition || (busy && !listening)}
          title={SpeechRecognition ? 'Click to speak' : 'Speech recognition is unavailable in this browser'}
        >
          <MicrophoneIcon recording={listening} />
        </button>
        <label className="hb-voice-input-label">
          <span className="hb-voice-sr-only">Command</span>
          <input
            ref={inputRef}
            type="text"
            placeholder={listening ? 'Listening to your voice…' : 'Ask or change something…'}
            value={draft}
            disabled={listening || busy}
            onChange={(event) => setDraft(event.target.value)}
            autoComplete="off"
          />
        </label>
        <button type="submit" className="hb-voice-send" aria-label="Send command" disabled={!draft.trim() || listening || busy}>
          <span>Send</span>
          <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 10h13m-5-5 5 5-5 5" />
          </svg>
        </button>
      </form>
      {error ? (
        <p className="hb-voice-error" role="alert">{error}</p>
      ) : (
        <p className="hb-voice-help" aria-live="polite">
          {listening
            ? 'Your command will send when you finish speaking.'
            : SpeechRecognition
              ? 'Click the microphone to speak, or type a command.'
              : 'Voice input is unavailable in this browser. Type to continue.'}
        </p>
      )}
      <div className="hb-voice-suggestions" aria-label="Example commands">
        {suggestions.map((suggestion) => (
          <button type="button" key={suggestion} onClick={() => useSuggestion(suggestion)} disabled={busy || listening}>
            {suggestion}
          </button>
        ))}
      </div>
    </section>
  );
}
