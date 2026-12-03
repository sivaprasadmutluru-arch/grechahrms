import {PermissionsAndroid, Platform} from 'react-native';
import BlobUtil from 'react-native-blob-util';
import {API_BASE_URL, apiAuthHeaders} from '../api/client';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

export async function downloadPerformanceKpis(companyId: string, employeeId: number, cycleId: string, isCurrent: () => boolean) {
  const headers = apiAuthHeaders({'X-Company-Id': companyId, 'X-Filter-Company-Id': companyId});
  if (!headers.Authorization) throw new Error('Please sign in again to export KPIs.');
  if (!/^\d+$/.test(companyId) || !Number.isSafeInteger(employeeId) || employeeId <= 0) throw new Error('Select an employee and company.');
  const name = `employee-${employeeId}-kpis-${Date.now()}.xlsx`;
  const path = `${BlobUtil.fs.dirs.CacheDir}/${name}`;
  const current = () => isCurrent() && apiAuthHeaders().Authorization === headers.Authorization;
  let opened = false;
  try {
    const response = await BlobUtil.config({path, fileCache: true, timeout: 30000}).fetch('GET',
      `${API_BASE_URL}/smart-performance/employees/${employeeId}/kpis.xlsx?cycleId=${encodeURIComponent(cycleId)}`, headers);
    if (!current()) return;
    const info = response.info();
    if (info.status < 200 || info.status >= 300) throw new Error('Unable to export KPIs. Refresh the record and check your access.');
    const mime = String(Object.entries(info.headers || {}).find(([key]) => key.toLowerCase() === 'content-type')?.[1] || '').split(';')[0].trim().toLowerCase();
    if (mime !== XLSX) throw new Error('The server did not return a KPI workbook. Please try again.');
    if (Platform.OS === 'android') {
      if (Number(Platform.Version) >= 29) {
        await BlobUtil.MediaCollection.copyToMediaStore({name, parentFolder: 'HRMS', mimeType: XLSX}, 'Download', path);
      } else {
        const granted = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE);
        if (!current()) return;
        if (granted !== PermissionsAndroid.RESULTS.GRANTED) throw new Error('Storage permission is required to save the workbook.');
        await BlobUtil.fs.cp(path, `${BlobUtil.fs.dirs.DownloadDir}/${name}`);
      }
      return 'KPI workbook saved to Downloads/HRMS (Downloads on older Android devices).';
    }
    await BlobUtil.ios.openDocument(path);
    opened = true;
    setTimeout(() => {BlobUtil.fs.unlink(path).catch(() => {});}, 5 * 60 * 1000);
    return 'Use Save to Files to keep a copy of the KPI workbook.';
  } finally {
    if (!opened) await BlobUtil.fs.unlink(path).catch(() => {});
  }
}
