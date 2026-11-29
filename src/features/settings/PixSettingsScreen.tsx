import { useFocusEffect } from 'expo-router';
import { Save } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { PageHeader } from '@/components/navigation';
import { Alert, EmptyState, Input, LoadingState, Screen, useToast } from '@/components/ui';
import { pixKeySchema } from '@/features/payments/domain/pix';
import { useDatabase } from '@/hooks/useDatabase';

export function PixSettingsScreen() {
  const { workspace, services } = useDatabase();
  const { showToast } = useToast();
  const [key, setKey] = useState('');
  const [error, setError] = useState<string>();
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setKey((await services.pixSettings.getKey(workspace.id)) ?? '');
      setError(undefined);
      setStatus('ready');
    } catch {
      setStatus('error');
    }
  }, [services.pixSettings, workspace.id]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const save = async () => {
    if (saving) return;
    const parsed = pixKeySchema.safeParse(key);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Informe uma chave Pix válida.');
      return;
    }
    setSaving(true);
    try {
      const normalized = await services.pixSettings.saveKey(workspace.id, parsed.data);
      setKey(normalized);
      setError(undefined);
      showToast({ title: 'Chave Pix salva.', variant: 'success' });
    } catch {
      showToast({ title: 'Não foi possível salvar a chave Pix.', variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (status === 'loading') {
    return (
      <Screen>
        <LoadingState fullScreen label="Carregando chave Pix…" />
      </Screen>
    );
  }

  if (status === 'error') {
    return (
      <Screen contentContainerStyle={styles.page}>
        <PageHeader fallbackRoute="/settings" title="Pix" />
        <EmptyState
          action={{ label: 'Tentar novamente', onPress: () => void load() }}
          description="A configuração local não pôde ser consultada."
          icon={Save}
          title="Não foi possível carregar a chave Pix"
        />
      </Screen>
    );
  }

  return (
    <Screen contentContainerStyle={styles.page} keyboardAware scroll>
      <PageHeader fallbackRoute="/settings" title="Pix" />
      <Alert
        description="Esta chave fica armazenada localmente e será usada para gerar cobranças Pix offline."
        title="Chave do recebedor"
        variant="info"
      />
      <Input
        autoCapitalize="none"
        autoCorrect={false}
        editable={!saving}
        error={error}
        helpText="Use CPF/CNPJ, e-mail, telefone com código do país ou chave aleatória."
        label="Chave Pix"
        maxLength={77}
        onChangeText={(value) => {
          setKey(value);
          if (error) setError(undefined);
        }}
        placeholder="CPF, e-mail, telefone ou chave aleatória"
        value={key}
      />
      <Pressable
        accessibilityLabel="Salvar chave Pix"
        accessibilityRole="button"
        accessibilityState={{ busy: saving, disabled: saving }}
        disabled={saving}
        onPress={() => void save()}
        style={styles.saveButton}
      >
        <View style={styles.saveButtonContent}>
          <Save color="#FFFFFF" size={20} strokeWidth={2.2} />
          <Text style={styles.saveButtonLabel}>{saving ? 'Salvando…' : 'Salvar chave Pix'}</Text>
        </View>
      </Pressable>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 20, paddingBottom: 40 },
  saveButton: {
    minHeight: 56,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: '#245640',
    opacity: 1,
  },
  saveButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  saveButtonLabel: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
});
