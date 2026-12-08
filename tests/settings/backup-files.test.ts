import { getDocumentAsync } from 'expo-document-picker';
import * as Sharing from 'expo-sharing';
import { Platform } from 'react-native';

import { MAX_BACKUP_BYTES } from '@/features/backup/backupFormat';
import { ExpoBackupFiles } from '@/services/backup/ExpoBackupFiles';

const mockFiles = new Map<string, Uint8Array>();
const source = {
  name: 'fiados-moreira-backup-2026-12-07-12-00.fmbak',
  uri: 'file:///cache/backup.fmbak',
};
const driveUri = 'content://provider.example/document/a1';
const contents = new Uint8Array(55);
contents.set([0x46, 0x4d, 0x42, 0x4b, 1]);
const mockReadBase64 = jest.fn(async (uri: string, length: number) => {
  const found = mockFiles.get(uri);
  if (!found) throw new Error('provider could not read');
  return Buffer.from(found.subarray(0, length)).toString('base64');
});
const mockSaveBackup = jest.fn<Promise<boolean>, [string, string]>();

jest.mock('expo', () => ({
  requireNativeModule: () => ({ readBase64: mockReadBase64, saveBackup: mockSaveBackup }),
}));
jest.mock('expo-document-picker', () => ({ getDocumentAsync: jest.fn() }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(), shareAsync: jest.fn() }));
jest.mock('expo-file-system', () => ({
  File: class File {
    readonly uri: string;

    constructor(uri: string) {
      this.uri = uri;
    }

    get exists() {
      return mockFiles.has(this.uri);
    }

    get size() {
      return mockFiles.get(this.uri)?.length;
    }

    async bytes() {
      return mockFiles.get(this.uri);
    }

    async write(bytes: Uint8Array) {
      mockFiles.set(this.uri, bytes);
    }

    delete() {
      mockFiles.delete(this.uri);
    }
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  jest.replaceProperty(Platform, 'OS', 'android');
  mockFiles.clear();
  mockFiles.set(source.uri, contents);
});

afterEach(() => jest.restoreAllMocks());

it('passes the encrypted bytes to Android and reports a successful save', async () => {
  mockSaveBackup.mockResolvedValueOnce(true);
  await expect(new ExpoBackupFiles().save(source)).resolves.toBe(true);
  expect(mockSaveBackup).toHaveBeenCalledWith(
    source.name,
    Buffer.from(contents).toString('base64'),
  );
});

it('handles cancellation and propagates failed native verification without touching the source', async () => {
  const files = new ExpoBackupFiles();
  mockSaveBackup.mockResolvedValueOnce(false);
  await expect(files.save(source)).resolves.toBe(false);
  mockSaveBackup.mockRejectedValueOnce(new Error('Não foi possível conferir o documento.'));
  await expect(files.save(source)).rejects.toThrow('conferir');
  expect(mockFiles.get(source.uri)).toEqual(contents);
});

it('reads provider URIs without copying them or trusting the name and MIME type', async () => {
  mockFiles.set(driveUri, contents);
  jest.mocked(getDocumentAsync).mockResolvedValue({
    canceled: false,
    assets: [
      { uri: driveUri, name: 'arquivo.bin', mimeType: 'application/octet-stream', lastModified: 0 },
    ],
  });
  await expect(new ExpoBackupFiles().pick()).resolves.toEqual({
    name: 'arquivo.bin',
    bytes: contents,
  });
  expect(getDocumentAsync).toHaveBeenCalledWith({
    copyToCacheDirectory: false,
    multiple: false,
    type: '*/*',
  });
  expect(mockReadBase64).toHaveBeenCalledWith(driveUri, 65_536);
  expect(mockFiles.get(driveUri)).toEqual(contents);
});

it('reads past the first block with a hard limit when the provider omits the size', async () => {
  const bytes = new Uint8Array(65_537);
  bytes.set(contents);
  mockFiles.set(driveUri, bytes);
  jest.mocked(getDocumentAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: driveUri, name: 'backup.fmbak', lastModified: 0 }],
  });

  await expect(new ExpoBackupFiles().pick()).resolves.toEqual({ name: 'backup.fmbak', bytes });
  expect(mockReadBase64.mock.calls).toEqual([
    [driveUri, 65_536],
    [driveUri, MAX_BACKUP_BYTES + 1],
  ]);
});

it('rejects oversized picker metadata before reading and rejects invalid content before requesting the password', async () => {
  const files = new ExpoBackupFiles();
  jest.mocked(getDocumentAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: driveUri, name: 'backup.fmbak', size: MAX_BACKUP_BYTES + 1, lastModified: 0 }],
  });
  await expect(files.pick()).rejects.toThrow('32 MiB');
  expect(mockReadBase64).not.toHaveBeenCalled();

  mockFiles.set(driveUri, new Uint8Array(55));
  jest.mocked(getDocumentAsync).mockResolvedValueOnce({
    canceled: false,
    assets: [{ uri: driveUri, name: 'backup.fmbak', lastModified: 0 }],
  });
  await expect(files.pick()).rejects.toThrow('válido');
});

it('hands the encrypted local file to the native share sheet with a portable MIME type', async () => {
  jest.mocked(Sharing.isAvailableAsync).mockResolvedValue(true);
  await new ExpoBackupFiles().share(source);
  expect(Sharing.shareAsync).toHaveBeenCalledWith(source.uri, {
    mimeType: 'application/octet-stream',
    dialogTitle: 'Compartilhar backup',
  });
});
