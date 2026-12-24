import { useEffect, useRef, useState } from 'react';
import { allFacts } from './model';

const preferenceKey = 'multiplication-trainer-speech';
const shortSpeechKey = 'multiplication-trainer-short-speech';

export default function AudioSupport({ visible, active, factId, position, feedback, onQuestionRead, onSpeakingChange }: {
  visible: boolean; active: boolean; factId?: string; position: number; feedback: 'correct' | 'wrong' | null;
  onQuestionRead: (at: number) => void; onSpeakingChange: (speaking: boolean) => void;
}) {
  const supported = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const [enabled, setEnabled] = useState(() => { try { return localStorage.getItem(preferenceKey) === 'true'; } catch { return false; } });
  const [shortSpeech, setShortSpeech] = useState(() => { try { return localStorage.getItem(shortSpeechKey) === 'true'; } catch { return false; } });
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [error, setError] = useState('');
  const [repeat, setRepeat] = useState(0);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const voice = voices.find(item => item.lang.toLowerCase().startsWith('ru'));

  useEffect(() => {
    if (!supported) return;
    const update = () => setVoices(window.speechSynthesis.getVoices());
    update();
    window.speechSynthesis.addEventListener('voiceschanged', update);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', update);
  }, [supported]);

  useEffect(() => {
    try { localStorage.setItem(preferenceKey, String(enabled)); } catch { /* Speech still works without storage. */ }
  }, [enabled]);

  useEffect(() => {
    try { localStorage.setItem(shortSpeechKey, String(shortSpeech)); } catch { /* Keep the preference for this session if storage is unavailable. */ }
  }, [shortSpeech]);

  useEffect(() => {
    if (!supported || !enabled || !active) { onSpeakingChange(false); return; }
    const fact = allFacts.find(item => item.id === factId);
    if (!fact) return;
    const utterance = new SpeechSynthesisUtterance(feedback === 'correct' ? 'Верно' : feedback === 'wrong' ? 'Неверно' : `${fact.row} ${shortSpeech ? 'на' : 'умножить на'} ${fact.multiplier}`);
    utterance.lang = 'ru-RU';
    utterance.voice = voice ?? null;
    utterance.rate = 0.9;
    utteranceRef.current = utterance;
    let finished = false;
    function finish(message = '') {
      if (finished) return;
      finished = true;
      window.clearTimeout(watchdog);
      setError(message);
      onSpeakingChange(false);
      if (!feedback) onQuestionRead(Date.now());
    }
    utterance.onend = () => finish();
    utterance.onerror = () => finish('Браузер не смог озвучить текст. Проверь громкость и разрешение на звук.');
    onSpeakingChange(true);
    // Some engines never emit an end event after an audio failure.
    const watchdog = window.setTimeout(() => {
      finish('Озвучка не завершилась. Можно продолжить без неё.');
      window.speechSynthesis.cancel();
    }, 15000);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
    return () => {
      finished = true;
      window.clearTimeout(watchdog);
      utterance.onend = utterance.onerror = null;
      window.speechSynthesis.cancel();
      utteranceRef.current = null;
      onSpeakingChange(false);
    };
  }, [supported, enabled, shortSpeech, active, factId, position, feedback, repeat, voice, onQuestionRead, onSpeakingChange]);

  useEffect(() => {
    const replay = (event: KeyboardEvent) => {
      if (event.key === 'F2' && enabled && active && !feedback) { event.preventDefault(); if (!event.repeat) setRepeat(value => value + 1); }
    };
    window.addEventListener('keydown', replay);
    return () => window.removeEventListener('keydown', replay);
  }, [enabled, active, feedback]);

  if (!visible) return null;
  return <section className="audio-settings" aria-label="Озвучка">
    <label className="speech-toggle"><input type="checkbox" role="switch" checked={enabled && supported} disabled={!supported} onChange={event => { setEnabled(event.target.checked); setError(''); }} />
      Озвучка: {enabled && supported ? 'вкл' : 'выкл'}
    </label>
    <label className="speech-toggle"><input type="checkbox" role="switch" checked={shortSpeech} disabled={!supported} onChange={event => setShortSpeech(event.target.checked)} />
      Не произносить «умножить»
    </label>
    {supported && <p>Пример: {shortSpeech ? '«два на шесть»' : '«два умножить на шесть»'}.</p>}
    {enabled && supported && <p>Пример и результат читаются автоматически. Повтор примера — F2. Время ответа отсчитывается после чтения.</p>}
    {!supported && <p role="status">Браузер не поддерживает озвучку.</p>}
    {enabled && supported && voices.length > 0 && !voice && <p role="status">Русский голос не найден. Установи русский голос в настройках устройства; произношение голосом браузера может отличаться.</p>}
    {enabled && active && !feedback && <button className="secondary-action" onClick={() => setRepeat(value => value + 1)}>Повторить пример (F2)</button>}
    {error && <p role="status">{error}</p>}
  </section>;
}
