'use client';

import { useEffect, useRef, useState } from 'react';
import { estimateTrack, type TrackEstimate } from '../../lib/track-analysis';
import type { UiStrings } from '../../lib/ui-strings';

const ratios = { half: .5, original: 1, double: 2 };
type Mode = keyof typeof ratios;
const notes = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function TrackTool({ t }: { t: UiStrings }) {
  const picker = useRef<HTMLInputElement>(null);
  const resultElement = useRef<HTMLElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const job = useRef<AbortController | null>(null);
  const cache = useRef<{ file: File; buffer: AudioBuffer } | null>(null);
  const [file, setFile] = useState<File>();
  const [url, setUrl] = useState('');
  const [start, setStart] = useState('0');
  const [mode, setMode] = useState<Mode>('original');
  const [result, setResult] = useState<(TrackEstimate & { start: number }) | null>(null);
  const [state, setState] = useState<'idle' | 'running' | 'done' | 'error'>('idle');
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  const busy = state === 'running';
  const tempo = result?.bpm ? `${Math.round(result.bpm * ratios[mode])} BPM` : t.toolUncertainTempo;
  const key = result && result.tonic !== null ? `${notes[result.tonic]} ${result.minor ? t.toolMinor : t.toolMajor}` : t.toolUncertainKey;
  const range = result ? `${time(result.start)}–${time(result.start + result.seconds)}` : '';
  const modeLabel = { half: t.toolHalf, original: t.toolOriginal, double: t.toolDouble }[mode];
  const reading = `${tempo} / ${key} / ${modeLabel} / ${range}`;

  useEffect(() => {
    if (!file) return;
    const next = URL.createObjectURL(file);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [file]);
  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    const el = resultElement.current;
    if (result && el && el.getBoundingClientRect().top > window.innerHeight - 80) el.scrollIntoView({ block: 'nearest' });
  }, [result]);

  function choose(next?: File) {
    job.current?.abort();
    audio.current?.pause();
    cache.current = null;
    setFile(next);
    setPlaying(false);
    setError('');
    setNotice('');
    setConfirmed(false);
    setResult(null);
    setStart('0');
    setMode('original');
    setState('idle');
  }

  async function run() {
    if (!file) { picker.current?.focus(); return; }
    if (busy) return;
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const offset = Number(start);
    audio.current?.pause();
    setPlaying(false);
    setNotice('');
    setConfirmed(false);
    setResult(null);
    setError('');
    setProgress(5);
    setState('running');
    try {
      let buffer = cache.current?.file === file ? cache.current.buffer : null;
      if (!buffer) {
        if (!file.size) throw new Error('empty_audio');
        const context = new AudioContext();
        try { buffer = await context.decodeAudioData(await file.arrayBuffer()); }
        finally { await context.close(); }
        controller.signal.throwIfAborted();
        if (!buffer.length) throw new Error('empty_audio');
        cache.current = { file, buffer };
      }
      if (!Number.isFinite(offset) || offset < 0 || offset >= buffer.duration) {
        setError(t.toolRangeError);
        setState('error');
        return;
      }
      setProgress(20);
      const estimate = await estimateTrack(buffer, offset, setProgress, controller.signal);
      controller.signal.throwIfAborted();
      setResult({ ...estimate, start: offset });
      setState('done');
    } catch {
      if (controller.signal.aborted) return;
      setError(t.toolUnreadable);
      setState('error');
    }
  }

  async function audition() {
    const media = audio.current;
    if (!media || !result) return;
    // Toggle synchronously from the element's state so a second press during
    // the play() promise transition still stops the active passage.
    if (!media.paused || playing) { media.pause(); setPlaying(false); return; }
    try {
      if (media.currentTime < result.start || media.currentTime >= result.start + result.seconds) media.currentTime = result.start;
      await media.play();
    } catch { setNotice(t.toolPlaybackError); }
  }

  async function confirm() {
    setConfirmed(true);
    try { await navigator.clipboard.writeText(reading); setNotice(t.toolCopied); }
    catch { setNotice(t.toolCopyManually); }
  }

  return <form id="tool" className="instrument" data-capability="local-track-reading" data-operation="tool-spec" data-state={state === 'done' ? 'success' : state} onSubmit={event => { event.preventDefault(); void run(); }} noValidate>
    <div className={`upload-bay${dragging ? ' drag-over' : ''}`} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (event.dataTransfer.files[0]) { if (picker.current) picker.current.value = ''; choose(event.dataTransfer.files[0]); } }}>
      <label htmlFor="audio-file">{t.toolChoose}</label>
      <input id="audio-file" name="audio-file" type="file" ref={picker} accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg" data-tool-input="audio-file" onChange={event => choose(event.currentTarget.files?.[0])} />
      {error && error !== t.toolRangeError && <p role="alert" data-tool-error>{error}</p>}
    </div>
    <div className="pulse-rail" aria-hidden="true"><svg viewBox="0 0 640 48" preserveAspectRatio="none"><path d="M0 24H114l8-6 7 11 8-5h79l7-9 7 19 8-10h78l8-18 7 36 9-18h78l8-10 7 20 9-10h79l7-6 7 11 8-5h114" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg></div>
    <div className="run-row">
      <label className="start-field" htmlFor="start-seconds">{t.toolStartTime}<input id="start-seconds" name="start-seconds" data-tool-input="start-seconds" type="number" min="0" step="any" value={start} placeholder="0" disabled={busy} onChange={event => setStart(event.currentTarget.value)} /></label>
      <button className="button primary" type="submit" data-tool-primary data-jtbd-action aria-disabled={!file || busy} aria-busy={busy}>{busy ? t.toolWorking : file ? t.toolAnalyze : t.toolMissing}</button>
    </div>
    {error === t.toolRangeError && <p role="alert" data-tool-error>{error}</p>}
    <p className="tool-hint">{t.toolLocal}</p>
    {busy && <div className="tool-progress"><p role="status">{progress < 20 ? t.toolDecoding : t.toolEstimating}</p><progress aria-label={t.toolWorking} max={100} value={progress} /></div>}
    {result && <section className="track-result" ref={resultElement} data-tool-result data-tool-output>
      <div className="result-numbers"><strong>{tempo}</strong><span>{key}</span><span>{range}</span></div>
      <svg className="pulse-plot" viewBox="0 0 640 64" preserveAspectRatio="none" role="img" aria-label={t.toolPulse}>
        <path d="M0 32H640" stroke="currentColor" opacity=".55" />
        {result.pulse.map((value, i) => <rect key={i} x={i * 5} y={32 - value * 29} width="3" height={Math.max(1, value * 58)} fill="currentColor" />)}
      </svg>
      <audio ref={audio} src={url} preload="metadata" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} onTimeUpdate={() => { const media = audio.current; if (media && media.currentTime >= result.start + result.seconds) media.pause(); }} />
      <div className="track-adjust">
        <button className="button secondary" type="button" aria-pressed={playing} onClick={() => void audition()}>{playing ? t.toolPause : t.toolPlay}</button>
        <label>{t.toolMode}<select name="tempo-mode" data-tool-input="tempo-mode" value={mode} onChange={event => { setMode(event.currentTarget.value as Mode); setConfirmed(false); setNotice(''); }}><option value="half">{t.toolHalf}</option><option value="original">{t.toolOriginal}</option><option value="double">{t.toolDouble}</option></select></label>
        <button className="button secondary" type="button" onClick={() => void confirm()}>{t.toolConfirm}</button>
      </div>
      {confirmed && <p className="confirmed-reading"><strong>{t.toolReading}:</strong> {reading}</p>}
      {notice && <p role="status">{notice}</p>}
    </section>}
  </form>;
}
