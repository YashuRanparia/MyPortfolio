// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import AdminNav from '../src/app/admin/AdminNav';
import SortableNodes from '../src/app/admin/nodes/[hub]/sortable-list';
import LivePreview from '../src/components/LivePreview';

const nav = vi.hoisted(() => ({ path: '/admin' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.path }));
const reorder = vi.hoisted(() => vi.fn());
vi.mock('../src/lib/admin-actions', () => ({ reorderNodes: reorder }));

beforeEach(() => { nav.path = '/admin'; reorder.mockReset(); });
afterEach(cleanup);

describe('AdminNav', () => {
  const groups = [{ label: 'Content', items: [{ href: '/admin/nodes/work', label: 'Experience', color: '#6fd39a', count: 3 }, { href: '/admin/nodes/skills', label: 'Skills', count: 0 }] }, { label: 'Site', items: [{ href: '/admin/settings', label: 'Settings' }] }];
  it('marks only the current page', () => {
    nav.path = '/admin/nodes/work';
    render(<AdminNav groups={groups} />);
    expect(screen.getByRole('link', { name: /Experience/ }).getAttribute('aria-current')).toBe('page');
    expect(screen.getByRole('link', { name: /Skills/ }).hasAttribute('aria-current')).toBe(false);
    expect(screen.getByRole('link', { name: /Settings/ }).hasAttribute('aria-current')).toBe(false);
  });
  it('marks nothing on a page outside the list', () => {
    nav.path = '/admin';
    render(<AdminNav groups={groups} />);
    expect(document.querySelectorAll('[aria-current]')).toHaveLength(0);
  });
  it('shows counts (including 0), colour dots and group labels', () => {
    render(<AdminNav groups={groups} />);
    expect(screen.getByText('3')).toBeTruthy();
    expect(screen.getByText('0')).toBeTruthy();
    expect(document.querySelectorAll('nav a i')).toHaveLength(1); // only items with a colour
    expect(screen.getByText('Content')).toBeTruthy();
  });
  it('renders with no groups', () => { render(<AdminNav groups={[]} />); expect(screen.getByRole('navigation')).toBeTruthy(); });
});

describe('entry filter in long lists', () => {
  const cards = (n: number) => Array.from({ length: n }, (_, i) => <details key={i} data-id={i + 1}><summary>Card {['Alpha', 'Beta', 'Gamma', 'Delta', 'Eps', 'Zeta', 'Eta', 'Theta'][i % 8]} {i}</summary><textarea defaultValue={i === 3 ? 'hidden-needle' : ''} /></details>);
  const visible = () => [...document.querySelectorAll<HTMLElement>('[data-id]')].filter((e) => !e.hidden).length;
  const type = (v: string) => fireEvent.change(screen.getByLabelText('Filter entries'), { target: { value: v } });

  it('appears only when there are more than 6 entries', () => {
    render(<SortableNodes hub="work">{cards(6)}</SortableNodes>);
    expect(screen.queryByLabelText('Filter entries')).toBeNull();
    cleanup(); render(<SortableNodes hub="work">{cards(7)}</SortableNodes>);
    expect(screen.getByLabelText('Filter entries')).toBeTruthy();
  });
  it('hides non-matching cards case-insensitively and restores them when cleared', () => {
    render(<SortableNodes hub="work">{cards(8)}</SortableNodes>);
    type('GAMMA'); expect(visible()).toBe(1);
    type('card'); expect(visible()).toBe(8);
    type(''); expect(visible()).toBe(8);
  });
  it('trims whitespace and handles no matches', () => {
    render(<SortableNodes hub="work">{cards(8)}</SortableNodes>);
    type('  beta  '); expect(visible()).toBe(1);
    type('zzz-nothing'); expect(visible()).toBe(0);
    type(''); expect(visible()).toBe(8);
  });
  it('also searches inside the editor fields, not only titles', () => {
    render(<SortableNodes hub="work">{cards(8)}</SortableNodes>);
    type('hidden-needle'); expect(visible()).toBe(1);
  });
  it('treats regex characters literally', () => {
    render(<SortableNodes hub="work">{cards(8)}</SortableNodes>);
    expect(() => type('.*[')).not.toThrow(); expect(visible()).toBe(0);
  });
  it('filtering never saves a new order', () => {
    render(<SortableNodes hub="work">{cards(8)}</SortableNodes>);
    type('beta'); type('');
    expect(reorder).not.toHaveBeenCalled();
  });
  it('handles an empty list and a single child', () => {
    render(<SortableNodes hub="work">{[]}</SortableNodes>); cleanup();
    render(<SortableNodes hub="work">{cards(1)}</SortableNodes>);
    expect(visible()).toBe(1);
  });
});

describe('live preview', () => {
  it('exposes the section so the preview can be styled per section', () => {
    render(<form><input name="title" defaultValue="9.54" /><LivePreview color="#abcdef" hub="education" /></form>);
    expect(document.querySelector('.preview')!.getAttribute('data-hub')).toBe('education');
  });
});

