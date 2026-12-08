import type { LucideIcon } from 'lucide-react-native';
import { Pressable, StyleSheet, type PressableProps } from 'react-native';

import { useTheme } from '@/hooks/useTheme';

export interface IconButtonProps extends Omit<PressableProps, 'children' | 'style'> {
  accessibilityLabel: string;
  icon: LucideIcon;
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'ghost' | 'destructive';
}

const buttonSizes = { sm: 40, md: 48, lg: 56 } as const;
const iconSizes = { sm: 18, md: 21, lg: 24 } as const;

export function IconButton({
  accessibilityLabel,
  icon: Icon,
  size = 'md',
  variant = 'default',
  disabled,
  ...props
}: IconButtonProps) {
  const { tokens } = useTheme();
  const palette = disabled
    ? {
        background: tokens.colors.disabled,
        foreground: tokens.colors.foreground,
        border: tokens.colors.disabled,
      }
    : variant === 'ghost'
      ? {
          background: 'transparent',
          foreground: tokens.colors.primary,
          border: 'transparent',
        }
      : variant === 'destructive'
        ? {
            background: tokens.colors.surfaceSecondary,
            foreground: tokens.colors.destructive,
            border: tokens.colors.destructive,
          }
        : {
            background: tokens.colors.secondary,
            foreground: tokens.colors.primary,
            border: tokens.colors.secondary,
          };

  return (
    <Pressable
      {...props}
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      hitSlop={4}
      style={({ pressed }) => [
        styles.base,
        {
          width: buttonSizes[size],
          height: buttonSizes[size],
          borderRadius: tokens.radius.full,
          backgroundColor: palette.background,
          borderColor: palette.border,
          opacity: pressed && !disabled ? 0.68 : 1,
        },
      ]}
    >
      <Icon color={palette.foreground} size={iconSizes[size]} strokeWidth={2.2} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', borderWidth: 1 },
});
