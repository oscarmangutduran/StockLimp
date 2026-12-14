import React from 'react';
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native';
import { Feather } from '@expo/vector-icons';

interface PaginationControlsProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
}

export default function PaginationControls({
  currentPage,
  totalPages,
  onPageChange,
}: PaginationControlsProps) {
  if (totalPages <= 1) return null;

  const isFirst = currentPage <= 1;
  const isLast = currentPage >= totalPages;

  return (
    <View style={styles.paginationRight}>
      <TouchableOpacity
        style={[styles.pageBtn, isFirst && styles.pageBtnDisabled]}
        disabled={isFirst}
        onPress={() => onPageChange(1)}
        // @ts-ignore
        title="Primera página"
      >
        <Feather name="chevrons-left" size={16} color={isFirst ? '#94A3B8' : '#475569'} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.pageBtn, isFirst && styles.pageBtnDisabled]}
        disabled={isFirst}
        onPress={() => onPageChange(Math.max(1, currentPage - 1))}
        // @ts-ignore
        title="Página anterior"
      >
        <Feather name="chevron-left" size={16} color={isFirst ? '#94A3B8' : '#475569'} />
      </TouchableOpacity>

      <Text style={styles.pageIndicator}>Pág. {currentPage} de {totalPages}</Text>

      <TouchableOpacity
        style={[styles.pageBtn, isLast && styles.pageBtnDisabled]}
        disabled={isLast}
        onPress={() => onPageChange(Math.min(totalPages, currentPage + 1))}
        // @ts-ignore
        title="Página siguiente"
      >
        <Feather name="chevron-right" size={16} color={isLast ? '#94A3B8' : '#475569'} />
      </TouchableOpacity>

      <TouchableOpacity
        style={[styles.pageBtn, isLast && styles.pageBtnDisabled]}
        disabled={isLast}
        onPress={() => onPageChange(totalPages)}
        // @ts-ignore
        title="Última página"
      >
        <Feather name="chevrons-right" size={16} color={isLast ? '#94A3B8' : '#475569'} />
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  paginationRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pageBtn: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: '#E2E8F0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  pageBtnDisabled: {
    backgroundColor: '#F1F5F9',
    opacity: 0.5,
  },
  pageIndicator: {
    fontSize: 14,
    color: '#475569',
    fontWeight: '500',
  },
});
