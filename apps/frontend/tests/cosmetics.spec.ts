import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  expectNoHorizontalOverflow,
  MOBILE_VIEWPORT,
  mockSessionApis,
  seedMobileSession,
  suppressNextDevTools,
  type AppearanceSeed,
} from './helpers/mobile-ai';

const EXCLUSIVE_THEMES = [
  'track-sunset',
  'cyber-pulse',
  'aurora',
  'obsidian-gold',
  'prism-holo',
] as const;

const contrastEvaluator = () => {
  function parseRgb(cssColor: string): [number, number, number] {
    const canvas = document.createElement('canvas');
    canvas.width = 1;
    canvas.height = 1;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = cssColor;
    ctx.fillRect(0, 0, 1, 1);
    const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
    return [r, g, b];
  }
  function luminance([r, g, b]: [number, number, number]): number {
    const srgb = [r, g, b].map((c) => {
      const v = c / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * srgb[0] + 0.7152 * srgb[1] + 0.0722 * srgb[2];
  }
  function ratio(fg: string, bg: string): number {
    const l1 = luminance(parseRgb(fg));
    const l2 = luminance(parseRgb(bg));
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
  }

  const rootStyles = getComputedStyle(document.documentElement);
  const read = (token: string) => rootStyles.getPropertyValue(token).trim();

  return {
    appearance: document.documentElement.getAttribute('data-appearance'),
    palette: document.documentElement.getAttribute('data-palette'),
    bodyOnCard: ratio(read('--text-primary'), read('--surface-card')),
    ctaOnAccent: ratio(read('--on-accent'), read('--accent-fill')),
  };
};

interface MockCosmeticsOptions {
  level?: number;
  cosmeticPoints?: number;
  planTier?: 'basico' | 'pro' | 'elite';
  ownedIds?: string[];
  unlockedIds?: string[];
  equipped?: {
    avatarFrame: string;
    cardFinish: string;
    banner: string;
    globalTheme: string | null;
    title: string | null;
    pinnedAchievementCodes: string[];
  };
}

async function setupCosmeticsMockState(page: Page, opts: MockCosmeticsOptions = {}) {
  // Catch-all primero para APIs secundarias no mockeadas
  await page.route('**/api/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({}),
    });
  });

  // Luego mockSessionApis (auth/me, sync, challenges, logs) para que tenga prioridad LIFO sobre el catch-all
  await mockSessionApis(page);

  const equipCalls: Array<Record<string, unknown>> = [];
  const state = {
    cosmeticPoints: opts.cosmeticPoints ?? 400,
    totalXp: 500,
    level: opts.level ?? 4,
    planTier: opts.planTier ?? 'basico',
    ownedIds: [...(opts.ownedIds ?? [])],
    unlockedIds: [
      'none',
      'neon-ring',
      'matte',
      ...(opts.unlockedIds ?? []),
    ],
    equipped: {
      avatarFrame: opts.equipped?.avatarFrame ?? 'neon-ring',
      cardFinish: opts.equipped?.cardFinish ?? 'matte',
      banner: opts.equipped?.banner ?? 'none',
      globalTheme: opts.equipped?.globalTheme ?? null,
      title: opts.equipped?.title ?? null,
      pinnedAchievementCodes: [...(opts.equipped?.pinnedAchievementCodes ?? [])],
      profileTheme: 'none',
      profileThemeConfig: null,
      paletteMode: 'palette',
    },
    unlockedAchievements: [
      { code: 'first_day', title: 'Primer Paso', icon: 'footprints', tier: 'bronze', category: 'challenge' },
      { code: 'streak_7', title: 'Constancia', icon: 'flame', tier: 'silver', category: 'challenge' },
      { code: 'workout_1', title: 'Primer Entreno', icon: 'dumbbell', tier: 'bronze', category: 'fitness' },
      { code: 'hydration_7', title: 'Hidratación Pro', icon: 'droplets', tier: 'silver', category: 'nutrition' },
    ],
  };

  await page.route('**/api/users/plan**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        planTier: state.planTier,
        entitlements: {
          tier: state.planTier,
          customPalettes: state.planTier !== 'basico',
          aiDailyLimit: 20,
        },
        aiUsage: { used: 0, limit: 20, remaining: 20, resetAt: Date.now() + 86400000 },
      }),
    });
  });

  await page.route(/\/api\/users\/cosmetics(\?.*)?$/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(state),
    });
  });

  await page.route('**/api/users/cosmetics/purchase**', async (route) => {
    const body = route.request().postDataJSON() as { cosmeticId: string };
    const priceMap: Record<string, number> = {
      'ember-pulse': 120,
      'track-sunset': 260,
      'topo-mesh': 150,
      'title-disciplina-diaria': 100,
    };
    const price = priceMap[body.cosmeticId] ?? 100;
    state.cosmeticPoints = Math.max(0, state.cosmeticPoints - price);
    if (!state.ownedIds.includes(body.cosmeticId)) state.ownedIds.push(body.cosmeticId);
    if (!state.unlockedIds.includes(body.cosmeticId)) state.unlockedIds.push(body.cosmeticId);
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ purchasedId: body.cosmeticId, ...state }),
    });
  });

  await page.route('**/api/users/cosmetics/equip**', async (route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    equipCalls.push(body);
    if ('avatarFrame' in body) state.equipped.avatarFrame = String(body.avatarFrame);
    if ('cardFinish' in body) state.equipped.cardFinish = String(body.cardFinish);
    if ('banner' in body) state.equipped.banner = (body.banner as string | null) ?? 'none';
    if ('globalTheme' in body) state.equipped.globalTheme = (body.globalTheme as string | null) ?? null;
    if ('title' in body) state.equipped.title = (body.title as string | null) ?? null;
    if (body.paletteMode === 'theme' || body.paletteMode === 'palette') {
      state.equipped.paletteMode = body.paletteMode;
    }
    if (Array.isArray(body.pinnedAchievementCodes)) {
      state.equipped.pinnedAchievementCodes = body.pinnedAchievementCodes as string[];
    }
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(state),
    });
  });

  const buildProfilePayload = () => ({
    user: {
      id: 'u-mobile-1',
      name: 'Facu Mobile',
      email: 'mobile@test.com',
      registeredAt: '2026-10-01T00:00:00.000Z',
      planTier: state.planTier,
      cosmeticPoints: state.cosmeticPoints,
      initialWeight: 82,
      currentWeight: 79,
      targetWeight: 75,
      height: 178,
      weightHistory: [],
      sideQuests: [],
    },
    stats: {
      totalChallengesCompleted: 0,
      totalDaysCompleted: 12,
      totalWeightLost: 3,
    },
    achievements: state.unlockedAchievements.map((a, idx) => ({
      id: `ach-${idx}`,
      code: a.code,
      category: a.category,
      tier: a.tier,
      xpReward: 50,
      title: a.title,
      description: `Logro ${a.title}`,
      icon: a.icon,
      color: '#f43f5e',
      unlocked: true,
      unlockedAt: '2026-12-01T00:00:00.000Z',
      progress: 1,
      total: 1,
    })),
    cosmetics: {
      equipped: state.equipped,
      ownedIds: state.ownedIds,
      cosmeticPoints: state.cosmeticPoints,
    },
    progression: {
      totalXp: state.totalXp,
      level: state.level,
      rankTitle: 'Constante',
      currentLevelXp: 100,
      nextLevelXp: 250,
      progressPercent: 40,
      cosmeticPoints: state.cosmeticPoints,
      xpThisWeek: 120,
      dailyRoll: { date: '2026-12-06', available: false, claimed: false, outcome: null },
      weeklyChest: {
        weekKey: '2026-W49',
        daysCompletedThisWeek: 5,
        targetDays: 5,
        maxStreak: 5,
        available: false,
        claimed: false,
        outcome: null,
      },
      recentEvents: [],
    },
    publicProfile: { enabled: true, handle: 'facu-mobile', showChallenge: true },
  });

  await page.route('**/api/sync**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        syncVersion: 1,
        challenge: {
          id: 'ch-1',
          difficulty: 'Custom',
          isActive: true,
          startDate: '2026-04-10',
          currentDay: 6,
          streak: 5,
          points: 120,
          achievements: [],
          customGoalsTemplate: [],
          dailyLogs: [],
          periodGoals: [],
        },
        quests: [],
        availableQuests: [],
        nutrition: { meals: [], goals: null },
        workouts: [],
        profile: buildProfilePayload(),
      }),
    });
  });

  await page.route('**/api/users/profile**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(buildProfilePayload()),
    });
  });

  await page.route('**/api/strava/status**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ connected: false }),
    });
  });

  return { state, equipCalls };
}

/** Settings mounts its sections progressively on mobile, so wait for the grid. */
async function openAppearanceSection(page: Page) {
  await expect(page.getByRole('heading', { name: 'Paleta de colores' })).toBeVisible();
}

test.describe('Cosmetics E2E — Mobile (360x740)', () => {
  test.use({
    viewport: MOBILE_VIEWPORT,
    hasTouch: true,
    isMobile: true,
  });

  test('CustomizeProfileSheet: 6 pestañas, compra, auto-equipamiento, vitrina con pin legacy y upgrade gate', async ({
    page,
  }) => {
    await suppressNextDevTools(page);
    await seedMobileSession(page, { appearance: 'dark', palette: 'pink-neon' });
    await mockSessionApis(page);
    await setupCosmeticsMockState(page, {
      level: 4,
      cosmeticPoints: 400,
      planTier: 'basico',
      equipped: {
        avatarFrame: 'neon-ring',
        cardFinish: 'matte',
        banner: 'none',
        globalTheme: null,
        title: null,
        // Pin legacy guardado por título en lugar de code
        pinnedAchievementCodes: ['Primer Paso'],
      },
    });

    await page.goto('/profile?customize=avatarFrame');
    const dialog = page.getByRole('dialog', { name: /Personalizar perfil y Tienda/i });
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await expect(dialog.getByText('400 pts')).toBeVisible();
    await expect(dialog.getByText('Nivel 4')).toBeVisible();

    // Recorrer las 7 categorías desde el selector compacto, sin overflow horizontal
    for (const tabName of ['Marcos', 'Temas', 'Colores', 'Acabados', 'Portadas', 'Títulos', 'Vitrina']) {
      await dialog.getByRole('button', { name: /Sección de tienda/ }).click();
      await dialog.getByRole('option', { name: tabName, exact: true }).click();
      await expectNoHorizontalOverflow(page, `tab-${tabName}`);
    }

    // Volver a Marcos, previsualizar y comprar Pulso Ardiente (120 pts)
    await dialog.getByRole('button', { name: /Sección de tienda/ }).click();
    await dialog.getByRole('option', { name: 'Marcos', exact: true }).click();
    await dialog.getByText('Pulso Ardiente').click();
    const emberBuyBtn = dialog
      .locator('div', { hasText: 'Pulso Ardiente' })
      .getByRole('button', { name: /120 pts/i })
      .first();
    await emberBuyBtn.click();

    await expect(dialog.getByText('280 pts')).toBeVisible();
    await expect(dialog.getByText('Nivel 4')).toBeVisible();

    // Verificar upgrade gate al tocar Corona Elite
    const elitePlanBtn = dialog.getByRole('button', { name: /Plan ELITE/i }).first();
    await elitePlanBtn.click();
    await expect(page.getByText(/Corona Elite es exclusivo del plan ELITE/i)).toBeVisible();
    // Cerrar modal de upgrade si apareció
    const upgradeDialog = page.getByRole('dialog').last();
    const closeUpgrade = upgradeDialog.getByRole('button', { name: /Cerrar|Cancelar|Entendido|Ahora no|Más tarde/i }).first();
    if (await closeUpgrade.isVisible().catch(() => false)) {
      await closeUpgrade.click();
    } else {
      await page.keyboard.press('Escape');
    }

    // Ir a Títulos: comprar, auto-equipar y quitar "Disciplina Diaria"
    await dialog.getByRole('button', { name: /Sección de tienda/ }).click();
    await dialog.getByRole('option', { name: 'Títulos', exact: true }).click();
    const buyTitleBtn = dialog
      .locator('div', { hasText: 'Disciplina Diaria' })
      .getByRole('button', { name: /100 pts/i })
      .first();
    await buyTitleBtn.click();
    await expect(dialog.getByText('180 pts')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Quitar' })).toBeVisible();
    await dialog.getByRole('button', { name: 'Quitar' }).click();
    await expect(dialog.getByRole('button', { name: 'Equipar' }).first()).toBeVisible();

    // Ir a Vitrina: desfijar el pin legacy ("Primer Paso"), luego fijar 3 y bloquear el 4to
    await dialog.getByRole('button', { name: /Sección de tienda/ }).click();
    await dialog.getByRole('option', { name: 'Vitrina', exact: true }).click();
    await expect(dialog.getByText('(1/3)')).toBeVisible();
    await dialog.getByRole('button', { name: /Primer Paso/i }).click();
    await expect(dialog.getByText('(0/3)')).toBeVisible();

    await dialog.getByRole('button', { name: /Primer Paso/i }).click();
    await dialog.getByRole('button', { name: /Constancia/i }).click();
    await dialog.getByRole('button', { name: /Primer Entreno/i }).click();
    await expect(dialog.getByText('(3/3)')).toBeVisible();

    await dialog.getByRole('button', { name: /Hidratación Pro/i }).click();
    await expect(page.getByText(/Podés fijar hasta 3 insignias/i)).toBeVisible();
  });

  test('CustomizeProfileSheet: dropdown de categorías cierra al seleccionar y al pulsar fuera', async ({
    page,
  }) => {
    await suppressNextDevTools(page);
    await seedMobileSession(page, { appearance: 'dark', palette: 'pink-neon' });
    await mockSessionApis(page);
    const { equipCalls } = await setupCosmeticsMockState(page, {
      level: 4,
      cosmeticPoints: 400,
      planTier: 'basico',
      equipped: {
        avatarFrame: 'neon-ring',
        cardFinish: 'matte',
        banner: 'none',
        globalTheme: null,
        title: null,
        pinnedAchievementCodes: [],
      },
    });

    await page.goto('/profile?customize=avatarFrame');
    const dialog = page.getByRole('dialog', { name: /Personalizar perfil y Tienda/i });
    await expect(dialog).toBeVisible({ timeout: 15_000 });

    const trigger = dialog.getByRole('button', { name: /Sección de tienda/ });
    const callsBefore = equipCalls.length;

    // Seleccionar una categoría debe cerrar el dropdown y actualizar el disparador.
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await dialog.getByRole('option', { name: 'Temas', exact: true }).click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(trigger).toContainText('Temas');

    // Un clic fuera debe cerrar el dropdown sin activar la tarjeta subyacente.
    await trigger.click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');
    await dialog.getByText('400 pts').click();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    expect(equipCalls.length).toBe(callsBefore);
  });

  test('AppearanceSection en Ajustes: temas exclusivos fusionados en la paleta, redirect si bloqueado y reset al volver a paleta base', async ({
    page,
  }) => {
    await suppressNextDevTools(page);
    await seedMobileSession(page, { appearance: 'dark', palette: 'pink-neon' });
    await mockSessionApis(page);
    const { equipCalls } = await setupCosmeticsMockState(page, {
      level: 8,
      planTier: 'basico',
      ownedIds: ['track-sunset'],
      unlockedIds: ['track-sunset'],
    });

    await page.goto('/settings');
    await openAppearanceSection(page);
    // Exclusives now live inside the colour palette grid, not a separate section
    await expect(page.getByRole('heading', { name: 'Paleta de colores' })).toBeVisible();
    await expect(page.getByText('Temas exclusivos')).toHaveCount(0);
    await expect(page.getByText('Personalizar colores')).toHaveCount(0);
    await expectNoHorizontalOverflow(page, 'settings-exclusive-themes');

    // Activar tema exclusivo desbloqueado (siempre en modo "Mi paleta")
    await page.getByRole('button', { name: 'Atardecer de Pista', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.getAttribute('data-palette')))
      .toBe('track-sunset');

    // Volver a Pink Neon debe enviar globalTheme: null al backend
    await page.getByRole('button', { name: 'Pink Neon', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.getAttribute('data-palette')))
      .toBe('pink-neon');
    expect(equipCalls.some((c) => c.globalTheme === null)).toBe(true);

    // Clic en tema bloqueado comprable (Ciber-Pulso) redirige a /profile?customize=globalTheme
    await page.getByRole('button', { name: /Ciber-Pulso/i }).dispatchEvent('click');
    await expect(page).toHaveURL(/\/profile/, { timeout: 15_000 });
  });

  test('AppearanceSection: modo estricto bloquea las paletas base y persiste la política', async ({
    page,
  }) => {
    await suppressNextDevTools(page);
    await seedMobileSession(page, { appearance: 'dark', palette: 'track-sunset' as never });
    await mockSessionApis(page);
    const { equipCalls } = await setupCosmeticsMockState(page, {
      level: 8,
      planTier: 'basico',
      // Strict mode always shows the equipped theme's palette, so the tile must
      // look equipped (unlocked + owned) or it renders as a locked shop item.
      ownedIds: ['track-sunset'],
      unlockedIds: ['track-sunset'],
      equipped: {
        avatarFrame: 'neon-ring',
        cardFinish: 'matte',
        banner: 'none',
        globalTheme: 'track-sunset',
        title: null,
        pinnedAchievementCodes: [],
      },
    });

    await page.goto('/settings');
    await openAppearanceSection(page);
    await expect(page.getByRole('heading', { name: 'Paleta de colores' })).toBeVisible();

    // Activar el modo estricto: las paletas base quedan bloqueadas
    await page.getByRole('radio', { name: /Tema estricto/i }).click();
    await expect.poll(async () => equipCalls.some((c) => c.paletteMode === 'theme')).toBe(true);
    await expect(page.getByText(/Paleta del tema equipado/i)).toBeVisible();

    // Tocar Pink Neon bloqueada no cambia la paleta. El tile está `aria-disabled`
    // (bloqueado, no inerte), así que se dispara el click sin esperar "enabled".
    await page.getByRole('button', { name: 'Pink Neon', exact: true }).dispatchEvent('click');
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.getAttribute('data-palette')))
      .toBe('track-sunset');

    // Volver a "Mi paleta" desbloquea las paletas base
    await page.getByRole('radio', { name: /Mi paleta/i }).click();
    await expect.poll(async () => equipCalls.some((c) => c.paletteMode === 'palette')).toBe(true);
    await page.getByRole('button', { name: 'Pink Neon', exact: true }).click();
    await expect
      .poll(async () => page.evaluate(() => document.documentElement.getAttribute('data-palette')))
      .toBe('pink-neon');
  });

  test('ShareProgressModal renderiza tarjeta con cosméticos equipados sin errores', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await suppressNextDevTools(page);
    await seedMobileSession(page, { appearance: 'dark', palette: 'pink-neon' });
    await mockSessionApis(page);
    await setupCosmeticsMockState(page, {
      level: 8,
      planTier: 'pro',
      unlockedIds: ['gold-crest', 'obsidian-foil', 'title-constancia', 'aurora'],
      equipped: {
        avatarFrame: 'gold-crest',
        cardFinish: 'obsidian-foil',
        banner: 'none',
        globalTheme: 'aurora',
        title: 'title-constancia',
        pinnedAchievementCodes: ['streak_7', 'first_day'],
      },
    });

    await page.goto('/profile');
    const shareBtn = page.getByRole('button', { name: /Compartir/i }).first();
    await expect(shareBtn).toBeVisible({ timeout: 15_000 });
    await shareBtn.click();

    await expect(page.getByRole('dialog')).toBeVisible();
    await expectNoHorizontalOverflow(page, 'share-progress-modal');
    expect(errors).toEqual([]);
  });
});

for (const appearance of ['dark', 'light'] as AppearanceSeed[]) {
  for (const theme of EXCLUSIVE_THEMES) {
    test.describe(`Exclusive Theme WCAG & Axe — ${appearance} / ${theme}`, () => {
      test.use({
        viewport: MOBILE_VIEWPORT,
        hasTouch: true,
        isMobile: true,
        colorScheme: appearance,
      });

      test(`pasa contraste >= 4.5, sin overflow y sin violaciones axe (${appearance}/${theme})`, async ({
        page,
      }) => {
        await suppressNextDevTools(page);
        await seedMobileSession(page, { appearance, palette: theme as any });
        await mockSessionApis(page);
        await setupCosmeticsMockState(page, {
          level: 15,
          planTier: 'elite',
          unlockedIds: [...EXCLUSIVE_THEMES],
          equipped: {
            avatarFrame: 'elite-crown',
            cardFinish: 'prismatic',
            banner: 'elite-obsidian',
            globalTheme: theme,
            title: 'title-elite-vanguard',
            pinnedAchievementCodes: ['streak_7'],
          },
        });

        await page.goto('/profile?customize=globalTheme');
        const dialog = page.getByRole('dialog', { name: /Personalizar perfil y Tienda/i });
        await expect(dialog).toBeVisible({ timeout: 15_000 });

        const contrast = await page.evaluate(contrastEvaluator);
        expect(contrast.appearance).toBe(appearance);
        expect(contrast.palette).toBe(theme);
        expect(contrast.bodyOnCard, `bodyOnCard (${appearance}/${theme})`).toBeGreaterThanOrEqual(4.5);
        expect(contrast.ctaOnAccent, `ctaOnAccent (${appearance}/${theme})`).toBeGreaterThanOrEqual(4.5);

        await expectNoHorizontalOverflow(page, `wcag-${appearance}-${theme}`);

        const axeResults = await new AxeBuilder({ page })
          .include('[role="dialog"]')
          .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
          .analyze();

        const blocking = axeResults.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious'
        );
        expect(
          blocking.map((v) => `${v.id} (${v.nodes.length})`),
          `axe critical/serious for ${appearance}/${theme}`
        ).toEqual([]);
      });
    });
  }
}

for (const vp of [
  { name: 'mobile-360', viewport: MOBILE_VIEWPORT, isMobile: true, hasTouch: true },
  { name: 'desktop-1280', viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false },
]) {
  test.describe(`Break-UI Cosmetics & Public Profile — ${vp.name}`, () => {
    test.use({
      viewport: vp.viewport,
      isMobile: vp.isMobile,
      hasTouch: vp.hasTouch,
    });

    test(`renderiza /dev/new-systems-break sin overflow ni errores (${vp.name})`, async ({ page }) => {
      const errors: string[] = [];
      page.on('pageerror', (err) => errors.push(err.message));

      await suppressNextDevTools(page);
      await seedMobileSession(page, { appearance: 'dark', palette: 'pink-neon' });
      await mockSessionApis(page);
      await setupCosmeticsMockState(page);
      await page.goto('/dev/new-systems-break?section=cosmetics&mode=demo');
      await expect(page.locator('[data-break-section="cosmetics"]')).toBeVisible({ timeout: 15_000 });
      await expectNoHorizontalOverflow(page, `${vp.name}-cosmetics-demo`);

      await page.goto('/dev/new-systems-break?section=public-profile&mode=worst');
      await expectNoHorizontalOverflow(page, `${vp.name}-public-profile-worst`);

      expect(errors).toEqual([]);
    });
  });
}
