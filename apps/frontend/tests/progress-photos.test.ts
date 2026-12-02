import { describe, expect, it, vi } from 'vitest';
import {
  MAX_DAILY_PROGRESS_PHOTOS,
  parseProgressPhotos,
  serializeProgressPhotos,
} from '../lib/utils/progressPhotos';
import { updateMetrics } from '../lib/server/controllers/core/logController';

describe('progressPhotos helpers', () => {
  it('parses null, empty, single URL, and JSON array up to 3 items', () => {
    expect(parseProgressPhotos(null)).toEqual([]);
    expect(parseProgressPhotos('')).toEqual([]);
    expect(parseProgressPhotos('  ')).toEqual([]);
    expect(parseProgressPhotos('data:image/webp;base64,AAA')).toEqual([
      'data:image/webp;base64,AAA',
    ]);
    expect(
      parseProgressPhotos(
        JSON.stringify([
          'data:image/webp;base64,AAA',
          'data:image/webp;base64,BBB',
          'data:image/webp;base64,CCC',
          'data:image/webp;base64,DDD',
        ])
      )
    ).toEqual([
      'data:image/webp;base64,AAA',
      'data:image/webp;base64,BBB',
      'data:image/webp;base64,CCC',
    ]);
  });

  it('serializes 0, 1, and up to 3 photos consistently', () => {
    expect(serializeProgressPhotos([])).toBeNull();
    expect(serializeProgressPhotos(['  ', ''])).toBeNull();
    expect(serializeProgressPhotos(['data:image/webp;base64,AAA'])).toBe(
      'data:image/webp;base64,AAA'
    );
    const two = ['data:image/webp;base64,AAA', 'data:image/webp;base64,BBB'];
    expect(serializeProgressPhotos(two)).toBe(JSON.stringify(two));
    expect(
      parseProgressPhotos(
        serializeProgressPhotos([
          'data:image/webp;base64,1',
          'data:image/webp;base64,2',
          'data:image/webp;base64,3',
          'data:image/webp;base64,4',
        ])
      )
    ).toHaveLength(MAX_DAILY_PROGRESS_PHOTOS);
  });
});

describe('updateMetrics photoUrl validation', () => {
  const createRes = () => {
    const res: any = {
      statusCode: 200,
      body: undefined,
      status(code: number) {
        this.statusCode = code;
        return this;
      },
      json(payload: unknown) {
        this.body = payload;
        return this;
      },
    };
    return res;
  };

  it('rejects more than 3 photos in a JSON array with 400', async () => {
    const res = createRes();
    await updateMetrics(
      {
        params: { date: '2026-04-10' },
        body: {
          photoUrl: JSON.stringify([
            'data:image/webp;base64,AAA',
            'data:image/webp;base64,BBB',
            'data:image/webp;base64,CCC',
            'data:image/webp;base64,DDD',
          ]),
        },
        user: { id: 'u1' },
        headers: {},
        query: {},
      } as any,
      res
    );

    expect(res.statusCode).toBe(400);
    expect(res.body?.error).toBe('Validation failed');
  });

  it('rejects unsafe image URLs inside a multi-photo array with 400', async () => {
    const res = createRes();
    const warnSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    await updateMetrics(
      {
        params: { date: '2026-04-10' },
        body: {
          photoUrl: JSON.stringify([
            'data:image/webp;base64,AAA',
            'javascript:alert(1)',
          ]),
        },
        user: { id: 'u1' },
        headers: {},
        query: {},
      } as any,
      res
    );
    warnSpy.mockRestore();

    expect(res.statusCode).toBe(400);
    expect(res.body?.error).toBe('Validation failed');
  });
});
