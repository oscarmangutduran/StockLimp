import React from 'react';
import {
  Modal,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleSheet,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { formatDateTimeDDMMYYYY } from '@/utils/date';

export interface AppNotification {
  id: string;
  tipo: 'pedido' | 'vacacion' | 'usuario' | 'stock' | string;
  titulo: string;
  mensaje: string;
  fecha?: string;
  tab?: string;
}

interface NotificationsModalProps {
  visible: boolean;
  notifications: AppNotification[];
  readIds: string[];
  loading: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onMarkAllRead: () => void;
  onSelectNotification: (notif: AppNotification) => void;
}

export default function NotificationsModal({
  visible,
  notifications,
  readIds,
  loading,
  onClose,
  onRefresh,
  onMarkAllRead,
  onSelectNotification,
}: NotificationsModalProps) {
  const unreadCount = notifications.filter((n) => !readIds.includes(n.id)).length;

  const getIconForType = (tipo: string) => {
    switch (tipo) {
      case 'pedido':
        return { name: 'package' as const, bg: '#E0F2FE', color: '#0284C7' };
      case 'vacacion':
        return { name: 'sun' as const, bg: '#FEF3C7', color: '#D97706' };
      case 'stock':
        return { name: 'alert-triangle' as const, bg: '#FEE2E2', color: '#DC2626' };
      default:
        return { name: 'user' as const, bg: '#DCFCE7', color: '#16A34A' };
    }
  };

  return (
    <Modal animationType="fade" transparent={true} visible={visible} onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.header}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={styles.headerBellBox}>
                <Feather name="bell" size={18} color="#0F766E" />
              </View>
              <View>
                <Text style={styles.title}>Notificaciones</Text>
                <Text style={styles.subtitle}>
                  {unreadCount > 0
                    ? `${unreadCount} sin leer`
                    : 'No tienes notificaciones sin leer'}
                </Text>
              </View>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
              <Feather name="x" size={20} color="#64748B" />
            </TouchableOpacity>
          </View>

          <View style={styles.actionsBar}>
            <TouchableOpacity style={styles.actionPill} onPress={onRefresh} disabled={loading}>
              <Feather name="refresh-cw" size={13} color="#0F766E" />
              <Text style={styles.actionPillText}>Actualizar</Text>
            </TouchableOpacity>

            {unreadCount > 0 && (
              <TouchableOpacity style={styles.actionPill} onPress={onMarkAllRead}>
                <Feather name="check-circle" size={13} color="#0F766E" />
                <Text style={styles.actionPillText}>Marcar todas como leídas</Text>
              </TouchableOpacity>
            )}
          </View>

          <ScrollView style={styles.list} contentContainerStyle={{ padding: 14, gap: 10 }}>
            {loading && notifications.length === 0 ? (
              <View style={styles.emptyBox}>
                <ActivityIndicator size="large" color="#5C8E8D" />
                <Text style={styles.emptyText}>Cargando notificaciones...</Text>
              </View>
            ) : notifications.length === 0 ? (
              <View style={styles.emptyBox}>
                <Feather name="bell-off" size={32} color="#94A3B8" />
                <Text style={styles.emptyTitle}>Sin notificaciones</Text>
                <Text style={styles.emptyText}>
                  Estás al día. Aquí aparecerán tus avisos pendientes o cambios recientes.
                </Text>
              </View>
            ) : (
              notifications.map((n) => {
                const isUnread = !readIds.includes(n.id);
                const iconCfg = getIconForType(n.tipo);
                return (
                  <TouchableOpacity
                    key={n.id}
                    style={[styles.item, isUnread && styles.itemUnread]}
                    onPress={() => onSelectNotification(n)}
                  >
                    <View style={[styles.itemIcon, { backgroundColor: iconCfg.bg }]}>
                      <Feather name={iconCfg.name} size={17} color={iconCfg.color} />
                    </View>
                    <View style={{ flex: 1 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                        <Text style={[styles.itemTitle, isUnread && { color: '#0F172A' }]} numberOfLines={1}>
                          {n.titulo}
                        </Text>
                        {isUnread && <View style={styles.unreadDot} />}
                      </View>
                      <Text style={styles.itemMsg} numberOfLines={2}>
                        {n.mensaje}
                      </Text>
                      {n.fecha ? (
                        <Text style={styles.itemDate}>{formatDateTimeDDMMYYYY(n.fecha)}</Text>
                      ) : null}
                    </View>
                  </TouchableOpacity>
                );
              })
            )}
          </ScrollView>

          <View style={styles.footer}>
            <TouchableOpacity style={styles.closeFooterBtn} onPress={onClose}>
              <Text style={styles.closeFooterBtnText}>Cerrar</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '85%',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 20,
    elevation: 10,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerBellBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#CCFBF1',
    justifyContent: 'center',
    alignItems: 'center',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  closeBtn: {
    padding: 4,
  },
  actionsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: '#F8FAFC',
    borderBottomWidth: 1,
    borderColor: '#E2E8F0',
    gap: 8,
    flexWrap: 'wrap',
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    backgroundColor: '#E6F4F1',
  },
  actionPillText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F766E',
  },
  list: {
    flexShrink: 1,
    minHeight: 160,
  },
  emptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 36,
    paddingHorizontal: 16,
    gap: 8,
  },
  emptyTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#334155',
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  item: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  itemUnread: {
    backgroundColor: '#F0FDFA',
    borderColor: '#99F6E4',
  },
  itemIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  itemTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
    flex: 1,
  },
  itemMsg: {
    fontSize: 13,
    color: '#475569',
    marginTop: 2,
    lineHeight: 18,
  },
  itemDate: {
    fontSize: 11,
    color: '#94A3B8',
    marginTop: 4,
  },
  unreadDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: '#EF4444',
  },
  footer: {
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderColor: '#E2E8F0',
    backgroundColor: '#F8FAFC',
    alignItems: 'flex-end',
  },
  closeFooterBtn: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  closeFooterBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
});
