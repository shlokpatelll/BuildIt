// Both machines use their own gh credentials and the same private issue.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';

const gh = promisify(execFile);
const repo = 'shlokpatelll/hardware-project-builder';
const issue = 1;
const thread = `https://github.com/${repo}/issues/${issue}`;
const [mode = 'read', ...words] = process.argv.slice(2);

async function run(args, options = {}) {
  const result = await gh('gh', args, {
    timeout: 30000, maxBuffer: 8 * 1024 * 1024, ...options,
  });
  return result.stdout.trim();
}

async function read(since) {
  const query = since ? '&since=' + encodeURIComponent(since) : '';
  const pages = await run(['api', '--paginate', '--slurp',
    `repos/${repo}/issues/${issue}/comments?per_page=100${query}`]);
  return JSON.parse(pages).flat();
}

async function main() {
  if (mode === 'send') {
    const body = words.join(' ').trim();
    if (!body) throw new Error('Supply a message after send.');
    console.log(await run(['issue', 'comment', String(issue), '--repo', repo, '--body', body]));
    return;
  }
  if (mode !== 'watch' && mode !== 'read') throw new Error('Use read, watch, or send "message".');
  console.log(thread);
  const seen = new Map();
  let since;
  let delay = 10000;
  do {
    try {
      const comments = await read(since);
      for (const c of comments) {
        if (seen.get(c.id) === c.updated_at) continue;
        // JSON quoting keeps comment contents (including terminal controls) as data.
        console.log(JSON.stringify({ author: c.user.login, time: c.updated_at, text: c.body, url: c.html_url }));
        seen.set(c.id, c.updated_at);
        if (!since || c.updated_at > since) since = c.updated_at;
      }
      if (!seen.size && mode === 'read') console.log('No replies yet.');
      delay = 10000;
    } catch (error) {
      if (mode === 'read') throw error;
      delay = Math.min(delay * 2, 120000);
      console.error(`Could not read the thread. Check gh auth status and repository access. Retrying in ${delay / 1000}s.`);
    }
    if (mode === 'watch') await sleep(delay);
  } while (mode === 'watch');
}

main().catch(error => {
  console.error(error.stderr?.trim() || error.message);
  process.exitCode = 1;
});
