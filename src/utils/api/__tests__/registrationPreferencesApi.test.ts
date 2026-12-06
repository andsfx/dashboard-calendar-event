import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiPost } from '../../../lib/rest';
import { fetchCommunityRegistrations, submitCommunityRegistration } from '../surveysApi';

vi.mock('../../../lib/rest', async importOriginal => {
  const actual = await importOriginal<typeof import('../../../lib/rest')>();
  return { ...actual, apiPost: vi.fn() };
});

const post = vi.mocked(apiPost);

beforeEach(() => post.mockReset());

describe('community registration preference API mapping', () => {
  it('maps joined snake_case preferences to explicit camelCase fields', async () => {
    post.mockResolvedValueOnce({
      success: true,
      data: [{
        id: 'crg_1', community_name: 'Komunitas Test', preferred_area_id: 'era_1',
        preferred_area_name: 'Atrium 2', support_needs: ['promotion', 'tenant_collaboration'],
      }],
    });

    await expect(fetchCommunityRegistrations()).resolves.toMatchObject([{
      preferredAreaId: 'era_1', preferredAreaName: 'Atrium 2',
      supportNeeds: ['promotion', 'tenant_collaboration'],
    }]);
  });

  it('defaults older registration rows without preference fields', async () => {
    post.mockResolvedValueOnce({ success: true, data: [{ id: 'crg_old', community_name: 'Komunitas Lama' }] });
    const [registration] = await fetchCommunityRegistrations();
    expect(registration?.preferredAreaId).toBeNull();
    expect(registration?.preferredAreaName).toBeUndefined();
    expect(registration?.supportNeeds).toEqual([]);
  });

  it('maps camelCase preferences to snake_case POST fields and defaults old callers', async () => {
    post.mockResolvedValue({ success: true, id: 'crg_1' });
    await submitCommunityRegistration({
      communityName: 'Komunitas Test', communityType: 'komunitas', pic: 'Budi', phone: '081234567890',
      preferredAreaId: 'era_1', supportNeeds: ['sponsor_connection'],
    });
    const submitted = post.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(submitted.preferred_area_id).toBe('era_1');
    expect(submitted.support_needs).toEqual(['sponsor_connection']);

    await submitCommunityRegistration({
      communityName: 'Komunitas Lama', communityType: 'komunitas', pic: 'Budi', phone: '081234567890',
    });
    const legacy = post.mock.calls[1]?.[1] as Record<string, unknown>;
    expect(legacy.preferred_area_id).toBeNull();
    expect(legacy.support_needs).toEqual([]);
  });
});
