import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import {StyleSheet, Text} from 'react-native';
import AttendanceOverviewHeader from '../src/components/AttendanceOverviewHeader';

jest.mock('../src/components/Icon', () => 'Icon');

describe('Home attendance header layout', () => {
  it.each([
    ['Checked in', true],
    ['Not checked in', false],
    ['Attendance not required', false],
  ])('keeps the %s badge below the heading without clipping scalable text', async (statusText, online) => {
    let renderer!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(<AttendanceOverviewHeader statusText={String(statusText)} online={Boolean(online)} />);
    });
    const header = renderer.root.findByProps({testID: 'attendance-overview-header'});
    const heading = renderer.root.findByProps({testID: 'attendance-overview-heading'});
    const badge = renderer.root.findByProps({testID: 'attendance-overview-status'});
    const copy = renderer.root.findByProps({testID: 'attendance-overview-copy'});
    expect(StyleSheet.flatten(header.props.style)).toMatchObject({flexDirection: 'column', alignItems: 'stretch', gap: 10});
    expect(StyleSheet.flatten(heading.props.style).minWidth).toBe(0);
    expect(StyleSheet.flatten(copy.props.style)).toMatchObject({flex: 1, minWidth: 0});
    expect(StyleSheet.flatten(badge.props.style)).toMatchObject({alignSelf: 'flex-start', maxWidth: '100%'});
    expect(badge.props.accessibilityLabel).toBe(`Attendance status: ${statusText}`);
    for (const text of renderer.root.findAllByType(Text)) {
      expect(text.props.numberOfLines).toBeUndefined();
      expect(text.props.allowFontScaling).not.toBe(false);
    }
    await ReactTestRenderer.act(async () => renderer.unmount());
  });
});
