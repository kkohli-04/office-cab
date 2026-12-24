import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useApp } from '../context/AppContext';
import { C } from '../lib/theme';

export const Icon = ({ name, size = 20, color = C.fg }) => <Ionicons name={name} size={size} color={color} />;
export const VehicleIcon = ({ mode, size = 24, color = C.fg }) => (mode === 'auto' ? <MaterialCommunityIcons name="rickshaw" size={size} color={color} /> : <Ionicons name="car-sport" size={size} color={color} />);
export const T = ({ v = 'body', color, center, style, ...p }) => <Text {...p} style={[ty[v], color && { color }, center && { textAlign: 'center' }, style]} />;

export const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/* A screen: optional title bar, scrolling body, fixed footer. */
export function Screen({ title, back = true, children, foot, tab, scroll = true, refreshControl, right }) {
  return <SafeAreaView style={s.fill} edges={tab ? ['top'] : ['top', 'bottom']}>
    <KeyboardAvoidingView style={s.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {back ? <View style={s.bar}>
        <Pressable onPress={goBack} style={s.iconBtn} accessibilityRole="button" accessibilityLabel="Back"><Icon name="arrow-back" size={24} /></Pressable>
        <T v="bar" numberOfLines={1} accessibilityRole="header">{title || ''}</T><View style={s.iconBtn}>{right}</View>
      </View> : null}
      {scroll ? <ScrollView style={s.fill} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" refreshControl={refreshControl}>{children}</ScrollView> : <View style={s.fill}>{children}</View>}
      {foot ? <View style={s.foot}>{foot}</View> : null}
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

export function Button({ title, onPress, disabled, busy, kind = 'main', style }) {
  const off = disabled || busy;
  const col = kind === 'main' ? (off ? C.faint : C.ink) : kind === 'danger' ? (off ? C.faint : C.ink) : kind === 'dangerText' ? C.bad : off ? C.faint : C.fg;
  return <Pressable onPress={onPress} disabled={off} accessibilityRole="button" accessibilityState={{ disabled: !!off, busy: !!busy }}
    style={({ pressed }) => [s.btn, kind === 'main' && { backgroundColor: off ? C.s2 : C.fg }, kind === 'danger' && { backgroundColor: off ? C.s2 : C.bad }, kind === 'soft' && { backgroundColor: C.s2 }, (kind === 'text' || kind === 'dangerText') && { height: 46 }, pressed && { opacity: 0.8 }, style]}>
    {busy ? <ActivityIndicator color={C.fg} /> : <Text style={[ty.btn, { color: col }]}>{title}</Text>}
  </Pressable>;
}
export const Chip = ({ title, on, onPress, disabled }) => <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityState={{ selected: !!on, disabled: !!disabled }} style={[s.chip, on && { backgroundColor: C.fg }, disabled && { opacity: 0.45 }]}>
  <Text style={[ty.chip, on && { color: C.ink }]}>{title}</Text></Pressable>;
export const Segment = ({ options, value, onChange }) => <View style={s.seg}>{options.map(([k, label]) => <Pressable key={String(k)} onPress={() => onChange(k)} accessibilityRole="button" accessibilityState={{ selected: value === k }} style={[s.segItem, value === k && { backgroundColor: C.fg }]}>
  <Text style={[ty.chip, { color: value === k ? C.ink : C.muted }]}>{label}</Text></Pressable>)}</View>;

export function Field({ label, error, prefix, style, multiline, ...p }) {
  return <View style={[{ marginTop: 14 }, style]}>
    {label ? <T v="small" style={{ marginBottom: 6 }}>{label}</T> : null}
    <View style={[s.input, multiline && { height: 120, alignItems: 'flex-start', paddingVertical: 12 }, error && { borderColor: C.bad }]}>
      {prefix ? <T color={C.muted} style={{ marginRight: 10 }}>{prefix}</T> : null}
      <TextInput {...p} multiline={multiline} accessibilityLabel={label || p.placeholder} placeholderTextColor={C.faint} style={[s.textInput, multiline && { height: '100%', textAlignVertical: 'top' }]} />
    </View>
    {error ? <T v="small" color={C.badText} style={{ marginTop: 6 }}>{error}</T> : null}
  </View>;
}

export const Card = ({ children, style }) => <View style={[s.card, style]}>{children}</View>;
export const Label = ({ children, style }) => <T v="label" style={[{ marginTop: 24, marginBottom: 8 }, style]}>{children}</T>;
export function Row({ icon, title, sub, onPress, right, last }) {
  const Box = onPress ? Pressable : View;
  return <Box {...(onPress ? { onPress, accessibilityRole: 'button' } : {})} style={[s.row, last && { borderBottomWidth: 0 }]}>
    {icon ? <View style={{ width: 24, alignItems: 'center' }}><Icon name={icon} /></View> : null}
    <View style={s.fill}><T v="strong">{title}</T>{sub ? <T v="small" numberOfLines={2} style={{ marginTop: 1 }}>{sub}</T> : null}</View>
    {right !== undefined ? right : onPress ? <Icon name="chevron-forward" size={18} color={C.faint} /> : null}
  </Box>;
}
export const KV = ({ k, v, big, color }) => <View style={s.kv}><T color={C.muted}>{k}</T><T v={big ? 'h3' : 'strong'} color={color} style={{ flexShrink: 1, textAlign: 'right' }}>{v}</T></View>;
export const Switch = ({ on }) => <View style={[s.sw, on && { backgroundColor: C.fg }]}><View style={[s.knob, on && { backgroundColor: C.ink, marginLeft: 21 }]} /></View>;
export const Toggle = ({ title, sub, on, onPress, icon, last }) => <Pressable onPress={onPress} accessibilityRole="switch" accessibilityLabel={title} accessibilityState={{ checked: !!on }}><Row icon={icon} title={title} sub={sub} right={<Switch on={on} />} last={last} /></Pressable>;
export const Note = ({ icon = 'information-circle-outline', children, bad }) => <View style={[s.note, bad && { backgroundColor: C.badBg }]}><Icon name={icon} size={18} color={bad ? C.bad : C.muted} /><T v="small" color={bad ? C.badText : C.muted} style={s.fill}>{children}</T></View>;
export const Empty = ({ title, body, action, onPress }) => <View style={s.empty}><T v="h3" center>{title}</T>{body ? <T color={C.muted} center>{body}</T> : null}{action ? <Button title={action} onPress={onPress} style={{ alignSelf: 'stretch', marginTop: 14 }} /> : null}</View>;
export const Loading = () => <View style={{ paddingVertical: 60 }}><ActivityIndicator color={C.fg} /></View>;
export const LoadError = ({ error, retry }) => <Empty title="Couldn't load this" body={error.message} action="Try again" onPress={retry} />;

/* Bottom sheet */
export function Sheet({ open, onClose, title, children }) {
  const inset = useSafeAreaInsets();
  return <Modal visible={!!open} transparent animationType="slide" onRequestClose={onClose}>
    <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
    <View style={[s.sheet, { paddingBottom: 18 + inset.bottom }]}><View style={s.grab} />{title ? <T v="h3" style={{ marginBottom: 8 }}>{title}</T> : null}{children}</View>
  </Modal>;
}

export function Toast() {
  const { toast, setToast } = useApp(); const inset = useSafeAreaInsets();
  useEffect(() => { if (!toast) return undefined; const id = setTimeout(() => setToast(null), 5500); return () => clearTimeout(id); }, [toast, setToast]);
  if (!toast) return null;
  return <Pressable onPress={() => setToast(null)} accessibilityRole="alert" style={[s.toast, { top: inset.top + 8 }]}><T v="strong">{toast.title}</T>{toast.body ? <T v="small" color={C.fg} style={{ marginTop: 2 }}>{toast.body}</T> : null}</Pressable>;
}

/* Home → work line with a car, used on Home, Done and the ride page */
export function RouteLine({ left, right, leftSub, rightSub, mode, at = 0.08 }) {
  return <View>
    <View style={s.rline}><View style={s.dot} /><View style={s.dash} /><View style={s.sq} />
      <View style={[s.rcar, { left: `${8 + at * 76}%` }]}><VehicleIcon mode={mode} /></View></View>
    <View style={s.between}><View><T v="h2">{left}</T><T v="small">{leftSub}</T></View><View style={{ alignItems: 'flex-end' }}><T v="h2">{right}</T><T v="small">{rightSub}</T></View></View>
  </View>;
}

const ty = StyleSheet.create({
  h1: { color: C.fg, fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 }, h2: { color: C.fg, fontSize: 21, lineHeight: 27, fontWeight: '700', letterSpacing: -0.2 },
  h3: { color: C.fg, fontSize: 17, lineHeight: 23, fontWeight: '700' }, bar: { color: C.fg, fontSize: 16, fontWeight: '700', flex: 1, textAlign: 'center' },
  body: { color: C.fg, fontSize: 15, lineHeight: 21 }, strong: { color: C.fg, fontSize: 15, lineHeight: 21, fontWeight: '600' },
  small: { color: C.muted, fontSize: 13, lineHeight: 18 }, label: { color: C.muted, fontSize: 12, fontWeight: '700', letterSpacing: 0.7, textTransform: 'uppercase' },
  btn: { fontSize: 16, fontWeight: '600' }, chip: { color: C.fg, fontSize: 14, fontWeight: '600' }, big: { color: C.fg, fontSize: 38, lineHeight: 44, fontWeight: '800', letterSpacing: -1 }
});
export const s = StyleSheet.create({
  fill: { flex: 1 }, bar: { height: 54, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8 }, iconBtn: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 18, paddingTop: 6, paddingBottom: 32 }, foot: { paddingHorizontal: 18, paddingTop: 10, paddingBottom: 14, gap: 8 },
  btn: { height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }, chip: { minHeight: 40, paddingHorizontal: 15, borderRadius: 20, backgroundColor: C.s2, alignItems: 'center', justifyContent: 'center' },
  seg: { flexDirection: 'row', backgroundColor: C.s2, borderRadius: 24, padding: 4 }, segItem: { flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  input: { height: 52, borderRadius: 12, backgroundColor: C.s2, borderWidth: 1.5, borderColor: C.s2, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }, textInput: { flex: 1, color: C.fg, fontSize: 16, height: 48, padding: 0, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : {}) },
  card: { backgroundColor: C.s1, borderRadius: 18, padding: 16 }, row: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: C.s2 },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 8 }, sw: { width: 46, height: 27, borderRadius: 14, backgroundColor: C.s3, justifyContent: 'center' }, knob: { width: 21, height: 21, borderRadius: 11, backgroundColor: C.muted, marginLeft: 3 },
  note: { flexDirection: 'row', gap: 10, backgroundColor: C.s1, borderRadius: 12, padding: 12, marginTop: 14 }, empty: { paddingVertical: 48, gap: 6 },
  scrim: { flex: 1, backgroundColor: 'rgba(0,0,0,.6)' }, sheet: { backgroundColor: C.s1, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 18, paddingTop: 8, maxHeight: '85%' }, grab: { width: 36, height: 5, borderRadius: 3, backgroundColor: C.s3, alignSelf: 'center', marginBottom: 14 },
  toast: { position: 'absolute', left: 12, right: 12, backgroundColor: C.s3, borderRadius: 16, padding: 14, zIndex: 50, elevation: 8 },
  between: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 }, wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rline: { height: 40, flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }, dot: { width: 11, height: 11, borderRadius: 6, backgroundColor: C.fg }, sq: { width: 11, height: 11, backgroundColor: C.fg }, dash: { flex: 1, borderTopWidth: 2, borderStyle: 'dashed', borderColor: C.faint }, rcar: { position: 'absolute', backgroundColor: C.s1, paddingHorizontal: 4 }
});
