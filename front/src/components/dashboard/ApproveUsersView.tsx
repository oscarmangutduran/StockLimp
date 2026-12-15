import React, { useState } from 'react';
import {
  View,
  Text,
  ActivityIndicator,
  TouchableOpacity,
  TextInput,
} from 'react-native';
import { Feather } from '@expo/vector-icons';
import ModalAlert from '@/components/common/ModalAlert';
import NativeSelect from '@/components/ui/NativeSelect';
import { styles } from '../../css/ApproveUsersView.styles';
import { authFetch } from '@/utils/api';

interface ApproveUsersViewProps {
  baseUrl: string;
  userRole?: string;
}

export default function ApproveUsersView({ baseUrl }: ApproveUsersViewProps) {
  // Form states for direct user creation (admin and super_admin)
  const [formNombre, setFormNombre] = useState('');
  const [formApellido, setFormApellido] = useState('');
  const [formEmail, setFormEmail] = useState('');
  const [formRol, setFormRol] = useState('usuario');
  const [formSaving, setFormSaving] = useState(false);
  const [formSuccess, setFormSuccess] = useState(false);

  // Custom Alert state
  const [alertConfig, setAlertConfig] = useState<{ visible: boolean; title?: string; message: string; showCancel?: boolean; onConfirm?: () => void }>({ visible: false, message: '' });
  const showAlert = (message: string, title = 'Aviso') => setAlertConfig({ visible: true, title, message, showCancel: false, onConfirm: undefined });

  const handleRegisterUser = async () => {
    if (!formNombre.trim() || !formApellido.trim() || !formEmail.trim() || !formRol) {
      showAlert('Por favor, completa todos los campos requeridos (Nombre, Apellido, Email y Rol).');
      return;
    }

    setFormSaving(true);
    setFormSuccess(false);

    try {
      const response = await authFetch(`${baseUrl}/usuarios`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          nombre: formNombre.trim(),
          apellido: formApellido.trim(),
          email: formEmail.trim(),
          rol: formRol,
        }),
      });

      const data = await response.json();
      if (response.ok && data.success) {
        setFormSuccess(true);
        setFormNombre('');
        setFormApellido('');
        setFormEmail('');
        setFormRol('usuario');
      } else {
        showAlert(data.message || 'Error al registrar el usuario.');
      }
    } catch (error) {
      console.error('Error al registrar usuario:', error);
      showAlert('Error de conexión con el servidor.');
    } finally {
      setFormSaving(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.viewTitle}>FORMULARIO DE ALTA DE NUEVO PERSONAL</Text>

      <View style={styles.formCard}>
        <View style={styles.formHeader}>
          <Feather name="user-plus" size={20} color="#FFFFFF" />
          <Text style={styles.formHeaderTitle}>ALTA DIRECTA DE TRABAJADOR</Text>
        </View>

        <View style={styles.formBody}>
          <Text style={styles.formInstructions}>
            El nuevo usuario se creará en estado <Text style={{ fontWeight: '700', color: '#059669' }}>activo</Text> de forma inmediata y podrá iniciar sesión directamente con la contraseña <Text style={{ fontWeight: '700' }}>12345</Text>.
          </Text>

          {formSuccess && (
            <View style={styles.successAlert}>
              <Feather name="check-circle" size={18} color="#047857" />
              <Text style={styles.successAlertText}>
                ¡Usuario creado y activado con éxito! Ya puede iniciar sesión inmediatamente con la clave temporal "12345".
              </Text>
            </View>
          )}

          <Text style={styles.formLabel}>Nombre *</Text>
          <TextInput
            style={styles.formInput}
            value={formNombre}
            onChangeText={setFormNombre}
            placeholder="Ej: Juan"
            placeholderTextColor="#94A3B8"
          />

          <Text style={styles.formLabel}>Apellido *</Text>
          <TextInput
            style={styles.formInput}
            value={formApellido}
            onChangeText={setFormApellido}
            placeholder="Ej: Pérez García"
            placeholderTextColor="#94A3B8"
          />

          <Text style={styles.formLabel}>Email *</Text>
          <TextInput
            style={styles.formInput}
            value={formEmail}
            onChangeText={setFormEmail}
            keyboardType="email-address"
            autoCapitalize="none"
            placeholder="correo.trabajador@stocklimp.com"
            placeholderTextColor="#94A3B8"
          />

          <Text style={styles.formLabel}>Rol *</Text>
          <View style={styles.formSelectWrapper}>
            <NativeSelect
              webStyle={styles.formHtmlSelect}
              value={formRol}
              onValueChange={setFormRol}
              options={[
                { label: 'USUARIO (OPERARIO)', value: 'usuario' },
                { label: 'REPARTIDOR', value: 'repartidor' },
                { label: 'ENCARGADOS', value: 'encargados' },
                { label: 'ADMINISTRADOR', value: 'admin' },
                { label: 'SUPER ADMINISTRADOR', value: 'super_admin' },
              ]}
            />
          </View>

          <TouchableOpacity
            style={[styles.submitBtn, formSaving && styles.submitBtnDisabled]}
            onPress={handleRegisterUser}
            disabled={formSaving}
          >
            {formSaving ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Feather name="user-check" size={16} color="#FFFFFF" />
                <Text style={styles.submitBtnText}>Crear Usuario</Text>
              </>
            )}
          </TouchableOpacity>
        </View>
      </View>

      <ModalAlert
        visible={alertConfig.visible}
        title={alertConfig.title}
        message={alertConfig.message}
        showCancel={alertConfig.showCancel}
        onConfirm={alertConfig.onConfirm}
        onClose={() => setAlertConfig({ ...alertConfig, visible: false })}
      />
    </View>
  );
}
