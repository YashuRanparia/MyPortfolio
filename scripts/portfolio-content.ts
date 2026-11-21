// Starter content for the Morph design. Seeded into an empty database, or over untouched placeholder
// content with `npm run seed -- --reseed-content`. Everything here is editable later from /admin.
import type { Hub } from '../src/db/schema';

type N = { hub: Hub; title: string; summary?: string; body?: string; url?: string; tags?: string[] };

export const SETTINGS = {
  siteName: 'Yashu Ranparia',
  role: 'AI / Python Developer · India',
  tagline: 'I build the invisible parts of apps — the *secure*, *smart* and *reliable* parts — so everything you see just works.',
};

export const NODES: N[] = [
  { hub: 'about', title: 'Intro', summary: 'I design the hidden machinery of apps — taking a vague idea all the way to a live, dependable product.',
    body: "When you sign in, get a meeting summary, or download a PDF, a lot happens behind the scenes. I'm a software engineer at **Simform Solutions** who designs that machinery: multi-tenant APIs, secure sign-in and data pipelines, and AI-powered tooling." },
  { hub: 'about', title: 'Outside work', body: 'Outside work I ship my own products (like [Biodhara](https://biodhara.app)) and free tools for other developers. I care about the unglamorous things that earn trust: safety, reliability, and never losing anyone\'s data.' },

  { hub: 'highlights', title: '35–50', summary: 'people whose daily tool I keep secure' },
  { hub: 'highlights', title: '30+', summary: 'backend endpoints shipped' },
  { hub: 'highlights', title: '40–50', summary: 'tangled files repaired, zero data lost' },

  { hub: 'work', title: 'Software Engineer — AI & Backend', summary: 'Simform Solutions · Jan 2025 → now',
    body: `### Evergen IRM

> Locked the front door of a planning tool for 35–50 people — and kept a perfect history of every change.

The only secure path between a web app and its data, built to healthcare-grade privacy standards. It also gathers information from Smartsheet, ADP and Excel into one place without ever overwriting the past.

- Microsoft Entra ID single sign-on with server-side sessions.
- Fine-grained access as Entra App Roles validated against a seeded role table: auditable and independent of the frontend.
- Layered API → service → repository → DB with swappable Snowflake adapters: 30+ REST endpoints.
- dlt SCD2 versioning (valid_from / valid_to): full, queryable history, nothing overwritten or deleted.
- Approved writebacks queued on Azure Service Bus with retry and dead-letter handling.

\`FastAPI\` \`Snowflake\` \`dlt\` \`Azure Service Bus\`

### SimShow Teams Bot

> A bot that attends your meetings and hands you the notes.

It watches your calendar, joins calls, and returns a transcript plus an AI-written summary as a PDF. I made sure it never double-books a bot and keeps joining recurring meetings, with much narrower permissions.

- Idempotent scheduler: per-event row-claim locking, change-aware re-dispatch, calendarView-based classification.
- Moved auth from tenant-wide app permissions to delegated Device Code Flow (MSAL) with automatic token refresh and failure-aware recovery.

\`FastAPI\` \`Celery\` \`LangChain\` \`MS Graph\` \`Azure Speech\`

### Smartsheets

> Closed data-leak gaps and repaired 40–50 tangled files, without losing a single record.

A commercial spreadsheet-style database product. I found places where search could show data people shouldn't see, then untangled its update history so it could safely keep pace with its open-source base.

- Audited the query layer and enforced the permission engine at every read path (global search, team-subject filters).
- Realigned 40–50 diverged Django migrations: backup → revert → realign → reapply, released in two phases.

\`Django\` \`DRF\` \`PostgreSQL\` \`Vue / Nuxt\`` },
  { hub: 'work', title: 'Data Science Intern', summary: 'Cloud Express Solutions · Jul – Sep 2024', body: 'Built the part of a self-learning website system that watches how visitors interact, so the site can adapt to what engages them (the data-collector for a reinforcement-learning-driven adaptation pipeline).' },
  { hub: 'work', title: 'Data Science Intern', summary: 'Celebal Technologies · May – Jul 2024', body: 'Learned the foundations: Python and OOP, NumPy, Pandas, Matplotlib, and turning numbers into clear charts, including in R.' },

  { hub: 'projects', title: 'Biodhara', summary: 'Families create a polished marriage biodata in minutes.', url: 'https://biodhara.app', tags: ['Next.js', 'FastAPI', 'PostgreSQL', 'Redis', 'Docker'],
    body: `Fill a friendly form, choose from 6+ designs, download a print-ready PDF. Sign-in is hardened, and abuse is blocked automatically.

- httpOnly-cookie access tokens + rotating, reuse-detecting refresh tokens hashed in Postgres, replacing an XSS-stealable localStorage JWT.
- Backend-mediated Google sign-in (Auth Code + PKCE): no OAuth secret reaches the browser.
- Layered Redis rate limiting, S3/R2 signed-URL images, Playwright/Chromium PDF export.` },
  { hub: 'projects', title: 'pydantic-env-manager', summary: "A free tool that stops developers' settings files drifting apart.", url: 'https://pypi.org/project/pydantic-env-manager/', tags: ['Python', 'Pydantic v2', 'pytest', 'hatchling'],
    body: `Apps keep settings in files that quietly go out of sync. This keeps \`.env.example\` and \`.env\` matched with a Pydantic settings class, safely and without exposing secrets.

- Append-only, idempotent, atomic merges: no overwrites, no data loss.
- CI-ready drift-check that exits non-zero without writing any file.` },

  { hub: 'skills', title: 'Languages', summary: 'How I talk to computers', tags: ['Python', 'SQL'] },
  { hub: 'skills', title: 'AI', summary: 'Giving software a brain', tags: ['LangChain', 'LangGraph', 'LangSmith', 'Azure OpenAI API', 'pgvector', 'MCP'] },
  { hub: 'skills', title: 'Backend', summary: 'What I build services with', tags: ['FastAPI', 'Django', 'Django REST Framework', 'async I/O', 'REST API design', 'RBAC', 'OAuth2'] },
  { hub: 'skills', title: 'Data & cloud', summary: 'Where data lives and how it travels', tags: ['Snowflake', 'Snowpark Container Services', 'PostgreSQL', 'Redis', 'dlt', 'Celery', 'SQLAlchemy', 'Alembic', 'Docker', 'Azure Container Apps', 'Azure Service Bus', 'Azure Blob Storage'] },
  { hub: 'skills', title: 'Frontend', summary: 'Comfortable, not my main job', tags: ['React', 'Vue'] },

  { hub: 'education', title: '9.54', summary: 'BTech, Computer Science & Engineering', body: 'Chandubhai S. Patel Institute of Technology · 2025 · CGPA' },
  { hub: 'education', title: '500+', summary: 'Problems solved', body: 'CodeChef 2★ (1536) · LeetCode · CodeForces (1038)' },
  { hub: 'education', title: '2023', summary: 'NPTEL certified', body: 'Data Structures & Algorithms using Python' },

  { hub: 'contact', title: 'Email', summary: 'yashuranparia136@gmail.com', url: 'mailto:yashuranparia136@gmail.com' },
  { hub: 'contact', title: 'LinkedIn', summary: 'in/yashuranparia', url: 'https://in.linkedin.com/in/yashuranparia' },
  { hub: 'contact', title: 'GitHub', summary: 'YashuRanparia', url: 'https://github.com/YashuRanparia' },
];
