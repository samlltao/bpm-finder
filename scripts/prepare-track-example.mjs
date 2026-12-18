import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

// Kevin MacLeod, Monkeys Spinning Monkeys (ISRC USUAN1400011), CC BY 4.0.
// License: https://incompetech.com/music/royalty-free/licenses/
const source = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/Monkeys%20Spinning%20Monkeys.mp3';
const expected = 'a5bb345c23849ad0786aa0bc5157a9f2d4039660fe00282e55754d475f36dc14';
// The archived response is byte-for-byte identical to the publisher's file.
const archive = `https://web.archive.org/web/20261013141450id_/${source}`;
function verify(bytes) {
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error('Example audio checksum mismatch');
  return bytes;
}
async function download() {
  try {
    const response = await fetch(source, { signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error(`Example download failed (${response.status})`);
    return verify(Buffer.from(await response.arrayBuffer()));
  } catch (primaryError) {
    const errors = [primaryError];
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const { stdout } = await promisify(execFile)('curl', [
          '-fsSL', '--connect-timeout', '7', '--max-time', '15', archive,
        ], { encoding: 'buffer', maxBuffer: 6_000_000 });
        return verify(stdout);
      } catch (error) {
        errors.push(error);
      }
    }
    throw new AggregateError(errors, 'Could not prepare the example audio');
  }
}
const bytes = await download();
const dir = new URL('../dist/runtime/track-example/', import.meta.url);
await mkdir(dir, { recursive: true });
await writeFile(new URL('monkeys-spinning-monkeys.mp3', dir), bytes);
