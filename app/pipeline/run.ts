import { buildData } from './build';
import { ensurePinnedData } from './pinnedData';

const OUT_DIR = 'public/data';
const ifMissing = process.argv.includes('--if-missing');

async function main() {
  if (ifMissing) {
    const release = ensurePinnedData(OUT_DIR);
    console.log(`Verified pinned snapshot ${release.date}: ${release.fileCount} files, ${release.complexCount} complexes, ${release.caseCount} complaints, SHA256 ${release.combinedSha256}`);
    return;
  }
  const started = Date.now();
  const meta = await buildData(OUT_DIR, new Date());
  console.log(`Wrote ${meta.complexCount} complexes to ${OUT_DIR} in ${Math.round((Date.now() - started) / 1000)}s`);
  console.log(JSON.stringify(meta));
}

main().catch((error: unknown) => {
  console.error(error);
  process.exit(1);
});
