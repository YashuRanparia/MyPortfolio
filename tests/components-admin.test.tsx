// @vitest-environment jsdom
import { act, cleanup, createEvent, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Login from '../src/app/admin/login/page';
import { MsgForm } from '../src/app/admin/security/forms';
import ErrorPage from '../src/app/error';
import LivePreview from '../src/components/LivePreview';
import Sortable from '../src/components/Sortable';

const loginAction = vi.fn();
vi.mock('../src/app/admin/login/actions', () => ({ login: (...a: unknown[]) => loginAction(...a) }));

afterEach(() => { cleanup(); vi.useRealTimers(); loginAction.mockReset(); });

describe('Login page', () => {
  it('renders the three fields and a submit button', () => {
    render(<Login />);
    expect(screen.getByLabelText('Email')).toBeTruthy();
    expect(screen.getByLabelText('Password')).toBeTruthy();
    expect(screen.getByLabelText(/Authenticator code/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy();
  });
  it('requires email and password but not the code', () => {
    render(<Login />);
    expect((screen.getByLabelText('Email') as HTMLInputElement).required).toBe(true);
    expect((screen.getByLabelText('Password') as HTMLInputElement).required).toBe(true);
    expect((screen.getByLabelText(/Authenticator code/) as HTMLInputElement).required).toBe(false);
  });
  it('shows the error returned by the action in an alert', async () => {
    loginAction.mockResolvedValue('Invalid email or password.');
    const u = userEvent.setup();
    render(<Login />);
    await u.type(screen.getByLabelText('Email'), 'a@b.co');
    await u.type(screen.getByLabelText('Password'), 'pw');
    await u.click(screen.getByRole('button', { name: 'Sign in' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Invalid email or password.');
    expect(loginAction.mock.calls[0][1].get('email')).toBe('a@b.co');
  });
});

describe('MsgForm', () => {
  const setup = (result: unknown) => {
    const action = vi.fn().mockResolvedValue(result);
    render(<MsgForm action={action} submit="Go"><input name="x" defaultValue="1" /></MsgForm>);
    return action;
  };
  it('shows nothing before submission', () => { setup(null); expect(screen.queryByRole('alert')).toBeNull(); });
  it('renders an error as an alert', async () => {
    setup({ err: 'Nope' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }));
    expect((await screen.findByRole('alert')).textContent).toBe('Nope');
  });
  it('renders a success message', async () => {
    setup({ ok: 'Saved' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }));
    expect(await screen.findByText('Saved')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('passes the submitted form data to the action', async () => {
    const action = setup(null);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Go' }));
    await waitFor(() => expect(action).toHaveBeenCalled());
    expect(action.mock.calls[0][1].get('x')).toBe('1');
  });
});

describe('error page', () => {
  it('calls reset when Retry is clicked', async () => {
    const reset = vi.fn();
    render(<ErrorPage error={new Error('x')} reset={reset} />);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    expect(reset).toHaveBeenCalledOnce();
  });
});

describe('LivePreview', () => {
  const mount = (values: Record<string, string> = {}) => {
    const v = { title: '', summary: '', body: '', url: '', imageUrl: '', tags: '', ...values };
    return render(
      <form>
        {Object.entries(v).map(([k, val]) => <input key={k} name={k} defaultValue={val} aria-label={k} />)}
        <LivePreview color="#ff0000" hub="work" />
      </form>,
    );
  };
  const typeInto = (name: string, value: string) => act(() => { fireEvent.input(screen.getByLabelText(name), { target: { value } }); });

  it('shows the hub label and the "Untitled" placeholder for an empty form', async () => {
    mount();
    expect(await screen.findByText('Untitled')).toBeTruthy();
    expect(screen.getByText('work · live preview')).toBeTruthy();
  });
  it('exposes the hub colour as a CSS variable', () => {
    mount();
    expect(document.querySelector<HTMLElement>('.preview')!.style.getPropertyValue('--col')).toBe('#ff0000');
  });
  it('renders initial values from the surrounding form', async () => {
    mount({ title: 'Alpha', summary: 'pitch', body: '**bold**', tags: 'ts, pg', url: 'https://a.dev' });
    expect(await screen.findByText('Alpha')).toBeTruthy();
    expect(screen.getByText('pitch')).toBeTruthy();
    expect(document.querySelector('.preview strong')!.textContent).toBe('bold');
    expect([...document.querySelectorAll('.chips span')].map((s) => s.textContent)).toEqual(['ts', 'pg']);
    expect(screen.getByText('Open ↗')).toBeTruthy();
  });
  it('updates live as fields are edited', async () => {
    mount({ title: 'Alpha' });
    await screen.findByText('Alpha');
    typeInto('title', 'Beta');
    expect(await screen.findByText('Beta')).toBeTruthy();
  });
  it('hides optional blocks when their fields are empty', async () => {
    mount({ title: 'Only title' });
    await screen.findByText('Only title');
    expect(document.querySelector('.lead')).toBeNull();
    expect(document.querySelector('.md')).toBeNull();
    expect(screen.queryByText('Open ↗')).toBeNull();
    expect(document.querySelectorAll('.chips span')).toHaveLength(0);
  });
  it('previews images only for https URLs', async () => {
    mount({ title: 't', imageUrl: 'http://insecure/a.png' });
    await screen.findByText('t');
    expect(document.querySelector('.preview img')).toBeNull();
    typeInto('imageUrl', 'https://secure/a.png');
    await waitFor(() => expect(document.querySelector('.preview img')!.getAttribute('src')).toBe('https://secure/a.png'));
  });
  it('drops blank tags', async () => {
    mount({ title: 't', tags: ' a ,, ,b' });
    await screen.findByText('t');
    expect([...document.querySelectorAll('.chips span')].map((s) => s.textContent)).toEqual(['a', 'b']);
  });
  it('picks up programmatic changes (upload widget) via polling', async () => {
    vi.useFakeTimers();
    mount({ title: 'Alpha' });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    (screen.getByLabelText('title') as HTMLInputElement).value = 'Changed by script';
    await act(async () => { await vi.advanceTimersByTimeAsync(600); });
    expect(screen.getByText('Changed by script')).toBeTruthy();
  });
  it('stops polling and listening after unmount', () => {
    vi.useFakeTimers();
    const clear = vi.spyOn(globalThis, 'clearInterval');
    const { unmount } = mount();
    unmount();
    expect(clear).toHaveBeenCalled();
  });
});

describe('Sortable', () => {
  const dt = () => ({ setDragImage: vi.fn(), effectAllowed: '' });
  const setup = (onReorder = vi.fn().mockResolvedValue(undefined)) => {
    const utils = render(
      <Sortable onReorder={onReorder}>
        {[1, 2, 3].map((id) => <div key={id} data-id={id} data-testid={`c${id}`}><span className="grip" data-testid={`g${id}`}>⋮</span><button data-testid={`b${id}`}>x</button></div>)}
      </Sortable>,
    );
    return { onReorder, ...utils };
  };
  const rect = (el: HTMLElement, top: number) => { el.getBoundingClientRect = () => ({ top, height: 100, bottom: top + 100 }) as DOMRect; };
  // jsdom has no DragEvent, so clientY must be attached by hand.
  const over = (el: HTMLElement, clientY: number) => { const e = createEvent.dragOver(el); Object.defineProperty(e, 'clientY', { value: clientY }); fireEvent(el, e); };
  const order = () => [...document.querySelectorAll('[data-id]')].map((e) => Number((e as HTMLElement).dataset.id));

  it('blocks drags that do not start on the grip handle', () => {
    setup();
    expect(fireEvent.dragStart(screen.getByTestId('b1'), { dataTransfer: dt() })).toBe(false); // preventDefault called
  });
  it('allows drags that start on the grip and marks the card as dragging', async () => {
    setup();
    expect(fireEvent.dragStart(screen.getByTestId('g1'), { dataTransfer: dt() })).toBe(true);
    await waitFor(() => expect(screen.getByTestId('c1').classList.contains('dragging')).toBe(true));
  });
  it('moves the dragged card before a target when hovering its upper half', () => {
    setup();
    fireEvent.dragStart(screen.getByTestId('g3'), { dataTransfer: dt() });
    rect(screen.getByTestId('c1'), 0);
    over(screen.getByTestId('c1'), 10);
    expect(order()).toEqual([3, 1, 2]);
  });
  it('moves the dragged card after a target when hovering its lower half', () => {
    setup();
    fireEvent.dragStart(screen.getByTestId('g1'), { dataTransfer: dt() });
    rect(screen.getByTestId('c2'), 0);
    over(screen.getByTestId('c2'), 90);
    expect(order()).toEqual([2, 1, 3]);
  });
  it('ignores dragover on itself and when nothing is being dragged', () => {
    setup();
    over(screen.getByTestId('c1'), 10);
    expect(order()).toEqual([1, 2, 3]);
    fireEvent.dragStart(screen.getByTestId('g1'), { dataTransfer: dt() });
    over(screen.getByTestId('c1'), 10);
    expect(order()).toEqual([1, 2, 3]);
  });
  it('persists the final id order on drag end and clears the dragging state', async () => {
    const { onReorder } = setup();
    fireEvent.dragStart(screen.getByTestId('g3'), { dataTransfer: dt() });
    rect(screen.getByTestId('c1'), 0);
    over(screen.getByTestId('c1'), 10);
    fireEvent.dragEnd(screen.getByTestId('g3'));
    await waitFor(() => expect(onReorder).toHaveBeenCalledWith([3, 1, 2]));
    expect(screen.getByTestId('c3').classList.contains('dragging')).toBe(false);
  });
  it('prevents the browser default on drop', () => {
    setup();
    expect(fireEvent.drop(screen.getByTestId('c1'))).toBe(false);
  });
});
