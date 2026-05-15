import { readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const Module = require('node:module') as typeof import('node:module') & {
  _load: typeof import('node:module').Module._load;
};
const originalLoad = Module._load;

Module._load = function patchedLoad(request, parent, isMain) {
  if (request === 'server-only') {
    return {};
  }

  return originalLoad.call(this, request, parent, isMain);
};

async function collectTestFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const fullPath = join(dir, entry.name);

      if (entry.isDirectory()) {
        return collectTestFiles(fullPath);
      }

      return /\.test\.(ts|tsx)$/.test(entry.name) ? [fullPath] : [];
    }),
  );

  return files.flat();
}

async function main() {
  const root = process.cwd();
  const testFiles = (await collectTestFiles(join(root, 'src'))).sort((left, right) =>
    left.localeCompare(right),
  );

  if (testFiles.length === 0) {
    console.log('No test files found.');
    return;
  }

  for (const file of testFiles) {
    console.log(`Running ${relative(root, file)}`);
    await import(pathToFileURL(file).href);
  }

  console.log(`Passed ${testFiles.length} test files.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
