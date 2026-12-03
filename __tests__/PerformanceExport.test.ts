import {Platform} from 'react-native';
import BlobUtil from 'react-native-blob-util';
import {setApiSession} from '../src/api/client';
import {downloadPerformanceKpis} from '../src/native/PerformanceExport';
jest.mock('react-native-blob-util', () => ({__esModule: true, default: {
  config: jest.fn(), fs: {dirs: {CacheDir: '/private/cache'}, unlink: jest.fn().mockResolvedValue(undefined)},
  MediaCollection: {copyToMediaStore: jest.fn().mockResolvedValue('saved')},
}}));
const mime = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const fetchFile = jest.fn();
const originalOS = Object.getOwnPropertyDescriptor(Platform, 'OS')!;
const originalVersion = Object.getOwnPropertyDescriptor(Platform, 'Version')!;
beforeEach(() => {
  jest.clearAllMocks();
  setApiSession({token: 'test-export', companyId: 1});
  Object.defineProperty(Platform, 'OS', {configurable: true, value: 'android'});
  Object.defineProperty(Platform, 'Version', {configurable: true, value: 29});
  (BlobUtil.config as jest.Mock).mockReturnValue({fetch: fetchFile});
  fetchFile.mockResolvedValue({info: () => ({status: 200, headers: {'Content-Type': mime}})});
});
afterEach(() => {setApiSession({}); Object.defineProperty(Platform, 'OS', originalOS); Object.defineProperty(Platform, 'Version', originalVersion);});
it('exports the server workbook with selected company headers and cycle', async () => {
  expect(await downloadPerformanceKpis('64', 12, 'Q4/2026', () => true)).toContain('Downloads');
  expect(fetchFile).toHaveBeenCalledWith('GET', expect.stringContaining('/smart-performance/employees/12/kpis.xlsx?cycleId=Q4%2F2026'), expect.objectContaining({'X-Company-Id': '64', 'X-Filter-Company-Id': '64', Authorization: 'Bearer test-export'}));
  expect(BlobUtil.MediaCollection.copyToMediaStore).toHaveBeenCalledWith(expect.objectContaining({mimeType: mime}), 'Download', expect.any(String));
  expect(BlobUtil.fs.unlink).toHaveBeenCalled();
});
it('does not save exports after company change or signout', async () => {
  await downloadPerformanceKpis('64', 12, 'Q4', () => false);
  expect(BlobUtil.MediaCollection.copyToMediaStore).not.toHaveBeenCalled();
  expect(BlobUtil.fs.unlink).toHaveBeenCalled();
});
it('rejects error pages and denied access instead of downloading a fake workbook', async () => {
  fetchFile.mockResolvedValueOnce({info: () => ({status: 200, headers: {'Content-Type': 'text/html'}})});
  await expect(downloadPerformanceKpis('64', 12, 'Q4', () => true)).rejects.toThrow('did not return');
  fetchFile.mockResolvedValueOnce({info: () => ({status: 403})});
  await expect(downloadPerformanceKpis('64', 12, 'Q4', () => true)).rejects.toThrow('check your access');
  expect(BlobUtil.MediaCollection.copyToMediaStore).not.toHaveBeenCalled();
});
