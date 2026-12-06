import { apiClient } from './client';
import { SideQuest } from '../../store/useQuestStore';

export interface CreateQuestData {
    title: string;
    difficulty: 'Easy' | 'Medium' | 'Hard';
    durationDays: number;
}

export const questService = {
    getQuests: () => {
        return apiClient<SideQuest[]>('/quests');
    },

    addQuest: (data: CreateQuestData) => {
        return apiClient<SideQuest>('/quests', {
            method: 'POST',
            body: JSON.stringify(data),
        });
    },

    progressQuest: (id: string) => {
        return apiClient<SideQuest>(`/quests/${id}/progress`, {
            method: 'PUT',
        });
    },

    updateTaskRule: (
        questId: string,
        taskId: string,
        rule: {
            measurementType?: 'boolean' | 'count' | 'numeric';
            cadence?: 'daily' | 'weekly' | 'monthly' | 'once';
            targetValue?: number;
            targetUnit?: string | null;
            binding?: unknown;
        },
        timezoneOffset?: number
    ) => {
        return apiClient<SideQuest>(`/quests/${questId}/tasks/${taskId}`, {
            method: 'PATCH',
            body: JSON.stringify({ rule, timezoneOffset }),
        });
    },

    updateQuestPrivacy: (questId: string, isPrivate: boolean) => {
        return apiClient<SideQuest>(`/quests/${questId}/privacy`, {
            method: 'PATCH',
            body: JSON.stringify({ isPrivate }),
        });
    },
};
