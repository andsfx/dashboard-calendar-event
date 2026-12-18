import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import { DigitalPosterPage } from '../DigitalPosterPage';

describe('DigitalPosterPage — P1-27 iframe sandbox & referrerPolicy', () => {
  it('iframe eksternal memiliki sandbox dan referrerPolicy', () => {
    render(<DigitalPosterPage />);
    const iframe = screen.getByTitle(/Poster Digital/i);
    expect(iframe).toHaveAttribute('sandbox');
    expect(iframe.getAttribute('sandbox')).not.toBe('');
    expect(iframe).toHaveAttribute('referrerpolicy', 'no-referrer');
  });
});
