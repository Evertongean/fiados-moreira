import type { SettingsRepository } from '@/database/repositories/settings.repository';
import { PIX_SETTINGS_KEY, pixKeySchema, type PixSettings } from '@/features/payments/domain/pix';

export class PixSettingsService {
  constructor(private readonly settings: SettingsRepository) {}

  async getKey(workspaceId: string): Promise<string | null> {
    const stored = await this.settings.get<Partial<PixSettings>>(workspaceId, PIX_SETTINGS_KEY);
    const parsed = pixKeySchema.safeParse(stored?.key);
    return parsed.success ? parsed.data : null;
  }

  async saveKey(workspaceId: string, key: string): Promise<string> {
    const normalized = pixKeySchema.parse(key);
    await this.settings.set<PixSettings>(workspaceId, PIX_SETTINGS_KEY, { key: normalized });
    return normalized;
  }
}
