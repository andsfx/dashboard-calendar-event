// @vitest-environment node
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { routeSlug, writeAxeReport, writeReportFile } from '../../e2e/a11y.config';

let workspace: string;

beforeEach(() => {
  workspace = mkdtempSync(join(tmpdir(), 'metmal-a11y-reports-'));
  vi.spyOn(process, 'cwd').mockReturnValue(workspace);
});

afterEach(() => {
  vi.restoreAllMocks();
  rmSync(workspace, { recursive: true, force: true });
});

describe('laporan a11y per proyek', () => {
  it.each([
    ['chromium', 'chromium-dark'],
    ['chromium-dark', 'chromium'],
  ])('menyimpan kedua payload saat %s ditulis sebelum %s', (first, second) => {
    const paths = new Map<string, string>();
    for (const project of [first, second]) {
      paths.set(project, writeAxeReport('/events', { project }, project));
    }

    expect(paths.get(first)).not.toBe(paths.get(second));
    for (const project of [first, second]) {
      const expectedPath = join(workspace, 'reports', 'a11y', project, 'axe-report-events.json');
      expect(paths.get(project)).toBe(expectedPath);
      expect(JSON.parse(readFileSync(expectedPath, 'utf8'))).toEqual({ project });
    }
  });

  it.each([
    ['chromium', 'chromium-dark'],
    ['chromium-dark', 'chromium'],
  ])('memisahkan laporan bernama saat %s ditulis sebelum %s', (first, second) => {
    for (const project of [first, second]) {
      writeReportFile('incomplete-census.json', { theme: project }, project);
      writeReportFile('lightbox-375.json', { theme: project, width: 375 }, project);
    }

    for (const project of [first, second]) {
      const directory = join(workspace, 'reports', 'a11y', project);
      expect(JSON.parse(readFileSync(join(directory, 'incomplete-census.json'), 'utf8')))
        .toEqual({ theme: project });
      expect(JSON.parse(readFileSync(join(directory, 'lightbox-375.json'), 'utf8')))
        .toEqual({ theme: project, width: 375 });
    }
  });

  it('memakai slug root untuk rute utama', () => {
    expect(routeSlug('/')).toBe('root');
    expect(writeAxeReport('/', { route: '/' }, 'chromium'))
      .toBe(join(workspace, 'reports', 'a11y', 'chromium', 'axe-report-root.json'));
  });
});
