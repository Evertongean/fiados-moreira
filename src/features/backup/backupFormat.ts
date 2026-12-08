import { gcm } from '@noble/ciphers/aes';
import { pbkdf2Async } from '@noble/hashes/pbkdf2';
import { sha256 } from '@noble/hashes/sha256';
import { z } from 'zod';

const MAGIC = Uint8Array.of(0x46, 0x4d, 0x42, 0x4b); // FMBK
const VERSION = 1;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const HEADER_BYTES = MAGIC.length + 1 + SALT_BYTES + NONCE_BYTES;
export const MAX_BACKUP_BYTES = 32 * 1024 * 1024;
export const MIN_BACKUP_PASSWORD_LENGTH = 12;
export const MAX_BACKUP_PASSWORD_LENGTH = 128;

const cellSchema = z.union([z.string(), z.number().int(), z.null()]);
export const backupDataSchema = z.strictObject({
  schemaVersion: z.number().int().positive(),
  createdAt: z.iso.datetime(),
  theme: z.enum(['light', 'dark', 'system']).optional(),
  tables: z.record(z.string(), z.array(z.record(z.string(), cellSchema))),
});

export type BackupData = z.infer<typeof backupDataSchema>;
export type BackupRow = Record<string, z.infer<typeof cellSchema>>;

export class BackupError extends Error {
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'BackupError';
  }
}

export function validateBackupPassword(password: string): void {
  if (
    password.trim().length < MIN_BACKUP_PASSWORD_LENGTH ||
    password.length > MAX_BACKUP_PASSWORD_LENGTH
  ) {
    throw new BackupError('Use uma senha entre 12 e 128 caracteres.');
  }
}

export function assertBackupContainer(file: Uint8Array): void {
  if (file.length > MAX_BACKUP_BYTES) throw new BackupError('O arquivo excede 32 MiB.');
  if (
    file.length <= HEADER_BYTES + TAG_BYTES ||
    !MAGIC.every((byte, index) => file[index] === byte)
  ) {
    throw new BackupError('Selecione um arquivo .fmbak válido do Fiados Moreira.');
  }
  if (file[MAGIC.length] !== VERSION)
    throw new BackupError('A versão deste arquivo é incompatível.');
}

function deriveKey(password: string, salt: Uint8Array) {
  validateBackupPassword(password);
  return pbkdf2Async(sha256, password, salt, { c: 600_000, dkLen: 32, asyncTick: 12 });
}

export class BackupCodec {
  constructor(private readonly randomBytes: (length: number) => Promise<Uint8Array>) {}

  async seal(data: BackupData, password: string): Promise<Uint8Array> {
    const plaintext = new TextEncoder().encode(JSON.stringify(data));
    try {
      if (plaintext.length + HEADER_BYTES + TAG_BYTES > MAX_BACKUP_BYTES) {
        throw new BackupError('Os dados ultrapassam o limite de 32 MiB por backup.');
      }
      const entropy = await this.randomBytes(SALT_BYTES + NONCE_BYTES);
      const header = new Uint8Array(HEADER_BYTES);
      header.set(MAGIC);
      header[MAGIC.length] = VERSION;
      header.set(entropy, MAGIC.length + 1);
      const salt = entropy.subarray(0, SALT_BYTES);
      const nonce = entropy.subarray(SALT_BYTES);
      const key = await deriveKey(password, salt);
      try {
        const ciphertext = gcm(key, nonce, header).encrypt(plaintext);
        const file = new Uint8Array(header.length + ciphertext.length);
        file.set(header);
        file.set(ciphertext, header.length);
        return file;
      } finally {
        key.fill(0);
      }
    } finally {
      plaintext.fill(0);
    }
  }

  async open(file: Uint8Array, password: string): Promise<BackupData> {
    assertBackupContainer(file);

    const header = file.subarray(0, HEADER_BYTES);
    const salt = header.subarray(MAGIC.length + 1, HEADER_BYTES - NONCE_BYTES);
    const nonce = header.subarray(HEADER_BYTES - NONCE_BYTES);
    const key = await deriveKey(password, salt);
    let plaintext: Uint8Array;
    try {
      plaintext = gcm(key, nonce, header).decrypt(file.subarray(HEADER_BYTES));
    } catch {
      throw new BackupError('Senha incorreta ou arquivo corrompido.');
    } finally {
      key.fill(0);
    }
    try {
      return backupDataSchema.parse(
        JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(plaintext)),
      );
    } catch {
      throw new BackupError('O conteúdo do backup é inválido.');
    } finally {
      plaintext.fill(0);
    }
  }
}
