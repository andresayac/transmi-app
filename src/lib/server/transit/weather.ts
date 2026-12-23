import 'server-only';

import { cached } from '../upstream';
import type { WeatherNow } from '@/types/transit';

const WEATHER_TEXT: [number[], string][] = [
    [[0], 'Despejado'],
    [[1, 2], 'Parcialmente nublado'],
    [[3], 'Nublado'],
    [[45, 48], 'Niebla'],
    [[51, 53, 55, 56, 57], 'Llovizna'],
    [[61, 63, 65, 66, 67, 80, 81, 82], 'Lluvia'],
    [[95, 96, 99], 'Tormenta'],
];

export function weatherSummary(code: number): string {
    return WEATHER_TEXT.find(([codes]) => codes.includes(code))?.[1] || 'Variable';
}

interface RawWeather {
    current: { temperature_2m: number; weather_code: number; precipitation: number; is_day: number };
    minutely_15?: { time: string[]; precipitation: number[]; precipitation_probability?: number[] };
}

export async function getWeather(lat = 4.65, lng = -74.1): Promise<WeatherNow> {
    const key = `${lat.toFixed(2)},${lng.toFixed(2)}`;
    return cached(`weather:${key}`, 10 * 60 * 1000, async () => {
        const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat.toFixed(3)}&longitude=${lng.toFixed(3)}&current=temperature_2m,weather_code,precipitation,is_day&minutely_15=precipitation,precipitation_probability&forecast_minutely_15=8&timezone=America%2FBogota`;
        const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
        if (!res.ok) throw new Error(`weather ${res.status}`);
        const w = (await res.json()) as RawWeather;
        const precip = w.minutely_15?.precipitation || [];
        const prob = w.minutely_15?.precipitation_probability || [];
        let rainInMin: number | null = null;
        if (w.current.precipitation > 0.05) rainInMin = 0;
        else {
            const idx = precip.findIndex((p, i) => p >= 0.1 || (prob[i] ?? 0) >= 60);
            if (idx >= 0) rainInMin = idx * 15;
        }
        return {
            temperature: Math.round(w.current.temperature_2m),
            code: w.current.weather_code,
            isDay: w.current.is_day === 1,
            precipitation: w.current.precipitation,
            rainInMin,
            rainProbability: Math.max(0, ...prob.slice(0, 8)),
            summary: weatherSummary(w.current.weather_code),
        };
    });
}
