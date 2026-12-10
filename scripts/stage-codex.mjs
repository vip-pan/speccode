import { cpSync, lstatSync, mkdirSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
const sharedDirs = ['skills', 'references', 'bin', 'lib'];
const previewSkills = ['creating-feature', 'creating-worktree', 'finishing-worktree', 'finishing-feature', 'status', 'reset', 'testing'];

function stage(target) {
  const absolute = resolve(target);
  // Match the actual on-disk casing of the parent on case-insensitive filesystems.
  const destination = join(realpathSync.native(dirname(absolute)), basename(absolute));
  for (const name of [...sharedDirs, '.codex-plugin']) {
    const input = realpathSync.native(join(root, name));
    if (destination.startsWith(input + sep)) throw new Error('destination cannot be inside plugin source directories');
  }
  // Reserve the directory without merging into or overwriting anything the caller owns.
  mkdirSync(destination);
  const plugin = join(destination, 'plugins', 'speccode');
  mkdirSync(join(plugin, '.codex-plugin'), { recursive: true });
  for (const name of [...sharedDirs, 'package.json', 'LICENSE', '.codex-plugin/plugin.json', '.codex-plugin/worktree.mjs']) {
    cpSync(join(root, name), join(plugin, name), {
      recursive: true,
      filter: (source) => {
        const stat = lstatSync(source);
        return stat.isDirectory() || stat.isFile();
      },
    });
  }
  for (const skill of previewSkills) {
    writeFileSync(join(plugin, 'skills', skill, 'SKILL.md'), [
      '---',
      'name: ' + skill,
      'description: "Unavailable in the Codex preview. Explain this limitation when requested."',
      '---',
      '',
      'This workflow is unavailable in the Codex preview until Codex worktree lifecycle support is implemented.',
      'Tell the user and stop. Do not run the shared workflow, change Git state, or clean up worktrees as a fallback.',
      '',
    ].join('\n'));
  }
  // Publish the marketplace manifest last; a failed copy must not expose a partial plugin.
  const marketplaceDir = join(destination, '.agents', 'plugins');
  mkdirSync(marketplaceDir, { recursive: true });
  writeFileSync(join(marketplaceDir, 'marketplace.json'), JSON.stringify({
    name: 'speccode-local',
    plugins: [{ name: 'speccode', source: { source: 'local', path: './plugins/speccode' } }],
  }, null, 2) + '\n', { flag: 'wx' });
  return destination;
}

try {
  const [target, ...extra] = process.argv.slice(2);
  if (!target || extra.length) throw new Error('usage: stage-codex.mjs <new-marketplace-dir>');
  console.log(stage(target));
} catch (error) {
  console.error(error.code === 'EEXIST' ? 'destination already exists; use a new directory' : error.message);
  process.exitCode = 1;
}
