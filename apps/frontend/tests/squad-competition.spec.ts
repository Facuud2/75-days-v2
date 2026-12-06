import fs from 'node:fs';
import path from 'node:path';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { getCorePrisma, getHealthPrisma } from '../lib/server/db';

function ensureEnvLoaded() {
  if (process.env.DATABASE_URL) return;
  const envPath = path.resolve(process.cwd(), '.env.local');
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

const MOBILE_VIEWPORT = { width: 390, height: 844 };

async function registerAndOnboard(
  page: Page,
  opts: { name: string; email: string; password: string; difficulty: 'Hard' | 'Soft' }
) {
  await page.goto('/login');

  const authInfo = await page.evaluate(async (payload) => {
    const tz = new Date().getTimezoneOffset();
    const regRes = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: payload.name,
        email: payload.email,
        password: payload.password,
        difficulty: payload.difficulty,
        timezoneOffset: tz,
      }),
    });
    const regJson = await regRes.json();
    const token = regJson?.token;
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = `Bearer ${token}`;

    const obRes = await fetch('/api/auth/complete-onboarding', {
      method: 'PATCH',
      headers,
      body: JSON.stringify({}),
    });
    return {
      regStatus: regRes.status,
      obStatus: obRes.status,
      token,
      user: regJson?.user,
    };
  }, opts);

  expect(authInfo.regStatus).toBe(201);
  expect(authInfo.obStatus).toBe(200);

  // Also ensure Zustand auth-storage is populated on client if token is returned
  if (authInfo.token && authInfo.user) {
    await page.evaluate(
      ({ token, user }) => {
        localStorage.setItem(
          'auth-storage',
          JSON.stringify({
            state: {
              token,
              user: { ...user, onboardingCompleted: true },
              isAuthenticated: true,
            },
            version: 0,
          })
        );
      },
      { token: authInfo.token, user: authInfo.user }
    );
  }
}

async function assertNoHorizontalOverflow(page: Page, label: string) {
  const layout = await page.evaluate(() => ({
    vw: window.innerWidth,
    sw: document.documentElement.scrollWidth,
  }));
  expect(layout.sw, `${label} horizontal overflow`).toBeLessThanOrEqual(layout.vw);
}

test.describe('Squad 1v1 Competition (Mobile Dual-Session E2E)', () => {
  const ts = Date.now();
  const emailA = `e2e.squad.pw.a.${ts}@test.local`;
  const emailB = `e2e.squad.pw.b.${ts}@test.local`;
  const password = 'Password123!';

  let ctxA: BrowserContext;
  let ctxB: BrowserContext;

  test.afterAll(async () => {
    try {
      ensureEnvLoaded();
      const core = getCorePrisma();
      const health = getHealthPrisma();
      const users = await core.user.findMany({
        where: { email: { in: [emailA, emailB] } },
        select: { id: true },
      });
      const userIds = users.map((u) => u.id);
      if (userIds.length > 0) {
        await health.workoutEntry.deleteMany({ where: { userId: { in: userIds } } });
        await health.dailySteps.deleteMany({ where: { userId: { in: userIds } } });
        await health.mealEntry.deleteMany({ where: { userId: { in: userIds } } });
        await health.userHealthProfile.deleteMany({ where: { userId: { in: userIds } } });
        await core.squad.deleteMany({ where: { createdById: { in: userIds } } });
        const challenges = await core.challenge.findMany({
          where: { userId: { in: userIds } },
          select: { id: true },
        });
        const challengeIds = challenges.map((c) => c.id);
        if (challengeIds.length > 0) {
          await core.dailyGoal.deleteMany({ where: { dailyLog: { challengeId: { in: challengeIds } } } });
          await core.dailyLog.deleteMany({ where: { challengeId: { in: challengeIds } } });
          await core.goalTemplate.deleteMany({ where: { challengeId: { in: challengeIds } } });
        }
        await core.challenge.deleteMany({ where: { userId: { in: userIds } } });
        await core.sideQuest.deleteMany({ where: { userId: { in: userIds } } });
        await core.xpEvent.deleteMany({ where: { userId: { in: userIds } } });
        await core.user.deleteMany({ where: { id: { in: userIds } } });
      }
    } catch (err) {
      console.warn('[squad-competition.spec] cleanup warning:', err);
    }
  });

  test('full 1v1 mobile lifecycle: create, regenerate, join, scoring, privacy photo & Escape, owner transfer, archive', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    ctxA = await browser.newContext({ viewport: MOBILE_VIEWPORT, isMobile: true, hasTouch: true });
    ctxB = await browser.newContext({ viewport: MOBILE_VIEWPORT, isMobile: true, hasTouch: true });
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    try {
      await Promise.all([
        registerAndOnboard(pageA, { name: 'Competidor Alfa', email: emailA, password, difficulty: 'Hard' }),
        registerAndOnboard(pageB, { name: 'Competidora Beta', email: emailB, password, difficulty: 'Soft' }),
      ]);

      await Promise.all([pageA.goto('/squad'), pageB.goto('/squad')]);
      await expect(pageA.getByRole('heading', { name: 'Creá un duelo 1v1' })).toBeVisible();
      await expect(pageB.getByRole('heading', { name: 'Uníte con un código' })).toBeVisible();
      await assertNoHorizontalOverflow(pageA, 'A empty');
      await assertNoHorizontalOverflow(pageB, 'B empty');

      // 1. A creates duel & regenerates invite code
      await pageA.locator('#squad-name-input').fill('Duelo Playwright Móvil');
      await pageA.getByRole('button', { name: /Crear duelo y obtener código/i }).click();
      await expect(pageA.getByText(/Esperando a tu compañero \(1\/2\)/)).toBeVisible();
      await assertNoHorizontalOverflow(pageA, 'A waiting 1/2');

      const oldCode = (await pageA.locator('div.font-mono.text-xl').innerText()).trim();
      expect(oldCode).toMatch(/^[A-Z0-9]{8}$/);

      await pageA.getByRole('button', { name: 'Generar nuevo código' }).click();
      await expect(pageA.getByText('Código renovado')).toBeVisible();
      const newCode = (await pageA.locator('div.font-mono.text-xl').innerText()).trim();
      expect(newCode).not.toBe(oldCode);

      // 2. B tries old code -> error, then joins with new code
      await pageB.locator('#squad-invite-input').fill(oldCode);
      await pageB.getByRole('button', { name: 'Unirme al duelo' }).click();
      await expect(pageB.getByText(/inválido o duelo archivado/i)).toBeVisible();

      await pageB.locator('#squad-invite-input').fill(newCode.toLowerCase());
      await pageB.getByRole('button', { name: 'Unirme al duelo' }).click();

      await expect(pageB.getByRole('heading', { name: 'Duelo Playwright Móvil' })).toBeVisible();
      await expect(pageB.getByRole('heading', { name: 'Detalle de Competidor Alfa' })).toBeVisible();
      await pageA.reload();
      await expect(pageA.getByRole('heading', { name: 'Detalle de Competidora Beta' })).toBeVisible();
      await assertNoHorizontalOverflow(pageA, 'A active 2/2');
      await assertNoHorizontalOverflow(pageB, 'B active 2/2');

      // 3. Seed activity & privacy photo on A, complete Soft goals on B
      await pageA.evaluate(async () => {
        const token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token;
        const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
        const tz = new Date().getTimezoneOffset();
        const sq = await (await fetch(`/api/squad?timezoneOffset=${tz}`, { headers: h })).json();
        const d = sq.squad.today;
        const goals = sq.squad.members.find((m: any) => m.isSelf).goals;
        await fetch('/api/steps', {
          method: 'PUT',
          headers: h,
          body: JSON.stringify({ date: d, steps: 9200, mode: 'set', timezoneOffset: tz }),
        });
        await fetch(`/api/logs/${d}/metrics`, {
          method: 'PUT',
          headers: h,
          body: JSON.stringify({
            weight: 74.2,
            photoUrl:
              'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
          }),
        });
        if (goals[0]) {
          await fetch(`/api/logs/goals/${goals[0].id}/privacy`, {
            method: 'PATCH',
            headers: h,
            body: JSON.stringify({ isPrivate: true }),
          });
        }
      });

      await pageB.evaluate(async () => {
        const token = JSON.parse(localStorage.getItem('auth-storage') || '{}')?.state?.token;
        const h = { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
        const tz = new Date().getTimezoneOffset();
        const sq = await (await fetch(`/api/squad?timezoneOffset=${tz}`, { headers: h })).json();
        const d = sq.squad.today;
        const goals = sq.squad.members.find((m: any) => m.isSelf).goals;
        for (const g of goals) {
          await fetch(`/api/logs/${d}/goal/${g.id}`, {
            method: 'PUT',
            headers: h,
            body: JSON.stringify(
              g.measurementType === 'boolean' ? { completed: true } : { completed: true, currentValue: g.targetValue }
            ),
          });
        }
      });

      // A enables shareWeight & sharePhotos via modal + tests Escape close
      await pageA.getByRole('button', { name: 'Privacidad y duelo' }).click();
      const switches = pageA.locator('button[role="switch"]');
      await switches.nth(0).click(); // shareWeight
      await expect(pageA.getByText('Privacidad actualizada')).toBeVisible();
      await switches.nth(2).click(); // sharePhotos
      await pageA.keyboard.press('Escape');
      await expect(pageA.getByRole('dialog')).toBeHidden();

      // B reloads -> sees A's masked goal, shared weight (74.2 kg), and shared daily photo!
      await pageB.reload();
      await expect(pageB.getByText('Meta privada')).toBeVisible();
      await expect(pageB.getByText('74.2 kg')).toBeVisible();
      await expect(pageB.getByAltText(/Foto de progreso de Competidor Alfa/i)).toBeVisible();

      // Metric switcher: Reto (B wins 115 pts) -> Pasos (A leads 9.200 pasos)
      await pageB.getByRole('tab', { name: 'Pasos' }).click();
      await expect(pageB.getByText(/9\.200 pasos/)).toBeVisible();

      // 4. A leaves -> B becomes owner (1/2) -> B leaves -> empty state
      await pageA.getByRole('button', { name: 'Privacidad y duelo' }).click();
      await pageA.getByRole('button', { name: 'Salir del duelo' }).click();
      await pageA.getByRole('button', { name: 'Confirmar salida' }).click();
      await expect(pageA.getByRole('heading', { name: 'Creá un duelo 1v1' })).toBeVisible();

      await pageB.reload();
      await expect(pageB.getByText(/Esperando a tu compañero \(1\/2\)/)).toBeVisible();
      await expect(pageB.getByRole('button', { name: 'Generar nuevo código' })).toBeVisible();

      await pageB.getByRole('button', { name: 'Privacidad y duelo' }).click();
      await pageB.getByRole('button', { name: 'Salir del duelo' }).click();
      await pageB.getByRole('button', { name: 'Confirmar salida' }).click();
      await expect(pageB.getByRole('heading', { name: 'Creá un duelo 1v1' })).toBeVisible();
    } finally {
      await Promise.allSettled([ctxA?.close(), ctxB?.close()]);
    }
  });
});
