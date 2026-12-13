import { apiClient } from './client';
import type {
    GamblingKind,
    GamblingRewardOutcome,
    UserProgression,
    XpAwardFeedback,
} from '@/lib/utils/progression';
import type { PlanEntitlements, PlanTier } from '@/lib/plans/entitlements';
import type {
    EquippedCosmeticsState,
    PaletteMode,
    ProfileThemeConfig,
} from '@/lib/utils/cosmeticsCatalog';

export interface UserCosmeticsResponse {
    cosmeticPoints: number;
    totalXp: number;
    level: number;
    planTier: PlanTier;
    ownedIds: string[];
    unlockedIds: string[];
    equipped: EquippedCosmeticsState;
    unlockedAchievements: Array<{
        code?: string | null;
        title: string;
        icon: string;
        tier?: string | null;
        category?: string | null;
    }>;
}

export interface EquipCosmeticsPayload {
    avatarFrame?: string;
    cardFinish?: string;
    banner?: string | null;
    globalTheme?: string | null;
    title?: string | null;
    profileTheme?: string | null;
    profileThemeConfig?: ProfileThemeConfig | null;
    paletteMode?: PaletteMode;
    pinnedAchievementCodes?: string[];
}

export interface AiDailyUsage {
    used: number;
    limit: number;
    remaining: number;
    resetAt: number;
}

export interface UserPlanResponse {
    planTier: PlanTier;
    planUpdatedAt?: string | null;
    entitlements: PlanEntitlements;
    aiUsage: AiDailyUsage;
}

export type { GamblingKind, GamblingRewardOutcome, UserProgression, XpAwardFeedback };

export interface ClaimProgressionResponse {
    reward: GamblingRewardOutcome;
    award: XpAwardFeedback;
    progression: UserProgression | null;
}

export interface UserProfileResponse {
    user: {
        id: string;
        name: string;
        avatarUrl?: string | null;
        bannerUrl?: string | null;
        profileQuote?: string | null;
        email: string;
        registeredAt: string;
        planTier?: PlanTier;
        cosmeticPoints?: number;
        isGoogleUser?: boolean;
        hasPassword?: boolean;
        initialWeight: number;
        currentWeight: number;
        targetWeight: number;
        height?: number;
        weightHistory?: { date: string; weight: number }[];
        sideQuests?: { id: string; title: string; completionCount: number; completed: boolean }[];
    };
    stats: {
        totalChallengesCompleted: number;
        totalDaysCompleted: number;
        totalWeightLost: number;
    };
    achievements: {
        id: string;
        code?: string;
        category?: string;
        tier?: string;
        xpReward?: number;
        unit?: string;
        title: string;
        description: string;
        icon: string;
        color: string;
        unlocked: boolean;
        unlockedAt: string | null;
        progress: number;
        total: number;
        rewardCosmetic?: {
            type: 'avatarFrame' | 'cardFinish' | 'title';
            id: string;
            label: string;
        };
    }[];
    newlyUnlockedAchievements?: {
        id: string;
        code: string;
        title: string;
        tier: string;
        xpReward: number;
        rewardCosmetic?: {
            type: 'avatarFrame' | 'cardFinish' | 'title';
            id: string;
            label: string;
        };
    }[];
    cosmetics?: {
        equipped: EquippedCosmeticsState;
        unlocked?: {
            avatarFrames: string[];
            cardFinishes: string[];
            titles: { id: string; label: string }[];
        };
        ownedIds?: string[];
        cosmeticPoints?: number;
    };
    publicProfile?: {
        enabled: boolean;
        handle: string | null;
        showChallenge: boolean;
    };
    progression?: UserProgression;
}

export interface UpdateProfilePayload {
    name?: string;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
    profileQuote?: string | null;
    email?: string;
    age?: number;
    weight?: number;
    targetWeight?: number;
    height?: number;
}

export interface PublicProfileSettings {
    enabled: boolean;
    handle: string | null;
    showChallenge: boolean;
}

export interface UpdatePublicProfilePayload {
    enabled?: boolean;
    handle?: string | null;
    showChallenge?: boolean;
}

export interface UpdatePasswordPayload {
    currentPassword: string;
    newPassword: string;
}

export const userService = {
    getProfile: () => {
        return apiClient<UserProfileResponse>('/users/profile');
    },
    updateProfile: (payload: UpdateProfilePayload) => {
        return apiClient<{ user: { id: string; name: string; email: string; avatarUrl?: string | null; bannerUrl?: string | null; profileQuote?: string | null; age?: number; weight?: number; targetWeight?: number; height?: number } }>('/users/profile', {
            method: 'PUT',
            body: JSON.stringify(payload),
        });
    },
    updatePassword: (payload: UpdatePasswordPayload) => {
        return apiClient<{ message: string }>('/users/password', {
            method: 'PUT',
            body: JSON.stringify(payload),
        });
    },
    exportData: () => {
        return apiClient<Record<string, unknown>>('/users/export');
    },
    deleteAccount: () => {
        return apiClient<{ message: string }>('/users/account', {
            method: 'DELETE',
        });
    },
    claimProgressionReward: (kind: GamblingKind, date?: string) => {
        const timezoneOffset = new Date().getTimezoneOffset();
        return apiClient<ClaimProgressionResponse>(
            `/users/progression/claim?timezoneOffset=${timezoneOffset}`,
            {
                method: 'POST',
                body: JSON.stringify({ kind, ...(date ? { date } : {}) }),
            }
        );
    },
    getPlan: () => {
        return apiClient<UserPlanResponse>('/users/plan');
    },
    updatePlan: (planTier: PlanTier) => {
        return apiClient<UserPlanResponse>('/users/plan', {
            method: 'PATCH',
            body: JSON.stringify({ planTier }),
        });
    },
    getCosmetics: () => {
        return apiClient<UserCosmeticsResponse>('/users/cosmetics');
    },
    purchaseCosmetic: async (cosmeticId: string) => {
        const res = await apiClient<UserCosmeticsResponse & { purchasedId: string }>('/users/cosmetics/purchase', {
            method: 'POST',
            body: JSON.stringify({ cosmeticId }),
        });
        cosmeticsCache = { data: res, timestamp: Date.now() };
        return res;
    },
    equipCosmetics: async (payload: EquipCosmeticsPayload) => {
        const res = await apiClient<UserCosmeticsResponse>('/users/cosmetics/equip', {
            method: 'PATCH',
            body: JSON.stringify(payload),
        });
        cosmeticsCache = { data: res, timestamp: Date.now() };
        return res;
    },
    updatePublicProfile: (payload: UpdatePublicProfilePayload) => {
        return apiClient<{ publicProfile: PublicProfileSettings }>('/users/profile/public', {
            method: 'PATCH',
            body: JSON.stringify(payload),
        });
    },
};

const COSMETICS_CACHE_TTL_MS = 5 * 60 * 1000;
let cosmeticsCache: { data: UserCosmeticsResponse; timestamp: number } | null = null;
let inflightCosmeticsPromise: Promise<UserCosmeticsResponse | null> | null = null;

export async function getCachedCosmetics(options?: {
    force?: boolean;
}): Promise<UserCosmeticsResponse | null> {
    const now = Date.now();
    if (
        !options?.force &&
        cosmeticsCache &&
        now - cosmeticsCache.timestamp < COSMETICS_CACHE_TTL_MS
    ) {
        return cosmeticsCache.data;
    }
    if (inflightCosmeticsPromise && !options?.force) {
        return inflightCosmeticsPromise;
    }
    const promise = userService
        .getCosmetics()
        .then((res) => {
            cosmeticsCache = { data: res, timestamp: Date.now() };
            return res;
        })
        .catch(() => cosmeticsCache?.data ?? null)
        .finally(() => {
            if (inflightCosmeticsPromise === promise) {
                inflightCosmeticsPromise = null;
            }
        });
    inflightCosmeticsPromise = promise;
    return promise;
}

export function invalidateCosmeticsCache(): void {
    cosmeticsCache = null;
    inflightCosmeticsPromise = null;
}
