export interface StepsSyncPayload {
  date: string;
  stepGoal?: number;
  manualSteps: number;
  workoutSteps: number;
  effectiveSteps: number;
  extraStepCalories: number;
}

interface HealthStepsBridgeHandlers {
  applyOptimisticManualSteps: (date: string, manualSteps: number) => () => void;
  applyServerStepsSync: (payload: StepsSyncPayload) => void;
}

let registeredHandlers: HealthStepsBridgeHandlers | null = null;

/**
 * Registers `useHealthStore` handlers without creating circular module imports
 * between `useHealthStore`, `useChallengeStore`, and `useQuestStore`.
 */
export function registerHealthStepsBridge(handlers: HealthStepsBridgeHandlers): void {
  registeredHandlers = handlers;
}

export function applyHealthStepsOptimisticFromGoal(
  date: string,
  manualSteps: number
): () => void {
  if (!registeredHandlers) return () => {};
  return registeredHandlers.applyOptimisticManualSteps(date, manualSteps);
}

export function applyHealthStepsSyncFromServer(
  payload: StepsSyncPayload | null | undefined
): void {
  if (!registeredHandlers || !payload?.date) return;
  registeredHandlers.applyServerStepsSync(payload);
}
