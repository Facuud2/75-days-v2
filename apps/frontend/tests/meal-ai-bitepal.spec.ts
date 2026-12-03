import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {
  mockSessionApis,
  seedMobileSession,
  suppressNextDevTools,
} from './helpers/mobile-ai';

async function mockDashboardSupportApis(page: import('@playwright/test').Page) {
  // Catch-all fallback for any unmocked API call so fake-e2e-jwt never triggers a 401 -> /login redirect
  await page.route('**/api/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({}),
    });
  });

  await page.route('**/api/stats/daily**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        date: '2026-12-02',
        consumed: 0,
        burned: 0,
        netBalance: 0,
        dailyGoal: 2442,
        remainingToGoal: 2442,
        macros: {
          proteinG: 0,
          carbG: 0,
          fatG: 0,
          goals: { proteinG: 150, carbG: 250, fatG: 70 },
        },
        workoutsCount: 0,
        totalWorkoutMin: 0,
        meals: [],
      }),
    });
  });

  await page.route('**/api/users/profile**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        dailyCaloriesGoal: 2442,
        proteinGoalG: 150,
        carbGoalG: 250,
        fatGoalG: 70,
      }),
    });
  });

  await page.route('**/api/quests**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ quests: [], available: [] }),
    });
  });
}

test.describe('BitePal 5-Stage AI Meal Scanner (375x812 Light & Dark)', () => {
  test.use({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
  });

  for (const appearance of ['light', 'dark'] as const) {
    test(`keyboard -> Mi comida tray -> edit/AI correction -> preparing -> daily progress confirmation & WCAG AA in ${appearance} mode`, async ({
      page,
    }, testInfo) => {
      await seedMobileSession(page, { appearance });
      await suppressNextDevTools(page);
      await mockDashboardSupportApis(page);
      await mockSessionApis(page, { difficulty: 'Medium' });

      await page.route('**/api/nutrition/custom-foods', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ customFoods: [] }),
        });
      });

      await page.route('**/api/nutrition/custom-foods/ingredients', async (route) => {
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({ ingredients: [] }),
        });
      });

      let shouldFailOnce = appearance === 'light';
      await page.route('**/api/ai/analyze-meal', async (route) => {
        const body = JSON.parse(route.request().postData() || '{}');

        // Deliberate 500 error probe on first attempt in light mode: verify draft preservation
        if (shouldFailOnce && body.textDescription) {
          shouldFailOnce = false;
          await route.fulfill({
            status: 500,
            contentType: 'application/json',
            body: JSON.stringify({ error: 'Error temporal del servicio IA' }),
          });
          return;
        }

        if (body.correctionPrompt) {
          await route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              isFood: true,
              rejectionReason: '',
              dishName:
                'Banana madura y manzana roja fresca cortada en rodajas sobre plato casero',
              coachComment: '¡Buen ajuste! Porción medida y balanceada.',
              confidence: 'high',
              assumptions: '',
              suggestedMealType: 'snack',
              items: [
                {
                  id: 'item-1',
                  name: 'Media banana pelada',
                  servingLabel: '1/2 unidad (60 g)',
                  estimatedGrams: 60,
                  calories: 53.4,
                  proteinG: 0.7,
                  carbG: 13.7,
                  fatG: 0.2,
                  fiberG: 1.6,
                  sugarG: 7.3,
                },
                {
                  id: 'item-2',
                  name: 'Manzana roja con cáscara',
                  servingLabel: '1 unidad (150 g)',
                  estimatedGrams: 150,
                  calories: 78,
                  proteinG: 0.4,
                  carbG: 20.7,
                  fatG: 0.3,
                  fiberG: 3.6,
                  sugarG: 15.6,
                },
              ],
              totals: {
                calories: 131,
                proteinG: 1.1,
                carbG: 34.4,
                fatG: 0.5,
                fiberG: 5.2,
                sugarG: 22.9,
              },
            }),
          });
          return;
        }

        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            isFood: true,
            rejectionReason: '',
            dishName: 'Banana y manzana fresca cortada en plato',
            coachComment: '¡Buenísima elección de fruta fresca para el día!',
            confidence: 'high',
            assumptions: '',
            suggestedMealType: 'snack',
            items: [
              {
                id: 'item-1',
                name: 'Banana pelada',
                servingLabel: '1 unidad mediana (115 g)',
                estimatedGrams: 115,
                calories: 102.35,
                proteinG: 1.3,
                carbG: 26.2,
                fatG: 0.4,
                fiberG: 3.0,
                sugarG: 14.0,
              },
              {
                id: 'item-2',
                name: 'Manzana roja con cáscara',
                servingLabel: '1 unidad (150 g)',
                estimatedGrams: 150,
                calories: 78,
                proteinG: 0.5,
                carbG: 20.7,
                fatG: 0.2,
                fiberG: 3.6,
                sugarG: 15.6,
              },
            ],
            totals: {
              calories: 180,
              proteinG: 1.8,
              carbG: 46.9,
              fatG: 0.6,
              fiberG: 6.6,
              sugarG: 29.6,
            },
          }),
        });
      });

      let loggedMealBody: any = null;
      await page.route('**/api/nutrition/meals**', async (route) => {
        const method = route.request().method();
        if (method === 'POST') {
          loggedMealBody = JSON.parse(route.request().postData() || '{}');
          await route.fulfill({
            status: 201,
            contentType: 'application/json',
            body: JSON.stringify({ id: 'meal-1', ...loggedMealBody }),
          });
          return;
        }
        await route.continue();
      });

      await page.goto('/dashboard');
      await page.getByRole('button', { name: 'Abrir acciones rápidas' }).click();
      await page.getByRole('button', { name: 'Registrar comida' }).click();

      const dialog = page.getByRole('dialog');
      await expect(dialog).toBeVisible();
      await expect(dialog.getByText('Escaneá una comida o una etiqueta nutricional')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Mis comidas' })).toBeVisible();
      await page.waitForTimeout(260);
      await page.screenshot({
        path: testInfo.outputPath(`bitepal-1-camera-${appearance}.png`),
      });

      // Switch to Keyboard mode
      await dialog.getByRole('button', { name: 'Describir comida con teclado' }).click();

      const descArea = dialog.getByLabel('Descripción de la comida');
      const initialDescHeight = await descArea.evaluate((el) => el.clientHeight);
      const multilineDraft =
        '1 banana mediana pelada\n1 manzana roja cortada en rodajas\n1 cucharadita de canela\n1 vaso de agua';
      await descArea.fill(multilineDraft);
      const grownDescHeight = await descArea.evaluate((el) => el.clientHeight);
      expect(grownDescHeight).toBeGreaterThanOrEqual(initialDescHeight);

      if (appearance === 'light') {
        await dialog.getByRole('button', { name: 'Calcular calorías con IA' }).click();
        await expect(dialog.getByRole('alert')).toBeVisible();
        await expect(descArea).toHaveValue(multilineDraft);
      }

      await dialog.getByRole('button', { name: 'Calcular calorías con IA' }).click();

      // Stage 3: TRAY ("Mi comida x2")
      await expect(dialog.getByRole('heading', { name: 'Mi comida' })).toBeVisible();
      await expect(dialog.getByText('x2', { exact: true })).toBeVisible();
      await expect(dialog.getByText('Banana pelada')).toBeVisible();
      await expect(dialog.getByText('Manzana roja con cáscara')).toBeVisible();
      await expect(dialog.getByRole('button', { name: 'Registrar 180 kcal' })).toBeVisible();

      await page.waitForTimeout(260);
      await page.screenshot({
        path: testInfo.outputPath(`bitepal-2-tray-${appearance}.png`),
      });

      // WCAG AA contrast check on TRAY
      const axeTray = await new AxeBuilder({ page })
        .include('[role="dialog"]')
        .analyze();
      expect(
        axeTray.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious')
      ).toEqual([]);

      // Tap edit on an item -> opens REVIEW editor
      await dialog.getByRole('button', { name: 'Editar Banana pelada' }).click();

      // Verify AI Correction composer auto-grows on line breaks
      const correctionArea = dialog.getByLabel('Corregir con IA');
      const hBefore = await correctionArea.evaluate((el) => el.clientHeight);
      await correctionArea.fill(
        'En realidad comí solo media banana\nY la manzana estaba sin miel ni azúcar agregada'
      );
      const hAfter = await correctionArea.evaluate((el) => el.clientHeight);
      expect(hAfter).toBeGreaterThan(hBefore);

      await dialog.getByRole('button', { name: 'Aplicar corrección con IA' }).click();
      await expect(dialog.getByText('Media banana pelada').first()).toBeVisible();

      // Item-1 is already expanded from TRAY tap; edit kcal manually by hand
      const kcalInput = dialog.locator('input[inputmode="numeric"]').nth(1);
      await kcalInput.fill('70');

      // Total updates directly: 70 + 78 = 148 kcal
      await expect(
        dialog.getByRole('button', { name: 'Registrar 148 kcal' })
      ).toBeVisible();

      // Zero horizontal overflow at 375px
      const overflow = await page.evaluate(() => ({
        docScrollWidth: document.documentElement.scrollWidth,
        viewportWidth: window.innerWidth,
      }));
      expect(overflow.docScrollWidth).toBeLessThanOrEqual(overflow.viewportWidth);

      // Register -> Stage 4 PREPARING -> Stage 5 CONFIRMED ("Progreso diario" + Listo)
      await dialog.getByRole('button', { name: 'Registrar 148 kcal' }).click();
      await expect.poll(() => loggedMealBody).not.toBeNull();
      expect(loggedMealBody.calories).toBe(148);

      await expect(dialog.getByRole('heading', { name: 'Progreso diario' })).toBeVisible({
        timeout: 4000,
      });
      await expect(dialog.getByText('+148 kcal')).toBeVisible();
      await expect(dialog.getByText('Carbos')).toBeVisible();
      await expect(dialog.getByText('Grasas')).toBeVisible();
      await expect(dialog.getByText('Proteínas')).toBeVisible();
      await expect(dialog.getByText('Fibra 5.2g')).toBeVisible();

      await page.waitForTimeout(300);
      await page.screenshot({
        path: testInfo.outputPath(`bitepal-3-confirmed-${appearance}.png`),
      });

      // WCAG AA contrast check on CONFIRMED
      const axeConfirmed = await new AxeBuilder({ page })
        .include('[role="dialog"]')
        .analyze();
      expect(
        axeConfirmed.violations.filter(
          (v) => v.impact === 'critical' || v.impact === 'serious'
        )
      ).toEqual([]);

      // User taps Listo -> closes dialog cleanly
      await dialog.getByRole('button', { name: 'Listo' }).click();
      await expect(dialog).toBeHidden({ timeout: 2000 });
    });
  }

  test('full photo flow: camera -> golden scanner -> Mi comida tray + append second item -> preparing -> confirmed', async ({
    page,
  }, testInfo) => {
    await seedMobileSession(page, { appearance: 'dark' });
    await suppressNextDevTools(page);
    await mockDashboardSupportApis(page);
    await mockSessionApis(page, { difficulty: 'Medium' });

    await page.route('**/api/nutrition/custom-foods', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ customFoods: [] }),
      });
    });
    await page.route('**/api/nutrition/custom-foods/ingredients', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ ingredients: [] }),
      });
    });

    let scanCount = 0;
    let resolveFirstAnalyze!: () => void;
    const firstAnalyzeGate = new Promise<void>((res) => {
      resolveFirstAnalyze = res;
    });

    await page.route('**/api/ai/analyze-meal', async (route) => {
      scanCount += 1;
      if (scanCount === 1) {
        await firstAnalyzeGate;
        await route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            isFood: true,
            rejectionReason: '',
            dishName: 'Yerba mate',
            coachComment: '¡Qué bebida tan genial! Me encanta este brebaje.',
            confidence: 'high',
            assumptions: '',
            suggestedMealType: 'snack',
            items: [
              {
                id: 'item-mate',
                name: 'Yerba mate',
                servingLabel: '3 cucharadas (25 ml)',
                estimatedGrams: 25,
                calories: 1,
                proteinG: 0,
                carbG: 0.2,
                fatG: 0,
                fiberG: 0,
                sugarG: 0,
              },
            ],
            totals: {
              calories: 1,
              proteinG: 0,
              carbG: 0.2,
              fatG: 0,
              fiberG: 0,
              sugarG: 0,
            },
          }),
        });
        return;
      }

      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          isFood: true,
          rejectionReason: '',
          dishName: 'Tostada integral',
          coachComment: '¡Gran combinación para acompañar el mate!',
          confidence: 'high',
          assumptions: '',
          suggestedMealType: 'snack',
          items: [
            {
              id: 'item-toast',
              name: 'Tostada integral',
              servingLabel: '1 rebanada (30 g)',
              estimatedGrams: 30,
              calories: 79,
              proteinG: 3.1,
              carbG: 14.5,
              fatG: 1.1,
              fiberG: 2.2,
              sugarG: 1.4,
            },
          ],
          totals: {
            calories: 79,
            proteinG: 3.1,
            carbG: 14.5,
            fatG: 1.1,
            fiberG: 2.2,
            sugarG: 1.4,
          },
        }),
      });
    });

    let postedMeal: any = null;
    await page.route('**/api/nutrition/meals**', async (route) => {
      if (route.request().method() === 'POST') {
        postedMeal = JSON.parse(route.request().postData() || '{}');
        await route.fulfill({
          status: 201,
          contentType: 'application/json',
          body: JSON.stringify({ id: 'meal-photo-1', ...postedMeal }),
        });
        return;
      }
      await route.continue();
    });

    await page.goto('/dashboard');
    await page.getByRole('button', { name: 'Abrir acciones rápidas' }).click();
    await page.getByRole('button', { name: 'Registrar comida' }).click();

    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();

    // Pick a real PNG image via gallery input
    await dialog
      .locator('input[aria-label="Seleccionar foto de comida de la galería"]')
      .setInputFiles('app/apple-icon.png');

    // Stage 2: Full-screen ANALYZING overlay
    const analyzingStatus = dialog.getByRole('status');
    await expect(analyzingStatus).toBeVisible();
    const box = await analyzingStatus.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.width).toBeGreaterThanOrEqual(370);
    expect(box!.height).toBeGreaterThanOrEqual(800);
    await expect(dialog.getByRole('button', { name: 'Cancelar análisis' })).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath('bitepal-photo-analyzing.png'),
    });

    // Release first analysis -> Stage 3 TRAY ("Mi comida x1", 1 kcal)
    resolveFirstAnalyze();
    await expect(dialog.getByRole('heading', { name: 'Mi comida' })).toBeVisible();
    await expect(dialog.getByText('x1', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Yerba mate')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Registrar 1 kcal' })).toBeVisible();

    // Tap + to scan/add another item to the same meal
    await dialog.getByRole('button', { name: 'Agregar otro alimento' }).click();
    await expect(dialog.getByText('Sumá otro alimento o bebida a tu comida')).toBeVisible();

    await dialog
      .locator('input[aria-label="Seleccionar foto de comida de la galería"]')
      .setInputFiles('app/apple-icon.png');

    // Tray now shows x2 and 80 kcal total
    await expect(dialog.getByText('x2', { exact: true })).toBeVisible();
    await expect(dialog.getByText('Tostada integral')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Registrar 80 kcal' })).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath('bitepal-photo-tray-x2.png'),
    });

    // Tap Registrar 80 kcal -> Stage 4 PREPARING -> Stage 5 CONFIRMED
    await dialog.getByRole('button', { name: 'Registrar 80 kcal' }).click();
    await expect.poll(() => postedMeal).not.toBeNull();
    expect(postedMeal.calories).toBe(80);

    await expect(dialog.getByRole('heading', { name: 'Progreso diario' })).toBeVisible({
      timeout: 4000,
    });
    await expect(dialog.getByText('+80 kcal')).toBeVisible();

    await page.screenshot({
      path: testInfo.outputPath('bitepal-photo-confirmed.png'),
    });

    await dialog.getByRole('button', { name: 'Listo' }).click();
    await expect(dialog).toBeHidden({ timeout: 2000 });
  });
});
