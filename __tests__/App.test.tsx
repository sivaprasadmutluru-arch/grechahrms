/**
 * @format
 */

import React from 'react';
import ReactTestRenderer from 'react-test-renderer';
import App from '../App';

// Native file bridges are not available in the Jest JavaScript runtime.
jest.mock('react-native-blob-util', () => ({__esModule: true, default: {
  fs: {dirs: {CacheDir: '/test/cache'}, exists: jest.fn().mockResolvedValue(false)},
}}));

test('renders correctly', async () => {
  await ReactTestRenderer.act(() => {
    ReactTestRenderer.create(<App />);
  });
});
