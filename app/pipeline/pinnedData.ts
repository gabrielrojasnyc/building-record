import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gunzipSync } from 'node:zlib';

const snapshotDir = fileURLToPath(new URL('./snapshots/2027-01-01/', import.meta.url));
const safeFile = /^(?:buildings\/[A-Za-z0-9]+\.json|complexes\.json|meta\.json)$/;
const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
type Release = {
  date: string; fileCount: number; combinedSha256: string; archiveSha256: string;
  archiveParts: { name: string; sha256: string }[]; complexCount: number; caseCount: number;
};

function aggregate(files: Record<string, string>): string {
  const hashes = Object.fromEntries(Object.keys(files).sort().map((name) => [name, sha(files[name])]));
  return sha(JSON.stringify(hashes));
}

function filesIn(root: string, dir = root): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return filesIn(root, full);
    if (!entry.isFile()) throw new Error(`Unexpected non-file in pinned data: ${relative(root, full)}`);
    return [relative(root, full)];
  }).sort();
}

function assertDirectory(outDir: string, files: Record<string, string>, release: Release) {
  const listed = filesIn(outDir);
  if (listed.length !== release.fileCount || listed.some((name) => !(name in files))) {
    throw new Error('Existing data does not match the pinned release file inventory. Preserve it separately and build in a fresh worktree.');
  }
  const existing = Object.fromEntries(listed.map((name) => [name, readFileSync(join(outDir, name), 'utf8')]));
  if (aggregate(existing) !== release.combinedSha256) throw new Error('Existing data differs from the pinned release hash. Preserve it separately and build in a fresh worktree.');
}

/** Builds are tied to the reviewed snapshot, not changing upstream data. Fails closed on any mismatch. */
export function ensurePinnedData(outDir: string, releaseDir = snapshotDir): Release {
  const release = JSON.parse(readFileSync(join(releaseDir, 'release.json'), 'utf8')) as Release;
  const parts = release.archiveParts.map((part) => {
    if (!/^data-\d{2}\.json\.gz\.part$/.test(part.name)) throw new Error('Invalid pinned archive part name');
    const bytes = readFileSync(join(releaseDir, part.name));
    if (sha(bytes) !== part.sha256) throw new Error('Pinned archive part hash mismatch');
    return bytes;
  });
  const archive = Buffer.concat(parts);
  if (sha(archive) !== release.archiveSha256) throw new Error('Pinned archive hash mismatch');
  const files = JSON.parse(gunzipSync(archive, { maxOutputLength: 24 * 1024 * 1024 }).toString('utf8')) as Record<string, string>;
  if (Object.keys(files).length !== release.fileCount || Object.entries(files).some(([name, content]) => !safeFile.test(name) || typeof content !== 'string') || aggregate(files) !== release.combinedSha256) {
    throw new Error('Pinned file inventory or combined hash mismatch');
  }
  const meta = JSON.parse(files['meta.json']);
  const complexes = JSON.parse(files['complexes.json']);
  if (meta.pulledAt !== release.date || meta.complexCount !== release.complexCount || meta.caseCount !== release.caseCount || !Array.isArray(complexes) || complexes.length !== release.complexCount || release.fileCount !== release.complexCount + 2) throw new Error('Pinned release counts or date mismatch');
  if (existsSync(outDir)) {
    assertDirectory(outDir, files, release);
    return release;
  }
  mkdirSync(dirname(outDir), { recursive: true });
  const temporary = mkdtempSync(join(dirname(outDir), '.pinned-data-'));
  try {
    mkdirSync(join(temporary, 'buildings'));
    for (const [name, content] of Object.entries(files)) writeFileSync(join(temporary, name), content, { flag: 'wx' });
    assertDirectory(temporary, files, release);
    renameSync(temporary, outDir);
  } finally {
    if (existsSync(temporary)) rmSync(temporary, { force: true, recursive: true });
  }
  return release;
}
