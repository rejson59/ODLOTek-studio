import fs from 'node:fs';
import path from 'node:path';

/** Resolve an audit output path while keeping destructive cleanup inside tmp/motion-audits. */
export function resolveAuditOutput(rawOutput, episodeKey, cwd = process.cwd()) {
  const outputRoot = path.resolve(cwd, 'tmp', 'motion-audits');
  const output = rawOutput
    ? path.isAbsolute(rawOutput)
      ? path.resolve(rawOutput)
      : path.resolve(outputRoot, rawOutput)
    : path.resolve(outputRoot, `${episodeKey}-motion-audit`);

  if (output === outputRoot || !output.startsWith(`${outputRoot}${path.sep}`)) {
    throw new Error(`Niebezpieczna ścieżka --out. Wyniki audytu muszą być wewnątrz: ${outputRoot}`);
  }

  // Refuse symlinked path components so a seemingly safe child cannot redirect cleanup elsewhere.
  const relative = path.relative(path.resolve(cwd), output);
  let current = path.resolve(cwd);
  for (const segment of relative.split(path.sep).filter(Boolean)) {
    current = path.join(current, segment);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) {
        throw new Error(`Ścieżka audytu nie może przechodzić przez dowiązanie symboliczne: ${current}`);
      }
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }

  return output;
}
