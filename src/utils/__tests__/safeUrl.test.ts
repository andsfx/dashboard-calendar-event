import { describe, it, expect } from 'vitest';
import { toSafeHttpUrl, parseInstagramEmbedUrl } from '../safeUrl';

describe('safeUrl', () => {
  it('toSafeHttpUrl hanya mengizinkan http dan https', () => {
    expect(toSafeHttpUrl('https://cdn.example.com/a.pdf')).toBe('https://cdn.example.com/a.pdf');
    expect(toSafeHttpUrl('http://localhost:3001/a.pdf')).toBe('http://localhost:3001/a.pdf');
    expect(toSafeHttpUrl('javascript:alert(1)')).toBeUndefined();
    expect(toSafeHttpUrl('data:text/html,<script>alert(1)</script>')).toBeUndefined();
    expect(toSafeHttpUrl('/relative/path')).toBeUndefined();
    expect(toSafeHttpUrl('')).toBeUndefined();
  });

  it('parseInstagramEmbedUrl mendukung /p/ dan /reel/, menolak host palsu', () => {
    expect(parseInstagramEmbedUrl('https://www.instagram.com/p/ABC_123/')).toEqual({
      embedSrc: 'https://www.instagram.com/p/ABC_123/embed/captioned',
      safeHref: 'https://www.instagram.com/p/ABC_123/',
    });
    expect(parseInstagramEmbedUrl('https://instagram.com/reel/XYZ-987/?igsh=1')).toEqual({
      embedSrc: 'https://www.instagram.com/reel/XYZ-987/embed/captioned',
      safeHref: 'https://www.instagram.com/reel/XYZ-987/',
    });
    expect(parseInstagramEmbedUrl('https://evil-instagram.com/p/ABC123/')).toBeNull();
    expect(parseInstagramEmbedUrl('javascript:alert(1)')).toBeNull();
    expect(parseInstagramEmbedUrl('https://www.instagram.com/metmalbekasi/')).toBeNull();
  });
});
