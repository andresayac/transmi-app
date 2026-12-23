'use client';

import { useEffect } from 'react';
import VoicePicker from '@/components/places/VoicePicker';
import Segmented from '@/components/ui/Segmented';
import Switch from '@/components/ui/Switch';
import { useToast } from '@/components/ui/Toast';
import { useInstall } from '@/hooks/useInstall';
import { usePush } from '@/hooks/usePush';
import { phoneAsksToSaveData, useDataSaver } from '@/lib/dataSaver';
import { type TextSize, type ThemePref, useAppStore } from '@/stores/app';
import SettingRow, { SettingLink } from './SettingRow';
import TrustedContactRow from './TrustedContactRow';

/** Alerts with TransMi closed: needs notification permission (asked on the tap) and, on iPhone, the installed app. */
function LockAlertsRow() {
    const on = useAppStore((s) => s.settings.lockAlerts);
    const updateSettings = useAppStore((s) => s.updateSettings);
    const { support, denied, allow } = usePush();

    const toggle = async (next: boolean) => {
        if (!next) updateSettings({ lockAlerts: false });
        else if (await allow()) updateSettings({ lockAlerts: true });
    };

    const hint = support === 'install'
        ? 'En iPhone, primero instala TransMi en tu pantalla de inicio'
        : support === 'unsupported'
            ? 'Este navegador no los permite'
            : denied
                ? 'Las notificaciones están bloqueadas: actívalas en los ajustes del teléfono'
                : 'Te avisamos antes de bajarte aunque uses otra app';

    return (
        <SettingRow title="Avisos con la app cerrada" hint={hint}>
            <Switch checked={on && support === 'ok' && !denied} onChange={toggle} label="Avisos con la app cerrada" />
        </SettingRow>
    );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
    return (
        <section aria-label={title}>
            <h2 className="font-signage text-24 font-bold">{title}</h2>
            <div className="mt-1 divide-y divide-border">{children}</div>
        </section>
    );
}

export default function SettingsView() {
    const toast = useToast();
    const settings = useAppStore((s) => s.settings);
    const update = useAppStore((s) => s.updateSettings);
    const searches = useAppStore((s) => s.searchHistory.length);
    const clearSearches = useAppStore((s) => s.clearSearches);
    const trips = useAppStore((s) => s.trips.length);
    const clearTrips = useAppStore((s) => s.clearTrips);
    const saving = useDataSaver();
    const { state: install } = useInstall();

    // Links to one of these (/ajustes#contacto): what's saved on the phone wasn't read yet when the page opened
    useEffect(() => {
        if (window.location.hash) document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }, []);
    const erase = 'h-10 rounded-full border border-border px-4 text-13 font-medium transition hover:bg-accent active:scale-95';

    return (
        <div className="space-y-9">
            <Group title="Cómo se ve">
                <SettingRow title="Tema">
                    <Segmented<ThemePref> label="Tema" value={settings.theme} onChange={(theme) => update({ theme })} options={[{ value: 'system', label: 'Auto' }, { value: 'light', label: 'Claro' }, { value: 'dark', label: 'Oscuro' }]} />
                </SettingRow>
                <SettingRow title="Tamaño de letra">
                    <Segmented<TextSize> label="Tamaño de letra" value={settings.textSize} onChange={(textSize) => update({ textSize })} options={[{ value: 'normal', label: 'Normal' }, { value: 'large', label: 'Grande' }, { value: 'xlarge', label: 'Muy grande' }]} />
                </SettingRow>
                <SettingRow title="Más contraste" hint="Textos y bordes más marcados, para leer bajo el sol">
                    <Switch checked={settings.highContrast} onChange={(highContrast) => update({ highContrast })} label="Más contraste" />
                </SettingRow>
                <SettingRow title="Luz del mapa">
                    <Segmented label="Luz del mapa" value={settings.mapLight} onChange={(mapLight) => update({ mapLight })} options={[{ value: 'auto', label: 'Real' }, { value: 'day', label: 'Día' }, { value: 'night', label: 'Noche' }]} />
                </SettingRow>
            </Group>

            <Group title="En el viaje">
                <SettingRow title="Avisos por voz" hint="Te anuncia la próxima parada y cuándo bajarte">
                    <Switch checked={settings.voice} onChange={(voice) => update({ voice })} label="Avisos por voz" />
                </SettingRow>
                <VoicePicker value={settings.ttsVoice} onChange={(ttsVoice) => update({ ttsVoice })} />
                <SettingRow title="Despiértame" hint="Paradas antes de tu destino">
                    <Segmented label="Paradas antes del aviso" value={String(settings.alarmStops)} onChange={(v) => update({ alarmStops: Number(v) })} options={[{ value: '1', label: '1' }, { value: '2', label: '2' }, { value: '3', label: '3' }]} />
                </SettingRow>
                <LockAlertsRow />
                <TrustedContactRow />
            </Group>

            <Group title="La app">
                <SettingRow
                    title="Ahorro de datos"
                    hint={settings.dataSaver === 'auto' && saving && phoneAsksToSaveData()
                        ? 'Encendido porque tu teléfono pidió ahorrar datos'
                        : 'Mapa solo cuando lo pidas, menos actualizaciones y la voz del teléfono'}
                >
                    <Switch checked={saving} onChange={(on) => update({ dataSaver: on ? 'on' : 'off' })} label="Ahorro de datos" />
                </SettingRow>
                {/* Always here, for whoever closed the home banner; gone once installed */}
                {install !== null && install !== 'installed' && <SettingLink href="/instalar" title="Instalar TransMi" hint="En tu pantalla de inicio, como cualquier app" />}
                <SettingLink href="/conectar" title="Úsala desde tu IA" hint="Pregúntale a Claude, ChatGPT o Gemini por tus viajes" />
                {(searches > 0 || trips > 0) && (
                    <div className="flex flex-wrap gap-2 py-4">
                        {searches > 0 && <button type="button" onClick={() => { clearSearches(); toast.show('Historial borrado', 'info'); }} className={erase}>Borrar búsquedas</button>}
                        {trips > 0 && <button type="button" onClick={() => { if (confirm('¿Borrar el historial de viajes?')) { clearTrips(); toast.show('Viajes borrados', 'info'); } }} className={erase}>Borrar viajes</button>}
                    </div>
                )}
            </Group>

            <p className="text-12 text-muted-foreground">
                TransMi es un proyecto educativo y no es la app oficial de TransMilenio. Los datos pertenecen a TransMilenio S.A. Tus lugares y viajes se guardan solo en este dispositivo.
            </p>
        </div>
    );
}
