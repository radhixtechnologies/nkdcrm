import { Capacitor, registerPlugin } from '@capacitor/core';
import toast from 'react-hot-toast';
import { getBackendOrigin } from './api';

const appDownload = registerPlugin('AppDownload');
export const apkUrl = getBackendOrigin() + '/api/download/apk?v=5';
let busy = false;

export async function downloadApk(event) {
    event?.preventDefault();
    if (busy) return;
    busy = true;
    const id = toast.loading('Preparing Android download...');
    try {
        if (Capacitor.getPlatform() === 'android') {
            await appDownload.open();
            toast.dismiss(id);
            return;
        }
        for (const url of [apkUrl, getBackendOrigin() + '/NKD-CRM.apk?v=5']) {
            const controller = new AbortController();
            const timer = setTimeout(() => controller.abort(), 60000);
            try {
                const response = await fetch(url, { cache: 'no-store', signal: controller.signal });
                if (!response.ok) continue;
                const file = await response.blob();
                const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
                if (header.join(',') !== '80,75,3,4') continue;
                const link = document.createElement('a');
                link.href = URL.createObjectURL(file);
                link.download = 'NKD-CRM.apk';
                document.body.appendChild(link);
                link.click();
                link.remove();
                setTimeout(() => URL.revokeObjectURL(link.href), 60000);
                toast.success('Download requested. Check browser Downloads for NKD-CRM.apk.', { id });
                return;
            } catch {
                // Try the alternate public file route.
            } finally {
                clearTimeout(timer);
            }
        }
        toast.error('APK unavailable. Please retry or contact your administrator.', { id });
    } catch (err) {
        toast.error(err.message || 'Could not start download.', { id });
    } finally {
        busy = false;
    }
}
