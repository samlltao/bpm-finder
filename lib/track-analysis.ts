// Local spectral analysis. The PCM never leaves the browser.
export type TrackEstimate = {
  bpm: number | null;
  tonic: number | null;
  minor: boolean;
  pulse: number[];
  phase: number;
  seconds: number;
};

const size = 4096;
const hop = 220;
const rate = 11025;
const majorProfile = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
const minorProfile = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
const hann = Float64Array.from({ length: size }, (_, i) => .5 - .5 * Math.cos(2 * Math.PI * i / (size - 1)));
const reverse = Uint16Array.from({ length: size }, (_, i) => {
  let n = 0;
  for (let j = 1; j < size; j *= 2) { n = n * 2 + (i & 1); i >>= 1; }
  return n;
});
const cosine = Float64Array.from({ length: size / 2 }, (_, i) => Math.cos(2 * Math.PI * i / size));
const sine = Float64Array.from({ length: size / 2 }, (_, i) => -Math.sin(2 * Math.PI * i / size));

function transform(real: Float64Array, imaginary: Float64Array) {
  for (let width = 2; width <= size; width *= 2) {
    const half = width / 2;
    for (let begin = 0; begin < size; begin += width) {
      for (let j = 0; j < half; j++) {
        const a = begin + j, b = a + half, k = j * size / width;
        const x = real[b] * cosine[k] - imaginary[b] * sine[k];
        const y = real[b] * sine[k] + imaginary[b] * cosine[k];
        real[b] = real[a] - x; imaginary[b] = imaginary[a] - y;
        real[a] += x; imaginary[a] += y;
      }
    }
  }
}

function correlation(a: ArrayLike<number>, b: ArrayLike<number>, shift: number) {
  const am = Array.from(a).reduce((s, x) => s + x, 0) / 12;
  const bm = Array.from(b).reduce((s, x) => s + x, 0) / 12;
  let sum = 0, aa = 0, bb = 0;
  for (let i = 0; i < 12; i++) {
    const x = a[(i + shift) % 12] - am, y = b[i] - bm;
    sum += x * y; aa += x * x; bb += y * y;
  }
  return aa && bb ? sum / Math.sqrt(aa * bb) : 0;
}

export const passageSeconds = 30;

export async function estimateTrack(audio: AudioBuffer, start: number, progress: (value: number) => void, signal: AbortSignal): Promise<TrackEstimate> {
  const seconds = Math.min(passageSeconds, audio.duration - start);
  const pcm = new Float32Array(Math.max(0, Math.floor(seconds * rate)));
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  const ratio = audio.sampleRate / rate;
  for (let i = 0; i < pcm.length; i++) {
    const first = Math.floor(start * audio.sampleRate + i * ratio);
    const last = Math.max(first + 1, Math.floor(start * audio.sampleRate + (i + 1) * ratio));
    let x = 0;
    for (const channel of channels) for (let j = first; j < last; j++) x += channel[j] || 0;
    pcm[i] = x / ((last - first) * channels.length);
  }
  const flux: number[] = [];
  const chroma = new Float64Array(12), real = new Float64Array(size), imaginary = new Float64Array(size);
  const mag = new Float64Array(size / 2), previous = new Float64Array(size / 2);
  for (let offset = 0, frame = 0; offset + size <= pcm.length; offset += hop, frame++) {
    if (frame % 64 === 0) {
      await new Promise<void>(resolve => setTimeout(resolve, 0));
      signal.throwIfAborted();
      progress(20 + Math.round(75 * offset / pcm.length));
    }
    imaginary.fill(0);
    for (let j = 0; j < size; j++) real[reverse[j]] = pcm[offset + j] * hann[j];
    transform(real, imaginary);
    let onset = 0;
    for (let j = 1; j < mag.length; j++) {
      mag[j] = Math.hypot(real[j], imaginary[j]);
      const level = Math.log1p(4 * mag[j]);
      onset += Math.max(0, level - previous[j]) * (j < 60 ? 4 : j < 380 ? 1 : .22);
      previous[j] = level;
    }
    flux.push(frame ? onset : 0);
    if (frame % 5 === 0) {
      const local = new Float64Array(12);
      for (let j = 22; j < 745; j++) {
        if (mag[j] <= mag[j - 1] || mag[j] < mag[j + 1] || mag[j] < .035) continue;
        const a = Math.log(mag[j - 1] + 1e-8), b = Math.log(mag[j]), c = Math.log(mag[j + 1] + 1e-8);
        const hz = (j + .5 * (a - c) / (a - 2 * b + c)) * rate / size;
        const note = 69 + 12 * Math.log2(hz / 440);
        const nearest = Math.round(note);
        if (Math.abs(note - nearest) < .35) local[nearest % 12] += mag[j] / Math.pow(hz, .25);
      }
      const total = local.reduce((sum, x) => sum + x, 0);
      if (total > .15) for (let j = 0; j < 12; j++) chroma[j] += local[j] / total;
    }
  }
  const novelty = flux.map((x, i) => {
    let mean = 0, count = 0;
    for (let j = Math.max(0, i - 12); j < Math.min(flux.length, i + 13); j++) { mean += flux[j]; count++; }
    return Math.max(0, x - mean / count);
  });
  function periodicity(lag: number) {
    let product = 0, a = 0, b = 0;
    for (let i = 0; i + lag < novelty.length; i++) {
      const x = novelty[i], y = novelty[i + lag];
      product += x * y; a += x * x; b += y * y;
    }
    return a && b ? product / Math.sqrt(a * b) : 0;
  }
  const frameRate = rate / hop;
  let lag = 0, strongest = 0;
  if (seconds >= 3 && Math.max(0, ...novelty) > .2) {
    for (let k = Math.ceil(60 * frameRate / 190); k <= 60 * frameRate / 68; k++) {
      const x = periodicity(k);
      if (x < periodicity(k - 1) || x < periodicity(k + 1)) continue;
      const bpm = 60 * frameRate / k;
      const score = (x + .42 * periodicity(2 * k)) * (1 - .22 * Math.abs(Math.log2(bpm / 120)));
      if (score > strongest) { lag = k; strongest = score; }
    }
  }
  let bpm: number | null = null, phase = 0;
  if (lag && strongest > .22) {
    const a = periodicity(lag - 1), b = periodicity(lag), c = periodicity(lag + 1);
    const period = lag + (a - 2 * b + c ? .5 * (a - c) / (a - 2 * b + c) : 0);
    bpm = Math.round(60 * frameRate / period);
    const votes = new Float64Array(lag);
    for (let i = 0; i < novelty.length; i++) votes[Math.round((i % period) / period * lag) % lag] += novelty[i];
    phase = (votes.indexOf(Math.max(...votes)) / lag * period + size / (2 * hop)) / frameRate;
  }
  const keys = [majorProfile, minorProfile].flatMap((profile, mode) => Array.from({ length: 12 }, (_, tonic) => ({ tonic, minor: mode === 1, fit: correlation(chroma, profile, tonic) }))).sort((a, b) => b.fit - a.fit);
  const [best, next] = keys;
  const tonic = best.fit >= .55 && best.fit - next.fit >= .035 ? best.tonic : null;
  const peak = Math.max(1, ...novelty);
  const pulse = Array.from({ length: 128 }, (_, i) => {
    const left = Math.floor(novelty.length * i / 128), right = Math.ceil(novelty.length * (i + 1) / 128);
    return Math.max(0, ...novelty.slice(left, right)) / peak;
  });
  progress(100);
  return { bpm, tonic, minor: best.minor, phase, seconds, pulse };
}
