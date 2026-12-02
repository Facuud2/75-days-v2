import type { DailyStats, Meal, MealRoutine, MealRoutineItem } from '@/lib/api/health';
import type { DevDataset } from '@/components/dev/DevDatasetPicker';

const PANORAMA_SVG_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="200" viewBox="0 0 4000 200" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" x2="1" y1="0" y2="0"><stop offset="0%" stop-color="#f59e0b"/><stop offset="50%" stop-color="#ef4444"/><stop offset="100%" stop-color="#8b5cf6"/></linearGradient></defs><rect width="4000" height="200" fill="url(#g)"/><circle cx="2000" cy="100" r="46" fill="rgba(255,255,255,0.85)"/><circle cx="2000" cy="100" r="22" fill="#f97316"/></svg>'
  );

const TALL_SVG_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="4000" viewBox="0 0 200 4000" preserveAspectRatio="xMidYMid slice"><defs><linearGradient id="g" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stop-color="#10b981"/><stop offset="100%" stop-color="#0284c7"/></linearGradient></defs><rect width="200" height="4000" fill="url(#g)"/><circle cx="100" cy="2000" r="46" fill="rgba(255,255,255,0.85)"/><circle cx="100" cy="2000" r="22" fill="#0ea5e9"/></svg>'
  );

function buildWorstMeals(date: string): Meal[] {
  return [
    {
      id: 'worst-meal-1',
      mealType: 'breakfast',
      name: 'Aleksandra Wiśniewska-Kowalczyk — Ensalada Mediterránea de Pollo Grillado con Quinoa Orgánica, Palta Hass, Tomates Cherry Asados y Aderezo de Tahini Extra Proteico',
      calories: 14850.300000000001,
      proteinG: 184.5,
      carbG: 210.2,
      fatG: 62.4,
      fiberG: 34.5,
      sugarG: 18.2,
      photoUrl: 'https://invalid.example.test/meal-404.jpg',
      createdAt: `${date}T08:15:00.000Z`,
    },
    {
      id: 'worst-meal-2',
      mealType: 'lunch',
      name: 'Benachrichtigungseinstellungen-Superfood-Protein-Smoothie-Bowl-bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      calories: 1284,
      proteinG: 64.2,
      carbG: 98.1,
      fatG: 24.6,
      fiberG: 19.0,
      sugarG: 42.1,
      photoUrl: PANORAMA_SVG_DATA_URL,
      createdAt: `${date}T13:05:00.000Z`,
    },
    {
      id: 'worst-meal-3',
      mealType: 'snack',
      name: '<script>window.__xss=1</script> **Pollo** &amp; <b>Arroz</b>',
      calories: 0.1 + 0.2,
      proteinG: 0.1 + 0.2,
      carbG: 12.3456789,
      fatG: 4.5,
      fiberG: 2.1,
      sugarG: 1.4,
      photoUrl: TALL_SVG_DATA_URL,
      createdAt: `${date}T16:40:00.000Z`,
    },
    {
      id: 'worst-meal-4',
      mealType: 'dinner',
      name: 'نور الهدى عبد الرحمن — كبسة دجاج بالبهارات',
      calories: 980,
      proteinG: 52,
      carbG: 88,
      fatG: 32,
      fiberG: 8,
      sugarG: 6,
      photoUrl: null,
      createdAt: '1970-01-01T00:00:00.000Z',
    },
    {
      id: 'worst-meal-5',
      mealType: 'lunch',
      name: 'Phở Bò Đặc Biệt — Đặng Thị Ngọc Hân',
      calories: 645,
      proteinG: 41,
      carbG: 72,
      fatG: 18,
      fiberG: 5,
      sugarG: 7,
      photoUrl: null,
    },
    {
      id: 'worst-meal-6',
      mealType: 'dinner',
      name: '👩🏽‍💻 Priya · 王秀英特製麻婆豆腐定食',
      calories: 24999,
      proteinG: 199,
      carbG: 340,
      fatG: 88,
      fiberG: 22,
      sugarG: 14,
      photoUrl: null,
      createdAt: `${date}T21:10:00.000Z`,
    },
    {
      id: 'worst-meal-7',
      mealType: 'snack',
      name: 'J',
      calories: 1,
      proteinG: 0,
      carbG: 0,
      fatG: 0,
      fiberG: 0,
      sugarG: 0,
      photoUrl: null,
      createdAt: `${date}T18:00:00.000Z`,
    },
    {
      id: 'worst-meal-8',
      mealType: 'breakfast',
      name: "  Seán O'Brien-Ó Súilleabháin's   Oats  ",
      calories: 410,
      proteinG: 18,
      carbG: 56,
      fatG: 11,
      fiberG: 9,
      sugarG: 8,
      photoUrl: null,
      createdAt: `${date}T09:30:00.000Z`,
    },
  ];
}

function buildWorstMealRoutines(): MealRoutine[] {
  const items: MealRoutineItem[] = [
    {
      id: 'worst-routine-item-1',
      dayOfWeek: null,
      mealType: 'breakfast',
      name: 'Aleksandra Wiśniewska-Kowalczyk · Bowl Proteico con Avena Fermentada, Semillas de Chía, Frutos Rojos y Mantequilla de Almendras Artesanal',
      calories: 12840,
      proteinG: 1284,
      carbG: 650,
      fatG: 320,
      prepTimeMin: 15,
      order: 0,
    },
    {
      id: 'worst-routine-item-2',
      dayOfWeek: null,
      mealType: 'lunch',
      name: 'Benachrichtigungseinstellungen-bartholomew.fitzgerald@northwind-industries-holdings.example.com',
      calories: 920,
      proteinG: 74,
      carbG: 86,
      fatG: 26,
      prepTimeMin: 25,
      order: 1,
    },
    {
      id: 'worst-routine-item-3',
      dayOfWeek: null,
      mealType: 'snack',
      name: '<script>window.__xssRoutine=1</script> **Yogur** &amp; Nueces',
      calories: 245,
      proteinG: 24,
      carbG: 16,
      fatG: 9,
      prepTimeMin: 3,
      order: 2,
    },
    {
      id: 'worst-routine-item-4',
      dayOfWeek: null,
      mealType: 'dinner',
      name: 'نور الهدى عبد الرحمن — سمك مشوي مع أرز بني',
      calories: 710,
      proteinG: 58,
      carbG: 62,
      fatG: 21,
      prepTimeMin: 30,
      order: 3,
    },
  ];

  return [
    {
      id: 'worst-meal-routine-1',
      userId: 'dev-user',
      name: 'Rutina Nutricional Hiperproteica — Aleksandra Wiśniewska-Kowalczyk · Fase Definición Extrema Semana 12 (Edición 120c)',
      description: 'Plan diario extremo para pruebas de desbordamiento y renderizado.',
      mode: 'daily',
      goalTag: 'high_protein',
      isActive: true,
      items,
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    },
  ];
}

function buildThousandMeals(date: string): Meal[] {
  const slots: Meal['mealType'][] = ['breakfast', 'lunch', 'snack', 'dinner'];
  const bases = [
    'Pechuga grillada con arroz integral',
    'Avena proteica con frutos rojos',
    'Salmón al horno con batata',
    'Yogur griego con almendras',
    'Tostadas integrales con palta y huevo',
  ];

  return Array.from({ length: 1000 }, (_, i) => {
    const mealType = slots[i % slots.length];
    const hour = String(6 + (i % 16)).padStart(2, '0');
    const min = String((i * 7) % 60).padStart(2, '0');
    return {
      id: `thousand-meal-${i + 1}`,
      mealType,
      name: `${bases[i % bases.length]} #${i + 1}`,
      calories: 250 + ((i * 17) % 450),
      proteinG: 15 + (i % 35),
      carbG: 20 + (i % 50),
      fatG: 6 + (i % 20),
      fiberG: 3 + (i % 8),
      sugarG: 2 + (i % 12),
      photoUrl: null,
      createdAt: `${date}T${hour}:${min}:00.000Z`,
    };
  });
}

export function buildDevNutritionData(
  dataset: DevDataset,
  date: string,
  realStats: DailyStats | undefined,
  realRoutines: MealRoutine[]
): { stats: DailyStats | undefined; mealRoutines: MealRoutine[] } {
  if (dataset === 'demo') {
    return { stats: realStats, mealRoutines: realRoutines };
  }

  if (dataset === 'empty') {
    return {
      stats: {
        date,
        consumed: 0,
        burned: 0,
        netBalance: 0,
        dailyGoal: 2000,
        remainingToGoal: 2000,
        macros: {
          proteinG: 0,
          carbG: 0,
          fatG: 0,
          fiberG: 0,
          sugarG: 0,
          goals: { proteinG: 150, carbGoalG: 200, carbG: 200, fatG: 65 } as any,
        },
        workoutsCount: 0,
        totalWorkoutMin: 0,
        meals: [],
      },
      mealRoutines: [],
    };
  }

  if (dataset === 'one') {
    const singleMeal: Meal = {
      id: 'one-meal-1',
      mealType: 'breakfast',
      name: 'Avena',
      calories: 1,
      proteinG: 1,
      carbG: 1,
      fatG: 1,
      fiberG: 1,
      sugarG: 1,
      photoUrl: null,
      createdAt: `${date}T08:00:00.000Z`,
    };

    const singleRoutine: MealRoutine = {
      id: 'one-meal-routine-1',
      userId: 'dev-user',
      name: 'Plan simple',
      description: null,
      mode: 'daily',
      goalTag: 'maintenance',
      isActive: true,
      items: [
        {
          id: 'one-routine-item-1',
          dayOfWeek: null,
          mealType: 'lunch',
          name: 'Pollo con ensalada',
          calories: 480,
          proteinG: 42,
          carbG: 28,
          fatG: 16,
          prepTimeMin: 15,
          order: 0,
        },
      ],
      createdAt: '2026-11-01T10:00:00.000Z',
      updatedAt: '2026-12-01T10:00:00.000Z',
    };

    return {
      stats: {
        date,
        consumed: 1,
        burned: 1,
        netBalance: 0,
        dailyGoal: 2000,
        remainingToGoal: 1999,
        macros: {
          proteinG: 1,
          carbG: 1,
          fatG: 1,
          fiberG: 1,
          sugarG: 1,
          goals: { proteinG: 150, carbG: 200, fatG: 65 },
        },
        workoutsCount: 1,
        totalWorkoutMin: 1,
        meals: [singleMeal],
      },
      mealRoutines: [singleRoutine],
    };
  }

  if (dataset === 'thousand') {
    const meals = buildThousandMeals(date);
    const consumed = meals.reduce((sum, m) => sum + m.calories, 0);
    return {
      stats: {
        date,
        consumed,
        burned: 1284,
        netBalance: consumed - 1284,
        dailyGoal: 2400,
        remainingToGoal: 2400 - consumed,
        macros: {
          proteinG: meals.reduce((sum, m) => sum + m.proteinG, 0),
          carbG: meals.reduce((sum, m) => sum + m.carbG, 0),
          fatG: meals.reduce((sum, m) => sum + m.fatG, 0),
          fiberG: meals.reduce((sum, m) => sum + (m.fiberG ?? 0), 0),
          sugarG: meals.reduce((sum, m) => sum + (m.sugarG ?? 0), 0),
          goals: { proteinG: 180, carbG: 260, fatG: 75 },
        },
        workoutsCount: 3,
        totalWorkoutMin: 135,
        meals,
      },
      mealRoutines: realRoutines,
    };
  }

  // 'worst'
  return {
    stats: {
      date,
      consumed: 2847.3,
      burned: 14850,
      netBalance: 2847.3 - 14850,
      dailyGoal: 2000,
      remainingToGoal: -847.3,
      macros: {
        proteinG: 214.30000000000004,
        carbG: 342.7,
        fatG: 98.9,
        fiberG: 148.5,
        sugarG: 189.2,
        goals: { proteinG: 150, carbG: 200, fatG: 65 },
      },
      workoutsCount: 12,
      totalWorkoutMin: 420,
      meals: buildWorstMeals(date),
    },
    mealRoutines: buildWorstMealRoutines(),
  };
}
