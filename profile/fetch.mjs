// Reads public GitHub data into profile/data/github.json
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';

const token = process.env.GITHUB_TOKEN;
if (!token) { console.log('No GITHUB_TOKEN, skipping fetch.'); process.exit(0); }
const dir = new URL('.', import.meta.url);
const { username: login } = JSON.parse(readFileSync(new URL('config.json', dir)));
const headers = { authorization: `bearer ${token}`, 'user-agent': 'profile-cards', accept: 'application/vnd.github+json' };

const get = async (url, init) => {
  const r = await fetch('https://api.github.com' + url, { headers, ...init });
  const j = await r.json();
  if (!r.ok || j.errors) throw new Error(`${url}: ${JSON.stringify(j.errors ?? j.message)}`);
  return j;
};

const query = `query($login:String!){ user(login:$login){
  pullRequests{totalCount} issues{totalCount} followers{totalCount}
  contributionsCollection{contributionCalendar{totalContributions weeks{contributionDays{date contributionCount contributionLevel}}}}
  repositories(first:100,ownerAffiliations:OWNER,privacy:PUBLIC,orderBy:{field:PUSHED_AT,direction:DESC}){
    totalCount nodes{name isFork stargazerCount languages(first:20){edges{size node{name}}}}}
}}`;
const { data: { user: u } } = await get('/graphql', { method: 'POST', body: JSON.stringify({ query, variables: { login } }) });
const commits = (await get(`/search/commits?q=author:${login}&per_page=1`)).total_count;

const LEVEL = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };
const cal = u.contributionsCollection.contributionCalendar;
const out = {
  commits, prs: u.pullRequests.totalCount, issues: u.issues.totalCount, followers: u.followers.totalCount,
  stars: u.repositories.nodes.reduce((a, r) => a + r.stargazerCount, 0),
  repos: u.repositories.totalCount,
  contributions: cal.totalContributions,
  days: cal.weeks.flatMap(w => w.contributionDays).map(d => [d.date, d.contributionCount, LEVEL[d.contributionLevel]]),
  // bytes per language, per own repo (forks and this profile repo left out)
  languages: u.repositories.nodes.filter(r => !r.isFork && r.name !== login)
    .map(r => Object.fromEntries(r.languages.edges.map(e => [e.node.name, e.size]))),
};
mkdirSync(new URL('data/', dir), { recursive: true });
writeFileSync(new URL('data/github.json', dir), JSON.stringify(out));
console.log('Saved profile/data/github.json');
