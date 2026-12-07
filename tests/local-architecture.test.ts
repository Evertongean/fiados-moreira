import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const readProjectFile = (path: string) => readFileSync(join(process.cwd(), path), 'utf8');

describe('local-only architecture contract', () => {
  it('opens the application routes directly after the local database provider', () => {
    const rootLayout = readProjectFile('src/app/_layout.tsx');

    expect(rootLayout).toContain('<DatabaseProvider>');
    expect(rootLayout).toContain('<Stack.Screen name="(tabs)" />');
    expect(rootLayout).not.toMatch(/AuthProvider|Stack\.Protected|name="auth"/);
  });

  it('does not require remote or account dependencies', () => {
    const packageJson = JSON.parse(readProjectFile('package.json')) as {
      dependencies: Record<string, string>;
      devDependencies: Record<string, string>;
      scripts: Record<string, string>;
    };
    const installed = { ...packageJson.dependencies, ...packageJson.devDependencies };

    expect(installed).not.toHaveProperty('@supabase/supabase-js');
    expect(installed).not.toHaveProperty('supabase');
    expect(installed).not.toHaveProperty('expo-secure-store');
    expect(installed).not.toHaveProperty('expo-local-authentication');
    expect(packageJson.scripts).not.toHaveProperty('supabase:start');
  });

  it('keeps only local runtime plugins while preserving web test support', () => {
    const appConfig = readProjectFile('app.json');
    const packageJson = readProjectFile('package.json');

    expect(appConfig).not.toMatch(/expo-secure-store|expo-local-authentication/);
    expect(packageJson).toContain('"web": "expo start --web"');
  });
});
