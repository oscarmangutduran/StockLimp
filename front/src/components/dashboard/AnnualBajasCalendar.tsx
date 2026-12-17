import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  TextInput,
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  StyleSheet,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import { authFetch } from '@/utils/api';
import { formatDateDDMMYYYY, parseDateInputToISO } from '@/utils/date';

interface BajaItem {
  id: number;
  id_user: number;
  fecha_inicio: string;
  fecha_fin: string;
  motivo?: string;
  dias: number;
}

interface AnnualBajasCalendarProps {
  baseUrl: string;
  userId: number;
  adminUserId?: number;
  canManage: boolean;
  onAlert?: (message: string, title?: string) => void;
}

const MONTH_NAMES = [
  'Enero', 'Febrero', 'Marzo', 'Abril',
  'Mayo', 'Junio', 'Julio', 'Agosto',
  'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
];

const WEEKDAYS = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

export default function AnnualBajasCalendar({
  baseUrl,
  userId,
  adminUserId,
  canManage,
  onAlert,
}: AnnualBajasCalendarProps) {
  const { width } = useWindowDimensions();
  const isSmall = width < 640;

  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [loading, setLoading] = useState<boolean>(false);
  const [diasBajaSet, setDiasBajaSet] = useState<Set<string>>(new Set());
  const [bajasList, setBajasList] = useState<BajaItem[]>([]);
  const [totalDias, setTotalDias] = useState<number>(0);

  // Inline create form
  const [formOpen, setFormOpen] = useState<boolean>(false);
  const [fechaInicio, setFechaInicio] = useState<string>('');
  const [fechaFin, setFechaFin] = useState<string>('');
  const [motivo, setMotivo] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);

  const fetchBajas = useCallback(async (targetYear: number) => {
    setLoading(true);
    try {
      const res = await authFetch(`${baseUrl}/bajas/usuario/${userId}?year=${targetYear}`);
      const data = await res.json();
      if (res.ok && data.success) {
        const dias: string[] = Array.isArray(data.dias_baja) ? data.dias_baja : [];
        setDiasBajaSet(new Set(dias));
        setBajasList(Array.isArray(data.bajas) ? data.bajas : []);
        setTotalDias(typeof data.total_dias === 'number' ? data.total_dias : dias.length);
      } else {
        setDiasBajaSet(new Set());
        setBajasList([]);
        setTotalDias(0);
      }
    } catch (e) {
      console.error('Error cargando bajas:', e);
      setDiasBajaSet(new Set());
      setBajasList([]);
      setTotalDias(0);
    } finally {
      setLoading(false);
    }
  }, [baseUrl, userId]);

  useEffect(() => {
    fetchBajas(year);
  }, [fetchBajas, year]);

  const handleOpenForm = () => {
    const today = new Date();
    const yyyy = today.getFullYear();
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const dd = String(today.getDate()).padStart(2, '0');
    const iso = `${yyyy}-${mm}-${dd}`;
    const initialVal = Platform.OS === 'web' ? iso : `${dd}-${mm}-${yyyy}`;
    setFechaInicio(initialVal);
    setFechaFin(initialVal);
    setMotivo('');
    setFormOpen(true);
  };

  const handleSaveBaja = async () => {
    if (!fechaInicio.trim() || !fechaFin.trim()) {
      onAlert?.('Debes indicar la fecha de inicio y la fecha de fin de la baja.', 'Campos obligatorios');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch(`${baseUrl}/bajas`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          id_user_admin: adminUserId,
          id_user: userId,
          fecha_inicio: parseDateInputToISO(fechaInicio),
          fecha_fin: parseDateInputToISO(fechaFin),
          motivo: motivo.trim() || null,
        }),
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setFormOpen(false);
        const startIso = parseDateInputToISO(fechaInicio);
        const startYear = parseInt(startIso.substring(0, 4), 10);
        if (!isNaN(startYear) && startYear !== year) {
          setYear(startYear);
        } else {
          await fetchBajas(year);
        }
      } else {
        onAlert?.(data.message || 'No se pudo registrar la baja.', 'Error');
      }
    } catch (e) {
      console.error('Error guardando baja:', e);
      onAlert?.('Error de conexión al registrar la baja.', 'Error');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBaja = async (id: number) => {
    try {
      const res = await authFetch(`${baseUrl}/bajas/${id}?id_user_admin=${adminUserId}`, {
        method: 'DELETE',
        headers: { 'Accept': 'application/json' },
      });
      const data = await res.json();
      if (res.ok && data.success) {
        await fetchBajas(year);
      } else {
        onAlert?.(data.message || 'No se pudo eliminar el registro de baja.', 'Error');
      }
    } catch (e) {
      console.error('Error eliminando baja:', e);
      onAlert?.('Error de conexión al eliminar la baja.', 'Error');
    }
  };

  const formatShortDate = (iso: string) => formatDateDDMMYYYY(iso, iso);

  const renderMonth = (monthIndex: number) => {
    const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
    // 0 = Monday ... 6 = Sunday
    const firstDayJs = new Date(year, monthIndex, 1).getDay();
    const startOffset = firstDayJs === 0 ? 6 : firstDayJs - 1;

    const cells: (number | null)[] = [];
    for (let i = 0; i < startOffset; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);
    while (cells.length % 7 !== 0) cells.push(null);

    const monthStr = String(monthIndex + 1).padStart(2, '0');
    let monthBajaCount = 0;
    for (let d = 1; d <= daysInMonth; d++) {
      const key = `${year}-${monthStr}-${String(d).padStart(2, '0')}`;
      if (diasBajaSet.has(key)) monthBajaCount++;
    }

    return (
      <View
        key={monthIndex}
        style={[
          styles.monthCard,
          isSmall ? { width: '100%' } : { width: '31.5%', minWidth: 195 },
        ]}
      >
        <View style={styles.monthHeader}>
          <Text style={styles.monthTitle}>{MONTH_NAMES[monthIndex]}</Text>
          {monthBajaCount > 0 && (
            <View style={styles.monthBadge}>
              <Text style={styles.monthBadgeText}>
                {monthBajaCount} {monthBajaCount === 1 ? 'día' : 'días'}
              </Text>
            </View>
          )}
        </View>

        <View style={styles.weekHeaderRow}>
          {WEEKDAYS.map((wd) => (
            <Text key={wd} style={styles.weekHeaderCell}>
              {wd}
            </Text>
          ))}
        </View>

        <View style={styles.daysGrid}>
          {cells.map((dayNum, idx) => {
            if (dayNum === null) {
              return <View key={`e-${idx}`} style={styles.dayCell} />;
            }
            const dateKey = `${year}-${monthStr}-${String(dayNum).padStart(2, '0')}`;
            const isBaja = diasBajaSet.has(dateKey);

            return (
              <View
                key={dateKey}
                style={[
                  styles.dayCell,
                  isBaja && styles.dayCellBaja,
                ]}
              >
                <Text style={[styles.dayText, isBaja && styles.dayTextBaja]}>
                  {dayNum}
                </Text>
              </View>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.wrapper}>
      {/* Top Controls: Year selector + summary + Add Baja button */}
      <View style={styles.topBar}>
        <View style={styles.yearControl}>
          <TouchableOpacity style={styles.yearBtn} onPress={() => setYear((y) => y - 1)}>
            <Feather name="chevron-left" size={16} color="#334155" />
          </TouchableOpacity>
          <Text style={styles.yearText}>{year}</Text>
          <TouchableOpacity style={styles.yearBtn} onPress={() => setYear((y) => y + 1)}>
            <Feather name="chevron-right" size={16} color="#334155" />
          </TouchableOpacity>
        </View>

        <View style={styles.summaryPill}>
          <View style={styles.redDot} />
          <Text style={styles.summaryText}>
            Días de baja en {year}: {totalDias} {totalDias === 1 ? 'día' : 'días'}
          </Text>
        </View>

        {canManage && (
          <TouchableOpacity style={styles.addBtn} onPress={handleOpenForm}>
            <Feather name="plus" size={15} color="#FFFFFF" />
            <Text style={styles.addBtnText}>Registrar baja</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Inline Form to Register a Baja */}
      {formOpen && canManage && (
        <View style={styles.formBox}>
          <Text style={styles.formTitle}>Registrar período de baja</Text>
          <View style={styles.formRow}>
            <View style={styles.formField}>
              <Text style={styles.formLabel}>Fecha inicio</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  value={fechaInicio}
                  onChange={(e) => setFechaInicio(e.target.value)}
                  style={{ height: 36, border: '1px solid #CBD5E1', borderRadius: 8, padding: '0 8px', fontSize: 13, color: '#1E293B', backgroundColor: '#FFFFFF', width: '100%' }}
                />
              ) : (
                <TextInput
                  style={styles.formInput}
                  value={fechaInicio}
                  onChangeText={setFechaInicio}
                  placeholder="DD-MM-AAAA"
                />
              )}
            </View>

            <View style={styles.formField}>
              <Text style={styles.formLabel}>Fecha fin</Text>
              {Platform.OS === 'web' ? (
                <input
                  type="date"
                  value={fechaFin}
                  onChange={(e) => setFechaFin(e.target.value)}
                  style={{ height: 36, border: '1px solid #CBD5E1', borderRadius: 8, padding: '0 8px', fontSize: 13, color: '#1E293B', backgroundColor: '#FFFFFF', width: '100%' }}
                />
              ) : (
                <TextInput
                  style={styles.formInput}
                  value={fechaFin}
                  onChangeText={setFechaFin}
                  placeholder="DD-MM-AAAA"
                />
              )}
            </View>

            <View style={[styles.formField, { flex: 1.5, minWidth: 160 }]}>
              <Text style={styles.formLabel}>Motivo (opcional)</Text>
              <TextInput
                style={styles.formInput}
                value={motivo}
                onChangeText={setMotivo}
                placeholder="Ej. Baja médica, accidente laboral..."
              />
            </View>
          </View>

          <View style={styles.formActions}>
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setFormOpen(false)}>
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && { opacity: 0.6 }]}
              onPress={handleSaveBaja}
              disabled={saving}
            >
              <Text style={styles.saveBtnText}>{saving ? 'Guardando...' : 'Guardar baja'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}

      {/* 12-Month Calendar Grid + Registered Periods */}
      {loading ? (
        <View style={{ padding: 32, alignItems: 'center' }}>
          <ActivityIndicator size="large" color="#EF4444" />
          <Text style={{ marginTop: 8, fontSize: 13, color: '#64748B' }}>Cargando calendario anual...</Text>
        </View>
      ) : (
        <ScrollView style={styles.scrollArea} nestedScrollEnabled showsVerticalScrollIndicator>
          <View style={styles.monthsGrid}>
            {MONTH_NAMES.map((_, idx) => renderMonth(idx))}
          </View>

          {/* List of registered bajas in this year */}
          {bajasList.length > 0 && (
            <View style={styles.listSection}>
              <Text style={styles.listTitle}>Períodos de baja registrados ({year})</Text>
              {bajasList.map((b) => (
                <View key={b.id} style={styles.bajaRow}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.bajaDates}>
                      {formatShortDate(b.fecha_inicio)} — {formatShortDate(b.fecha_fin)}{' '}
                      <Text style={{ color: '#DC2626', fontWeight: '700' }}>
                        ({b.dias} {b.dias === 1 ? 'día' : 'días'})
                      </Text>
                    </Text>
                    {b.motivo ? <Text style={styles.bajaMotivo}>{b.motivo}</Text> : null}
                  </View>
                  {canManage && (
                    <TouchableOpacity
                      style={styles.deleteBtn}
                      onPress={() => handleDeleteBaja(b.id)}
                    >
                      <Feather name="trash-2" size={14} color="#DC2626" />
                    </TouchableOpacity>
                  )}
                </View>
              ))}
            </View>
          )}
        </ScrollView>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 20,
    paddingTop: 10,
    flexShrink: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  yearControl: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 8,
    padding: 4,
    gap: 8,
  },
  yearBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#FFFFFF',
    justifyContent: 'center',
    alignItems: 'center',
  },
  yearText: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
    minWidth: 46,
    textAlign: 'center',
  },
  summaryPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
  },
  redDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EF4444',
  },
  summaryText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#991B1B',
  },
  addBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#DC2626',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  addBtnText: {
    color: '#FFFFFF',
    fontWeight: '700',
    fontSize: 13,
  },
  formBox: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 10,
    padding: 12,
    marginBottom: 12,
  },
  formTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#991B1B',
    marginBottom: 8,
  },
  formRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  formField: {
    flex: 1,
    minWidth: 130,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: '#475569',
    marginBottom: 4,
  },
  formInput: {
    height: 36,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    fontSize: 13,
    color: '#1E293B',
    backgroundColor: '#FFFFFF',
  },
  formActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
    marginTop: 10,
  },
  cancelBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#E2E8F0',
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  saveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: '#DC2626',
  },
  saveBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  scrollArea: {
    maxHeight: 370,
  },
  monthsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'flex-start',
    paddingBottom: 12,
  },
  monthCard: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    padding: 8,
  },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  monthTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  monthBadge: {
    backgroundColor: '#FEE2E2',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 10,
  },
  monthBadgeText: {
    fontSize: 10,
    fontWeight: '700',
    color: '#DC2626',
  },
  weekHeaderRow: {
    flexDirection: 'row',
    marginBottom: 2,
  },
  weekHeaderCell: {
    width: '14.285%',
    textAlign: 'center',
    fontSize: 9,
    fontWeight: '700',
    color: '#94A3B8',
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.285%',
    aspectRatio: 1,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: 4,
    marginVertical: 1,
  },
  dayCellBaja: {
    backgroundColor: '#EF4444',
  },
  dayText: {
    fontSize: 10,
    color: '#334155',
    fontWeight: '500',
  },
  dayTextBaja: {
    color: '#FFFFFF',
    fontWeight: '700',
  },
  listSection: {
    marginTop: 8,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#E2E8F0',
    gap: 6,
    paddingBottom: 12,
  },
  listTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
    marginBottom: 4,
  },
  bajaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 10,
  },
  bajaDates: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1E293B',
  },
  bajaMotivo: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  deleteBtn: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: '#FEE2E2',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
