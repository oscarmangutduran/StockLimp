import React, { useState } from 'react';
import {
  Platform,
  TouchableOpacity,
  Text,
  Modal,
  View,
  ScrollView,
  StyleSheet,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { useAppTheme } from '@/contexts/ThemeContext';

export interface SelectOption {
  label: string;
  value: string;
}

interface NativeSelectProps {
  value: string | number;
  options: SelectOption[];
  onValueChange: (value: string) => void;
  webStyle?: any;
  nativeTextStyle?: any;
  nativeContainerStyle?: any;
  iconColor?: string;
  placeholder?: string;
  hideNativeChevron?: boolean;
}

export default function NativeSelect({
  value,
  options,
  onValueChange,
  webStyle,
  nativeTextStyle,
  nativeContainerStyle,
  iconColor = '#475569',
  placeholder = 'Seleccionar...',
  hideNativeChevron = false,
}: NativeSelectProps) {
  const [open, setOpen] = useState(false);
  const { isDark } = useAppTheme();
  const strValue = value !== undefined && value !== null ? String(value) : '';

  if (Platform.OS === 'web') {
    return (
      <select
        style={webStyle}
        value={strValue}
        onChange={(e) => onValueChange(e.target.value)}
      >
        {options.map((opt) => (
          <option
            key={opt.value}
            value={opt.value}
            style={{ color: '#1E293B', backgroundColor: '#FFFFFF' }}
          >
            {opt.label}
          </option>
        ))}
      </select>
    );
  }

  const selected = options.find((o) => o.value === strValue);

  return (
    <>
      <TouchableOpacity
        activeOpacity={0.75}
        style={[nativeStyles.trigger, nativeContainerStyle]}
        onPress={() => setOpen(true)}
      >
        <Text
          style={[nativeStyles.triggerText, nativeTextStyle]}
          numberOfLines={1}
        >
          {selected ? selected.label : placeholder}
        </Text>
        {!hideNativeChevron && (
          <Feather name="chevron-down" size={14} color={iconColor} />
        )}
      </TouchableOpacity>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <TouchableOpacity
          style={nativeStyles.backdrop}
          activeOpacity={1}
          onPress={() => setOpen(false)}
        >
          <View style={[nativeStyles.sheet, isDark && { backgroundColor: '#1E293B' }]} onStartShouldSetResponder={() => true}>
            <View style={[nativeStyles.sheetHeader, isDark && { borderBottomColor: '#334155' }]}>
              <Text style={[nativeStyles.sheetTitle, isDark && { color: '#F1F5F9' }]}>Seleccionar opción</Text>
              <TouchableOpacity onPress={() => setOpen(false)}>
                <Feather name="x" size={20} color={isDark ? '#94A3B8' : '#64748B'} />
              </TouchableOpacity>
            </View>
            <ScrollView style={nativeStyles.list}>
              {options.map((opt) => {
                const isSelected = opt.value === strValue;
                return (
                  <TouchableOpacity
                    key={opt.value}
                    style={[
                      nativeStyles.optionRow,
                      isDark && { borderBottomColor: '#334155' },
                      isSelected && (isDark ? { backgroundColor: '#134E4A' } : nativeStyles.optionRowSelected),
                    ]}
                    onPress={() => {
                      onValueChange(opt.value);
                      setOpen(false);
                    }}
                  >
                    <Text
                      style={[
                        nativeStyles.optionText,
                        isDark && { color: '#E2E8F0' },
                        isSelected && (isDark ? { color: '#5EEAD4', fontWeight: '700' } : nativeStyles.optionTextSelected),
                      ]}
                    >
                      {opt.label}
                    </Text>
                    {isSelected && (
                      <Feather name="check" size={16} color={isDark ? '#5EEAD4' : '#0F766E'} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </View>
        </TouchableOpacity>
      </Modal>
    </>
  );
}

const nativeStyles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    minHeight: 34,
    width: '100%',
    gap: 6,
  },
  triggerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1E293B',
    flexShrink: 1,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  sheet: {
    width: '100%',
    maxWidth: 380,
    maxHeight: '70%',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    overflow: 'hidden',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  sheetTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  list: {
    maxHeight: 360,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
  },
  optionRowSelected: {
    backgroundColor: '#F0FDFA',
  },
  optionText: {
    fontSize: 14,
    color: '#334155',
    flex: 1,
  },
  optionTextSelected: {
    color: '#0F766E',
    fontWeight: '700',
  },
});
