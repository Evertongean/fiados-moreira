import { fireEvent, screen } from '@testing-library/react-native';
import { Pencil } from 'lucide-react-native';

import { Button } from '@/components/ui/Button';
import { IconButton } from '@/components/ui/IconButton';
import { createThemeTokens } from '@/theme/tokens';
import { renderWithTheme } from './render';

describe('<Button />', () => {
  it('calls onPress when enabled', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<Button label="Salvar" onPress={onPress} />);

    fireEvent.press(screen.getByRole('button', { name: 'Salvar' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('blocks duplicate interaction while loading', async () => {
    const onPress = jest.fn();
    await renderWithTheme(<Button label="Salvar" loading onPress={onPress} />);

    const button = screen.getByRole('button', { name: 'Salvar' });
    expect(button.props.accessibilityState).toEqual(
      expect.objectContaining({ busy: true, disabled: true }),
    );
    fireEvent.press(button);
    expect(onPress).not.toHaveBeenCalled();
  });

  it.each([
    {
      resolvedTheme: 'light' as const,
      backgroundColor: '#245640',
      foregroundColor: '#FFFFFF',
    },
    {
      resolvedTheme: 'dark' as const,
      backgroundColor: '#245640',
      foregroundColor: '#FFFFFF',
    },
  ])(
    'keeps the primary action filled and visible in the $resolvedTheme theme',
    async ({ resolvedTheme, backgroundColor, foregroundColor }) => {
      await renderWithTheme(<Button label="Salvar" onPress={() => undefined} />, {
        theme: { resolvedTheme, tokens: createThemeTokens(resolvedTheme) },
      });

      expect(screen.getByRole('button', { name: 'Salvar' })).toHaveStyle({
        backgroundColor,
        borderColor: backgroundColor,
        opacity: 1,
      });
      expect(screen.getByText('Salvar')).toHaveStyle({ color: foregroundColor });
    },
  );

  it('renders the variants used by the product with visible fills or borders', async () => {
    await renderWithTheme(
      <>
        <Button label="Registrar pagamento" onPress={() => undefined} variant="secondary" />
        <Button label="Cancelar" onPress={() => undefined} variant="outline" />
        <Button label="Excluir" onPress={() => undefined} variant="destructive" />
      </>,
    );

    expect(screen.getByRole('button', { name: 'Registrar pagamento' })).toHaveStyle({
      backgroundColor: '#E7F1EB',
      borderColor: '#E7F1EB',
    });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveStyle({
      borderColor: '#184D37',
    });
    expect(screen.getByRole('button', { name: 'Excluir' })).toHaveStyle({
      backgroundColor: '#B91C1C',
      borderColor: '#B91C1C',
    });
  });

  it('keeps loading content visible without reducing the filled button opacity', async () => {
    await renderWithTheme(<Button label="Salvando..." loading onPress={() => undefined} />);

    expect(screen.getByRole('button', { name: 'Salvando...' })).toHaveStyle({
      backgroundColor: '#245640',
      borderColor: '#245640',
      opacity: 1,
    });
    expect(screen.getByText('Salvando...')).toHaveStyle({ color: '#FFFFFF' });
    expect(screen.getByTestId('button-loading-indicator')).toHaveProp('color', '#FFFFFF');
  });

  it('uses an explicit gray palette when disabled', async () => {
    await renderWithTheme(<Button disabled label="Confirmar" onPress={() => undefined} />);

    expect(screen.getByRole('button', { name: 'Confirmar' })).toHaveStyle({
      backgroundColor: '#94A3B8',
      borderColor: '#94A3B8',
      opacity: 1,
    });
    expect(screen.getByText('Confirmar')).toHaveStyle({ color: '#0F172A' });
  });

  it('uses theme-aware visible secondary and outline palettes in dark mode', async () => {
    await renderWithTheme(
      <>
        <Button label="Registrar pagamento" onPress={() => undefined} variant="secondary" />
        <Button label="Cancelar" onPress={() => undefined} variant="outline" />
      </>,
      {
        theme: { resolvedTheme: 'dark', tokens: createThemeTokens('dark') },
      },
    );

    expect(screen.getByRole('button', { name: 'Registrar pagamento' })).toHaveStyle({
      backgroundColor: '#263C31',
      borderColor: '#263C31',
    });
    expect(screen.getByText('Registrar pagamento')).toHaveStyle({ color: '#22C55E' });
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveStyle({
      borderColor: '#22C55E',
    });
  });
});

describe('<IconButton />', () => {
  it.each([
    { resolvedTheme: 'light' as const, backgroundColor: '#E7F1EB' },
    { resolvedTheme: 'dark' as const, backgroundColor: '#263C31' },
  ])(
    'renders a visible touch target in the $resolvedTheme theme',
    async ({ resolvedTheme, backgroundColor }) => {
      await renderWithTheme(
        <IconButton accessibilityLabel="Editar" icon={Pencil} onPress={() => undefined} />,
        { theme: { resolvedTheme, tokens: createThemeTokens(resolvedTheme) } },
      );

      expect(screen.getByRole('button', { name: 'Editar' })).toHaveStyle({
        width: 48,
        height: 48,
        backgroundColor,
        borderColor: backgroundColor,
        opacity: 1,
      });
    },
  );
});
