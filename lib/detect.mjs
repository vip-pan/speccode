// 纯分支定位模块:运行时 trunk 名解析。
// Runtime trunk-name resolution — the single source for the default branch
// (config no longer carries it). Local git only: `git remote show` would hit
// the network. Chain: origin/HEAD → local main → local master → "main".
export function resolveDefaultBranch(runGit) {
  const head = runGit(['symbolic-ref', '--short', 'refs/remotes/origin/HEAD'], { allowFail: true });
  if (head.code === 0) {
    const name = head.stdout.trim().replace(/^origin\//, '');
    if (name) return { branch: name, source: 'remote-head' };
  }
  for (const name of ['main', 'master']) {
    if (runGit(['rev-parse', '--verify', '--quiet', `refs/heads/${name}`], { allowFail: true }).code === 0) {
      return { branch: name, source: name === 'main' ? 'fallback-main' : 'fallback-master' };
    }
  }
  return { branch: 'main', source: 'last-resort' };
}
