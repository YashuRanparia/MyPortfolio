import { vi } from 'vitest';

// Framework seams are mocked once for every test file; the db mock is lazy (only built if a file imports src/db).
vi.mock('next/headers', async () => {
  const n = await import('./helpers/next');
  return { cookies: async () => n.cookieStore, headers: async () => n.headerStore };
});
vi.mock('next/navigation', async () => {
  const n = await import('./helpers/next');
  return {
    redirect: (url: string) => { throw new n.RedirectError(url); },
    notFound: () => { throw new Error('NEXT_NOT_FOUND'); },
    usePathname: () => '/admin',
  };
});
vi.mock('next/cache', async () => {
  const n = await import('./helpers/next');
  return { revalidatePath: (p: string) => void n.revalidated.push(p) };
});
vi.mock('../src/db', async () => ({ db: await (await import('./helpers/testdb')).makeDb() }));
