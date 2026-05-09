/** Lightweight Octokit mock that records all API calls for assertions. */
export interface OctokitCall {
  method: string;
  args: any;
}

export function createMockOctokit() {
  const calls: OctokitCall[] = [];
  let treeCounter = 0;
  let commitCounter = 0;

  const mock = {
    _calls: calls,

    git: {
      getRef: async (args: any) => {
        calls.push({ method: 'git.getRef', args });
        return { data: { object: { sha: 'abc123base' } } };
      },
      createTree: async (args: any) => {
        calls.push({ method: 'git.createTree', args });
        treeCounter++;
        return { data: { sha: `tree-sha-${treeCounter}` } };
      },
      createCommit: async (args: any) => {
        calls.push({ method: 'git.createCommit', args });
        commitCounter++;
        return { data: { sha: `commit-sha-${commitCounter}` } };
      },
      createRef: async (args: any) => {
        calls.push({ method: 'git.createRef', args });
        return { data: {} };
      },
    },

    repos: {
      getContent: async (args: any) => {
        calls.push({ method: 'repos.getContent', args });
        const fakePkg = JSON.stringify({ name: 'test-repo', dependencies: {} }, null, 2);
        return {
          data: {
            type: 'file',
            sha: 'pkg-sha-1',
            content: Buffer.from(fakePkg).toString('base64'),
          },
        };
      },
    },

    pulls: {
      create: async (args: any) => {
        calls.push({ method: 'pulls.create', args });
        return { data: { number: 42, html_url: 'https://github.com/test/repo/pull/42' } };
      },
    },
  };

  return mock;
}
