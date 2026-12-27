import fs from 'node:fs/promises';
import path from 'node:path';
import { analyzeAndFixModZip } from '../src/core/fixer/modFixer';
import { exportBundleToUint8Array } from '../src/core/generators/modGenerator';

async function main() {
  const inputPath = process.argv[2];
  const outputPath = process.argv[3];

  if (!inputPath) {
    console.error('Usage: npm run fix-mod -- <broken.zip> [output_fixed.zip]');
    process.exit(1);
  }

  const rawBytes = await fs.readFile(inputPath);
  const report = await analyzeAndFixModZip(rawBytes);

  console.log(`[Item Forge CLI] Mod: ${report.modId}`);
  console.log(`  Before: ${report.beforeIssues.length} issues`);
  console.log(`  Patches applied: ${report.changes.length}`);
  console.log(`  After: ${report.afterIssues.length} issues`);

  if (report.afterIssues.length > 0) {
    for (const issue of report.afterIssues) {
      console.warn(`  - [${issue.severity}] ${issue.file}: ${issue.message}`);
    }
  }

  const outTarget =
    outputPath ||
    path.join(
      path.dirname(inputPath),
      `${path.basename(inputPath, '.zip')}_fixed.zip`,
    );

  const fixedZipBytes = await exportBundleToUint8Array(report.fixedFiles, report.binaryAssets);
  await fs.writeFile(outTarget, fixedZipBytes);
  console.log(`  Saved fixed mod to: ${outTarget}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
