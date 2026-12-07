import { afterEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import * as geminiService from '../lib/server/services/geminiService';
import * as workoutPlanAiService from '../lib/server/services/workoutPlanAiService';
import * as logger from '../lib/server/logger';
import {
  assistTaskRule,
  generateCustomPlan,
  planWorkoutWithAi,
} from '../lib/server/controllers/core/aiController';

function createMockRes() {
  const res: any = {
    statusCode: 200,
    body: null as unknown,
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
}

function makeReq(body: unknown = {}, userId = 'u-1'): any {
  return {
    user: { id: userId },
    body,
    query: {},
    params: {},
    headers: { 'x-request-id': 'req-test-123' },
    rawRequest: new Request('http://localhost/api/ai/test'),
  };
}

describe('aiController hardening (LOW-1 & LOW-2)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('returns 400 with details on invalid request body in generateCustomPlan', async () => {
    const res = createMockRes();
    await generateCustomPlan(makeReq({}), res);

    expect(res.statusCode).toBe(400);
    expect(res.body.error).toBe('Datos inválidos para generar el plan.');
    expect(Array.isArray(res.body.details)).toBe(true);
  });

  it('returns 502 without exposing Zod issues and logs via reportServerError when LLM output throws ZodError in generateCustomPlan', async () => {
    const zodErr = new z.ZodError([
      {
        code: 'invalid_type',
        expected: 'string',
        path: ['internalLlmField'],
        message: 'Required',
      },
    ]);
    vi.spyOn(geminiService, 'processCustomPlanTurn').mockRejectedValue(zodErr);
    const reportSpy = vi.spyOn(logger, 'reportServerError').mockImplementation(() => {});

    const res = createMockRes();
    await generateCustomPlan(
      makeReq({ textInput: 'Quiero entrenar 4 días a la semana' }),
      res
    );

    expect(res.statusCode).toBe(502);
    expect(res.body.details).toBeUndefined();
    expect(res.body.error).toContain('No pudimos procesar tu pedido');
    expect(reportSpy).toHaveBeenCalledWith(
      zodErr,
      expect.objectContaining({
        source: 'aiController.generateCustomPlan',
        requestId: 'req-test-123',
        userId: 'u-1',
        isDownstreamValidationError: true,
      })
    );
  });

  it('returns 502 without exposing Zod issues when workoutPlanAiService throws ZodError in planWorkoutWithAi', async () => {
    const zodErr = new z.ZodError([
      {
        code: 'invalid_type',
        expected: 'array',
        path: ['plan', 'slots'],
        message: 'Expected array',
      },
    ]);
    vi.spyOn(workoutPlanAiService, 'processWorkoutPlanTurn').mockRejectedValue(zodErr);
    const reportSpy = vi.spyOn(logger, 'reportServerError').mockImplementation(() => {});

    const res = createMockRes();
    await planWorkoutWithAi(
      {
        user: undefined,
        body: { textInput: 'Rutina de fuerza 3 días' },
        query: {},
        params: {},
        headers: { 'x-request-id': 'req-wp-456' },
        rawRequest: new Request('http://localhost/api/ai/workout-plan'),
      } as any,
      res
    );

    expect(res.statusCode).toBe(502);
    expect(res.body.details).toBeUndefined();
    expect(reportSpy).toHaveBeenCalledWith(
      zodErr,
      expect.objectContaining({
        source: 'aiController.planWorkoutWithAi',
        requestId: 'req-wp-456',
        isDownstreamValidationError: true,
      })
    );
  });

  it('rejects out-of-range or non-integer timezoneOffset in assistTaskRule (LOW-2)', async () => {
    const resTooHigh = createMockRes();
    await assistTaskRule(
      makeReq({ scope: 'daily', goalId: 'g-1', timezoneOffset: 900 }),
      resTooHigh
    );
    expect(resTooHigh.statusCode).toBe(400);

    const resTooLow = createMockRes();
    await assistTaskRule(
      makeReq({ scope: 'daily', goalId: 'g-1', timezoneOffset: -900 }),
      resTooLow
    );
    expect(resTooLow.statusCode).toBe(400);

    const resFloat = createMockRes();
    await assistTaskRule(
      makeReq({ scope: 'daily', goalId: 'g-1', timezoneOffset: -180.5 }),
      resFloat
    );
    expect(resFloat.statusCode).toBe(400);
  });
});
