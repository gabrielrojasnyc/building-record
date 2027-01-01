import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ensurePinnedData } from './pinnedData';

const temporary: string[] = [];
function temp() { const path = mkdtempSync(join(tmpdir(), 'building-record-pinned-')); temporary.push(path); return path; }
afterEach(() => { for (const path of temporary.splice(0)) rmSync(path, { force: true, recursive: true }); });

describe('reviewed release snapshot', () => {
  it('materializes the exact declared snapshot and verifies an unchanged existing directory', () => {
    const output = join(temp(), 'data');
    const release = ensurePinnedData(output);
    expect(release).toMatchObject({ date: '2027-01-01', fileCount: 2453, complexCount: 2451, caseCount: 15893, combinedSha256: '476a4328aaec93d822ce0a38f4db75fbc7f7efd72f1306306d40b378dbec6df5' });
    expect(ensurePinnedData(output)).toEqual(release);
    const meta = JSON.parse(readFileSync(join(output, 'meta.json'), 'utf8'));
    expect(meta).toMatchObject({ pulledAt: '2027-01-01', complexCount: 2451, caseCount: 15893 });
  });
  it('does not overwrite or discard an existing mismatched historical inventory', () => {
    const output = join(temp(), 'data'); mkdirSync(output);
    writeFileSync(join(output, 'meta.json'), 'preserved original');
    expect(() => ensurePinnedData(output)).toThrow(/Preserve it separately/);
    expect(readFileSync(join(output, 'meta.json'), 'utf8')).toBe('preserved original');
  });
  it('fails closed if archive bytes change, without creating a partial public directory', () => {
    const root = temp(), snapshot = join(root, 'snapshot'), output = join(root, 'data');
    cpSync('pipeline/snapshots/2027-01-01', snapshot, { recursive: true });
    const part = join(snapshot, 'data-01.json.gz.part'); const data = readFileSync(part); data[0] ^= 1; writeFileSync(part, data);
    expect(() => ensurePinnedData(output, snapshot)).toThrow(/archive part hash mismatch/);
    expect(existsSync(output)).toBe(false);
  });
});
