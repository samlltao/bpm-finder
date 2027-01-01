'use client';

import { useEffect, useRef, useState } from 'react';
import { estimateTrack, type TrackEstimate } from '../../lib/track-analysis';
import { newAttemptId, reportSiteEvent, type UpgradeReason } from '../../lib/site-events';
import type { UiStrings } from '../../lib/ui-strings';

const ratios = { half: .5, original: 1, double: 2 };
type Mode = keyof typeof ratios;
const notes = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const time = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// Use a real clip so the media timeline and its seekable range match the reading.
function passageAudio(buffer: AudioBuffer, start: number, seconds: number): Blob {
  const first = Math.floor(start * buffer.sampleRate);
  const frames = Math.min(buffer.length - first, Math.round(seconds * buffer.sampleRate));
  const channels = Math.min(2, buffer.numberOfChannels);
  const bytes = frames * channels * 2;
  const wav = new ArrayBuffer(44 + bytes);
  const view = new DataView(wav);
  const tag = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i));
  };
  tag(0, 'RIFF'); view.setUint32(4, bytes + 36, true); tag(8, 'WAVE'); tag(12, 'fmt ');
  view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, channels, true);
  view.setUint32(24, buffer.sampleRate, true); view.setUint32(28, buffer.sampleRate * channels * 2, true);
  view.setUint16(32, channels * 2, true); view.setUint16(34, 16, true);
  tag(36, 'data'); view.setUint32(40, bytes, true);
  for (let ch = 0; ch < channels; ch++) {
    const samples = buffer.getChannelData(ch);
    for (let i = 0; i < frames; i++) {
      const sample = Math.max(-1, Math.min(1, samples[first + i]));
      view.setInt16(44 + (i * channels + ch) * 2, sample * (sample < 0 ? 32768 : 32767), true);
    }
  }
  return new Blob([wav], { type: 'audio/wav' });
}

function LimitNotice({ reason, upgradesAvailable }: { reason: UpgradeReason; upgradesAvailable: boolean }) {
  const notice = useRef<HTMLDivElement>(null);
  const reported = useRef(false);
  useEffect(() => {
    const node = notice.current;
    if (!upgradesAvailable || !node || reported.current) return;
    const observer = new IntersectionObserver(entries => {
      if (reported.current || !entries.some(entry => entry.isIntersecting && entry.intersectionRatio > 0)) return;
      reported.current = true;
      observer.disconnect();
      reportSiteEvent({ name: 'paywall_shown', props: { reason } });
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, [reason, upgradesAvailable]);
  return <div ref={notice}>
    <p role="status">{reason === 'cloud_saved_readings'
      ? upgradesAvailable ? 'Free readings stay on this device. Upgrade to save readings to the cloud.' : 'Cloud saving isn’t available yet. Your reading stays on this device.'
      : upgradesAvailable ? 'Free checks handle one file at a time. Upgrade to check files in batches.' : 'Batch checking isn’t available yet. Choose one file at a time.'}</p>
    {upgradesAvailable && <a className="button secondary" href="/pricing/">See upgrade options</a>}
  </div>;
}

export function TrackTool({ t, upgradesAvailable = false }: { t: UiStrings; upgradesAvailable?: boolean }) {
  const [limitReason, setLimitReason] = useState<UpgradeReason | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const resultElement = useRef<HTMLElement>(null);
  const audio = useRef<HTMLAudioElement>(null);
  const exampleJob = useRef<AbortController | null>(null);
  const job = useRef<AbortController | null>(null);
  const cache = useRef<{ file: File; buffer: AudioBuffer } | null>(null);
  const [file, setFile] = useState<File>();
  const [exampleLoading, setExampleLoading] = useState(false);
  const [exampleError, setExampleError] = useState(false);
  const [clip, setClip] = useState<Blob | null>(null);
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
    if (!clip) { setUrl(''); return; }
    const next = URL.createObjectURL(clip);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [clip]);
  useEffect(() => () => { job.current?.abort(); exampleJob.current?.abort(); }, []);
  useEffect(() => {
    const el = resultElement.current;
    if (result && el && el.getBoundingClientRect().top > window.innerHeight - 80) el.scrollIntoView({ block: 'nearest' });
  }, [result]);

  function choose(next?: File) {
    setLimitReason(null);
    exampleJob.current?.abort();
    setExampleLoading(false);
    setExampleError(false);
    job.current?.abort();
    audio.current?.pause();
    cache.current = null;
    setFile(next);
    setPlaying(false);
    setError('');
    setNotice('');
    setConfirmed(false);
    setResult(null);
    setClip(null);
    setStart('0');
    setMode('original');
    setState('idle');
  }

  function chooseFiles(files: FileList | null) {
    if (!files?.length) return;
    if (files.length > 1) {
      setLimitReason('single_file_batch_limit');
      return;
    }
    choose(files[0]);
    reportSiteEvent({ name: 'file_select' });
  }

  async function loadExample() {
    if (busy || exampleLoading) return;
    const controller = new AbortController();
    exampleJob.current = controller;
    setExampleError(false);
    setExampleLoading(true);
    try {
      const response = await fetch('/runtime/track-example/monkeys-spinning-monkeys.mp3', { signal: controller.signal });
      if (!response.ok) throw new Error('example_unavailable');
      const blob = await response.blob();
      controller.signal.throwIfAborted();
      const example = new File([blob], t.toolExampleFile, { type: 'audio/mpeg' });
      if (picker.current) {
        const transfer = new DataTransfer();
        transfer.items.add(example);
        picker.current.files = transfer.files;
      }
      choose(example);
    } catch {
      if (controller.signal.aborted) return;
      setExampleError(true);
      setExampleLoading(false);
    }
  }

  async function run() {
    if (!file) { picker.current?.focus(); return; }
    if (busy || exampleLoading) return;
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const offset = Number(start);
    audio.current?.pause();
    setPlaying(false);
    setNotice('');
    setConfirmed(false);
    setResult(null);
    setClip(null);
    setError('');
    setProgress(5);
    setState('running');
    const attempt_id = newAttemptId();
    reportSiteEvent({ name: 'task_start', props: { attempt_id } });
    let reason: 'decode_error' | 'analysis_error' = 'decode_error';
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
        reportSiteEvent({ name: 'task_error', props: { attempt_id, reason: 'invalid_offset' } });
        setError(t.toolRangeError);
        setState('error');
        return;
      }
      reason = 'analysis_error';
      setProgress(20);
      const estimate = await estimateTrack(buffer, offset, setProgress, controller.signal);
      controller.signal.throwIfAborted();
      setClip(passageAudio(buffer, offset, estimate.seconds));
      setResult({ ...estimate, start: offset });
      setState('done');
      reportSiteEvent({ name: 'task_complete', props: { attempt_id } });
    } catch {
      if (controller.signal.aborted) return;
      reportSiteEvent({ name: 'task_error', props: { attempt_id, reason } });
      setError(t.toolUnreadable);
      setState('error');
    }
  }

  async function audition() {
    const media = audio.current;
    if (!media || !result) return;
    // Stop on a second press even if the first play() promise has not settled.
    if (!media.paused || playing) { media.pause(); setPlaying(false); return; }
    try {
      if (media.ended) media.currentTime = 0;
      await media.play();
    } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setNotice(t.toolPlaybackError); }
  }

  async function confirm() {
    setConfirmed(true);
    try {
      await navigator.clipboard.writeText(reading);
      setNotice(t.toolCopied);
      reportSiteEvent({ name: 'export' });
    }
    catch { setNotice(t.toolCopyManually); }
  }

  return <>
  <form id="tool" className="instrument" data-capability="local-track-reading" data-operation="tool-spec" data-state={state === 'done' ? 'success' : state} onSubmit={event => { event.preventDefault(); void run(); }} noValidate>
    <div className={`upload-bay${dragging ? ' drag-over' : ''}`} onDragOver={event => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={event => { event.preventDefault(); setDragging(false); if (event.dataTransfer.files[0]) { if (picker.current) picker.current.value = ''; chooseFiles(event.dataTransfer.files); } }}>
      <label htmlFor="audio-file">{t.toolChoose}</label>
      <input id="audio-file" name="audio-file" type="file" multiple ref={picker} accept="audio/*,.wav,.mp3,.m4a,.flac,.ogg" data-tool-input="audio-file" onChange={event => { chooseFiles(event.currentTarget.files); event.currentTarget.value = ''; }} />
      {error && error !== t.toolRangeError && <p role="alert" data-tool-error>{error}</p>}
    </div>
    <div className="pulse-rail" aria-hidden="true"><svg viewBox="0 0 640 48" preserveAspectRatio="none"><path d="M0 24H114l8-6 7 11 8-5h79l7-9 7 19 8-10h78l8-18 7 36 9-18h78l8-10 7 20 9-10h79l7-6 7 11 8-5h114" fill="none" stroke="currentColor" strokeWidth="2" vectorEffect="non-scaling-stroke" /></svg></div>
    <div className="run-row">
      <label className="start-field" htmlFor="start-seconds">{t.toolStartTime}<input id="start-seconds" name="start-seconds" data-tool-input="start-seconds" type="number" min="0" step="any" value={start} placeholder="0" disabled={busy} onChange={event => setStart(event.currentTarget.value)} /><span className="tool-hint">{t.toolRangeHint}</span></label>
      <button className="button primary" type="submit" data-tool-primary data-jtbd-action aria-disabled={!file || busy || exampleLoading} aria-busy={busy}>{busy ? t.toolWorking : file ? t.toolAnalyze : t.toolMissing}</button>
    </div>
    {error === t.toolRangeError && <p role="alert" data-tool-error>{error}</p>}
    <p className="tool-hint">{t.toolLocal}</p>
    {limitReason === 'single_file_batch_limit' && <LimitNotice reason={limitReason} upgradesAvailable={upgradesAvailable} />}
    {busy && <div className="tool-progress"><p role="status">{progress < 20 ? t.toolDecoding : t.toolEstimating}</p><progress aria-label={t.toolWorking} max={100} value={progress} /></div>}
    {result && <section className="track-result" ref={resultElement} data-tool-result data-tool-output>
      <div className="result-numbers"><strong>{tempo}</strong><span>{key}</span><span>{range}</span></div>
      <svg className="pulse-plot" viewBox="0 0 640 64" preserveAspectRatio="none" role="img" aria-label={t.toolPulse}>
        <path d="M0 32H640" stroke="currentColor" opacity=".55" />
        {result.pulse.map((value, i) => <rect key={i} x={i * 5} y={32 - value * 29} width="3" height={Math.max(1, value * 58)} fill="currentColor" />)}
      </svg>
      <audio ref={audio} src={url} preload="metadata"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)} onEnded={() => setPlaying(false)} />
      <div className="track-adjust">
        <button className="button secondary" type="button" aria-pressed={playing} onClick={() => void audition()}>{playing ? t.toolPause : t.toolPlay}</button>
        <label>{t.toolMode}<select name="tempo-mode" data-tool-input="tempo-mode" value={mode} onChange={event => { setMode(event.currentTarget.value as Mode); setConfirmed(false); setNotice(''); }}><option value="half">{t.toolHalf}</option><option value="original">{t.toolOriginal}</option><option value="double">{t.toolDouble}</option></select></label>
        <button className="button secondary" type="button" onClick={() => void confirm()}>{t.toolConfirm}</button>
      </div>
      {confirmed && <>
        <p className="confirmed-reading"><strong>{t.toolReading}:</strong> {reading}</p>
        <button className="button quiet" type="button" onClick={() => setLimitReason('cloud_saved_readings')}>Save reading to cloud</button>
        {limitReason === 'cloud_saved_readings' && <LimitNotice reason={limitReason} upgradesAvailable={upgradesAvailable} />}
      </>}
      {notice && <p role="status">{notice}</p>}
    </section>}
  </form>
    <aside className="track-example" aria-labelledby="example-reading">
      <p id="example-reading"><strong>{t.toolExampleReading}:</strong> 144 BPM · C {t.toolMajor} · 0:00–0:30</p>
      <button type="button" className="example-link" data-shipsite-example disabled={exampleLoading || busy} aria-busy={exampleLoading} onClick={() => void loadExample()}>{exampleLoading ? t.toolExampleLoading : t.toolExample}</button>
      <small data-shipsite-example-credit><a href="https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1400011">{t.toolExampleCredit}</a> <a href="https://creativecommons.org/licenses/by/4.0/">{t.toolExampleLicense}</a></small>
      {exampleError && <p role="alert">{t.toolExampleError}</p>}
    </aside>
  </>;
}
