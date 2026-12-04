export type VideoCategory =
  | '18+ Exclusive'
  | 'Uncut Clips'
  | 'After Hours'
  | 'VIP Group'
  | 'Nightlife'
  | 'Behind the Scenes';

export interface VideoItem {
  id: string;
  title: string;
  description?: string;
  advisory?: string;
  category: string;
  duration: string;
  thumbnailUrl: string;
  videoUrl?: string;
  telegramUrl: string;
  views: number;
  likes?: number;
  createdAt: string;
  telegramMessageId?: number;
  postedViaBot?: boolean;
}

export interface CatalogMeta {
  telegramConfigured: boolean;
}

export interface AuthStatusResponse {
  authenticated: boolean;
  needsAdminSetup: boolean;
  envPasscodeActive: boolean;
  ownerEmailRequired: boolean;
  telegramConfigured: boolean;
}

export interface CatalogSettings {
  defaultGroupUrl: string;
  telegramChatId?: string;
  autoSyncEnabled?: boolean;
  lastTelegramSyncAt?: string;
}

export interface TelegramChatCandidate {
  id: string;
  title: string;
  username?: string;
  type: string;
}

export interface TelegramBotStatus {
  tokenConfigured: boolean;
  chatId: string;
  autoSyncEnabled: boolean;
  lastTelegramSyncAt?: string;
  botOnline: boolean;
  botInfo?: {
    id: number;
    username: string;
    firstName: string;
  };
  linkedChat?: {
    id: string;
    title: string;
    username?: string;
    type: string;
    botIsAdmin: boolean;
  };
  error?: string;
}

export interface CatalogResponse {
  videos: VideoItem[];
  settings: CatalogSettings;
  meta: CatalogMeta;
}
