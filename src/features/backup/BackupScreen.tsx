import { getRandomBytesAsync } from 'expo-crypto';
import { useFocusEffect, usePreventRemove } from 'expo-router';
import {
  Bike,
  DatabaseBackup,
  Download,
  FileLock,
  UserRound,
  Wallet,
  Banknote,
  Upload,
} from 'lucide-react-native';
import { useCallback, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { PageHeader, SectionHeader } from '@/components/navigation';
import {
  Alert,
  AppText,
  Button,
  Card,
  Divider,
  Input,
  LoadingState,
  RadioGroup,
  Screen,
  useToast,
} from '@/components/ui';
import { LOCAL_SCHEMA_VERSION, withBackupScratch } from '@/database/client';
import type { BackupSummary } from '@/database/repositories/backup.repository';
import { useDatabase } from '@/hooks/useDatabase';
import { useTheme } from '@/hooks/useTheme';
import { ExpoBackupFiles } from '@/services/backup/ExpoBackupFiles';
import {
  ensureBackupReminder,
  requestBackupReminderPermission,
} from '@/services/backup/ExpoBackupReminder';
import { spacing } from '@/theme/spacing';
import { formatBRLTotalCents } from '@/utils/currency';

import {
  BackupCodec,
  BackupError,
  MAX_BACKUP_PASSWORD_LENGTH,
  validateBackupPassword,
} from './backupFormat';
import { BackupService, type BackupFile, type BackupPreview } from './BackupService';
import { BACKUP_FREQUENCY_KEY, isBackupFrequency, type BackupFrequency } from './backupSettings';

type Flow =
  | { kind: 'home' }
  | { kind: 'export' }
  | { kind: 'unlock'; name: string; bytes: Uint8Array }
  | { kind: 'preview'; name: string; preview: BackupPreview };

const REFRESH_OPTIONS = [
  { value: '1', label: 'Todos os dias' },
  { value: '7', label: 'A cada 7 dias' },
  { value: '15', label: 'A cada 15 dias' },
  { value: '30', label: 'A cada 30 dias' },
  { value: 'off', label: 'Desativado' },
] as const;

const RECORDS = [
  { key: 'customers', label: 'Clientes', icon: UserRound },
  { key: 'vehicles', label: 'Veículos', icon: Bike },
  { key: 'debts', label: 'Fiados', icon: Wallet },
  { key: 'payments', label: 'Pagamentos', icon: Banknote },
] as const;

const files = new ExpoBackupFiles();
const dateFormat = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short' });

export function BackupScreen() {
  const { executor, workspace, repositories, activateRestoredWorkspace } = useDatabase();
  const { preference, setPreference, tokens } = useTheme();
  const { showToast } = useToast();
  const service = useMemo(
    () =>
      new BackupService(
        executor,
        LOCAL_SCHEMA_VERSION,
        withBackupScratch,
        new BackupCodec(getRandomBytesAsync),
        files,
      ),
    [executor],
  );
  const [overview, setOverview] = useState<Awaited<ReturnType<BackupService['overview']>>>();
  const [flow, setFlow] = useState<Flow>({ kind: 'home' });
  const [password, setPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [progress, setProgress] = useState<string>();
  const busy = progress !== undefined;
  const busyRef = useRef(false);
  const [error, setError] = useState<string>();
  const [frequency, setFrequency] = useState<BackupFrequency>('off');
  const [exported, setExported] = useState<BackupFile>();
  const [recoveries, setRecoveries] = useState<BackupFile[]>([]);
  usePreventRemove(busy);

  const load = useCallback(async () => {
    const [nextOverview, storedFrequency] = await Promise.all([
      service.overview(workspace.id),
      repositories.settings.get<unknown>(workspace.id, BACKUP_FREQUENCY_KEY),
    ]);
    setOverview(nextOverview);
    setFrequency(isBackupFrequency(storedFrequency) ? storedFrequency : 'off');
    setRecoveries(files.recoveryFiles());
  }, [repositories.settings, service, workspace.id]);

  useFocusEffect(
    useCallback(() => {
      if (flow.kind === 'home') {
        void load().catch(() => setError('Não foi possível carregar os dados de backup.'));
      }
    }, [flow.kind, load]),
  );

  function open(next: Flow) {
    setError(undefined);
    setPassword('');
    setConfirmation('');
    setFlow(next);
  }

  async function run(task: () => Promise<void>, fallback: string, label = 'Processando backup…') {
    if (busyRef.current) return;
    busyRef.current = true;
    setProgress(label);
    setError(undefined);
    try {
      await task();
    } catch (cause) {
      setError(cause instanceof BackupError ? cause.message : fallback);
    } finally {
      busyRef.current = false;
      setProgress(undefined);
    }
  }

  function exportBackup() {
    void run(
      async () => {
        validateBackupPassword(password);
        if (password !== confirmation) throw new BackupError('A confirmação da senha não confere.');
        const file = await service.export(workspace.id, password, preference);
        setExported(file);
        open({ kind: 'home' });
      },
      'Não foi possível gerar o backup. Verifique o espaço disponível.',
      'Gerando o backup criptografado…',
    );
  }

  function pickBackup() {
    void run(
      async () => {
        const picked = await files.pick();
        if (picked) open({ kind: 'unlock', ...picked });
      },
      'Não foi possível ler o arquivo selecionado. Se ele estiver em um provedor externo, confira se está disponível no aparelho.',
      'Abrindo o seletor e lendo o arquivo…',
    );
  }

  function changeFrequency(value: BackupFrequency) {
    void run(async () => {
      if (value !== 'off' && !(await requestBackupReminderPermission())) {
        throw new BackupError(
          'Autorize notificações nos ajustes do aparelho para receber lembretes.',
        );
      }
      await repositories.settings.set(workspace.id, BACKUP_FREQUENCY_KEY, value);
      setFrequency(value);
      await ensureBackupReminder(value).catch(() => {
        throw new BackupError(
          'Preferência salva. O app tentará agendar o lembrete ao voltar ao primeiro plano.',
        );
      });
    }, 'Não foi possível atualizar o lembrete.');
  }

  const save = (file: BackupFile) =>
    void run(
      async () => {
        if (await files.save(file)) {
          showToast({ title: 'Backup salvo no local escolhido.', variant: 'success' });
        }
      },
      'Não foi possível salvar e verificar o arquivo no local escolhido.',
      'Salvando e conferindo o arquivo…',
    );

  const share = (file: BackupFile) =>
    void run(
      () => files.share(file),
      'Não foi possível compartilhar o arquivo.',
      'Abrindo o compartilhamento…',
    );

  const layout = { gap: tokens.spacing[4] };
  const errorAlert = error ? (
    <Alert title="Não foi possível concluir" description={error} variant="error" />
  ) : null;
  const progressNotice = progress ? <LoadingState label={progress} /> : null;

  if (flow.kind === 'preview') {
    const { preview } = flow;
    return (
      <Screen scroll contentContainerStyle={layout}>
        <AppText variant="h2">Restaurar backup</AppText>
        <Alert
          title="Arquivo validado"
          description="Backup compatível e íntegro."
          variant="success"
        />
        <Card variant="outlined">
          <View style={styles.fields}>
            <AppText variant="label">{flow.name}</AppText>
            <AppText variant="caption" color="textMuted">
              {dateFormat.format(new Date(preview.createdAt))}
            </AppText>
            <Divider />
            {RECORDS.map(({ key, label }) => (
              <View key={key} style={styles.line}>
                <AppText color="textSecondary">{label}</AppText>
                <AppText>{preview.summary[key]}</AppText>
              </View>
            ))}
            <View style={styles.line}>
              <AppText color="textSecondary">Total a receber</AppText>
              <AppText weight="semibold">
                {formatBRLTotalCents(preview.summary.totalReceivableCents)}
              </AppText>
            </View>
          </View>
        </Card>
        <Alert
          title="Atenção"
          variant="warning"
          description={`${preview.hasLocalData ? 'Existem registros neste aparelho, que serão substituídos.' : 'Nenhum registro cadastrado neste aparelho.'} Antes da restauração, será criada uma cópia de segurança protegida pela senha que você informou.`}
        />
        {errorAlert}
        {progressNotice}
        <Button
          fullWidth
          label="Confirmar restauração"
          loading={busy}
          onPress={() =>
            void run(
              async () => {
                const restored = await service.restore(preview, password, preference);
                open({ kind: 'home' });
                activateRestoredWorkspace(restored.workspace);
                let appearanceSaved = true;
                if (restored.theme) {
                  await setPreference(restored.theme).catch(() => {
                    appearanceSaved = false;
                  });
                }
                showToast({
                  title: appearanceSaved
                    ? 'Backup restaurado. Cópia de segurança disponível em Ajustes.'
                    : 'Dados restaurados. Não foi possível salvar a aparência.',
                  variant: appearanceSaved ? 'success' : 'warning',
                });
              },
              'A restauração falhou. Seus dados foram mantidos.',
              'Criando a cópia de segurança e restaurando os dados…',
            )
          }
        />
        <Button
          fullWidth
          label="Cancelar"
          variant="outline"
          disabled={busy}
          onPress={() => open({ kind: 'home' })}
        />
      </Screen>
    );
  }

  if (flow.kind === 'export' || flow.kind === 'unlock') {
    const exporting = flow.kind === 'export';
    return (
      <Screen scroll keyboardAware contentContainerStyle={layout}>
        <AppText variant="h2">{exporting ? 'Exportar dados' : 'Abrir backup'}</AppText>
        <AppText color="textSecondary">
          {exporting
            ? 'Escolha uma senha de pelo menos 12 caracteres. Guarde-a separadamente para conseguir restaurar o arquivo.'
            : flow.name}
        </AppText>
        <Input
          label="Senha do backup"
          startIcon={FileLock}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          editable={!busy}
          maxLength={MAX_BACKUP_PASSWORD_LENGTH}
          value={password}
          onChangeText={setPassword}
        />
        {exporting ? (
          <Input
            label="Confirmar senha"
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            editable={!busy}
            maxLength={MAX_BACKUP_PASSWORD_LENGTH}
            value={confirmation}
            onChangeText={setConfirmation}
          />
        ) : null}
        {errorAlert}
        {progressNotice}
        <Button
          fullWidth
          label={exporting ? 'Gerar backup' : 'Validar arquivo'}
          loading={busy}
          onPress={() => {
            if (flow.kind === 'export') exportBackup();
            else
              void run(
                async () => {
                  const preview = await service.preview(flow.bytes, password);
                  setFlow({ kind: 'preview', name: flow.name, preview });
                },
                'Não foi possível validar o backup.',
                'Conferindo a senha e validando os registros…',
              );
          }}
        />
        <Button
          fullWidth
          label="Cancelar"
          variant="outline"
          disabled={busy}
          onPress={() => open({ kind: 'home' })}
        />
      </Screen>
    );
  }

  return (
    <Screen scroll contentContainerStyle={layout}>
      <PageHeader fallbackRoute="/settings" title="Backup e restauração" />
      <Card style={{ backgroundColor: tokens.colors.primary }}>
        <View style={styles.fields}>
          <DatabaseBackup color={tokens.colors.primaryForeground} size={24} />
          <AppText color="primaryForeground" variant="h3">
            Proteja seus dados
          </AppText>
          <AppText color="primaryForeground" variant="bodySmall">
            Exporte uma cópia antes de trocar de celular. Importe o arquivo no novo aparelho usando
            a mesma senha.
          </AppText>
          <AppText color="primaryForeground" variant="caption">
            Último backup gerado
          </AppText>
          <AppText color="primaryForeground" weight="semibold">
            {overview?.lastExportAt
              ? dateFormat.format(new Date(overview.lastExportAt))
              : 'Nenhum backup registrado'}
          </AppText>
        </View>
      </Card>
      <SectionHeader title="Dados armazenados" />
      <RecordCards summary={overview?.summary} />
      <SectionHeader title="Gerenciar backup" />
      {errorAlert}
      {progressNotice}
      <Card variant="outlined">
        <View style={styles.fields}>
          <AppText variant="label">Exportar dados</AppText>
          <AppText color="textSecondary" variant="bodySmall">
            Crie um arquivo protegido com todos os registros.
          </AppText>
          <Button
            fullWidth
            icon={Upload}
            accessibilityLabel="Exportar dados"
            label="Exportar dados"
            disabled={busy}
            onPress={() => open({ kind: 'export' })}
          />
          {exported ? (
            <>
              <Alert
                title="Backup gerado"
                description="Escolha onde guardar o arquivo criptografado."
                variant="success"
              />
              <AppText variant="caption">{exported.name}</AppText>
              <Button label="Salvar no celular" disabled={busy} onPress={() => save(exported)} />
              <Button
                label="Compartilhar arquivo"
                variant="outline"
                disabled={busy}
                onPress={() => share(exported)}
              />
            </>
          ) : null}
          <Divider />
          <AppText variant="label">Importar dados</AppText>
          <AppText color="textSecondary" variant="bodySmall">
            Confira o conteúdo do arquivo antes de restaurar.
          </AppText>
          <Button
            fullWidth
            icon={Download}
            accessibilityLabel="Importar dados"
            label="Importar dados"
            disabled={busy}
            onPress={pickBackup}
          />
        </View>
      </Card>
      {recoveries.length ? (
        <>
          <SectionHeader title="Cópias de segurança" />
          {recoveries.map((file) => (
            <Card key={file.uri} variant="outlined">
              <View style={styles.fields}>
                <AppText variant="label">{file.name}</AppText>
                <Button
                  label="Abrir cópia de segurança"
                  variant="outline"
                  disabled={busy}
                  onPress={() =>
                    void run(
                      async () =>
                        open({ kind: 'unlock', name: file.name, bytes: await files.read(file) }),
                      'A cópia de segurança não está disponível.',
                    )
                  }
                />
                <Button
                  label="Compartilhar cópia"
                  variant="outline"
                  disabled={busy}
                  onPress={() => share(file)}
                />
                <Button
                  label="Salvar cópia no celular"
                  variant="outline"
                  disabled={busy}
                  onPress={() => save(file)}
                />
              </View>
            </Card>
          ))}
        </>
      ) : null}
      <SectionHeader title="Lembrete de backup" />
      <Card variant="outlined">
        <RadioGroup
          label="Lembrar de exportar meus dados"
          options={REFRESH_OPTIONS.map((option) => ({ ...option, disabled: busy }))}
          value={frequency}
          onValueChange={changeFrequency}
        />
      </Card>
      <Alert
        title="Importante"
        variant="warning"
        description="Seus dados ficam neste dispositivo. Guarde uma cópia do arquivo em outro local antes de desinstalar o aplicativo ou trocar de aparelho."
      />
    </Screen>
  );
}

function RecordCards({ summary }: { summary?: BackupSummary }) {
  const { tokens } = useTheme();
  return (
    <View style={styles.grid}>
      {RECORDS.map(({ key, label, icon: Icon }) => (
        <Card key={key} variant="outlined" style={styles.gridItem}>
          <Icon color={tokens.colors.primary} size={18} />
          <AppText variant="h3">{summary?.[key] ?? '—'}</AppText>
          <AppText color="textSecondary" variant="bodySmall">
            {label}
          </AppText>
        </Card>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  fields: { gap: spacing[3] },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2] },
  gridItem: { width: '48%', flexGrow: 1 },
  line: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] },
});
