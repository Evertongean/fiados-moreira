import { ExpoBackupFiles } from '@/services/backup/ExpoBackupFiles';

const mockFiles = new Map<string, Uint8Array>();
const mockWrite = jest.fn();
const originalName = 'fiados-moreira-backup-2026-12-07-12-00.fmbak';
const destinationUri = 'file:///chosen';

jest.mock('expo-document-picker', () => ({}));
jest.mock('expo-sharing', () => ({}));
jest.mock('expo-file-system', () => {
  class File {
    readonly uri: string;

    constructor(uri: string) {
      this.uri = uri;
    }

    get name() {
      return this.uri.split('/').at(-1);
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
      mockWrite(this.uri);
      mockFiles.set(this.uri, bytes);
    }
    delete() {
      mockFiles.delete(this.uri);
    }
  }
  return {
    File,
    Directory: {
      pickDirectoryAsync: async () => ({
        list: () =>
          [...mockFiles.keys()]
            .filter((uri) => uri.startsWith(`${destinationUri}/`))
            .map((uri) => new File(uri)),
        createFile: (name: string) => {
          const uri = `${destinationUri}/${name}`;
          if (!mockFiles.has(uri)) mockFiles.set(uri, new Uint8Array());
          return new File(uri);
        },
      }),
    },
  };
});

it('preserves an existing backup if writing the newly named copy fails', async () => {
  const previous = `${destinationUri}/${originalName}`;
  const source = `file:///cache/${originalName}`;
  mockFiles.set(previous, Uint8Array.of(9));
  mockFiles.set(source, Uint8Array.of(1));
  mockWrite.mockImplementationOnce(() => {
    throw new Error('disk full');
  });

  await expect(
    new ExpoBackupFiles().saveToDirectory({ name: originalName, uri: source }),
  ).rejects.toThrow('disk full');
  expect(mockWrite).toHaveBeenCalledWith(expect.stringMatching(/-12-00-[\da-f-]+\.fmbak$/));
  expect(mockFiles.get(previous)).toEqual(Uint8Array.of(9));
  expect(mockFiles.size).toBe(2);
});
