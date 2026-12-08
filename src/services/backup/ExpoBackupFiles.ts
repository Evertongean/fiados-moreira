import { byteLength, fromByteArray, toByteArray } from 'base64-js';
import { requireNativeModule } from 'expo';
import { getDocumentAsync } from 'expo-document-picker';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import {
  assertBackupContainer,
  BackupError,
  MAX_BACKUP_BYTES,
} from '@/features/backup/backupFormat';
import type { BackupFile, BackupStorage } from '@/features/backup/BackupService';
import { createUuid } from '@/utils/uuid';

const MIME_TYPE = 'application/octet-stream';
const INITIAL_READ_BYTES = 64 * 1024;

function androidDocuments() {
  return requireNativeModule<{
    readBase64(uri: string, length: number): Promise<string>;
    saveBackup(name: string, encoded: string): Promise<boolean>;
  }>('BackupDocuments');
}

async function readAndroidDocument(uri: string, reportedSize?: number): Promise<Uint8Array> {
  if ((reportedSize ?? 0) > MAX_BACKUP_BYTES) throw new BackupError('O arquivo excede 32 MiB.');
  const limit = MAX_BACKUP_BYTES + 1;
  const initial = Math.min(limit, Math.max(INITIAL_READ_BYTES, (reportedSize ?? 0) + 1));
  const documents = androidDocuments();
  let encoded = await documents.readBase64(uri, initial);
  if (initial < limit && byteLength(encoded) === initial) {
    encoded = await documents.readBase64(uri, limit);
  }
  if (byteLength(encoded) > MAX_BACKUP_BYTES) throw new BackupError('O arquivo excede 32 MiB.');
  if (!encoded) throw new BackupError('O arquivo está vazio ou indisponível.');
  return toByteArray(encoded);
}

async function verifiedWrite(file: File, bytes: Uint8Array) {
  try {
    await file.write(bytes);
    const readBack = await file.bytes();
    if (
      readBack.length !== bytes.length ||
      !readBack.every((byte, index) => byte === bytes[index])
    ) {
      throw new BackupError('Não foi possível conferir o arquivo gravado.');
    }
  } catch (error) {
    try {
      if (file.exists) file.delete();
    } catch {
      // Do not mask the original write error.
    }
    throw error;
  }
}

export class ExpoBackupFiles implements BackupStorage {
  private recoveryDirectory() {
    return new Directory(Paths.document, 'backup-recovery');
  }

  async write(name: string, bytes: Uint8Array, recovery: boolean): Promise<BackupFile> {
    const base = recovery ? this.recoveryDirectory() : new Directory(Paths.cache, 'backups');
    const directory = new Directory(base, createUuid());
    directory.create({ intermediates: true });
    const partial = new File(directory, 'pending');
    partial.create();
    await verifiedWrite(partial, bytes);
    const completed = new File(directory, name);
    await partial.move(completed);
    if (!completed.exists || completed.size !== bytes.length) {
      throw new BackupError('Não foi possível finalizar a gravação do backup.');
    }
    return { name, uri: completed.uri };
  }

  recoveryFiles(): BackupFile[] {
    const root = this.recoveryDirectory();
    if (!root.exists) return [];
    return root
      .list()
      .flatMap((entry) => (entry instanceof Directory ? entry.list() : []))
      .filter((entry): entry is File => entry instanceof File && entry.name.endsWith('.fmbak'))
      .map((entry) => ({ name: entry.name, uri: entry.uri }))
      .sort((first, second) => second.name.localeCompare(first.name));
  }

  async read(file: BackupFile): Promise<Uint8Array> {
    const source = new File(file.uri);
    if (!source.exists || !source.size)
      throw new BackupError('O arquivo está vazio ou indisponível.');
    if (source.size > MAX_BACKUP_BYTES) throw new BackupError('O arquivo excede 32 MiB.');
    const bytes = await source.bytes();
    if (bytes.length > MAX_BACKUP_BYTES) throw new BackupError('O arquivo excede 32 MiB.');
    return bytes;
  }

  async pick(): Promise<{ name: string; bytes: Uint8Array } | null> {
    const copyToCacheDirectory = Platform.OS !== 'android';
    const result = await getDocumentAsync({ copyToCacheDirectory, type: '*/*', multiple: false });
    if (result.canceled) return null;
    const asset = result.assets[0];
    if (!asset) return null;
    try {
      if ((asset.size ?? 0) > MAX_BACKUP_BYTES) throw new BackupError('O arquivo excede 32 MiB.');
      const bytes = copyToCacheDirectory
        ? await this.read(asset)
        : await readAndroidDocument(asset.uri, asset.size);
      assertBackupContainer(bytes);
      return { name: asset.name, bytes };
    } finally {
      if (copyToCacheDirectory && asset.uri.startsWith(`${Paths.cache.uri.replace(/\/$/, '')}/`)) {
        try {
          new File(asset.uri).delete();
        } catch {
          // The picker cache is also eligible for OS cleanup.
        }
      }
    }
  }

  async share(file: BackupFile): Promise<void> {
    if (!(await Sharing.isAvailableAsync()))
      throw new BackupError('Compartilhamento indisponível neste aparelho.');
    if (!new File(file.uri).exists)
      throw new BackupError('O arquivo não está mais disponível. Gere outro backup.');
    await Sharing.shareAsync(file.uri, { mimeType: MIME_TYPE, dialogTitle: 'Compartilhar backup' });
  }

  async save(file: BackupFile): Promise<boolean> {
    const bytes = await this.read(file);
    if (Platform.OS === 'android') {
      return androidDocuments().saveBackup(file.name, fromByteArray(bytes));
    }
    const directory = await Directory.pickDirectoryAsync();
    const names = new Set(directory.list().map((entry) => entry.name.toLowerCase()));
    const name = names.has(file.name.toLowerCase())
      ? `${file.name.slice(0, -'.fmbak'.length)}-${createUuid()}.fmbak`
      : file.name;
    const destination = directory.createFile(name, MIME_TYPE);
    await verifiedWrite(destination, bytes);
    return true;
  }
}
