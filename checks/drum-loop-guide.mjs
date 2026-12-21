// Growth record: strat-2026-12-21-0e2a95b2
// Run: node --test checks/drum-loop-guide.mjs
// Checks editorial copy and arithmetic only; does not analyze audio.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const guide = JSON.parse(readFileSync(new URL('../content/how-to-find-the-bpm-of-a-drum-loop.json', import.meta.url), 'utf8'));

function section(id) {
  const entry = guide.sections.find((item) => item.id === id);
  assert.ok(entry, `Missing guide section: ${id}`);
  return entry;
}

function checkExample(body) {
  const repeats = 4;
  const beatsPerRepeat = 4;
  const seconds = 8;
  assert.match(body, /\bfour complete four-beat loops\b/i);
  assert.match(body, /\b8(?:\.0)? seconds\b/);
  const equation = body.match(/\b(\d+)\s*×\s*(\d+)\s*÷\s*(\d+(?:\.\d+)?)\s*=\s*(\d+)\s+BPM\b/);
  assert.ok(equation, 'The beat count, duration and BPM equation must be shown');
  const [beats, secondsPerMinute, duration, bpm] = equation.slice(1).map(Number);
  assert.equal(beats, repeats * beatsPerRepeat);
  assert.equal(secondsPerMinute, 60);
  assert.equal(duration, seconds);
  assert.equal(bpm, 120);
  assert.equal(bpm, beats * secondsPerMinute / duration);
}

test('the worked example gives 120 BPM by hand, not as a tool reading', () => {
  const { body } = section('worked-example');
  checkExample(body);
  assert.match(body, /\blast downbeat marks the end of the measurement; it is not an extra beat\b/i);
  assert.match(body, /\bhand calculation, not a tool reading\b/i);
});

test('the guide links to the homepage and explains how to cross-check the same audio', () => {
  const { body, items } = section('check-the-pulse');
  assert.match(body, /\[homepage BPM Finder\]\(\/\)\s+to analyze the same audio file and compare its reading with your hand calculation\b/i);
  assert.ok(guide.ctas.some(({ label, href }) => label === 'Check the same audio file' && href === '/'), 'The same-audio CTA must link to the homepage');

  const verification = items.find(({ title }) => title === 'Verify the tempo using complete drum loops');
  assert.ok(verification, 'Missing complete-loop verification steps');
  checkExample(verification.body);
  assert.match(verification.body, /\buse the same complete-loop boundaries to check the tool reading\b/i);
  assert.match(verification.body, /\bcompare the tool’s estimate with 120 BPM using that full-loop beat count and duration\b/i);
  assert.match(verification.body, /\b60 BPM \(half\) or 240 BPM \(double\)/i);
  assert.match(verification.body, /\brecheck the complete-loop boundaries, the number of main beats counted, and whether a half-time or double-time interpretation caused the difference\b/i);
});
