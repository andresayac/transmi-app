import { EllipsisVertical, Menu, Share, SquarePlus } from 'lucide-react';
import type { Device } from '@/lib/pwa';

const icon = 'inline h-[1.1em] w-[1.1em] -mt-0.5';

const B = ({ children }: { children: React.ReactNode }) => <strong className="font-semibold">{children}</strong>;

export interface InstallGuide {
    /** Where these steps are followed */
    where: string;
    steps: React.ReactNode[];
    note?: string;
    /** Nothing to install from here: TransMi has to be opened in another browser */
    elsewhere?: boolean;
}

const ADD_ON_IOS = [
    <>Baja en la lista y toca <SquarePlus className={icon} aria-hidden /> <B>Agregar a Inicio</B>.</>,
    <>Deja activado <B>Abrir como app web</B>, si aparece, y toca <B>Agregar</B>.</>,
];

const IOS_NOTE = 'Si no ves “Agregar a Inicio”, está al final de la lista, en “Editar acciones”.';

/** Same names as in each browser's menus, in Spanish (Latin America). */
export function installGuide({ os, browser }: Device): InstallGuide {
    if (browser === 'inapp') {
        const target = os === 'ios' ? 'Safari' : os === 'android' ? 'Chrome' : 'tu navegador';
        return {
            where: 'Estás viendo TransMi dentro de otra app',
            elsewhere: true,
            steps: [
                <>Abre el menú de esta pantalla (casi siempre <B>•••</B> arriba) y elige <B>Abrir en el navegador</B>.</>,
                <>Si no aparece, copia el enlace y pégalo en <B>{target}</B>.</>,
                <>Ya en {target}, vuelve a esta página: te muestra cómo instalarla.</>,
            ],
        };
    }

    if (os === 'ios') {
        if (browser === 'safari') {
            return {
                where: 'En Safari',
                steps: [
                    <>Toca <Share className={icon} aria-hidden /> <B>Compartir</B>. Si no lo ves, está en el botón de menú junto a la dirección.</>,
                    ...ADD_ON_IOS,
                ],
                note: IOS_NOTE,
            };
        }
        return {
            where: 'En este navegador',
            steps: [
                <>Toca <Share className={icon} aria-hidden /> <B>Compartir</B>, junto a la dirección o en el menú.</>,
                ...ADD_ON_IOS,
            ],
            note: `${IOS_NOTE} Si tu iPhone tiene una versión anterior a iOS 16.4, hazlo desde Safari.`,
        };
    }

    if (os === 'android') {
        if (browser === 'samsung') {
            return {
                where: 'En Samsung Internet',
                steps: [
                    <>Abre el menú <Menu className={icon} aria-label="de tres rayas" />, abajo a la derecha.</>,
                    <>Toca <B>Agregar página a</B> y luego <B>Pantalla de inicio</B>.</>,
                    <>Confirma con <B>Agregar</B>.</>,
                ],
            };
        }
        return {
            where: browser === 'firefox' ? 'En Firefox' : browser === 'edge' ? 'En Edge' : browser === 'chrome' ? 'En Chrome' : 'En tu navegador',
            steps: [
                <>Abre el menú <EllipsisVertical className={icon} aria-label="de tres puntos" /> del navegador.</>,
                <>Toca <B>Instalar app</B> o <B>Agregar a la pantalla principal</B>.</>,
                <>Confirma con <B>Instalar</B>.</>,
            ],
            note: 'Los nombres cambian un poco según el navegador y su versión. Si ya la instalaste, búscala entre tus apps.',
        };
    }

    if (browser === 'safari') {
        return {
            where: 'En Safari para Mac',
            steps: [
                <>En la barra de menús, elige <B>Archivo → Agregar al Dock</B>.</>,
                <>Confirma con <B>Agregar</B>.</>,
            ],
            note: 'Necesita macOS Sonoma o posterior.',
        };
    }
    if (browser === 'chrome' || browser === 'edge') {
        return {
            where: browser === 'edge' ? 'En Edge' : 'En Chrome',
            steps: [
                <>Busca el ícono de instalar al final de la barra de direcciones.</>,
                <>Haz clic en él y confirma con <B>Instalar</B>.</>,
            ],
            note: 'Si no aparece, está en el menú del navegador, junto a las opciones para guardar o compartir la página.',
        };
    }
    return {
        where: 'En este navegador no hay forma directa',
        elsewhere: true,
        steps: [
            <>Copia el enlace.</>,
            <>Ábrelo en <B>Chrome</B>, <B>Edge</B> o <B>Safari</B>.</>,
            <>Vuelve a esta página desde ahí: te muestra cómo instalarla.</>,
        ],
    };
}
