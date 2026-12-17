import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, useWindowDimensions } from 'react-native';
import { Feather } from '@expo/vector-icons';
import NativeSelect from '@/components/ui/NativeSelect';
import PaginationControls from '@/components/ui/PaginationControls';
import { styles } from '../../../css/OrdersView.styles';
import { Order } from './types';
import { formatDateDDMMYYYY } from '@/utils/date';

interface OrdersTableProps {
  paginatedOrders: Order[];
  filteredOrdersCount: number;
  selectedOrderIds: number[];
  tableMinWidth: number;
  colWidths: {
    id: number;
    operario: number;
    productos: number;
    fecha: number;
    centro: number;
    estado: number;
    acciones: number;
  };
  isDesktop: boolean;
  isTabletOrDesktop: boolean;
  userRole?: string;
  orderStatuses: { [id_pedido: number]: string };
  setOrderStatuses: React.Dispatch<React.SetStateAction<{ [id_pedido: number]: string }>>;
  itemsPerPage: number;
  setItemsPerPage: (num: number) => void;
  currentPage: number;
  setCurrentPage: (page: number) => void;
  totalPages: number;
  isPeriodActive: () => boolean;
  toggleSelectOrder: (id: number) => void;
  toggleSelectAll: (orders: Order[]) => void;
  getStatusStyle: (status: string) => { bg: string; text: string };
  handleOpenInfo: (order: Order) => void;
  handleOpenEdit: (order: Order) => void;
  handleDelete: (id: number) => void;
  handleSaveOrderStatus: (id: number, explicitStatus?: string) => void;
  handleOpenOrderDocument: (order: Order) => void;
}

export const OrdersTable: React.FC<OrdersTableProps> = ({
  paginatedOrders,
  filteredOrdersCount,
  selectedOrderIds,
  tableMinWidth,
  colWidths,
  isDesktop,
  isTabletOrDesktop,
  userRole,
  orderStatuses,
  setOrderStatuses,
  itemsPerPage,
  setItemsPerPage,
  currentPage,
  setCurrentPage,
  totalPages,
  isPeriodActive,
  toggleSelectOrder,
  toggleSelectAll,
  getStatusStyle,
  handleOpenInfo,
  handleOpenEdit,
  handleDelete,
  handleSaveOrderStatus,
  handleOpenOrderDocument,
}) => {
  const { width } = useWindowDimensions();
  const isCompact = width < 1240;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView style={styles.scrollContainer} horizontal={true} contentContainerStyle={{ flexGrow: 1, minWidth: '100%' }}>
        <View style={[styles.tableContainer, { minWidth: tableMinWidth, width: '100%' }]}>
          {/* Table Header */}
          <View style={[styles.tableHeader, isCompact && { paddingHorizontal: 10, paddingVertical: 10 }]}>
            {isDesktop && userRole === 'repartidor' && (
              <View style={{ width: 40, justifyContent: 'center', alignItems: 'center' }}>
                <TouchableOpacity
                  style={[
                    styles.checkbox,
                    { borderColor: '#FFFFFF', borderWidth: 1.5 },
                    paginatedOrders.length > 0 && paginatedOrders.every(o => selectedOrderIds.includes(o.id_pedido)) && styles.checkboxChecked
                  ]}
                  onPress={() => toggleSelectAll(paginatedOrders)}
                >
                  {paginatedOrders.length > 0 && paginatedOrders.every(o => selectedOrderIds.includes(o.id_pedido)) && (
                    <View style={[styles.checkboxInner, { backgroundColor: '#FFFFFF' }]} />
                  )}
                </TouchableOpacity>
              </View>
            )}
            {userRole !== 'usuario' && <Text style={[styles.thText, { flex: 0.9, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Operario</Text>}
            <Text style={[styles.thText, { flex: 1.6, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Productos Pedidos</Text>
            <Text style={[styles.thText, { flex: 0.9, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Fecha de pedido</Text>
            {isDesktop && <Text style={[styles.thText, { flex: 1.1, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Centro Destino</Text>}
            <Text style={[styles.thText, { flex: 1, minWidth: 0 }, isCompact && { fontSize: 11 }]}>Estado</Text>
            {isTabletOrDesktop && <Text style={[styles.thText, { flex: 0.95, minWidth: 0, textAlign: 'center' }, isCompact && { fontSize: 11 }]}>Acciones</Text>}
          </View>

          {/* Table Rows */}
          <ScrollView style={{ flex: 1 }}>
            {paginatedOrders.length === 0 ? (
              <View style={styles.emptyRow}>
                <Text style={styles.emptyText}>No se encontraron pedidos.</Text>
              </View>
            ) : (
              paginatedOrders.map((order, idx) => {
                const isSelected = selectedOrderIds.includes(order.id_pedido);
                const statusColors = getStatusStyle(order.estado);
                const isOperator = userRole === 'usuario';
                const totalUds = order.detalles.reduce((acc, d) => acc + Number(d.cantidad_solicitada), 0);
                const detailString = order.detalles
                  .map((d) =>
                    isOperator
                      ? `${d.producto?.nombre || 'Producto'} (X)`
                      : `${d.producto?.nombre || 'Producto'} (x${Number(d.cantidad_solicitada)})`
                  )
                  .join(', ');

                return (
                  <View
                    key={order.id_pedido}
                    style={[
                      styles.tableRow,
                      { backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#F8FAFC' },
                    ]}
                  >
                    {isDesktop && userRole === 'repartidor' && (
                      <View style={{ width: 40, justifyContent: 'center', alignItems: 'center' }}>
                        <TouchableOpacity
                          style={[styles.checkbox, isSelected && styles.checkboxChecked]}
                          onPress={() => toggleSelectOrder(order.id_pedido)}
                        >
                          {isSelected && <View style={styles.checkboxInner} />}
                        </TouchableOpacity>
                      </View>
                    )}
                    {userRole !== 'usuario' && (
                      <Text style={[styles.tdText, { flex: 0.9, minWidth: 0, fontWeight: '500', paddingRight: 6 }, isCompact && { fontSize: 12 }]} numberOfLines={2}>
                        {order.operario}
                      </Text>
                    )}
                    <View style={{ flex: 1.6, minWidth: 0, paddingRight: 8 }}>
                      <Text style={[styles.totalUdsText, { color: '#5C8E8D', fontWeight: 'bold' }, isCompact && { fontSize: 12 }]}>
                        {isOperator ? `${order.detalles.length} marcados (X)` : `${totalUds} uds.`}
                      </Text>
                      <Text style={[styles.detailsText, isCompact && { fontSize: 11 }]} numberOfLines={2}>
                        {detailString || 'Sin productos'}
                      </Text>
                    </View>
                    <Text style={[styles.tdText, { flex: 0.9, minWidth: 0, color: '#475569' }, isCompact && { fontSize: 11 }]}>
                      {formatDateDDMMYYYY(order.fecha_creacion, '—')}
                    </Text>
                    {isDesktop && (() => {
                      const routeNum = order.numero_ruta ?? (order.centro as any)?.numero_ruta;
                      return (
                        <View style={{ flex: 1.1, minWidth: 0, paddingRight: 6 }}>
                          <Text style={[styles.tdText, { fontWeight: '500', color: '#0F172A' }, isCompact && { fontSize: 12 }]} numberOfLines={2}>
                            {order.centro?.nombre || 'N/A'}
                          </Text>
                          {routeNum !== null && routeNum !== undefined && (
                            <Text style={{ fontSize: 11, color: '#0369A1', fontWeight: '600', marginTop: 2 }}>
                              Ruta {routeNum}
                            </Text>
                          )}
                        </View>
                      );
                    })()}
                    <View style={{ flex: 1, minWidth: 0, paddingRight: 6 }}>
                      {userRole === 'repartidor' ? (() => {
                        const currentVal = orderStatuses[order.id_pedido] !== undefined ? orderStatuses[order.id_pedido] : order.estado;
                        const activeColors = getStatusStyle(currentVal);
                        return (
                          <View
                            style={{
                              position: 'relative',
                              height: 32,
                              width: '100%',
                              maxWidth: 165,
                              borderRadius: 16,
                              backgroundColor: activeColors.bg,
                              borderWidth: 1,
                              borderColor: `${activeColors.text}33`,
                              justifyContent: 'center',
                              overflow: 'hidden',
                            }}
                          >
                            <NativeSelect
                              webStyle={{
                                width: '100%',
                                height: '100%',
                                border: 'none',
                                backgroundColor: 'transparent',
                                color: activeColors.text,
                                fontSize: isCompact ? 11 : 12,
                                fontWeight: '700',
                                padding: '0 26px 0 12px',
                                outline: 'none',
                                cursor: 'pointer',
                                appearance: 'none',
                                WebkitAppearance: 'none',
                                MozAppearance: 'none',
                                textOverflow: 'ellipsis',
                              } as any}
                              nativeTextStyle={{ color: activeColors.text, fontSize: isCompact ? 11 : 12, fontWeight: '700' }}
                              iconColor={activeColors.text}
                              hideNativeChevron
                              value={currentVal}
                              onValueChange={(val) => {
                                setOrderStatuses({
                                  ...orderStatuses,
                                  [order.id_pedido]: val
                                });
                                handleSaveOrderStatus(order.id_pedido, val);
                              }}
                              options={[
                                { label: 'PENDIENTE', value: 'PENDIENTE' },
                                { label: 'EN PREPARACIÓN', value: 'EN_PREPARACION' },
                                { label: 'ENTREGADO', value: 'ENTREGADO' },
                                { label: 'CANCELADO', value: 'CANCELADO' },
                              ]}
                            />
                            <View
                              pointerEvents="none"
                              style={{
                                position: 'absolute',
                                right: 9,
                                top: 0,
                                bottom: 0,
                                justifyContent: 'center',
                                alignItems: 'center',
                              }}
                            >
                              <Feather name="chevron-down" size={14} color={activeColors.text} />
                            </View>
                          </View>
                        );
                      })() : (
                        <View
                          style={[
                            styles.statusTag,
                            { backgroundColor: statusColors.bg },
                          ]}
                        >
                          <Text style={[styles.statusText, { color: statusColors.text }]}>
                            {order.estado === 'EN_PREPARACION' ? 'EN PREPARACIÓN' : order.estado}
                          </Text>
                        </View>
                      )}
                    </View>
                    {isTabletOrDesktop && (
                      <View style={[styles.tdActions, { flex: 0.95, minWidth: 0 }, isCompact && { gap: 4 }]}>
                        {userRole === 'usuario' && (
                          <>
                            <TouchableOpacity
                              style={[styles.actionIcon, { backgroundColor: '#3B82F6' }]}
                              onPress={() => handleOpenInfo(order)}
                            >
                              <Feather name="info" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.actionIcon,
                                styles.editIcon,
                                (order.estado !== 'PENDIENTE' || !isPeriodActive()) && { backgroundColor: '#CBD5E1', opacity: 0.5 }
                              ]}
                              disabled={order.estado !== 'PENDIENTE' || !isPeriodActive()}
                              onPress={() => handleOpenEdit(order)}
                            >
                              <Feather name="edit-2" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[
                                styles.actionIcon,
                                styles.deleteIcon,
                                (order.estado !== 'PENDIENTE' || !isPeriodActive()) && { backgroundColor: '#CBD5E1', opacity: 0.5 }
                              ]}
                              disabled={order.estado !== 'PENDIENTE' || !isPeriodActive()}
                              onPress={() => handleDelete(order.id_pedido)}
                            >
                              <Feather name="trash-2" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                          </>
                        )}
                        {userRole === 'repartidor' && (
                          <>
                            <TouchableOpacity
                              style={[styles.actionIcon, { backgroundColor: '#3B82F6' }]}
                              onPress={() => handleOpenInfo(order)}
                              // @ts-ignore
                              title="Ver detalles del pedido"
                            >
                              <Feather name="info" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.actionIcon, { backgroundColor: '#6366F1' }]}
                              onPress={() => handleOpenOrderDocument(order)}
                              // @ts-ignore
                              title="Albarán / Documento del pedido"
                            >
                              <Feather name="file-text" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.actionIcon, { backgroundColor: '#10B981' }]}
                              onPress={() => handleSaveOrderStatus(order.id_pedido)}
                              // @ts-ignore
                              title="Guardar estado"
                            >
                              <Feather name="save" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                          </>
                        )}
                        {(userRole === 'super_admin' || userRole === 'admin' || userRole === 'encargados') && (
                          <>
                            <TouchableOpacity
                              style={[styles.actionIcon, { backgroundColor: '#3B82F6' }]}
                              onPress={() => handleOpenInfo(order)}
                            >
                              <Feather name="info" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.actionIcon, styles.editIcon]}
                              onPress={() => handleOpenEdit(order)}
                            >
                              <Feather name="edit-2" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                            <TouchableOpacity
                              style={[styles.actionIcon, styles.deleteIcon]}
                              onPress={() => handleDelete(order.id_pedido)}
                            >
                              <Feather name="trash-2" size={14} color="#FFFFFF" />
                            </TouchableOpacity>
                          </>
                        )}
                      </View>
                    )}
                  </View>
                );
              })
            )}
          </ScrollView>
        </View>
      </ScrollView>

      {/* Pagination Controls */}
      <View style={styles.paginationRow}>
        <View style={styles.paginationLeft}>
          <Text style={styles.paginationLabel}>Registros por página:</Text>
          <View style={styles.paginationSelectWrapper}>
            <NativeSelect
              webStyle={styles.paginationSelect}
              value={itemsPerPage}
              onValueChange={(val) => setItemsPerPage(parseInt(val, 10))}
              options={[
                { label: '3', value: '3' },
                { label: '6', value: '6' },
                { label: '9', value: '9' },
              ]}
            />
          </View>
          <Text style={styles.paginationCount}>({filteredOrdersCount} registros)</Text>
        </View>
        
        <PaginationControls
          currentPage={currentPage}
          totalPages={totalPages}
          onPageChange={setCurrentPage}
        />
      </View>
    </View>
  );
};
