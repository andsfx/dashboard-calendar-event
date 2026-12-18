import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AdminLoginPage } from '../AdminLoginPage';
import { AdminLoginModal } from '../../components/modals/AdminLoginModal';
import { NotFoundPage } from '../NotFoundPage';

describe('AdminLoginPage, AdminLoginModal & NotFoundPage — P1-30(b,c) & P1-28(b)', () => {
  it('AdminLoginPage: autoComplete, aria-describedby error, role="alert", show-password tanpa kontradiksi aria-pressed, hover token', async () => {
    const user = userEvent.setup();
    const onEmailLogin = vi.fn().mockResolvedValue({ ok: false, error: 'Email atau kata sandi salah' });

    render(
      <MemoryRouter>
        <AdminLoginPage onEmailLogin={onEmailLogin} />
      </MemoryRouter>,
    );

    const emailInput = screen.getByLabelText(/Email/i);
    const pwInput = screen.getByLabelText(/^Password$/i);
    expect(emailInput).toHaveAttribute('autocomplete', 'email');
    expect(pwInput).toHaveAttribute('autocomplete', 'current-password');

    const toggleBtn = screen.getByRole('button', { name: /Tampilkan kata sandi/i });
    expect(toggleBtn).not.toHaveAttribute('aria-pressed');

    await user.type(emailInput, 'admin@example.com');
    await user.type(pwInput, 'secret');

    const submitBtn = screen.getByRole('button', { name: /Masuk sebagai admin/i });
    expect(submitBtn.className).toContain('hover:bg-[var(--wf-accent-hover)]');
    expect(submitBtn.className).not.toContain('hover:bg-[var(--wf-accent)]');

    await user.click(submitBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Email atau kata sandi salah');
    expect(pwInput).toHaveAttribute('aria-invalid', 'true');
    expect(pwInput).toHaveAttribute('aria-describedby', alert.id);
  });

  it('AdminLoginModal: autoComplete, aria-describedby error, show-password tanpa kontradiksi aria-pressed', async () => {
    const user = userEvent.setup();
    const onEmailLogin = vi.fn().mockResolvedValue({ ok: false, error: 'Gagal masuk' });

    render(
      <MemoryRouter>
        <AdminLoginModal isOpen={true} onClose={vi.fn()} onEmailLogin={onEmailLogin} />
      </MemoryRouter>,
    );

    const emailInput = screen.getByLabelText(/Email/i);
    const pwInput = screen.getByLabelText(/^Password$/i);
    expect(emailInput).toHaveAttribute('autocomplete', 'email');
    expect(pwInput).toHaveAttribute('autocomplete', 'current-password');

    const toggleBtn = screen.getByRole('button', { name: /Tampilkan password/i });
    expect(toggleBtn).not.toHaveAttribute('aria-pressed');

    await user.type(emailInput, 'admin@example.com');
    await user.type(pwInput, 'wrong');
    await user.click(screen.getByRole('button', { name: /Masuk sebagai Admin/i }));

    await waitFor(() => {
      const alert = screen.getByRole('alert');
      expect(pwInput).toHaveAttribute('aria-describedby', alert.id);
    });
  });

  it('NotFoundPage: menyediakan skip link ke #konten-utama', () => {
    render(
      <MemoryRouter>
        <NotFoundPage isDark={false} onToggleDark={vi.fn()} />
      </MemoryRouter>,
    );
    const skip = screen.getByRole('link', { name: /Langsung ke konten/i });
    expect(skip).toHaveAttribute('href', '#konten-utama');
  });
});
