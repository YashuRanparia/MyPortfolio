// Starter content for the Morph design. Seeded into an empty database, or over untouched placeholder
// content with `npm run seed -- --reseed-content`. Everything here is editable later from /admin.
import type { Hub } from '../src/db/schema';

type N = { hub: Hub; title: string; summary?: string; body?: string; url?: string; tags?: string[] };

export const SETTINGS = {
  siteName: 'Yashu Ranparia',
  role: 'AI / Python Developer · India',
  tagline: 'I build the backend systems behind modern apps: *secure*, *intelligent* and *reliable* by design.',
};

export const NODES: N[] = [
  { hub: 'about', title: 'Intro', summary: 'I design and build the backend systems behind products, taking an idea from first sketch to a dependable production service.',
    body: "I'm a software engineer at **Simform Solutions**, working on multi-tenant APIs, secure authentication, data pipelines and AI-powered tooling. I focus on the behind-the-scenes work that users rarely see but always depend on." },
  { hub: 'about', title: 'Outside work', body: 'Outside work I build and ship my own products, such as [Biodhara](https://biodhara.app), and open-source tools for other developers. I care most about security, reliability and data integrity.' },

  { hub: 'highlights', title: '35–50', summary: 'users of the planning platform I secured' },
  { hub: 'highlights', title: '30+', summary: 'REST endpoints delivered' },
  { hub: 'highlights', title: '40–50', summary: 'diverged migrations reconciled with no data loss' },

  { hub: 'work', title: 'Software Engineer — AI & Backend', summary: 'Simform Solutions · Jan 2025 → now',
    body: `### Evergen IRM

> Secure single sign-on, role-based access and a full audit history for an enterprise planning platform used by 35–50 people.

Designed and built the secure API layer between a web application and its data warehouse, to strict privacy requirements. The service also consolidates data from Smartsheet, ADP and Excel while preserving full change history.

- Microsoft Entra ID single sign-on with server-side sessions.
- Fine-grained, auditable access control using Entra App Roles validated against a seeded role table, enforced independently of the frontend.
- Layered API → service → repository architecture with swappable Snowflake adapters, exposing 30+ REST endpoints.
- Slowly changing dimension (SCD2) versioning with dlt (valid_from / valid_to), giving a complete, queryable history with no overwrites or deletes.
- Approved writebacks queued on Azure Service Bus with retries and dead-letter handling.

\`FastAPI\` \`Snowflake\` \`dlt\` \`Azure Service Bus\`

### SimShow Teams Bot

> A bot that joins Microsoft Teams meetings and delivers transcripts and AI-generated summaries.

The bot monitors a user's calendar, joins scheduled calls, and returns a transcript and an AI-written summary as a PDF. I made scheduling idempotent so a meeting never gets two bots, ensured recurring meetings keep being joined, and reduced the permissions the app requires.

- Idempotent scheduler with per-event row-claim locking, change-aware re-dispatch and calendarView-based classification.
- Moved authentication from tenant-wide application permissions to delegated Device Code Flow (MSAL), with automatic token refresh and failure recovery.

\`FastAPI\` \`Celery\` \`LangChain\` \`MS Graph\` \`Azure Speech\`

### Smartsheets

> Closed data-exposure gaps in the query layer and reconciled 40–50 diverged migrations with no data loss.

A commercial spreadsheet-style database product. I identified read paths where search could return data a user should not see, and repaired its migration history so the product could safely track its open-source upstream.

- Audited the query layer and enforced the permission engine on every read path, including global search and team-subject filters.
- Realigned 40–50 diverged Django migrations (backup → revert → realign → reapply) and released the fix in two phases.

\`Django\` \`DRF\` \`PostgreSQL\` \`Vue / Nuxt\`` },
  { hub: 'work', title: 'Data Science Intern', summary: 'Cloud Express Solutions · Jul – Sep 2024', body: 'Built the data-collection component of a reinforcement-learning pipeline that adapts a website based on how visitors interact with it.' },
  { hub: 'work', title: 'Data Science Intern', summary: 'Celebal Technologies · May – Jul 2024', body: 'Built a foundation in Python and OOP, NumPy, Pandas and Matplotlib, and practised data visualisation in Python and R.' },

  { hub: 'projects', title: 'Biodhara', summary: 'A web app that lets families create a print-ready marriage biodata in minutes.', url: 'https://biodhara.app', tags: ['Next.js', 'FastAPI', 'PostgreSQL', 'Redis', 'Docker'],
    body: `Users complete a guided form, choose from 6+ designs and download a print-ready PDF. Authentication is hardened and abuse is rate-limited automatically.

- httpOnly-cookie access tokens with rotating, reuse-detecting refresh tokens hashed in Postgres, replacing a localStorage JWT that was exposed to XSS.
- Backend-mediated Google sign-in (Authorization Code + PKCE), so no OAuth secret reaches the browser.
- Layered Redis rate limiting, signed-URL image storage on S3/R2, and PDF export with Playwright and Chromium.` },
  { hub: 'projects', title: 'pydantic-env-manager', summary: "An open-source Python package that keeps .env files in sync with typed settings.", url: 'https://pypi.org/project/pydantic-env-manager/', tags: ['Python', 'Pydantic v2', 'pytest', 'hatchling'],
    body: `Configuration files tend to drift out of sync with the code. This package keeps \`.env.example\` and \`.env\` aligned with a Pydantic settings class, without overwriting values or exposing secrets.

- Append-only, idempotent, atomic merges, so existing values are never overwritten.
- CI-friendly drift check that exits non-zero and writes nothing.` },

  { hub: 'skills', title: 'Languages', summary: 'Core programming languages', tags: ['Python', 'SQL'] },
  { hub: 'skills', title: 'AI', summary: 'LLM applications and agents', tags: ['LangChain', 'LangGraph', 'LangSmith', 'Azure OpenAI API', 'pgvector', 'MCP'] },
  { hub: 'skills', title: 'Backend', summary: 'Services and APIs', tags: ['FastAPI', 'Django', 'Django REST Framework', 'Asynchronous I/O', 'REST API design', 'RBAC', 'OAuth2'] },
  { hub: 'skills', title: 'Data & cloud', summary: 'Data platforms, pipelines and infrastructure', tags: ['Snowflake', 'Snowpark Container Services', 'PostgreSQL', 'Redis', 'dlt', 'Celery', 'SQLAlchemy', 'Alembic', 'Docker', 'Azure Container Apps', 'Azure Service Bus', 'Azure Blob Storage'] },
  { hub: 'skills', title: 'Frontend', summary: 'Working knowledge', tags: ['React', 'Vue'] },

  { hub: 'education', title: '9.54', summary: 'B.Tech, Computer Science & Engineering', body: 'Chandubhai S. Patel Institute of Technology · 2025 · CGPA (out of 10)' },
  { hub: 'education', title: '500+', summary: 'Competitive programming problems solved', body: 'CodeChef 2★ (1536) · LeetCode · Codeforces (1038)' },
  { hub: 'education', title: '2023', summary: 'NPTEL certification', body: 'Data Structures and Algorithms using Python' },

  { hub: 'contact', title: 'Email', summary: 'yashuranparia136@gmail.com', url: 'mailto:yashuranparia136@gmail.com' },
  { hub: 'contact', title: 'LinkedIn', summary: 'in/yashuranparia', url: 'https://in.linkedin.com/in/yashuranparia' },
  { hub: 'contact', title: 'GitHub', summary: 'YashuRanparia', url: 'https://github.com/YashuRanparia' },
];
