import * as Haptics from 'expo-haptics';
import type { LucideIcon } from 'lucide-react-native';
import { ActivityIndicator, Pressable, StyleSheet, View, type PressableProps } from 'react-native';

import { AppText } from '@/components/ui/AppText';
import { useTheme } from '@/hooks/useTheme';
import { brandColors } from '@/theme/colors';

export type ButtonVariant =
  'primary' | 'primaryOutline' | 'secondary' | 'outline' | 'ghost' | 'destructive' | 'link';
export type ButtonSize = 'sm' | 'md' | 'lg' | 'icon';

export interface ButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  label: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  icon?: LucideIcon;
  iconPosition?: 'left' | 'right';
}

const heights: Record<ButtonSize, number> = { sm: 40, md: 48, lg: 56, icon: 48 };

export function Button({
  label,
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  icon: Icon,
  iconPosition = 'left',
  accessibilityLabel,
  accessibilityState,
  disabled,
  onPress,
  ...props
}: ButtonProps) {
  const { tokens } = useTheme();
  const isDisabled = Boolean(disabled);
  const isInteractionDisabled = isDisabled || loading;
  const palette = isDisabled
    ? getDisabledButtonPalette(tokens.colors)
    : getButtonPalette(variant, tokens.colors);
  const iconSize = size === 'sm' ? 17 : 20;

  return (
    <Pressable
      {...props}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ ...accessibilityState, disabled: isInteractionDisabled, busy: loading }}
      disabled={isInteractionDisabled}
      onPress={(event) => {
        if (variant === 'primary' || variant === 'destructive') {
          void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        }
        onPress?.(event);
      }}
      style={({ pressed }) => [
        styles.base,
        {
          minHeight: heights[size],
          paddingHorizontal: size === 'sm' ? 14 : size === 'icon' ? 12 : 20,
          paddingVertical: size === 'sm' ? 8 : size === 'lg' ? 14 : 12,
          borderRadius: tokens.radius.md,
          backgroundColor: palette.background,
          borderColor: palette.border,
          opacity: pressed && !isInteractionDisabled ? 0.78 : 1,
          transform: [{ scale: pressed && !isInteractionDisabled ? 0.985 : 1 }],
        },
        variant === 'link' && styles.link,
        fullWidth && styles.fullWidth,
      ]}
    >
      <View style={styles.content}>
        {loading ? (
          <ActivityIndicator
            color={palette.foreground}
            size="small"
            testID="button-loading-indicator"
          />
        ) : null}
        {!loading && Icon && iconPosition === 'left' ? (
          <Icon color={palette.foreground} size={iconSize} strokeWidth={2.2} />
        ) : null}
        <AppText
          color="foreground"
          style={[
            styles.label,
            {
              color: palette.foreground,
              textDecorationLine: variant === 'link' ? 'underline' : 'none',
            },
          ]}
          variant="button"
        >
          {label}
        </AppText>
        {!loading && Icon && iconPosition === 'right' ? (
          <Icon color={palette.foreground} size={iconSize} strokeWidth={2.2} />
        ) : null}
      </View>
    </Pressable>
  );
}

function getButtonPalette(
  variant: ButtonVariant,
  colors: ReturnType<typeof useTheme>['tokens']['colors'],
) {
  switch (variant) {
    case 'primaryOutline':
      return { background: colors.surface, foreground: colors.primary, border: colors.primary };
    case 'secondary':
      return { background: colors.secondary, foreground: colors.primary, border: colors.secondary };
    case 'outline':
      return { background: 'transparent', foreground: colors.primary, border: colors.primary };
    case 'ghost':
      return { background: 'transparent', foreground: colors.primary, border: 'transparent' };
    case 'destructive':
      return {
        background: brandColors.danger,
        foreground: brandColors.white,
        border: brandColors.danger,
      };
    case 'link':
      return { background: 'transparent', foreground: colors.primary, border: 'transparent' };
    case 'primary':
    default:
      return {
        background: brandColors.action,
        foreground: brandColors.white,
        border: brandColors.action,
      };
  }
}

function getDisabledButtonPalette(colors: ReturnType<typeof useTheme>['tokens']['colors']) {
  return {
    background: colors.disabled,
    foreground: colors.foreground,
    border: colors.disabled,
  };
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    overflow: 'hidden',
  },
  content: {
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  label: { flexShrink: 1, textAlign: 'center' },
  fullWidth: { width: '100%' },
  link: { minHeight: 40, paddingHorizontal: 8, paddingVertical: 8 },
});
