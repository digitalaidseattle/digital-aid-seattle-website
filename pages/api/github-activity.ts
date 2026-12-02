/**
* github-activity.ts
* 
* serverless function returning GitHub activity for a venture
* 
* @2026 Digital Aid Seattle
*/

import { VercelRequest, VercelResponse } from '@vercel/node';

const ORG = 'digitalaidseattle';
const GH = 'https://api.github.com';
const OK_CACHE = 'public, s-maxage=86400, stale-while-revalidate=604800, stale-if-error=604800';

export type GitHubActivity = {
  repo: string;
  url: string;
  codeChanges: number;
  monthly: { month: string; count: number }[];
  lastCodeChange: string | null;
  languages: string[];
};

type Repo = { name: string; default_branch: string; fork: boolean; archived: boolean };
type Issue = { closed_at: string };

const ghHeaders = (): Record<string, string> => {
  const h: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'das-website',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (process.env.GITHUB_TOKEN) h.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  return h;
};

async function gh<T>(url: string): Promise<T> {
  const r = await fetch(url, { headers: ghHeaders() });
  if (!r.ok) throw new Error(`github ${r.status}`);
  return r.json() as Promise<T>;
}

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? '';

let repoCache: { at: number; repos: Repo[] } | undefined;

async function orgRepos(): Promise<Repo[]> {
  if (!repoCache || Date.now() - repoCache.at > 3600_000) {
    const repos = (await gh<Repo[]>(`${GH}/orgs/${ORG}/repos?type=public&per_page=100`))
      .filter((r) => !r.fork && !r.archived);
    repoCache = { at: Date.now(), repos };
  }
  return repoCache.repos;
}

function parseRepoParam(param: string): string {
  const path = param.trim().split(/[?#]/)[0].replace(/^(https?:\/\/)?(www\.)?(github\.com\/)?/i, '');
  const parts = path.split('/').filter(Boolean);
  const name = parts[0]?.toLowerCase() === ORG ? parts[1] : parts[0];
  return (name ?? '').replace(/\.git$/i, '').toLowerCase();
}

function pickRepo(name: string, repoParam: string, repos: Repo[]): Repo | undefined {
  if (repoParam.trim()) {
    const wanted = parseRepoParam(repoParam);
    return repos.find((r) => r.name.toLowerCase() === wanted);
  }
  const slug = name.toLowerCase().replace(/\([^)]*\)/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  return repos
    .filter((r) => slug === r.name || slug.startsWith(`${r.name}-`))
    .sort((a, b) => b.name.length - a.name.length)[0];
}

function lastMonths(n: number): string[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - (n - 1 - i), 1));
    return d.toISOString().slice(0, 7);
  });
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: `Method not allowed: ${req.method}` });
  }
  try {
    const repo = pickRepo(first(req.query.name), first(req.query.repo), await orgRepos());
    res.setHeader('Cache-Control', OK_CACHE);
    if (!repo) return res.status(200).json({});

    const since = `${lastMonths(6)[0]}-01`;
    const q = `repo:${ORG}/${repo.name} is:pr is:merged merged:>=${since} -head:dev -head:qa -head:staging -head:main -author:app/dependabot`;
    const searchUrl = (page: number) =>
      `${GH}/search/issues?${new URLSearchParams({ q, per_page: '100', sort: 'updated', order: 'desc', page: String(page) })}`;

    const [firstPage, langs] = await Promise.all([
      gh<{ total_count: number; items: Issue[] }>(searchUrl(1)),
      gh<Record<string, number>>(`${GH}/repos/${ORG}/${repo.name}/languages`),
    ]);
    const items = [...firstPage.items];
    const pages = Math.min(10, Math.ceil(firstPage.total_count / 100));
    for (let p = 2; p <= pages; p++) {
      items.push(...(await gh<{ items: Issue[] }>(searchUrl(p))).items);
    }

    const counts: Record<string, number> = {};
    items.forEach((i) => { const m = i.closed_at.slice(0, 7); counts[m] = (counts[m] ?? 0) + 1; });
    const body: GitHubActivity = {
      repo: repo.name,
      url: `https://github.com/${ORG}/${repo.name}`,
      codeChanges: firstPage.total_count,
      monthly: lastMonths(6).map((month) => ({ month, count: counts[month] ?? 0 })),
      lastCodeChange: items.map((i) => i.closed_at).sort().pop() ?? null,
      languages: Object.entries(langs).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([n]) => n),
    };
    return res.status(200).json(body);
  } catch {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(502).json({ error: 'github' });
  }
}
