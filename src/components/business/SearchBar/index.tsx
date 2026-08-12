import { View, TextInput, TouchableOpacity, type ViewStyle, type TextStyle } from 'react-native';
import { MaterialIcon } from '@/components/base/MaterialIcon';
import { useTheme } from '@/hooks/use-theme';
import { st } from './index.style';

interface SearchBarProps {
  /** Current search value */
  value: string;
  /** Text change handler */
  onChangeText: (text: string) => void;
  /** Placeholder text (default: '搜索') */
  placeholder?: string;
  /** Submit handler */
  onSubmit?: (text: string) => void;
  /** Show search icon (default: true) */
  showIcon?: boolean;
  /** Clear button handler. When provided, a × button shows when value is non-empty */
  onClear?: () => void;
  /** Container style */
  style?: ViewStyle;
  /** Input text style */
  inputStyle?: TextStyle;
  /** Visual variant (default: 'surface') */
  variant?: 'surface' | 'transparent';
}

/**
 * Search bar component with icon and text input.
 */
export function SearchBar({
  value,
  onChangeText,
  placeholder = '搜索',
  onSubmit,
  showIcon = true,
  onClear,
  style,
  inputStyle,
  variant = 'surface',
}: SearchBarProps) {
  const theme = useTheme();

  const backgroundColor = variant === 'transparent'
    ? 'transparent'
    : theme.surface;

  return (
    <View style={[st.container, { backgroundColor }, style]}>
      {showIcon ? (
        <MaterialIcon name="magnify" size={16} color="#999" />
      ) : null}
      <TextInput
        style={[st.input, { color: theme.text }, inputStyle]}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#999"
        onSubmitEditing={onSubmit ? () => onSubmit(value) : undefined}
        returnKeyType="search"
      />
      {onClear && value ? (
        <TouchableOpacity onPress={onClear} hitSlop={8} style={st.clearBtn}>
          <MaterialIcon name="close-circle" size={16} color="#999" />
        </TouchableOpacity>
      ) : null}
    </View>
  );
}
