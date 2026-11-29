import { SettingsRepository } from '@/database/repositories/settings.repository';
import { WorkspaceRepository } from '@/database/repositories/workspace.repository';
import { buildPixPayload, crc16Ccitt, normalizePixKey } from '@/features/payments/domain/pix';
import { PixSettingsService } from '@/features/payments/services/PixSettingsService';

import { createTestDatabase } from '../database/createTestDatabase';

describe('Pix payment domain', () => {
  it('normalizes supported Pix keys', () => {
    expect(normalizePixKey(' Oficina@Example.COM ')).toBe('oficina@example.com');
    expect(normalizePixKey('+55 (84) 99999-9999')).toBe('+5584999999999');
    expect(normalizePixKey('123.456.789-01')).toBe('12345678901');
    expect(normalizePixKey('123e4567-e89b-12d3-a456-426614174000')).toBe(
      '123e4567-e89b-12d3-a456-426614174000',
    );
    expect(normalizePixKey('chave inválida')).toBeNull();
  });

  it('generates a static BR Code payload with amount and valid CRC', () => {
    expect(crc16Ccitt('123456789')).toBe('29B1');

    const payload = buildPixPayload({
      key: 'oficina@example.com',
      amountCents: 2_000,
      receiverName: 'Fiados Moreira',
      receiverCity: 'Fortaleza',
    });

    expect(payload).toContain('0014br.gov.bcb.pix');
    expect(payload).toContain('540520.00');
    expect(payload).toContain('5914FIADOS MOREIRA');
    expect(payload).toContain('6009FORTALEZA');
    expect(payload.slice(-8, -4)).toBe('6304');
    expect(payload.slice(-4)).toBe(crc16Ccitt(payload.slice(0, -4)));
  });

  it('stores the receiver key locally by workspace', async () => {
    const database = await createTestDatabase();
    const workspace = await new WorkspaceRepository(database).initializeLocal();
    const service = new PixSettingsService(new SettingsRepository(database));

    expect(await service.getKey(workspace.id)).toBeNull();
    expect(await service.saveKey(workspace.id, 'OFICINA@EXAMPLE.COM')).toBe('oficina@example.com');
    expect(await service.getKey(workspace.id)).toBe('oficina@example.com');
  });
});
