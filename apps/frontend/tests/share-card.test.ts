import { describe, expect, it } from 'vitest';
import {
  buildChallengeSharePayload,
  buildDailySharePayload,
  buildProfileSharePayload,
  buildWeeklySharePayload,
} from '@/lib/utils/shareCardData';
import {
  resolveEffectiveSharePaletteId,
  resolveShareThemeSpec,
} from '@/lib/utils/shareCardTheme';
import type { DailyLog, Goal } from '@/store/useChallengeStore';

describe('shareCardData', () => {
  const sampleGoals: Goal[] = [
    { id: '1', title: 'Entrenamiento 1', completed: true, measurementType: 'boolean' },
    {
      id: '2',
      title: 'Beber agua',
      completed: false,
      measurementType: 'numeric',
      currentValue: 2.5,
      targetValue: 4,
      targetUnit: 'L',
    },
    { id: '3', title: 'Leer 10 páginas', completed: true, measurementType: 'boolean' },
    { id: '4', title: 'Dieta limpia', completed: false, measurementType: 'boolean' },
  ];

  it('calcula correctamente un día incompleto/parcial', () => {
    const payload = buildDailySharePayload({
      date: '2026-11-25',
      dayNumber: 12,
      difficulty: 'Hard',
      goals: sampleGoals,
      streak: 11,
      userName: 'Facu Dev',
    });

    expect(payload.dayNumber).toBe(12);
    expect(payload.totalDays).toBe(75);
    expect(payload.completedCount).toBe(2);
    expect(payload.totalCount).toBe(4);
    expect(payload.remainingCount).toBe(2);
    expect(payload.progressPercent).toBe(50);
    expect(payload.isComplete).toBe(false);
    expect(payload.statusLabel).toBe('EN PROGRESO');
    expect(payload.handle).toBe('@facudev');
    expect(payload.difficultyLabel).toBe('Duro');
    expect(payload.items[1].progressText).toBe('2.5/4 L');
    expect(payload.items[1].progressRatio).toBe(0.625);
    expect(payload.items[0].progressText).toBeNull();
    expect(payload.items[0].progressRatio).toBeNull();
    expect(payload.challengeProgressPercent).toBe(16);
    expect(payload.recentDaysLabel).toBe('ÚLTIMOS 7 DÍAS');
    expect(payload.recentDays).toHaveLength(7);
    expect(payload.recentDays[0].dayNumber).toBe(6);
    expect(payload.recentDays[6].dayNumber).toBe(12);
    expect(payload.recentDays[6].isTargetDay).toBe(true);
    expect(payload.recentDays[6].status).toBe('current');
  });

  it('construye la ventana de Semana 1 con logs previos cuando dayNumber <= 7', () => {
    const completedGoals = sampleGoals.map((g) => ({ ...g, completed: true }));
    const logs: Record<string, DailyLog> = {
      '2026-11-24': { date: '2026-11-24', goals: [], status: 'success' },
      '2026-11-25': { date: '2026-11-25', goals: [], status: 'fail' },
    };

    const payload = buildDailySharePayload({
      date: '2026-11-26',
      dayNumber: 3,
      difficulty: 'Custom',
      goals: completedGoals,
      streak: 1,
      logs,
      userName: 'facuud2',
    });

    expect(payload.challengeProgressPercent).toBe(4);
    expect(payload.recentDaysLabel).toBe('SEMANA 1');
    expect(payload.recentDays.map((d) => d.dayNumber)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(payload.recentDays[0].status).toBe('success');
    expect(payload.recentDays[1].status).toBe('fail');
    expect(payload.recentDays[2].status).toBe('success');
    expect(payload.recentDays[2].isTargetDay).toBe(true);
    expect(payload.recentDays[3].status).toBe('future');
    expect(payload.recentCompletedCount).toBe(2);
  });

  it('calcula correctamente un día 100% completado', () => {
    const completedGoals = sampleGoals.map((g) => ({ ...g, completed: true }));
    const payload = buildDailySharePayload({
      date: '2026-11-25',
      dayNumber: 12,
      difficulty: 'Medium',
      goals: completedGoals,
      streak: 12,
      userName: 'María',
    });

    expect(payload.progressPercent).toBe(100);
    expect(payload.isComplete).toBe(true);
    expect(payload.remainingCount).toBe(0);
    expect(payload.statusLabel).toBe('DÍA COMPLETADO');
    expect(payload.handle).toBe('@maria');
  });

  it('maneja un día sin tareas completadas (0%) y sin tareas configuradas', () => {
    const noneCompleted = sampleGoals.map((g) => ({ ...g, completed: false }));
    const zeroPayload = buildDailySharePayload({
      date: '2026-11-25',
      dayNumber: 1,
      difficulty: 'Soft',
      goals: noneCompleted,
      streak: 0,
    });
    expect(zeroPayload.progressPercent).toBe(0);
    expect(zeroPayload.statusLabel).toBe('POR EMPEZAR');
    expect(zeroPayload.handle).toBeNull();

    const emptyPayload = buildDailySharePayload({
      date: '2026-11-25',
      dayNumber: 1,
      difficulty: 'Custom',
      goals: [],
      streak: 0,
    });
    expect(emptyPayload.progressPercent).toBe(0);
    expect(emptyPayload.statusLabel).toBe('SIN TAREAS DIARIAS');
  });

  it('construye el resumen del reto completo con grilla de 75 días', () => {
    const logs: Record<string, DailyLog> = {
      '2026-11-20': { date: '2026-11-20', goals: [], status: 'success' },
      '2026-11-21': { date: '2026-11-21', goals: [], status: 'success' },
      '2026-11-22': { date: '2026-11-22', goals: [], status: 'fail' },
      '2026-11-23': { date: '2026-11-23', goals: [], status: 'success' },
    };

    const payload = buildChallengeSharePayload({
      currentDay: 5,
      difficulty: 'Hard',
      streak: 1,
      startDate: '2026-11-20',
      logs,
      points: 450,
      userName: 'Facundo',
    });

    expect(payload.currentDay).toBe(5);
    expect(payload.progressPercent).toBe(7); // Math.round(5/75*100)
    expect(payload.completedDaysCount).toBe(3);
    expect(payload.dayGrid).toHaveLength(75);
    expect(payload.dayGrid[0]).toBe('success');
    expect(payload.dayGrid[2]).toBe('fail');
    expect(payload.dayGrid[4]).toBe('current');
    expect(payload.dayGrid[5]).toBe('future');
    expect(payload.handle).toBe('@facundo');
  });

  it('construye el payload de perfil con todos los datos y fallbacks seguros', () => {
    const payload = buildProfileSharePayload({
      name: '  Facu Dev  ',
      avatarUrl: 'https://example.com/avatar.png',
      bannerUrl: 'https://example.com/banner.png',
      quote: '  Disciplina sobre motivación  ',
      level: 5,
      memberSince: 'nov. 2026',
      streak: 14,
      challengesCompleted: 2,
      points: 450,
      currentDay: 22,
      isChallengeActive: true,
      difficulty: 'Hard',
      unlockedAchievements: 6,
      totalAchievements: 12,
      dayGrid: ['success', 'current', 'future'],
    });

    expect(payload.name).toBe('Facu Dev');
    expect(payload.handle).toBe('@facudev');
    expect(payload.initial).toBe('F');
    expect(payload.avatarUrl).toBe('https://example.com/avatar.png');
    expect(payload.bannerUrl).toBe('https://example.com/banner.png');
    expect(payload.quote).toBe('Disciplina sobre motivación');
    expect(payload.level).toBe(5);
    expect(payload.memberSince).toBe('nov. 2026');
    expect(payload.streak).toBe(14);
    expect(payload.challengesCompleted).toBe(2);
    expect(payload.points).toBe(450);
    expect(payload.currentDay).toBe(22);
    expect(payload.totalDays).toBe(75);
    expect(payload.isChallengeActive).toBe(true);
    expect(payload.difficultyLabel).toBe('Duro');
    expect(payload.unlockedAchievements).toBe(6);
    expect(payload.totalAchievements).toBe(12);
    expect(payload.dayGrid).toEqual(['success', 'current', 'future']);

    const emptyPayload = buildProfileSharePayload({
      name: '',
      quote: '   ',
      level: 0,
      streak: -3,
      currentDay: 120,
    });
    expect(emptyPayload.name).toBe('Usuario');
    expect(emptyPayload.quote).toBeNull();
    expect(emptyPayload.level).toBe(1);
    expect(emptyPayload.streak).toBe(0);
    expect(emptyPayload.currentDay).toBe(75);
    expect(emptyPayload.isChallengeActive).toBe(false);
    expect(emptyPayload.dayGrid).toEqual([]);
  });

  it('agrega módulos dinámicos reales al día solo cuando existen datos', () => {
    const emptyModules = buildDailySharePayload({
      date: '2026-12-03',
      dayNumber: 42,
      difficulty: 'Hard',
      goals: sampleGoals,
      streak: 10,
    });
    expect(emptyModules.workoutSummary).toBeNull();
    expect(emptyModules.nutritionSummary).toBeNull();
    expect(emptyModules.fastingSummary).toBeNull();
    expect(emptyModules.weightKg).toBeNull();
    expect(emptyModules.activeModulesCount).toBe(0);

    const richModules = buildDailySharePayload({
      date: '2026-12-03',
      dayNumber: 42,
      difficulty: 'Hard',
      goals: sampleGoals,
      streak: 19,
      dailyStats: {
        date: '2026-12-03',
        consumed: 2140,
        burned: 410,
        netBalance: 1730,
        dailyGoal: 2200,
        remainingToGoal: 60,
        macros: {
          proteinG: 152,
          carbG: 210,
          fatG: 70,
          goals: { proteinG: 160, carbG: 220, fatG: 70 },
        },
        workoutsCount: 1,
        totalWorkoutMin: 58,
        meals: [{ id: 'm1', mealType: 'lunch', name: 'Pollo', calories: 700, proteinG: 60, carbG: 40, fatG: 20 }],
      },
      workouts: [{ date: '2026-12-03', sport: 'strength', durationMin: 58, caloriesBurned: 410 }],
      fastingSessions: [
        {
          id: 'f1',
          date: '2026-12-03',
          mode: 'countdown',
          targetHours: 16,
          startedAt: '2026-12-02T20:00:00Z',
          endedAt: '2026-12-03T12:00:00Z',
          durationMin: 960,
          status: 'completed',
        },
      ],
      weightKg: 74.6,
    });

    expect(richModules.workoutSummary).toEqual({
      totalMinutes: 58,
      sessionsCount: 1,
      caloriesBurned: 410,
      primarySportLabel: 'Fuerza',
      distanceKm: null,
    });
    expect(richModules.nutritionSummary).toEqual({
      caloriesConsumed: 2140,
      calorieGoal: 2200,
      proteinG: 152,
      mealsCount: 1,
    });
    expect(richModules.fastingSummary).toEqual({
      durationHours: 16,
      targetHours: 16,
      completed: true,
    });
    expect(richModules.weightKg).toBe(74.6);
    expect(richModules.activeModulesCount).toBe(4);
  });

  it('construye el payload semanal dinámico con entrenos, metas semanales y fallback de solo hábitos', () => {
    const logs: Record<string, DailyLog> = {
      '2026-11-30': { date: '2026-11-30', goals: sampleGoals, status: 'success' },
      '2026-12-01': { date: '2026-12-01', goals: sampleGoals, status: 'success' },
      '2026-12-02': { date: '2026-12-02', goals: sampleGoals, status: 'fail' },
      '2026-12-03': { date: '2026-12-03', goals: sampleGoals, status: 'success' },
    };

    const habitOnlyWeek = buildWeeklySharePayload({
      referenceDate: '2026-12-03',
      currentDay: 11,
      startDate: '2026-11-23',
      difficulty: 'Medium',
      streak: 1,
      logs,
      userName: 'Facu',
    });

    expect(habitOnlyWeek.weekNumber).toBe(2);
    expect(habitOnlyWeek.elapsedDaysCount).toBe(4);
    expect(habitOnlyWeek.completedDaysCount).toBe(3);
    expect(habitOnlyWeek.consistencyPercent).toBe(75);
    expect(habitOnlyWeek.days).toHaveLength(7);
    expect(habitOnlyWeek.workoutSummary).toBeNull();
    expect(habitOnlyWeek.weeklyGoals).toBeNull();
    expect(habitOnlyWeek.nutritionSummary).toBeNull();
    expect(habitOnlyWeek.fastingSummary).toBeNull();

    const fullWeek = buildWeeklySharePayload({
      referenceDate: '2026-12-03',
      currentDay: 11,
      startDate: '2026-11-23',
      difficulty: 'Hard',
      streak: 8,
      logs,
      periodGoals: [
        {
          id: 'pg1',
          challengeId: 'c1',
          title: '4 entrenos',
          cadence: 'weekly',
          measurementType: 'count',
          targetValue: 4,
          currentValue: 4,
          periodNumber: 2,
          periodKey: 'W2',
          startDate: '2026-11-30',
          endDate: '2026-12-06',
          status: 'success',
        },
      ],
      recentWorkouts: [
        { date: '2026-11-30', sport: 'running', durationMin: 45, caloriesBurned: 420 },
        { date: '2026-12-01', sport: 'strength', durationMin: 60, caloriesBurned: 380 },
      ],
      dailyStatsByDate: {
        '2026-11-30': {
          date: '2026-11-30',
          consumed: 2000,
          burned: 420,
          netBalance: 1580,
          dailyGoal: 2200,
          remainingToGoal: 200,
          macros: { proteinG: 140, carbG: 200, fatG: 65, goals: { proteinG: 150, carbG: 220, fatG: 70 } },
          workoutsCount: 1,
          totalWorkoutMin: 45,
          meals: [],
        },
      },
      fastingHistory: [
        {
          id: 'f2',
          date: '2026-12-01',
          mode: 'countdown',
          targetHours: 16,
          startedAt: '2026-11-30T20:00:00Z',
          endedAt: '2026-12-01T12:00:00Z',
          durationMin: 900,
          status: 'completed',
        },
      ],
    });

    expect(fullWeek.workoutSummary).toEqual({
      totalMinutes: 105,
      sessionsCount: 2,
      caloriesBurned: 800,
    });
    expect(fullWeek.weeklyGoals).toEqual({
      completed: 1,
      total: 1,
      items: [{ title: '4 entrenos', completed: true }],
    });
    expect(fullWeek.nutritionSummary).toEqual({
      avgCalories: 2000,
      avgProteinG: 140,
      loggedDays: 1,
    });
    expect(fullWeek.fastingSummary).toEqual({
      avgHours: 15,
      completedCount: 1,
    });
  });

  it('calcula delta de peso, minutos acumulados y consistencia en el reto completo', () => {
    const logs: Record<string, DailyLog> = {
      '2026-11-20': { date: '2026-11-20', goals: [], status: 'success', weight: 80.5 },
      '2026-11-21': { date: '2026-11-21', goals: [], status: 'success' },
      '2026-11-22': { date: '2026-11-22', goals: [], status: 'success', weight: 78.1 },
    };

    const challenge = buildChallengeSharePayload({
      currentDay: 4,
      difficulty: 'Hard',
      streak: 3,
      startDate: '2026-11-20',
      logs,
      points: 1200,
      recentWorkouts: [
        { date: '2026-11-20', durationMin: 50 },
        { date: '2026-11-22', durationMin: 45 },
      ],
      achievementsCount: 5,
    });

    expect(challenge.consistencyPercent).toBe(75);
    expect(challenge.totalWorkoutMinutes).toBe(95);
    expect(challenge.totalWorkoutsCount).toBe(2);
    expect(challenge.weightDeltaKg).toBe(-2.4);
    expect(challenge.unlockedAchievementsCount).toBe(5);
  });

  it('construye el payload de perfil con cosméticos por defecto y límite de 3 insignias', () => {
    const baseProfile = buildProfileSharePayload({
      name: 'Facu Fit',
      level: 1,
      streak: 2,
      currentDay: 7,
      isChallengeActive: true,
      difficulty: 'Normal',
      unlockedAchievements: 1,
      totalAchievements: 6,
    });

    expect(baseProfile.handle).toBe('@facufit');
    expect(baseProfile.cosmetics).toEqual({
      avatarFrame: 'neon-ring',
      cardFinish: 'matte',
      levelTitle: null,
      featuredPins: [],
    });

    const deckedProfile = buildProfileSharePayload({
      name: 'Facu Fit',
      level: 12,
      cosmetics: {
        avatarFrame: 'conic-aura',
        cardFinish: 'obsidian-foil',
        levelTitle: 'Imparable',
        featuredPins: [
          { label: 'Racha 30D', tone: 'emerald' },
          { label: 'Madrugador', tone: 'amber' },
          { label: 'Fuerza Pro', tone: 'rose' },
          { label: 'Cuarto ignorado', tone: 'emerald' },
        ],
      },
    });

    expect(deckedProfile.cosmetics.avatarFrame).toBe('conic-aura');
    expect(deckedProfile.cosmetics.cardFinish).toBe('obsidian-foil');
    expect(deckedProfile.cosmetics.levelTitle).toBe('Imparable');
    expect(deckedProfile.cosmetics.featuredPins).toHaveLength(3);
    expect(deckedProfile.cosmetics.featuredPins.map((p) => p.label)).toEqual([
      'Racha 30D',
      'Madrugador',
      'Fuerza Pro',
    ]);
  });

  it('incluye pasos reales solo cuando existen datos y normaliza gamificación en día, semana, reto y perfil', () => {
    const dailyWithSteps = buildDailySharePayload({
      date: '2026-12-03',
      dayNumber: 15,
      difficulty: 'Hard',
      goals: sampleGoals,
      streak: 15,
      dailyStats: {
        date: '2026-12-03',
        consumed: 0,
        burned: 0,
        netBalance: 0,
        dailyGoal: 2000,
        remainingToGoal: 2000,
        macros: { proteinG: 0, carbG: 0, fatG: 0, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
        workoutsCount: 0,
        totalWorkoutMin: 0,
        steps: 10850,
        stepGoal: 10000,
        meals: [],
      },
      gamification: {
        level: 9,
        totalXp: 3420,
        xpProgressPercent: 68,
        rankTitle: 'Centurión',
        avatarFrame: 'gold-crest',
        cardFinish: 'brushed-gold',
        levelTitle: 'Incansable',
        featuredPins: [
          { label: 'Racha 14D', tone: 'emerald' },
          { label: '10k Pasos', tone: 'amber' },
          { label: 'Constancia', tone: 'rose' },
          { label: 'Extra ignorado', tone: 'emerald' },
        ],
      },
    });

    expect(dailyWithSteps.stepsSummary).toEqual({
      steps: 10850,
      stepGoal: 10000,
      completed: true,
    });
    expect(dailyWithSteps.activeModulesCount).toBe(1);
    expect(dailyWithSteps.gamification).toEqual({
      level: 9,
      totalXp: 3420,
      xpProgressPercent: 68,
      rankTitle: 'Centurión',
      avatarFrame: 'gold-crest',
      cardFinish: 'brushed-gold',
      levelTitle: 'Incansable',
      featuredPins: [
        { label: 'Racha 14D', tone: 'emerald' },
        { label: '10k Pasos', tone: 'amber' },
        { label: 'Constancia', tone: 'rose' },
      ],
      unlockedAchievements: undefined,
      totalAchievements: undefined,
    });

    const dailyWithoutSteps = buildDailySharePayload({
      date: '2026-12-03',
      dayNumber: 15,
      difficulty: 'Hard',
      goals: sampleGoals,
      streak: 15,
    });
    expect(dailyWithoutSteps.stepsSummary).toBeNull();
    expect(dailyWithoutSteps.gamification).toBeNull();

    const weeklyWithSteps = buildWeeklySharePayload({
      referenceDate: '2026-12-03',
      currentDay: 11,
      startDate: '2026-11-23',
      difficulty: 'Hard',
      streak: 8,
      logs: {},
      dailyStatsByDate: {
        '2026-11-30': {
          date: '2026-11-30',
          consumed: 0,
          burned: 0,
          netBalance: 0,
          dailyGoal: 2000,
          remainingToGoal: 2000,
          macros: { proteinG: 0, carbG: 0, fatG: 0, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
          workoutsCount: 0,
          totalWorkoutMin: 0,
          steps: 9000,
          meals: [],
        },
        '2026-12-01': {
          date: '2026-12-01',
          consumed: 0,
          burned: 0,
          netBalance: 0,
          dailyGoal: 2000,
          remainingToGoal: 2000,
          macros: { proteinG: 0, carbG: 0, fatG: 0, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
          workoutsCount: 0,
          totalWorkoutMin: 0,
          steps: 11000,
          meals: [],
        },
      },
      gamification: { level: 7, totalXp: 2100, cardFinish: 'prismatic' },
    });

    expect(weeklyWithSteps.stepsSummary).toEqual({
      totalSteps: 20000,
      avgSteps: 10000,
      loggedDays: 2,
    });
    expect(weeklyWithSteps.gamification?.cardFinish).toBe('prismatic');

    const challengeWithSteps = buildChallengeSharePayload({
      currentDay: 20,
      difficulty: 'Hard',
      streak: 12,
      startDate: '2026-11-15',
      logs: {},
      dailyStatsByDate: {
        '2026-11-15': {
          date: '2026-11-15',
          consumed: 0,
          burned: 0,
          netBalance: 0,
          dailyGoal: 2000,
          remainingToGoal: 2000,
          macros: { proteinG: 0, carbG: 0, fatG: 0, goals: { proteinG: 150, carbG: 200, fatG: 65 } },
          workoutsCount: 0,
          totalWorkoutMin: 0,
          steps: 12500,
          meals: [],
        },
      },
      gamification: { level: 10, totalXp: 5000, avatarFrame: 'conic-aura' },
    });
    expect(challengeWithSteps.totalSteps).toBe(12500);
    expect(challengeWithSteps.gamification?.avatarFrame).toBe('conic-aura');

    const profileWithXp = buildProfileSharePayload({
      name: 'Facu Pro',
      level: 11,
      totalXp: 4850,
      xpProgressPercent: 74,
      rankTitle: 'Titán',
    });
    expect(profileWithXp.totalXp).toBe(4850);
    expect(profileWithXp.xpProgressPercent).toBe(74);
    expect(profileWithXp.rankTitle).toBe('Titán');
  });

  it('resuelve resolveShareThemeSpec para vice-sunset (dark y light) vs pink-neon stock con contraste válido', () => {
    const viceDark = resolveShareThemeSpec('vice-sunset', 'dark');
    const viceLight = resolveShareThemeSpec('vice-sunset', 'light');
    const stockDark = resolveShareThemeSpec('pink-neon', 'dark');
    const stockLight = resolveShareThemeSpec('pink-neon', 'light');

    expect(viceDark.id).toBe('vice-sunset');
    expect(viceDark.mode).toBe('dark');
    expect(viceDark.bgBase).toBe('#14091E');
    expect(viceDark.bgGradientTop).toBe('#1F0E2E');
    expect(viceDark.primary).toBe('#EC4899');
    expect(viceDark.secondary).toBe('#FB923C');
    expect(viceDark.accent).toBe('#67E8F9');
    expect(viceDark.bgBase).not.toBe(stockDark.bgBase);
    expect(viceDark.accent).not.toBe(stockDark.accent);

    expect(viceLight.id).toBe('vice-sunset');
    expect(viceLight.mode).toBe('light');
    expect(viceLight.bgBase).toBe('#FAF0FC');
    expect(viceLight.bgGradientTop).toBe('#FFFBFE');
    expect(viceLight.primary).toBe('#BE185D');
    expect(viceLight.secondary).toBe('#EA580C');
    expect(viceLight.accent).toBe('#0E7490');
    expect(viceLight.bgBase).not.toBe(stockLight.bgBase);
    expect(viceLight.textPrimary).not.toBe('#ffffff');
    expect(viceLight.textPrimary).toBe('#2a0f2e');
    expect(viceLight.cardBg).toBe('#FFFBFE');

    expect(
      resolveEffectiveSharePaletteId({
        colorPalette: 'pink-neon',
        paletteMode: 'theme',
        profileTheme: 'vice-sunset',
      })
    ).toBe('vice-sunset');
  });

  it('soporta selectedWeekNumber en buildWeeklySharePayload (semanas pasadas reales y clamp sin futuro)', () => {
    const logs: Record<string, DailyLog> = {
      '2026-11-01': { date: '2026-11-01', goals: [], status: 'success' },
      '2026-11-02': { date: '2026-11-02', goals: [], status: 'success' },
      '2026-11-03': { date: '2026-11-03', goals: [], status: 'fail' },
      '2026-11-04': { date: '2026-11-04', goals: [], status: 'success' },
      '2026-11-05': { date: '2026-11-05', goals: [], status: 'success' },
      '2026-11-06': { date: '2026-11-06', goals: [], status: 'success' },
      '2026-11-07': { date: '2026-11-07', goals: [], status: 'success' },
    };

    const pastWeek = buildWeeklySharePayload({
      referenceDate: '2026-11-18',
      currentDay: 18, // currentWeekNumber = 3
      selectedWeekNumber: 1,
      startDate: '2026-11-01',
      difficulty: 'Hard',
      streak: 5,
      logs,
    });

    expect(pastWeek.weekNumber).toBe(1);
    expect(pastWeek.maxWeekNumber).toBe(3);
    expect(pastWeek.isCurrentWeek).toBe(false);
    expect(pastWeek.elapsedDaysCount).toBe(7);
    expect(pastWeek.completedDaysCount).toBe(6);
    expect(pastWeek.days.every((d) => d.status !== 'future' && d.status !== 'current')).toBe(true);
    expect(pastWeek.weekDateKeys).toHaveLength(7);

    const clampedFuture = buildWeeklySharePayload({
      referenceDate: '2026-11-18',
      currentDay: 18, // currentWeekNumber = 3
      selectedWeekNumber: 10,
      startDate: '2026-11-01',
      difficulty: 'Hard',
      streak: 5,
      logs,
    });

    expect(clampedFuture.weekNumber).toBe(3);
    expect(clampedFuture.maxWeekNumber).toBe(3);
    expect(clampedFuture.isCurrentWeek).toBe(true);
  });

  it('asigna outcome y statusBadgeLabel para retos completed y failed en buildChallengeSharePayload', () => {
    const completed = buildChallengeSharePayload({
      currentDay: 75,
      difficulty: 'Hard',
      streak: 75,
      startDate: '2026-09-01',
      logs: {},
      challengeOutcome: 'completed',
      challengeLabel: 'Completado · Duro · 75/75',
    });

    expect(completed.outcome).toBe('completed');
    expect(completed.statusBadgeLabel).toBe('RETO COMPLETADO');
    expect(completed.challengeLabel).toBe('Completado · Duro · 75/75');

    const failed = buildChallengeSharePayload({
      currentDay: 18,
      difficulty: 'Custom',
      streak: 0,
      startDate: '2026-10-01',
      logs: {},
      challengeOutcome: 'failed',
      challengeLabel: 'Fallido · Personalizado · Día 18/75',
    });

    expect(failed.outcome).toBe('failed');
    expect(failed.statusBadgeLabel).toBe('RETO NO COMPLETADO');
    expect(failed.challengeLabel).toBe('Fallido · Personalizado · Día 18/75');
  });
});
