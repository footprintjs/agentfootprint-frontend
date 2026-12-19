import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const pkg = JSON.parse(readFileSync('package.json', 'utf8'));
const [pack] = JSON.parse(execFileSync('npm', ['pack', '--ignore-scripts', '--json']));
assert.equal(pack.name, 'agentfootprint-frontend');
assert.equal(pack.version, pkg.version);
const files = ['package.json', 'README.md', 'LICENSE', 'CHANGELOG.md'];
for (const suffix of ['js', 'mjs', 'js.map', 'mjs.map', 'd.ts', 'd.mts']) {
  files.push('dist/react/index.' + suffix);
}
assert.deepEqual(pack.files.map((file) => file.path).sort(), files.sort());

const dir = mkdtempSync('test/.pack-');
try {
  const root = join(dir, 'node_modules', pack.name);
  mkdirSync(root, { recursive: true });
  execFileSync('tar', ['-xzf', pack.filename, '--strip-components=1', '-C', root]);
  const readme = readFileSync(join(root, 'README.md'), 'utf8');
  const example = readme.match(/```tsx\n([\s\S]+?)\n```/);
  assert.ok(example, 'Missing React quick start');
  const sample = join(dir, 'Chat.tsx');
  writeFileSync(sample, example[1]);
  execFileSync(
    'tsc',
    [
      '--noEmit',
      '--strict',
      '--skipLibCheck',
      '--jsx',
      'react-jsx',
      '--target',
      'es2022',
      '--module',
      'esnext',
      '--moduleResolution',
      'bundler',
      'test/consumer/legacy.ts',
      sample,
    ],
    { stdio: 'inherit' },
  );

  for (const format of ['commonjs', 'module']) {
    const load = format === 'commonjs' ? 'require' : 'await import';
    const source = [
      'const assert = ' + load + "('node:assert/strict');",
      'const { streamRunner, useAgentStream } = ' + load + "('agentfootprint-frontend/react');",
      "assert.equal(typeof streamRunner, 'function');",
      "assert.equal(typeof useAgentStream, 'function');",
    ].join('\n');
    execFileSync(process.execPath, ['--input-type=' + format, '--eval', source], {
      cwd: dir,
      stdio: 'inherit',
    });
  }
  console.log(pack.filename, pack.integrity);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
