// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import Chat from '../src/components/Chat';
import Upload from '../src/components/Upload';

const fetchMock = vi.fn();
beforeEach(() => { fetchMock.mockReset(); vi.stubGlobal('fetch', fetchMock); Element.prototype.scrollTo = vi.fn() as never; });
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

describe('Chat', () => {
  const open = async () => { const u = userEvent.setup(); render(<Chat onNode={onNode} />); await u.click(screen.getByRole('button', { name: /ask/i })); return u; };
  const onNode = vi.fn();
  beforeEach(() => onNode.mockReset());
  const ask = async (u: ReturnType<typeof userEvent.setup>, q: string) => { await u.type(screen.getByLabelText('Your question'), q); await u.click(screen.getByRole('button', { name: 'Ask' })); };

  it('starts collapsed with only the floating button', () => {
    render(<Chat onNode={onNode} />);
    expect(screen.getByRole('button', { name: /ask/i })).toHaveProperty('ariaExpanded', 'false');
    expect(screen.queryByLabelText('Your question')).toBeNull();
  });
  it('opens, shows the intro, and closes again', async () => {
    const u = await open();
    expect(screen.getByText(/Ask me anything/)).toBeTruthy();
    await u.click(screen.getByRole('button', { name: '×' }));
    expect(screen.queryByLabelText('Your question')).toBeNull();
  });
  it('limits input to 600 characters', async () => {
    await open();
    expect(screen.getByLabelText('Your question').getAttribute('maxlength')).toBe('600');
  });
  it('ignores empty / whitespace-only questions', async () => {
    const u = await open();
    await ask(u, '   ');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('posts the conversation, shows the reply, and clears the input', async () => {
    fetchMock.mockResolvedValue(json({ reply: 'Postgres, mostly.' }));
    const u = await open();
    await ask(u, 'What stack?');
    expect(await screen.findByText('Postgres, mostly.')).toBeTruthy();
    expect(screen.getByText('What stack?')).toBeTruthy();
    expect((screen.getByLabelText('Your question') as HTMLInputElement).value).toBe('');
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/chat');
    expect(JSON.parse(init.body).messages).toEqual([{ role: 'user', content: 'What stack?' }]);
  });
  it('strips [[node:ID]] tags from the text and reports the first id', async () => {
    fetchMock.mockResolvedValue(json({ reply: 'See this one. [[node:7]] and [[node:9]]' }));
    const u = await open();
    await ask(u, 'q');
    expect(await screen.findByText('See this one. and')).toBeTruthy();
    expect(onNode).toHaveBeenCalledTimes(1);
    expect(onNode).toHaveBeenCalledWith(7);
  });
  it('does not call onNode when there is no tag', async () => {
    fetchMock.mockResolvedValue(json({ reply: 'No tag.' }));
    const u = await open();
    await ask(u, 'q');
    await screen.findByText('No tag.');
    expect(onNode).not.toHaveBeenCalled();
  });
  it('shows the server error message for a non-ok response (e.g. rate limit)', async () => {
    fetchMock.mockResolvedValue(json({ error: 'Too many questions for now. Try again later.' }, 429));
    const u = await open();
    await ask(u, 'q');
    expect(await screen.findByText('Too many questions for now. Try again later.')).toBeTruthy();
  });
  it('falls back to a friendly message when the error body has no message', async () => {
    fetchMock.mockResolvedValue(json({}, 500));
    const u = await open();
    await ask(u, 'q');
    expect(await screen.findByText('The guide is unavailable right now.')).toBeTruthy();
  });
  it('falls back to a friendly message when the network fails', async () => {
    fetchMock.mockRejectedValue(new TypeError('offline'));
    const u = await open();
    await ask(u, 'q');
    expect(await screen.findByText('The guide is unavailable right now.')).toBeTruthy();
  });
  it('shows a busy indicator and disables the button while waiting', async () => {
    let finish!: (r: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => { finish = r; }));
    const u = await open();
    await ask(u, 'q');
    expect(screen.getByText('…')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Ask' }) as HTMLButtonElement).disabled).toBe(true);
    finish(json({ reply: 'done' }));
    await screen.findByText('done');
    expect(screen.queryByText('…')).toBeNull();
  });
  it('sends at most the last 10 messages', async () => {
    fetchMock.mockImplementation(async () => json({ reply: 'ok' }));
    const u = await open();
    for (let i = 1; i <= 7; i++) { await ask(u, `q${i}`); await waitFor(() => expect(screen.getAllByText('ok')).toHaveLength(i)); }
    const last = JSON.parse(fetchMock.mock.calls.at(-1)![1].body).messages;
    expect(last).toHaveLength(10);
    expect(last.at(-1)).toEqual({ role: 'user', content: 'q7' });
  });
  it('submits with the Enter key', async () => {
    fetchMock.mockResolvedValue(json({ reply: 'hey' }));
    const u = await open();
    await u.type(screen.getByLabelText('Your question'), 'hello{Enter}');
    expect(await screen.findByText('hey')).toBeTruthy();
  });
});

describe('Upload', () => {
  const sig = { cloud_name: 'demo', api_key: 'k', timestamp: 123, signature: 'sig', folder: 'constellation' };
  const pick = (file: File) => fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [file] } });
  const file = new File(['x'], 'a.png', { type: 'image/png' });
  const field = () => document.querySelector('input[name=img]') as HTMLInputElement;

  it('renders the initial value and accepts images by default', () => {
    render(<Upload name="img" defaultValue="https://x/y.png" />);
    expect(field().value).toBe('https://x/y.png');
    expect(document.querySelector('input[type=file]')!.getAttribute('accept')).toBe('image/*');
  });
  it('honours a custom accept (resume PDF)', () => {
    render(<Upload name="img" accept="application/pdf" />);
    expect(document.querySelector('input[type=file]')!.getAttribute('accept')).toBe('application/pdf');
  });
  it('lets the URL be typed by hand', async () => {
    render(<Upload name="img" />);
    await userEvent.setup().type(field(), 'https://manual.dev/a.png');
    expect(field().value).toBe('https://manual.dev/a.png');
  });
  it('signs, uploads to Cloudinary and stores the returned secure_url', async () => {
    fetchMock.mockResolvedValueOnce(json(sig)).mockResolvedValueOnce(json({ secure_url: 'https://res.cloudinary.com/demo/a.png' }));
    render(<Upload name="img" />);
    pick(file);
    await waitFor(() => expect(field().value).toBe('https://res.cloudinary.com/demo/a.png'));
    expect(fetchMock.mock.calls[0]).toEqual(['/api/admin/upload-signature', { method: 'POST' }]);
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.cloudinary.com/v1_1/demo/auto/upload');
    const fd = fetchMock.mock.calls[1][1].body as FormData;
    expect([fd.get('api_key'), fd.get('timestamp'), fd.get('signature'), fd.get('folder')]).toEqual(['k', '123', 'sig', 'constellation']);
    expect(fd.get('file')).toBeInstanceOf(File);
  });
  it('shows "Uploading…" and disables the picker while in flight', async () => {
    let finish!: (r: Response) => void;
    fetchMock.mockReturnValueOnce(new Promise<Response>((r) => { finish = r; }));
    render(<Upload name="img" />);
    pick(file);
    expect(await screen.findByText('Uploading…')).toBeTruthy();
    expect((document.querySelector('input[type=file]') as HTMLInputElement).disabled).toBe(true);
    finish(json({}, 503));
    await waitFor(() => expect(screen.queryByText('Uploading…')).toBeNull());
  });
  it('reports "Uploads not configured" when the signature endpoint fails', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: 'not configured' }, 503));
    render(<Upload name="img" defaultValue="keep" />);
    pick(file);
    expect(await screen.findByText('Uploads not configured')).toBeTruthy();
    expect(field().value).toBe('keep');
  });
  it('surfaces Cloudinary error messages', async () => {
    fetchMock.mockResolvedValueOnce(json(sig)).mockResolvedValueOnce(json({ error: { message: 'File too large' } }, 400));
    render(<Upload name="img" />);
    pick(file);
    expect(await screen.findByText('File too large')).toBeTruthy();
  });
  it('uses a generic message when Cloudinary gives none', async () => {
    fetchMock.mockResolvedValueOnce(json(sig)).mockResolvedValueOnce(json({}, 500));
    render(<Upload name="img" />);
    pick(file);
    expect(await screen.findByText('Upload failed')).toBeTruthy();
  });
  it('does nothing when the file dialog is cancelled', () => {
    render(<Upload name="img" />);
    fireEvent.change(document.querySelector('input[type=file]')!, { target: { files: [] } });
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('clears a previous error on the next attempt', async () => {
    fetchMock.mockResolvedValueOnce(json({}, 503)).mockResolvedValueOnce(json(sig)).mockResolvedValueOnce(json({ secure_url: 'https://ok/a.png' }));
    render(<Upload name="img" />);
    pick(file);
    await screen.findByText('Uploads not configured');
    pick(file);
    await waitFor(() => expect(screen.queryByText('Uploads not configured')).toBeNull());
    await waitFor(() => expect(field().value).toBe('https://ok/a.png'));
  });
});
