import { ApiError, apiRequest } from './serverApi';
import { AboutDocument, aboutPayload } from './aboutContent';

export async function loadAboutRow() {
  const res = await apiRequest<{ ok: boolean; data: any; updatedAt: string | null }>('/api/content/about');
  if (!res.data) return null;
  return { id: 'default', data: res.data, updated_at: res.updatedAt };
}

export function unpackAboutRow(row: any): Partial<AboutDocument> {
  if (!row) return {};
  const { leadershipHeads, advisoryMembers, ...info } = row.data || {};
  return {
    aboutInfo: info,
    leadershipHeads,
    advisoryMembers
  };
}

export const aboutRevision = (row: any): string | null => (row ? row.updated_at : null);

export async function persistAbout(doc: AboutDocument, expected: string | null) {
  const payload = aboutPayload(doc);
  try {
    await apiRequest<{ ok: boolean; updatedAt: string }>('/api/content/about', {
      method: 'PUT',
      body: JSON.stringify({
        data: payload,
        expectedUpdatedAt: expected
      })
    });
  } catch (err) {
    if (err instanceof ApiError && err.conflict) {
      throw new Error('About Us đã được sửa ở nơi khác. Hãy xuất bản nháp rồi tải lại nội dung trước khi lưu.');
    }
    throw new Error(`Chưa lưu được About Us: ${(err as Error).message}`);
  }

  const verified = await loadAboutRow();
  const stable = (value: any): any =>
    Array.isArray(value)
      ? value.map(stable)
      : value && typeof value === 'object'
        ? Object.fromEntries(Object.keys(value).sort().map((k) => [k, stable(value[k])]))
        : value;
  if (JSON.stringify(stable(verified?.data)) !== JSON.stringify(stable(payload))) {
    throw new Error('Chưa xác nhận được nội dung đã lưu. Giữ bản nháp và tải lại để kiểm tra.');
  }
  return verified;
}
