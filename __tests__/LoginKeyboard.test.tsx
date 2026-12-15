import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {Keyboard, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput} from 'react-native';
import LoginScreen from '../src/screens/LoginScreen';
import {useAuth} from '../src/context/AuthContext';
import {isBiometricLoginEnabled} from '../src/utils/biometrics';

jest.mock('../src/components/Icon', () => 'Icon');
jest.mock('react-native-safe-area-context', () => ({useSafeAreaInsets: () => ({top: 54, bottom: 34, left: 0, right: 0})}));
jest.mock('../src/context/AuthContext', () => ({useAuth: jest.fn()}));
jest.mock('../src/utils/biometrics', () => ({supportedBiometry: jest.fn(), isBiometricLoginEnabled: jest.fn(), biometricCredentials: jest.fn()}));

const signIn = jest.fn().mockResolvedValue(undefined);
beforeEach(() => {
  jest.mocked(useAuth).mockReturnValue({signIn} as any);
  jest.mocked(isBiometricLoginEnabled).mockResolvedValue(false);
});
afterEach(() => {jest.restoreAllMocks(); jest.clearAllMocks();});

it.each(['android', 'ios'] as const)('avoids the %s keyboard and scrolls the focused password field above it', async platform => {
  jest.replaceProperty(Platform, 'OS', platform);
  const handlers = new Map<string, Function[]>();
  const removers: jest.Mock[] = [];
  jest.spyOn(Keyboard, 'addListener').mockImplementation(((event: string, callback: Function) => {
    handlers.set(event, [...(handlers.get(event) || []), callback]);
    const remove = jest.fn(); removers.push(remove); return {remove};
  }) as any);
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {renderer = ReactTestRenderer.create(<LoginScreen />);});
  expect(renderer.root.findByType(KeyboardAvoidingView).props.behavior).toBe(platform === 'ios' ? 'padding' : 'height');
  const scroll = renderer.root.findByType(ScrollView);
  expect(scroll.props.keyboardShouldPersistTaps).toBe('handled');
  expect(StyleSheet.flatten(scroll.props.contentContainerStyle).flexGrow).toBe(1);
  const form = renderer.root.findAll(node => node.props.testID === 'login-form' && typeof node.props.onLayout === 'function')[0];
  expect(StyleSheet.flatten(form.props.style)).toMatchObject({flexGrow: 1, flexShrink: 0});
  const passwordRow = renderer.root.findAll(node => node.props.testID === 'login-password-row' && typeof node.props.onLayout === 'function')[0];
  const password = renderer.root.findAllByType(TextInput).find(node => node.props.placeholder === 'Password')!;
  const scrollTo = scroll.instance.scrollTo as jest.Mock;
  await ReactTestRenderer.act(async () => {
    form.props.onLayout({nativeEvent: {layout: {y: 400}}});
    passwordRow.props.onLayout({nativeEvent: {layout: {y: 230}}});
    password.props.onFocus();
  });
  expect(scrollTo).toHaveBeenLastCalledWith({y: 560, animated: true});
  scrollTo.mockClear();
  await ReactTestRenderer.act(async () => {handlers.get('keyboardDidShow')!.slice(-1)[0]();});
  expect(scrollTo).toHaveBeenCalledWith({y: 560, animated: true});
  await ReactTestRenderer.act(async () => {scroll.props.onLayout();});
  expect(scrollTo).toHaveBeenCalledTimes(2);
  expect(password.props.secureTextEntry).toBe(true);
  expect(signIn).not.toHaveBeenCalled();
  await ReactTestRenderer.act(async () => {renderer.unmount();});
  expect(removers.every(remove => remove.mock.calls.length > 0)).toBe(true);
});

it('supports Next to password, visibility toggle, and Go to sign in', async () => {
  let renderer!: ReactTestRenderer.ReactTestRenderer;
  await ReactTestRenderer.act(async () => {renderer = ReactTestRenderer.create(<LoginScreen />);});
  const inputs = () => renderer.root.findAllByType(TextInput);
  const username = () => inputs().find(node => node.props.placeholder === 'Email address')!;
  const password = () => inputs().find(node => node.props.placeholder === 'Password')!;
  const focus = jest.spyOn(password().instance, 'focus');
  await ReactTestRenderer.act(async () => {username().props.onSubmitEditing();});
  expect(focus).toHaveBeenCalledTimes(1);
  await ReactTestRenderer.act(async () => {
    username().props.onChangeText('employee@example.com');
    password().props.onChangeText('test-only-password');
  });
  await ReactTestRenderer.act(async () => {
    renderer.root.findAll(node => node.props.accessibilityLabel === 'Show password' && typeof node.props.onPress === 'function')[0].props.onPress();
  });
  expect(password().props.secureTextEntry).toBe(false);
  await ReactTestRenderer.act(async () => {await password().props.onSubmitEditing();});
  expect(signIn).toHaveBeenCalledWith('employee@example.com', 'test-only-password', true);
  await ReactTestRenderer.act(async () => {renderer.unmount();});
});
