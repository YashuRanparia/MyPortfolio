import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import Md from '../src/components/Md';

const html = (md: string) => renderToStaticMarkup(<Md>{md}</Md>);

// Admin-authored text is rendered publicly, so it must never be able to inject script.
describe('Md', () => {
  it('renders basic markdown', () => expect(html('**hi**')).toContain('<strong>hi</strong>'));
  it('renders lists, headings and inline code', () => {
    const out = html('# T\n\n- a\n- b\n\n`x`');
    expect(out).toContain('<h1>T</h1>');
    expect(out).toContain('<li>a</li>');
    expect(out).toContain('<code>x</code>');
  });
  it('wraps output in the .md container', () => expect(html('x')).toMatch(/^<div class="md">/));
  it('renders empty input without crashing', () => expect(html('')).toBe('<div class="md"></div>'));
  it('escapes raw HTML', () => {
    const out = html('<script>alert(1)</script><img src=x onerror=alert(1)>');
    expect(out).not.toContain('<script');
    expect(out).not.toContain('<img');
  });
  it('does not render iframes or inline event handlers', () => {
    const out = html('<iframe src="https://evil"></iframe><a href="https://x" onclick="alert(1)">x</a>');
    expect(out).not.toContain('<iframe');
    expect(out).not.toContain('<a'); // raw HTML is escaped to text, so no live element carries the handler
  });
  it('drops javascript: links and hardens normal ones', () => {
    expect(html('[x](javascript:alert(1))')).not.toContain('javascript:');
    const ok = html('[x](https://example.com)');
    expect(ok).toContain('rel="noopener noreferrer"');
    expect(ok).toContain('target="_blank"');
  });
  it('drops data: and vbscript: links', () => {
    expect(html('[x](data:text/html;base64,PHNjcmlwdD4=)')).not.toContain('data:text');
    expect(html('[x](vbscript:msgbox(1))')).not.toContain('vbscript');
  });
  it('keeps mailto links', () => expect(html('[m](mailto:a@b.co)')).toContain('href="mailto:a@b.co"'));
});
