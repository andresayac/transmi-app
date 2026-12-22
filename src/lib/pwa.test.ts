import { describe, expect, it } from 'vitest';
import { deviceFrom } from './pwa';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const ANDROID = 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko)';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko)';
const WINDOWS = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko)';

describe('deviceFrom', () => {
    it.each([
        ['iPhone, Safari', `${IPHONE} Version/26.2 Mobile/15E148 Safari/604.1`, 5, 'ios', 'safari'],
        ['iPhone, Chrome', `${IPHONE} CriOS/143.0.0.0 Mobile/15E148 Safari/604.1`, 5, 'ios', 'chrome'],
        ['iPhone, Instagram', `${IPHONE} Mobile/22H20 Instagram 410.0.0 (iPhone14,5; iOS 18_7)`, 5, 'ios', 'inapp'],
        ['iPhone, an app that opens links inside', `${IPHONE} Mobile/15E148`, 5, 'ios', 'inapp'],
        ['iPad, which says it is a Mac', `${MAC} Version/26.2 Safari/605.1.15`, 5, 'ios', 'safari'],
        ['Mac, Safari', `${MAC} Version/26.2 Safari/605.1.15`, 0, 'desktop', 'safari'],
        ['Android, Chrome', `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36`, 5, 'android', 'chrome'],
        ['Android, Samsung', `${ANDROID} SamsungBrowser/29.0 Chrome/136.0.0.0 Mobile Safari/537.36`, 5, 'android', 'samsung'],
        ['Android, Edge', `${ANDROID} Chrome/143.0.0.0 Mobile Safari/537.36 EdgA/143.0.0.0`, 5, 'android', 'edge'],
        ['Android, Firefox', 'Mozilla/5.0 (Android 15; Mobile; rv:146.0) Gecko/146.0 Firefox/146.0', 5, 'android', 'firefox'],
        ['Android, Facebook', `${ANDROID} Version/4.0 Chrome/143.0.0.0 Mobile Safari/537.36 [FB_IAB/FB4A;FBAV/540.0]`, 5, 'android', 'inapp'],
        ['Windows, Edge', `${WINDOWS} Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0`, 0, 'desktop', 'edge'],
        ['Windows with a touch screen, Chrome', `${WINDOWS} Chrome/143.0.0.0 Safari/537.36`, 10, 'desktop', 'chrome'],
    ])('%s', (_name, ua, touch, os, browser) => {
        expect(deviceFrom(ua, touch)).toEqual({ os, browser });
    });
});
