import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Image,
  useWindowDimensions,
  Platform,
  ActivityIndicator,
  ScrollView,
  Linking,
  Animated,
} from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Feather, FontAwesome, FontAwesome6 } from '@expo/vector-icons';

// Import dashboard views
import ProductsView from '@/components/dashboard/ProductsView';
import OrdersView from '@/components/dashboard/OrdersView';
import CentersView from '@/components/dashboard/CentersView';
import ApproveUsersView from '@/components/dashboard/ApproveUsersView';
import ControlPanelView from '@/components/dashboard/ControlPanelView';
import AnalyticsView from '@/components/dashboard/AnalyticsView';
import ProfileView from '@/components/dashboard/ProfileView';
import TimeTrackingView from '@/components/dashboard/TimeTrackingView';
import VacationsAdminView from '@/components/dashboard/VacationsAdminView';
import DownloadsView from '@/components/dashboard/DownloadsView';
import { setAuthSession, clearAuthSession, getSessionUser, getAuthToken, authFetch } from '@/utils/api';
import NotificationsModal, { AppNotification } from '@/components/common/NotificationsModal';
import { styles } from '../css/index.styles';

const cleaningWorkerImg = require('../images/equipo.jpg');
const aiRobotImg = require('../images/ai_robot.jpg');
const aiRobotWave1Img = require('../images/ai_robot_wave_1.jpg');
const aiRobotWave2Img = require('../images/ai_robot_wave_2.jpg');

const ENV_API_URL = process.env.EXPO_PUBLIC_API_URL
  ? `${process.env.EXPO_PUBLIC_API_URL.replace(/\/+$/, '').replace(/\/api$/, '')}/api`
  : null;
const PROD_URL = ENV_API_URL || 'https://stocklimp-backend.onrender.com/api';
const DEV_URL = Platform.OS === 'web' ? 'http://localhost:8000/api' : 'http://10.0.2.2:8000/api';
const BASE_URL = __DEV__ ? DEV_URL : PROD_URL;

type TabType = 'productos' | 'pedidos' | 'centros' | 'alta' | 'control' | 'analitica' | 'perfil' | 'fichaje' | 'vacaciones' | 'descargas' | 'contratos' | 'nominas';

export function HomeScreen({ initialTab }: { initialTab?: TabType } = {}) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const isDesktop = mounted && Platform.OS === 'web' && width >= 1024;
  const isCompactMenu = height < 760 || width < 1200;
  const isVeryShort = height < 620;

  // Form states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [solicitaRestablecimiento, setSolicitaRestablecimiento] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  
  // AI Chat states
  const [chatOpen, setChatOpen] = useState(false);
  const [chatMessages, setChatMessages] = useState<{text: string, isUser: boolean}[]>([
    { text: "¡Hola! Soy el asistente IA de StockLimp. ¿Cómo te llamas?", isUser: false }
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);
  const chatScrollRef = React.useRef<ScrollView>(null);
  const [robotWaveFrame, setRobotWaveFrame] = useState<0 | 1 | 2>(0);
  const waveTimersRef = React.useRef<ReturnType<typeof setTimeout>[]>([]);
  const waveScaleAnim = React.useRef(new Animated.Value(1)).current;
  const waveTiltAnim = React.useRef(new Animated.Value(0)).current;

  const clearWaveTimers = React.useCallback(() => {
    waveTimersRef.current.forEach((t) => clearTimeout(t));
    waveTimersRef.current = [];
  }, []);

  const triggerAgentWave = React.useCallback(() => {
    clearWaveTimers();
    waveScaleAnim.stopAnimation();
    waveTiltAnim.stopAnimation();
    waveScaleAnim.setValue(0.95);
    waveTiltAnim.setValue(0);
    const useNative = Platform.OS !== 'web';

    Animated.spring(waveScaleAnim, {
      toValue: 1,
      friction: 5,
      tension: 120,
      useNativeDriver: useNative,
    }).start();

    const sequence: (0 | 1 | 2)[] = [1, 2, 1, 2, 1, 2, 1, 2, 0];
    sequence.forEach((frame, idx) => {
      const timer = setTimeout(() => {
        setRobotWaveFrame(frame);
        Animated.timing(waveTiltAnim, {
          toValue: frame === 1 ? -1 : frame === 2 ? 1 : 0,
          duration: 160,
          useNativeDriver: useNative,
        }).start();
      }, idx * 200);
      waveTimersRef.current.push(timer);
    });
  }, [clearWaveTimers, waveScaleAnim, waveTiltAnim]);

  const robotTiltRotate = waveTiltAnim.interpolate({
    inputRange: [-1, 0, 1],
    outputRange: ['-5deg', '0deg', '5deg'],
  });

  const renderAnimatedRobot = (size: number, borderRadius: number) => (
    <Animated.View
      style={{
        position: 'relative',
        width: size,
        height: size,
        borderRadius,
        overflow: 'hidden',
        backgroundColor: '#E8F0F1',
        transform: [{ scale: waveScaleAnim }, { rotate: robotTiltRotate }],
      }}
    >
      <Image
        source={aiRobotImg}
        style={{ position: 'absolute', top: 0, left: 0, width: size, height: size, opacity: robotWaveFrame === 0 ? 1 : 0 }}
        resizeMode="cover"
      />
      <Image
        source={aiRobotWave1Img}
        style={{ position: 'absolute', top: 0, left: 0, width: size, height: size, opacity: robotWaveFrame === 1 ? 1 : 0 }}
        resizeMode="cover"
      />
      <Image
        source={aiRobotWave2Img}
        style={{ position: 'absolute', top: 0, left: 0, width: size, height: size, opacity: robotWaveFrame === 2 ? 1 : 0 }}
        resizeMode="cover"
      />
    </Animated.View>
  );
  
  // App states
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  
  // Active user session (initialized synchronously from shared store so APK & Web never lose session across routes)
  const [user, setUser] = useState<any | null>(() => getSessionUser());

  useEffect(() => {
    if (chatOpen) {
      triggerAgentWave();
      return () => clearWaveTimers();
    }

    if (!user) {
      const initialTimer = setTimeout(() => {
        triggerAgentWave();
      }, 200);
      const interval = setInterval(() => {
        triggerAgentWave();
      }, 3200);
      return () => {
        clearTimeout(initialTimer);
        clearInterval(interval);
        clearWaveTimers();
      };
    }

    clearWaveTimers();
    setRobotWaveFrame(0);
    return () => clearWaveTimers();
  }, [chatOpen, user, triggerAgentWave, clearWaveTimers]);
  
  const getDefaultTabForRole = (rol?: string): TabType => {
    if (rol === 'super_admin' || rol === 'admin') return 'centros';
    if (rol === 'encargados') return 'vacaciones';
    return 'pedidos';
  };

  // Active dashboard tab
  const [activeTab, setActiveTab] = useState<TabType>(() => {
    if (initialTab) return initialTab;
    const existingUser = getSessionUser();
    if (existingUser) {
      return getDefaultTabForRole(existingUser.rol);
    }
    return 'centros';
  });
  
  // Mobile sidebar menu drawer state
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Collapsible sidebar groups (matching designs/)
  const [openZonaEmpleados, setOpenZonaEmpleados] = useState(true);
  const [openDocumentacion, setOpenDocumentacion] = useState(true);
  const [openZonaEmpresa, setOpenZonaEmpresa] = useState(true);
  const [openZonaAsesores, setOpenZonaAsesores] = useState(false);

  // Notifications states (para todos los roles)
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [readNotificationIds, setReadNotificationIds] = useState<string[]>([]);

  const unreadNotificationsCount = notifications.filter((n) => !readNotificationIds.includes(n.id)).length;

  const persistReadNotifications = (ids: string[], uid?: number) => {
    if (Platform.OS === 'web' && uid) {
      try {
        localStorage.setItem(`stocklimp_read_notifs_${uid}`, JSON.stringify(ids));
      } catch {}
    }
  };

  const fetchNotifications = React.useCallback(async (uid?: number) => {
    const targetId = uid || user?.id_user;
    if (!targetId) return;
    setNotificationsLoading(true);
    try {
      const res = await authFetch(`${BASE_URL}/notificaciones?id_user=${targetId}`);
      if (res.ok) {
        const data = await res.json();
        if (data?.success && Array.isArray(data.notifications)) {
          setNotifications(data.notifications);
        }
      }
    } catch {
      // Silenciar errores transitorios de red en polling de notificaciones
    } finally {
      setNotificationsLoading(false);
    }
  }, [user?.id_user]);

  useEffect(() => {
    if (!user?.id_user) {
      setNotifications([]);
      setReadNotificationIds([]);
      return;
    }

    if (Platform.OS === 'web') {
      try {
        const stored = localStorage.getItem(`stocklimp_read_notifs_${user.id_user}`);
        setReadNotificationIds(stored ? JSON.parse(stored) : []);
      } catch {
        setReadNotificationIds([]);
      }
    }

    fetchNotifications(user.id_user);
    const interval = setInterval(() => {
      fetchNotifications(user.id_user);
    }, 60000);

    return () => clearInterval(interval);
  }, [user?.id_user, fetchNotifications]);

  const handleMarkAllNotificationsRead = () => {
    const merged = Array.from(new Set([...readNotificationIds, ...notifications.map((n) => n.id)]));
    setReadNotificationIds(merged);
    persistReadNotifications(merged, user?.id_user);
  };

  const handleSelectNotification = (notif: AppNotification) => {
    if (!readNotificationIds.includes(notif.id)) {
      const updated = [...readNotificationIds, notif.id];
      setReadNotificationIds(updated);
      persistReadNotifications(updated, user?.id_user);
    }
    setNotificationsOpen(false);
    setMobileMenuOpen(false);
    if (notif.tab) {
      changeTab(notif.tab as TabType);
    }
  };

  // Redirect to default route on Web when logged in on root path '/'
  useEffect(() => {
    if (Platform.OS === 'web' && user && !initialTab) {
      router.replace(`/${getDefaultTabForRole(user.rol)}` as any);
    }
  }, [user, initialTab]);

  // Restore session on mount and remembered credentials from localStorage (Web)
  useEffect(() => {
    const existingUser = getSessionUser();
    if (existingUser) {
      setUser(existingUser);
      if (!initialTab) {
        setActiveTab(getDefaultTabForRole(existingUser.rol));
      }
      const savedToken = getAuthToken() || existingUser.token;
      if (savedToken) {
        fetch(`${BASE_URL}/usuarios/me`, {
          headers: {
            'Accept': 'application/json',
            'Authorization': `Bearer ${savedToken}`,
          },
        })
          .then((res) => {
            if (res.status === 401) {
              clearAuthSession();
              setUser(null);
              return null;
            }
            return res.ok ? res.json() : null;
          })
          .then((meData) => {
            if (meData && meData.success && meData.user) {
              const refreshed = { ...existingUser, ...meData.user, token: savedToken };
              setUser(refreshed);
              setAuthSession(refreshed, savedToken);
            }
          })
          .catch(() => {});
      }
    }

    if (Platform.OS === 'web') {
      try {
        const savedCreds = localStorage.getItem('stocklimp_remember_creds');
        if (savedCreds) {
          const parsed = JSON.parse(savedCreds);
          if (parsed.email) setEmail(parsed.email);
          if (parsed.password) setPassword(parsed.password);
          setRememberMe(true);
        }
      } catch (e) {
        console.error('Error restoring credentials from localStorage:', e);
      }
    }
  }, []);

  // Clear chat after 2 minutes of inactivity
  useEffect(() => {
    if (chatMessages.length > 1) {
      const timer = setTimeout(() => {
        setChatMessages([
          { text: "¡Hola! Soy el asistente IA de StockLimp. ¿Cómo te llamas?", isUser: false }
        ]);
        setChatOpen(false);
      }, 120000);
      return () => clearTimeout(timer);
    }
  }, [chatMessages]);

  const handleToggleRememberMe = () => {
    const nextVal = !rememberMe;
    setRememberMe(nextVal);
    if (!nextVal && Platform.OS === 'web') {
      try {
        localStorage.removeItem('stocklimp_remember_creds');
      } catch (e) {
        console.error('Error removing credentials from localStorage:', e);
      }
    }
  };

  const saveUserSession = (userData: any, token?: string) => {
    setUser((prevUser: any) => {
      const preservedToken = token || userData.token || prevUser?.token;
      const mergedUser = {
        ...(prevUser || {}),
        ...userData,
        ...(preservedToken ? { token: preservedToken } : {}),
      };
      setAuthSession(mergedUser, preservedToken);
      if (Platform.OS === 'web') {
        try {
          if (rememberMe && email && password) {
            localStorage.setItem('stocklimp_remember_creds', JSON.stringify({ email: email.trim().toLowerCase(), password }));
          } else if (!rememberMe) {
            localStorage.removeItem('stocklimp_remember_creds');
          }
        } catch (e) {
          console.error('Error saving credentials to localStorage:', e);
        }
      }
      return mergedUser;
    });
    if (!initialTab) {
      setActiveTab(getDefaultTabForRole(userData.rol));
    }
  };

  const changeTab = (newTab: TabType) => {
    setActiveTab(newTab);
    if (Platform.OS === 'web') {
      try {
        window.history.replaceState(null, '', `/${newTab}`);
      } catch (e) {
        console.error('Error updating URL history:', e);
      }
    }
  };

  const handleSendChat = async (presetText?: string) => {
    const textToSend = (typeof presetText === 'string' ? presetText : chatInput).trim();
    if (!textToSend || chatLoading) return;

    const historyPayload = chatMessages.slice(1).slice(-6).map((m) => ({
      role: m.isUser ? 'user' : 'model',
      text: m.text,
    }));

    const newUserMsg = { text: textToSend, isUser: true };
    setChatMessages((prev) => [...prev, newUserMsg]);
    if (typeof presetText !== 'string') setChatInput('');
    setChatLoading(true);

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 30000);

      // En Web usamos streaming SSE para mostrar la respuesta conforme se genera
      if (Platform.OS === 'web') {
        const streamRes = await fetch(`${BASE_URL}/chat/stream`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'text/event-stream' },
          body: JSON.stringify({
            message: textToSend,
            history: historyPayload,
          }),
          signal: controller.signal,
        });

        if (streamRes.ok && streamRes.body) {
          const reader = streamRes.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let sseBuffer = '';
          let botBubbleCreated = false;
          let streamError: string | null = null;

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            sseBuffer += decoder.decode(value, { stream: true });
            const lines = sseBuffer.split('\n');
            sseBuffer = lines.pop() || '';

            for (const rawLine of lines) {
              const line = rawLine.trim();
              if (!line.startsWith('data:')) continue;
              const jsonStr = line.slice(5).trim();
              if (!jsonStr) continue;

              try {
                const evt = JSON.parse(jsonStr);
                if (evt.chunk) {
                  if (!botBubbleCreated) {
                    botBubbleCreated = true;
                    setChatMessages((prev) => [...prev, { text: evt.chunk, isUser: false }]);
                  } else {
                    setChatMessages((prev) => {
                      const updated = [...prev];
                      const lastIdx = updated.length - 1;
                      if (lastIdx >= 0 && !updated[lastIdx].isUser) {
                        updated[lastIdx] = { ...updated[lastIdx], text: updated[lastIdx].text + evt.chunk };
                      }
                      return updated;
                    });
                  }
                } else if (evt.error) {
                  streamError = evt.error;
                }
              } catch {
                // Ignorar líneas incompletas
              }
            }
          }

          clearTimeout(timeoutId);
          if (!botBubbleCreated) {
            setChatMessages((prev) => [
              ...prev,
              { text: streamError || 'No se pudo obtener respuesta del asistente IA.', isUser: false },
            ]);
          }
          return;
        }
      }

      // Fallback JSON rápido (Android / iOS o si no hay stream)
      const response = await fetch(`${BASE_URL}/chat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          message: textToSend,
          history: historyPayload,
        }),
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      const rawText = await response.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        data = { message: 'Respuesta no válida del servidor.' };
      }

      if (response.ok && data.success && data.reply) {
        setChatMessages((prev) => [...prev, { text: data.reply, isUser: false }]);
      } else {
        setChatMessages((prev) => [
          ...prev,
          { text: data.message || 'No se pudo obtener respuesta del asistente IA.', isUser: false },
        ]);
      }
    } catch (err: any) {
      console.error('Error en chat IA:', err);
      const isTimeout = err?.name === 'AbortError';
      setChatMessages((prev) => [
        ...prev,
        {
          text: isTimeout
            ? 'El asistente tardó demasiado en responder. Inténtalo de nuevo.'
            : 'Error de conexión con el servidor del asistente IA. Asegúrate de que el backend esté encendido en http://localhost:8000.',
          isUser: false,
        },
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  const handleLogin = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('Por favor, completa todos los campos.');
      return;
    }

    setError(null);
    setLoading(true);

    try {
      if (solicitaRestablecimiento) {
        await fetch(`${BASE_URL}/usuarios/solicitar-restablecimiento`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({ email: normalizedEmail }),
        }).catch(() => {});
      }

      const doLoginRequest = () =>
        fetch(`${BASE_URL}/usuarios/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Accept': 'application/json',
          },
          body: JSON.stringify({ email: normalizedEmail, password }),
        });

      let response = await doLoginRequest();

      // Si el servidor en Render está despertando (502/503/504), reintentamos una vez automáticamente
      if ([502, 503, 504].includes(response.status)) {
        await new Promise((resolve) => setTimeout(resolve, 2500));
        response = await doLoginRequest();
      }

      const rawText = await response.text();
      let data: any = {};
      try {
        data = rawText ? JSON.parse(rawText) : {};
      } catch {
        setError('El servidor está arrancando o devolvió una respuesta no válida. Inténtalo de nuevo en unos segundos.');
        return;
      }

      if (response.ok && data.success) {
        saveUserSession(data.user, data.token || data.access_token);
      } else {
        setError(data.message || 'Las credenciales no coinciden.');
      }
    } catch (err) {
      console.log('Error authenticating:', err);
      if (__DEV__ && normalizedEmail === 'oscar@stocklimp.com' && password === 'admin123') {
        saveUserSession({
          id_user: 1,
          nombre: 'Oscar Mangut',
          email: 'oscar@stocklimp.com',
          rol: 'super_admin',
        });
      } else if (__DEV__ && normalizedEmail === 'admin@stocklimp.com' && password === 'admin123') {
        saveUserSession({
          id_user: 2,
          nombre: 'Admin Pruebas',
          email: 'admin@stocklimp.com',
          rol: 'admin',
        });
      } else {
        setError('No se pudo conectar con el servidor. Comprueba tu conexión a internet o inténtalo de nuevo en unos segundos.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    clearAuthSession();
    setUser(null);
    setSolicitaRestablecimiento(false);
    setActiveTab('centros');
    setMobileMenuOpen(false);
    if (Platform.OS === 'web') {
      try {
        const savedCreds = localStorage.getItem('stocklimp_remember_creds');
        if (savedCreds) {
          const parsed = JSON.parse(savedCreds);
          setEmail(parsed.email || '');
          setPassword(parsed.password || '');
          setRememberMe(true);
        } else {
          setEmail('');
          setPassword('');
          setRememberMe(false);
        }
      } catch (e) {
        console.error('Error clearing session:', e);
        setEmail('');
        setPassword('');
        setRememberMe(false);
      }
      router.replace({
        pathname: '/',
      });
    } else {
      setEmail('');
      setPassword('');
      setRememberMe(false);
    }
  };

  // If logged in, render the admin dashboard layout
  if (user) {
    const renderContent = () => {
      switch (activeTab) {
        case 'productos':
          return <ProductsView baseUrl={BASE_URL} />;
        case 'pedidos':
          return <OrdersView baseUrl={BASE_URL} userRole={user.rol} userId={user.id_user} idCentro={user.id_centro} currentUser={user} />;
        case 'centros':
          return <CentersView baseUrl={BASE_URL} />;
        case 'alta':
          return <ApproveUsersView baseUrl={BASE_URL} userRole={user.rol} />;
        case 'control':
          return (user.rol === 'super_admin' || user.rol === 'admin') ? (
            <ControlPanelView baseUrl={BASE_URL} currentUser={user} />
          ) : (
            <CentersView baseUrl={BASE_URL} />
          );
        case 'analitica':
          return <AnalyticsView baseUrl={BASE_URL} />;
        case 'perfil':
          return <ProfileView baseUrl={BASE_URL} user={user} onUpdateUser={saveUserSession} />;
        case 'fichaje':
          return <TimeTrackingView baseUrl={BASE_URL} userId={user.id_user} />;
        case 'vacaciones':
          return user.rol === 'encargados' ? (
            <VacationsAdminView baseUrl={BASE_URL} userId={user.id_user} />
          ) : (
            <CentersView baseUrl={BASE_URL} />
          );
        case 'descargas':
          return <DownloadsView baseUrl={BASE_URL} userRole={user.rol} />;
        case 'contratos':
        case 'nominas': {
          const isContratos = activeTab === 'contratos';
          return (
            <View style={{ backgroundColor: '#FFFFFF', borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0', padding: 28 }}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: '#64748B', textTransform: 'uppercase', marginBottom: 4 }}>
                {user.rol === 'usuario' ? 'Mi Documentación' : 'Zona empleados / Documentación'}
              </Text>
              <Text style={{ fontSize: 22, fontWeight: '800', color: '#0F172A', marginBottom: 10 }}>
                {isContratos
                  ? (user.rol === 'usuario' ? 'MI CONTRATO Y VARIACIONES' : 'GESTIÓN DE CONTRATOS')
                  : (user.rol === 'usuario' ? 'MIS NÓMINAS' : 'GESTIÓN DE NÓMINAS')}
              </Text>
              <Text style={{ fontSize: 14, color: '#475569', lineHeight: 21 }}>
                {isContratos
                  ? 'Sección preparada para la gestión de contratos en PDF y variaciones de jornada (ampliación y reducción de horas).'
                  : 'Sección preparada para la subida, consulta y descarga segura de nóminas mensuales y pagas extra en PDF.'}
              </Text>
            </View>
          );
        }
        default:
          return <CentersView baseUrl={BASE_URL} />;
      }
    };

    const menuIconSize = isCompactMenu ? 16 : 18;
    const compactItemStyle = isCompactMenu
      ? { paddingVertical: isVeryShort ? 7 : 9, paddingHorizontal: 16, gap: 10 }
      : undefined;
    const compactTextStyle = isCompactMenu ? { fontSize: 13 } : undefined;

    const roleLabel =
      user.rol === 'super_admin' || user.rol === 'admin'
        ? 'Portal Empresa'
        : user.rol === 'encargados'
          ? 'Encargado'
          : user.rol === 'repartidor'
            ? 'Repartidor'
            : 'Operario';

    const sidebarView = (
      <View
        style={[
          styles.sidebar,
          isCompactMenu && {
            paddingTop: isVeryShort ? 10 : 14,
            width: isDesktop && width < 1200 ? 226 : 252,
          },
        ]}
      >
        {/* Top Brand Row (matching designs/) */}
        <View style={styles.sidebarBrandRow}>
          <View style={styles.sidebarBrandLeft}>
            <View style={styles.sidebarLogoBox}>
              <Text style={styles.sidebarLogoIcon}>▲</Text>
            </View>
            <Text style={styles.sidebarBrandText}>STOCKLIMP</Text>
          </View>
          <View style={styles.sidebarRolePill}>
            <Text style={styles.sidebarRolePillText}>{roleLabel}</Text>
          </View>
        </View>

        {/* Profile Header */}
        <TouchableOpacity
          style={[
            styles.profileHeader,
            { justifyContent: 'space-between', alignItems: 'center' },
            isCompactMenu && { marginBottom: isVeryShort ? 8 : 14, paddingHorizontal: 16 },
          ]}
          onPress={() => {
            changeTab('perfil');
            setMobileMenuOpen(false);
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 }}>
            {user.foto_perfil ? (
              <Image
                source={{
                  uri: user.foto_perfil.startsWith('http')
                    ? user.foto_perfil
                    : `${BASE_URL.replace('/api', '')}${user.foto_perfil}`
                }}
                style={[styles.profileAvatar, isCompactMenu && { width: 34, height: 34, borderRadius: 17 }]}
              />
            ) : (
              <View style={[styles.profileIconBg, isCompactMenu && { width: 34, height: 34, borderRadius: 17 }]}>
                <Feather name="user" size={isCompactMenu ? 17 : 20} color="#64748B" />
              </View>
            )}
            <View style={{ flex: 1 }}>
              <Text style={[styles.profileName, isCompactMenu && { fontSize: 14 }]} numberOfLines={1}>
                {user.nombre}
              </Text>
              <Text style={{ color: '#94A3B8', fontSize: isCompactMenu ? 10 : 11 }} numberOfLines={1}>
                Ver / Editar Perfil
              </Text>
            </View>
          </View>
          {!isDesktop && (
            <TouchableOpacity onPress={() => setMobileMenuOpen(false)} style={{ padding: 4 }}>
              <Feather name="x" size={20} color="#FFFFFF" />
            </TouchableOpacity>
          )}
        </TouchableOpacity>

        {/* Notifications Button (visible para todos los roles) */}
        <TouchableOpacity
          style={[
            {
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginHorizontal: isCompactMenu ? 12 : 16,
              marginBottom: isCompactMenu ? 8 : 12,
              paddingHorizontal: 12,
              paddingVertical: isCompactMenu ? 8 : 10,
              borderRadius: 10,
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              borderWidth: 1,
              borderColor: unreadNotificationsCount > 0 ? 'rgba(249, 115, 22, 0.55)' : 'rgba(255, 255, 255, 0.12)',
            },
          ]}
          onPress={() => {
            setNotificationsOpen(true);
            setMobileMenuOpen(false);
            fetchNotifications();
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Feather
              name="bell"
              size={menuIconSize}
              color={unreadNotificationsCount > 0 ? '#F97316' : '#CBD5E1'}
            />
            <Text style={{ color: '#F8FAFC', fontSize: isCompactMenu ? 13 : 14, fontWeight: '600' }}>
              Notificaciones
            </Text>
          </View>
          {unreadNotificationsCount > 0 && (
            <View
              style={{
                minWidth: 22,
                height: 22,
                borderRadius: 11,
                backgroundColor: '#EF4444',
                alignItems: 'center',
                justifyContent: 'center',
                paddingHorizontal: 6,
              }}
            >
              <Text style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '800' }}>
                {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
              </Text>
            </View>
          )}
        </TouchableOpacity>

        {/* Navigation Items (grouped collapsible menu matching designs/) */}
        <ScrollView
          style={[
            { flex: 1, minHeight: 0 },
            Platform.OS === 'web' && ({
              overflowY: 'auto',
              scrollbarWidth: 'thin',
              scrollbarColor: 'rgba(255, 255, 255, 0.45) rgba(0, 0, 0, 0.12)',
            } as any),
          ]}
          contentContainerStyle={[styles.menuList, { flex: 0, paddingBottom: 12 }, isCompactMenu && { gap: 1 }]}
          showsVerticalScrollIndicator={true}
          persistentScrollbar={true}
          indicatorStyle="white"
        >
          {(user.rol === 'super_admin' || user.rol === 'admin') ? (
            <>
              {/* ZONA EMPLEADOS */}
              <TouchableOpacity
                style={[styles.menuItem, compactItemStyle, openZonaEmpleados && styles.menuItemParentOpen]}
                onPress={() => setOpenZonaEmpleados((v) => !v)}
              >
                <Feather name="users" size={menuIconSize} color={openZonaEmpleados ? '#FFFFFF' : '#E2ECEB'} />
                <Text style={[styles.menuItemText, compactTextStyle, openZonaEmpleados && styles.menuItemTextActive]}>
                  Zona empleados
                </Text>
                <Feather
                  name={openZonaEmpleados ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color="#E2ECEB"
                />
              </TouchableOpacity>

              {openZonaEmpleados && (
                <View style={styles.submenuContainer}>
                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'alta' && styles.menuItemActive]}
                    onPress={() => { changeTab('alta'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'alta' && <View style={styles.activeBar} />}
                    <Feather name="user-plus" size={15} color={activeTab === 'alta' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'alta' && styles.menuItemTextActive]}>
                      Dar de alta
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'control' && styles.menuItemActive]}
                    onPress={() => { changeTab('control'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'control' && <View style={styles.activeBar} />}
                    <Feather name="grid" size={15} color={activeTab === 'control' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'control' && styles.menuItemTextActive]}>
                      Control
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'fichaje' && styles.menuItemActive]}
                    onPress={() => { changeTab('fichaje'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'fichaje' && <View style={styles.activeBar} />}
                    <Feather name="clock" size={15} color={activeTab === 'fichaje' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'fichaje' && styles.menuItemTextActive]}>
                      Control Horario
                    </Text>
                  </TouchableOpacity>

                  {/* Documentación anidada (Contratos y Nóminas) */}
                  <TouchableOpacity
                    style={[styles.submenuItem, openDocumentacion && styles.menuItemParentOpen]}
                    onPress={() => setOpenDocumentacion((v) => !v)}
                  >
                    <Feather name="folder" size={15} color="#FFFFFF" />
                    <Text style={[styles.submenuText, { color: '#FFFFFF', fontWeight: '600' }]}>
                      Documentación
                    </Text>
                    <Feather
                      name={openDocumentacion ? 'chevron-up' : 'chevron-down'}
                      size={14}
                      color="#E2ECEB"
                    />
                  </TouchableOpacity>

                  {openDocumentacion && (
                    <>
                      <TouchableOpacity
                        style={[styles.submenuSubItem, activeTab === 'contratos' && styles.menuItemActive]}
                        onPress={() => { changeTab('contratos'); setMobileMenuOpen(false); }}
                      >
                        {activeTab === 'contratos' && <View style={styles.activeBar} />}
                        <View style={[styles.submenuDot, activeTab === 'contratos' && styles.submenuDotActive]} />
                        <Text style={[styles.submenuText, activeTab === 'contratos' && styles.menuItemTextActive]}>
                          Contratos
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.submenuSubItem, activeTab === 'nominas' && styles.menuItemActive]}
                        onPress={() => { changeTab('nominas'); setMobileMenuOpen(false); }}
                      >
                        {activeTab === 'nominas' && <View style={styles.activeBar} />}
                        <View style={[styles.submenuDot, activeTab === 'nominas' && styles.submenuDotActive]} />
                        <Text style={[styles.submenuText, activeTab === 'nominas' && styles.menuItemTextActive]}>
                          Nóminas
                        </Text>
                      </TouchableOpacity>
                    </>
                  )}
                </View>
              )}

              {/* ZONA EMPRESA */}
              <TouchableOpacity
                style={[styles.menuItem, compactItemStyle, openZonaEmpresa && styles.menuItemParentOpen]}
                onPress={() => setOpenZonaEmpresa((v) => !v)}
              >
                <Feather name="briefcase" size={menuIconSize} color={openZonaEmpresa ? '#FFFFFF' : '#E2ECEB'} />
                <Text style={[styles.menuItemText, compactTextStyle, openZonaEmpresa && styles.menuItemTextActive]}>
                  Zona empresa
                </Text>
                <Feather
                  name={openZonaEmpresa ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color="#E2ECEB"
                />
              </TouchableOpacity>

              {openZonaEmpresa && (
                <View style={styles.submenuContainer}>
                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'centros' && styles.menuItemActive]}
                    onPress={() => { changeTab('centros'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'centros' && <View style={styles.activeBar} />}
                    <Feather name="book-open" size={15} color={activeTab === 'centros' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'centros' && styles.menuItemTextActive]}>
                      Centros y Rutas
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'productos' && styles.menuItemActive]}
                    onPress={() => { changeTab('productos'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'productos' && <View style={styles.activeBar} />}
                    <Feather name="box" size={15} color={activeTab === 'productos' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'productos' && styles.menuItemTextActive]}>
                      Productos
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'pedidos' && styles.menuItemActive]}
                    onPress={() => { changeTab('pedidos'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'pedidos' && <View style={styles.activeBar} />}
                    <Feather name="file-text" size={15} color={activeTab === 'pedidos' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'pedidos' && styles.menuItemTextActive]}>
                      Pedidos
                    </Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'analitica' && styles.menuItemActive]}
                    onPress={() => { changeTab('analitica'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'analitica' && <View style={styles.activeBar} />}
                    <Feather name="bar-chart-2" size={15} color={activeTab === 'analitica' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'analitica' && styles.menuItemTextActive]}>
                      Analítica
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* ZONA ASESORES */}
              <TouchableOpacity
                style={[styles.menuItem, compactItemStyle, openZonaAsesores && styles.menuItemParentOpen]}
                onPress={() => setOpenZonaAsesores((v) => !v)}
              >
                <Feather name="folder-plus" size={menuIconSize} color={openZonaAsesores ? '#FFFFFF' : '#E2ECEB'} />
                <Text style={[styles.menuItemText, compactTextStyle, openZonaAsesores && styles.menuItemTextActive]}>
                  Zona asesores
                </Text>
                <Feather
                  name={openZonaAsesores ? 'chevron-up' : 'chevron-down'}
                  size={15}
                  color="#E2ECEB"
                />
              </TouchableOpacity>

              {openZonaAsesores && (
                <View style={styles.submenuContainer}>
                  <TouchableOpacity
                    style={[styles.submenuItem, activeTab === 'descargas' && styles.menuItemActive]}
                    onPress={() => { changeTab('descargas'); setMobileMenuOpen(false); }}
                  >
                    {activeTab === 'descargas' && <View style={styles.activeBar} />}
                    <Feather name="arrow-down" size={15} color={activeTab === 'descargas' ? '#F97316' : '#D5E4E3'} />
                    <Text style={[styles.submenuText, activeTab === 'descargas' && styles.menuItemTextActive]}>
                      Descargas y Manuales
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              <View style={styles.menuDivider} />

              <TouchableOpacity
                style={[styles.menuItem, compactItemStyle, activeTab === 'descargas' && styles.menuItemActive]}
                onPress={() => { changeTab('descargas'); setMobileMenuOpen(false); }}
              >
                {activeTab === 'descargas' && <View style={styles.activeBar} />}
                <Feather name="arrow-down" size={menuIconSize} color={activeTab === 'descargas' ? '#F97316' : '#E2ECEB'} />
                <Text style={[styles.menuItemText, compactTextStyle, activeTab === 'descargas' && styles.menuItemTextActive]}>
                  Descargas y Manuales
                </Text>
              </TouchableOpacity>
            </>
          ) : (
            <>
              {user.rol !== 'encargados' && (
                <TouchableOpacity
                  style={[styles.menuItem, compactItemStyle, activeTab === 'pedidos' && styles.menuItemActive]}
                  onPress={() => { changeTab('pedidos'); setMobileMenuOpen(false); }}
                >
                  {activeTab === 'pedidos' && <View style={styles.activeBar} />}
                  <Feather name="file-text" size={menuIconSize} color={activeTab === 'pedidos' ? '#F97316' : '#E2ECEB'} />
                  <Text style={[styles.menuItemText, compactTextStyle, activeTab === 'pedidos' && styles.menuItemTextActive]}>
                    Pedidos
                  </Text>
                </TouchableOpacity>
              )}

              {user.rol !== 'encargados' && (
                <TouchableOpacity
                  style={[styles.menuItem, compactItemStyle, activeTab === 'fichaje' && styles.menuItemActive]}
                  onPress={() => { changeTab('fichaje'); setMobileMenuOpen(false); }}
                >
                  {activeTab === 'fichaje' && <View style={styles.activeBar} />}
                  <Feather name="clock" size={menuIconSize} color={activeTab === 'fichaje' ? '#F97316' : '#E2ECEB'} />
                  <Text style={[styles.menuItemText, compactTextStyle, activeTab === 'fichaje' && styles.menuItemTextActive]}>
                    Control Horario
                  </Text>
                </TouchableOpacity>
              )}

              {user.rol === 'usuario' && (
                <>
                  <TouchableOpacity
                    style={[styles.menuItem, compactItemStyle, openDocumentacion && styles.menuItemParentOpen]}
                    onPress={() => setOpenDocumentacion((v) => !v)}
                  >
                    <Feather name="folder" size={menuIconSize} color={openDocumentacion ? '#FFFFFF' : '#E2ECEB'} />
                    <Text style={[styles.menuItemText, compactTextStyle, openDocumentacion && styles.menuItemTextActive]}>
                      Mi Documentación
                    </Text>
                    <Feather
                      name={openDocumentacion ? 'chevron-up' : 'chevron-down'}
                      size={15}
                      color="#E2ECEB"
                    />
                  </TouchableOpacity>

                  {openDocumentacion && (
                    <View style={styles.submenuContainer}>
                      <TouchableOpacity
                        style={[styles.submenuItem, activeTab === 'contratos' && styles.menuItemActive]}
                        onPress={() => { changeTab('contratos'); setMobileMenuOpen(false); }}
                      >
                        {activeTab === 'contratos' && <View style={styles.activeBar} />}
                        <View style={[styles.submenuDot, activeTab === 'contratos' && styles.submenuDotActive]} />
                        <Text style={[styles.submenuText, activeTab === 'contratos' && styles.menuItemTextActive]}>
                          Mi Contrato
                        </Text>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={[styles.submenuItem, activeTab === 'nominas' && styles.menuItemActive]}
                        onPress={() => { changeTab('nominas'); setMobileMenuOpen(false); }}
                      >
                        {activeTab === 'nominas' && <View style={styles.activeBar} />}
                        <View style={[styles.submenuDot, activeTab === 'nominas' && styles.submenuDotActive]} />
                        <Text style={[styles.submenuText, activeTab === 'nominas' && styles.menuItemTextActive]}>
                          Mis Nóminas
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </>
              )}

              {user.rol === 'encargados' && (
                <TouchableOpacity
                  style={[styles.menuItem, compactItemStyle, activeTab === 'vacaciones' && styles.menuItemActive]}
                  onPress={() => { changeTab('vacaciones'); setMobileMenuOpen(false); }}
                >
                  {activeTab === 'vacaciones' && <View style={styles.activeBar} />}
                  <Feather name="sun" size={menuIconSize} color={activeTab === 'vacaciones' ? '#F97316' : '#E2ECEB'} />
                  <Text style={[styles.menuItemText, compactTextStyle, activeTab === 'vacaciones' && styles.menuItemTextActive]}>
                    Permisos Retribuidos
                  </Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity
                style={[styles.menuItem, compactItemStyle, activeTab === 'descargas' && styles.menuItemActive]}
                onPress={() => { changeTab('descargas'); setMobileMenuOpen(false); }}
              >
                {activeTab === 'descargas' && <View style={styles.activeBar} />}
                <Feather name="arrow-down" size={menuIconSize} color={activeTab === 'descargas' ? '#F97316' : '#E2ECEB'} />
                <Text style={[styles.menuItemText, compactTextStyle, activeTab === 'descargas' && styles.menuItemTextActive]}>
                  Descargas
                </Text>
              </TouchableOpacity>
            </>
          )}
        </ScrollView>

        {/* Logout Button */}
        <TouchableOpacity
          style={[styles.logoutBtn, isCompactMenu && { height: 42 }]}
          onPress={handleLogout}
        >
          <Feather name="log-out" size={menuIconSize} color="#FFFFFF" />
          <Text style={[styles.logoutBtnText, isCompactMenu && { fontSize: 14 }]}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </View>
    );

    return (
      <SafeAreaView style={styles.dashboardContainer} edges={['top', 'bottom', 'left', 'right']}>
        {isDesktop ? (
          <View style={styles.desktopLayout}>
            {sidebarView}
            <View style={styles.mainContentPanel}>
              <ScrollView contentContainerStyle={styles.mainScrollContent}>
                {renderContent()}
              </ScrollView>
              <View style={styles.footerWeb}>
                <Text style={styles.footerWebText}>© 2026 StockLimp. Todos los derechos reservados.</Text>
                <View style={styles.socialsRow}>
                  <TouchableOpacity
                    style={styles.socialItem}
                    onPress={() => Linking.openURL('https://www.instagram.com/adarvelimpiezas/')}
                  >
                    <Feather name="instagram" size={14} color="#64748B" />
                    <Text style={styles.socialText}>INSTAGRAM</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.socialItem}
                    onPress={() => Linking.openURL('https://www.facebook.com/profile.php?id=61578877810946&locale=es_ES')}
                  >
                    <Feather name="facebook" size={14} color="#64748B" />
                    <Text style={styles.socialText}>FACEBOOK</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.socialItem}
                    onPress={() => Linking.openURL('https://www.linkedin.com/in/adarve-limpiezas-sl-02329237a/')}
                  >
                    <Feather name="linkedin" size={14} color="#64748B" />
                    <Text style={styles.socialText}>LINKEDIN</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.socialItem}
                    onPress={() => Linking.openURL('https://x.com/adarvelimpiezas')}
                  >
                    <FontAwesome6 name="x-twitter" size={14} color="#64748B" />
                    <Text style={styles.socialText}>X</Text>
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.mobileLayout}>
            {/* Mobile Header Bar */}
            <View style={styles.mobileHeader}>
              <TouchableOpacity onPress={() => setMobileMenuOpen(!mobileMenuOpen)} style={styles.hamburgerBtn}>
                <Feather name={mobileMenuOpen ? 'x' : 'menu'} size={24} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={styles.mobileHeaderTitle}>StockLimp</Text>
              <TouchableOpacity
                onPress={() => {
                  setNotificationsOpen(true);
                  fetchNotifications();
                }}
                style={{ padding: 4, position: 'relative' }}
              >
                <Feather name="bell" size={22} color="#FFFFFF" />
                {unreadNotificationsCount > 0 && (
                  <View
                    style={{
                      position: 'absolute',
                      top: -2,
                      right: -4,
                      minWidth: 18,
                      height: 18,
                      borderRadius: 9,
                      backgroundColor: '#EF4444',
                      alignItems: 'center',
                      justifyContent: 'center',
                      paddingHorizontal: 4,
                      borderWidth: 1.5,
                      borderColor: '#0F172A',
                    }}
                  >
                    <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: '800' }}>
                      {unreadNotificationsCount > 99 ? '99+' : unreadNotificationsCount}
                    </Text>
                  </View>
                )}
              </TouchableOpacity>
            </View>

            {/* Mobile Menu Drawer Overlay */}
            {mobileMenuOpen && (
              <View style={styles.mobileDrawerContainer}>
                {sidebarView}
              </View>
            )}

            <ScrollView contentContainerStyle={[styles.mainScrollContent, { padding: 12, paddingBottom: 30 }]}>
              {renderContent()}
              <View style={styles.footerMobile}>
                <Text style={styles.footerMobileText}>© 2026 StockLimp. Todos los derechos reservados.</Text>
              </View>
            </ScrollView>
          </View>
        )}

        <NotificationsModal
          visible={notificationsOpen}
          notifications={notifications}
          readIds={readNotificationIds}
          loading={notificationsLoading}
          onClose={() => setNotificationsOpen(false)}
          onRefresh={() => fetchNotifications()}
          onMarkAllRead={handleMarkAllNotificationsRead}
          onSelectNotification={handleSelectNotification}
        />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      {isDesktop && (
        <View style={styles.imageColumn}>
          <Image source={cleaningWorkerImg} style={styles.cleaningImage} />
        </View>
      )}

      <View style={styles.formColumn}>
        <View style={styles.card}>
          <Text style={styles.title}>STOCKLIMP</Text>

          {error && <Text style={styles.errorText}>{error}</Text>}

          <View style={styles.inputContainer}>
            <TextInput
              style={styles.input}
              placeholder="Email"
              placeholderTextColor="#94A3B8"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={styles.passwordInputWrapper}>
            <TextInput
              style={styles.passwordInput}
              placeholder="Contraseña"
              placeholderTextColor="#94A3B8"
              value={password}
              onChangeText={setPassword}
              secureTextEntry={!showPassword}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <TouchableOpacity
              style={styles.eyeIcon}
              onPress={() => setShowPassword(!showPassword)}
            >
              <Feather
                name={showPassword ? 'eye' : 'eye-off'}
                size={20}
                color="#94A3B8"
              />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[styles.checkboxContainer, { marginBottom: 12 }]}
            activeOpacity={0.8}
            onPress={handleToggleRememberMe}
          >
            <View style={[styles.checkbox, rememberMe && styles.checkboxChecked]}>
              {rememberMe && <View style={styles.checkboxInner} />}
            </View>
            <Text style={styles.checkboxLabel}>Recordar usuario y contraseña</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.checkboxContainer}
            activeOpacity={0.8}
            onPress={() => setSolicitaRestablecimiento(!solicitaRestablecimiento)}
          >
            <View style={[styles.checkbox, solicitaRestablecimiento && styles.checkboxChecked]}>
              {solicitaRestablecimiento && <View style={styles.checkboxInner} />}
            </View>
            <Text style={styles.checkboxLabel}>Solicitar restablecimiento de contraseña</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.button}
            onPress={handleLogin}
            disabled={loading}
          >
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>Ingresar</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>

      {/* Live AI Chat Widget */}
      <View style={[styles.chatWidgetContainer, Platform.OS !== 'web' && { bottom: Math.max(20, insets.bottom + 14) }]}>
        {chatOpen ? (
          <View style={styles.chatWindow}>
            <View style={styles.chatHeader}>
              <TouchableOpacity
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
                onPress={triggerAgentWave}
                activeOpacity={0.85}
              >
                {renderAnimatedRobot(36, 18)}
                <Text style={styles.chatTitle}>Asistente IA StockLimp</Text>
              </TouchableOpacity>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <TouchableOpacity
                  onPress={() => {
                    setChatMessages([
                      { text: "¡Hola! Soy el asistente IA de StockLimp. ¿Cómo te llamas?", isUser: false },
                    ]);
                    triggerAgentWave();
                  }}
                >
                  <Feather name="refresh-cw" size={16} color="#fff" />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setChatOpen(false)}>
                  <Feather name="x" size={20} color="#fff" />
                </TouchableOpacity>
              </View>
            </View>
            <ScrollView
              ref={chatScrollRef}
              style={styles.chatMessages}
              contentContainerStyle={{ padding: 12 }}
              onContentSizeChange={() => chatScrollRef.current?.scrollToEnd({ animated: true })}
            >
              {chatMessages.map((msg, i) => (
                <View key={i} style={[styles.chatBubble, msg.isUser ? styles.chatBubbleUser : styles.chatBubbleBot]}>
                  <Text style={[styles.chatText, msg.isUser ? styles.chatTextUser : styles.chatTextBot]}>{msg.text}</Text>
                </View>
              ))}
              {chatLoading && (chatMessages.length === 0 || chatMessages[chatMessages.length - 1].isUser) && (
                <View style={[styles.chatBubble, styles.chatBubbleBot, { flexDirection: 'row', alignItems: 'center', gap: 8 }]}>
                  <ActivityIndicator size="small" color="#5C8E8D" />
                  <Text style={[styles.chatText, styles.chatTextBot]}>Pensando...</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.chatInputContainer}>
              <TextInput
                style={styles.chatTextInput}
                placeholder="Pregúntame lo que necesites..."
                placeholderTextColor="#94A3B8"
                value={chatInput}
                onChangeText={setChatInput}
                onSubmitEditing={() => handleSendChat()}
                editable={!chatLoading}
              />
              <TouchableOpacity
                style={[styles.chatSendBtn, chatLoading && { opacity: 0.6 }]}
                onPress={() => handleSendChat()}
                disabled={chatLoading}
              >
                <Feather name="send" size={16} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <TouchableOpacity
            style={styles.chatFab}
            onPress={() => setChatOpen(true)}
            {...(Platform.OS === 'web' ? ({ onMouseEnter: triggerAgentWave } as any) : {})}
          >
            {renderAnimatedRobot(68, 34)}
          </TouchableOpacity>
        )}
      </View>
    </SafeAreaView>
  );
}



export default function IndexPage() {
  return <HomeScreen />;
}
