import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

// Kevin MacLeod, Monkeys Spinning Monkeys (ISRC USUAN1400011), CC BY 4.0.
// License: https://incompetech.com/music/royalty-free/licenses/
const source = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Monkeys%20Spinning%20Monkeys.mp3';
const expected = 'a5bb345c23849ad0786aa0bc5157a9f2d4039660fe00282e55754d475f36dc14';
const response = await fetch(source, { signal: AbortSignal.timeout(45_000) });
if (!response.ok) throw new Error(`Example download failed (${response.status})`);
const bytes = Buffer.from(await response.arrayBuffer());
if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('Example audio checksum mismatch');
const dir = new URL('../dist/runtime/track-example/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('monkeys-spinning-monkeys.mp3', dir), bytes);
