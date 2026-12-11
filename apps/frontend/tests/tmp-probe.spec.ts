import { expect, test } from '@playwright/test';
import {
  MOBILE_VIEWPORT,
  mockSessionApis,
  seedMobileSession,
  suppressNextDevTools,
} from './helpers/mobile-ai';

test.use({ viewport: MOBILE_VIEWPORT, isMobile: true, hasTouch: true });

test('intensidad — probe', async ({ page }) => {
  await suppressNextDevTools(page);
  await seedMobileSession(page, { appearance: 'dark', palette: 'pink-neon' });
  await page.route('**/api/**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }),
  );
  await mockSessionApis(page);

  const state = {
    cosmeticPoints: 954,
    totalXp: 500,
    level: 8,
    planTier: 'elite',
    ownedIds: ['synthwave-grid'],
    unlockedIds: ['none', 'neon-ring', 'matte', 'synthwave-grid'],
    equipped: {
      avatarFrame: 'neon-ring',
      cardFinish: 'matte',
      banner: 'none',
      globalTheme: null,
      title: null,
      pinnedAchievementCodes: [],
      profileTheme: 'synthwave-grid',
      profileThemeConfig: { cardDepth: 78, atmosphere: 85, glow: 72, toneShift: 55, ornaments: true },
      paletteMode: 'palette',
    },
    unlockedAchievements: [
      { code: 'first_day', title: 'Primer Paso', icon: 'footprints', tier: 'bronze', category: 'challenge' },
    ],
  };

  await page.route('**/api/users/plan**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        planTier: 'elite',
        entitlements: { tier: 'elite', customPalettes: true, aiDailyLimit: 20 },
        aiUsage: { used: 0, limit: 20, remaining: 20, resetAt: Date.now() + 86400000 },
      }),
    }),
  );

  await page.route(/\/api\/users\/cosmetics(\?.*)?$/, (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(state) }),
  );

  const profilePayload = () => ({
    user: { id: 'u-mobile-1', name: 'Facu Mobile', email: 'mobile@test.com', registeredAt: '2026-10-01T00:00:00.000Z', planTier: 'elite', cosmeticPoints: 954, initialWeight: 82, currentWeight: 79, targetWeight: 75, height: 178, weightHistory: [], sideQuests: [] },
    stats: { totalChallengesCompleted: 0, totalDaysCompleted: 12, totalWeightLost: 3 },
    achievements: [],
    cosmetics: { equipped: state.equipped, ownedIds: state.ownedIds, cosmeticPoints: 954 },
    progression: {
      totalXp: 500, level: 8, rankTitle: 'Constante', currentLevelXp: 100, nextLevelXp: 250, progressPercent: 40,
      cosmeticPoints: 954, xpThisWeek: 120,
      dailyRoll: { date: '2026-12-06', available: false, claimed: false, outcome: null },
      weeklyChest: { weekKey: '2026-W49', daysCompletedThisWeek: 5, targetDays: 5, maxStreak: 5, available: false, claimed: false, outcome: null },
      recentEvents: [],
    },
    publicProfile: { enabled: true, handle: 'facu-mobile', showChallenge: true },
  });

  await page.route('**/api/users/profile**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(profilePayload()) }),
  );
  await page.route('**/api/strava/status**', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: false }) }),
  );

  const probe = async (label: string) =>
    page.evaluate((tag) => {
      const body = document.body;
      const sheet = document.querySelector('.pv2-sheet') as HTMLElement | null;
      const sheetParent = sheet?.parentElement as HTMLElement | null;
      const cs = sheet ? getComputedStyle(sheet) : null;
      const ps = sheetParent ? getComputedStyle(sheetParent) : null;
      return {
        tag,
        bodyClass: body.className,
        htmlClass: document.documentElement.className,
        dataAppTheme: document.documentElement.getAttribute('data-app-theme'),
        surfaceCard: getComputedStyle(document.documentElement).getPropertyValue('--surface-card'),
        sheetBg: cs?.backgroundColor,
        sheetParentClass: sheetParent?.className,
        sheetParentBg: ps?.backgroundColor,
        sheetParentFilter: ps?.backdropFilter,
        rootBg: getComputedStyle(document.documentElement).backgroundColor,
      };
    }, label);

  await page.goto('/profile?customize=profileTheme');
  const dialog = page.getByRole('dialog', { name: /Personalizar perfil y Tienda/i });
  await expect(dialog).toBeVisible({ timeout: 15_000 });
  await expect(dialog.getByRole('radiogroup')).toBeVisible({ timeout: 15_000 });

  console.log('INITIAL', JSON.stringify(await probe('initial'), null, 2));
  await dialog.getByRole('radio', { name: 'Intenso' }).click();
  await page.waitForTimeout(500);
  console.log('INTENSO', JSON.stringify(await probe('intenso'), null, 2));
});
