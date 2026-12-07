import { UnavailableSettingScreen } from '@/features/settings/UnavailableSettingScreen';

export default function BackupSettingsRoute() {
  return (
    <UnavailableSettingScreen
      description="Backup e restauração ainda não estão disponíveis nesta etapa."
      title="Backup e restauração"
    />
  );
}
