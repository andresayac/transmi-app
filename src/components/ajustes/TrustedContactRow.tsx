'use client';

import { useState } from 'react';
import { BookUser } from 'lucide-react';
import { useToast } from '@/components/ui/Toast';
import { canPickContact, parsePhone, pickContact, showPhone } from '@/lib/contact';
import { useAppStore } from '@/stores/app';
import SettingRow from './SettingRow';

/** Who to tell about each trip: the name and the WhatsApp number, kept only on this phone. */
export default function TrustedContactRow() {
    const toast = useToast();
    const contact = useAppStore((s) => s.trustedContact);
    const save = useAppStore((s) => s.setTrustedContact);
    const [editing, setEditing] = useState(false);
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [wrong, setWrong] = useState(false);

    const edit = () => {
        setName(contact?.name ?? '');
        setPhone(contact ? showPhone(contact.phone) : '');
        setWrong(false);
        setEditing(true);
    };
    const pick = async () => {
        const chosen = await pickContact();
        if (!chosen) return;
        setName(chosen.name.slice(0, 40));
        setPhone(chosen.phone);
        setWrong(!parsePhone(chosen.phone));
    };
    const submit = (e: React.FormEvent) => {
        e.preventDefault();
        const number = parsePhone(phone);
        if (!number) return setWrong(true);
        save({ name: name.trim() || 'tu contacto', phone: number });
        setEditing(false);
        toast.show('Contacto guardado', 'success');
    };

    const button = 'h-11 rounded-full px-5 text-14 font-semibold';
    const input = 'mt-1 h-11 w-full rounded-xl bg-secondary px-3.5 text-16 outline-none focus:ring-2 focus:ring-ring';

    return (
        <div id="contacto" className="scroll-mt-24">
            <SettingRow
                title="Contacto de confianza"
                hint={contact && !editing
                    ? `${contact.name} · ${showPhone(contact.phone)}`
                    : 'En cada viaje, TransMi te deja listo un WhatsApp para esa persona con el enlace para seguirte'}
            >
                {!editing && <button type="button" onClick={edit} className="h-10 rounded-full border border-border px-4 text-13 font-medium transition hover:bg-accent active:scale-95">{contact ? 'Cambiar' : 'Elegir'}</button>}
            </SettingRow>
            {editing && (
                <form onSubmit={submit} className="pb-4">
                    {canPickContact() && (
                        <button type="button" onClick={pick} className={`mb-3 inline-flex items-center gap-2 border border-border hover:bg-accent ${button}`}><BookUser className="h-4 w-4" /> Buscar en mis contactos</button>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <label className="block text-13 text-muted-foreground">Nombre
                            <input value={name} onChange={(e) => setName(e.target.value.slice(0, 40))} autoComplete="off" placeholder="Mamá" className={`${input} text-foreground`} />
                        </label>
                        <label className="block text-13 text-muted-foreground">Número de WhatsApp
                            <input type="tel" value={phone} onChange={(e) => { setPhone(e.target.value); setWrong(false); }} aria-invalid={wrong} autoComplete="off" placeholder="300 123 4567" className={`${input} text-foreground`} />
                        </label>
                    </div>
                    {wrong && <p className="mt-2 text-13 text-warning" role="alert">Escribe un celular de 10 dígitos, o con + y el país si es de afuera.</p>}
                    <p className="mt-2 text-13 text-muted-foreground">Se guarda solo en este teléfono. La otra persona no tiene que instalar nada, y tú decides en cada viaje si le envías el mensaje.</p>
                    <div className="mt-3 flex flex-wrap gap-2">
                        <button type="submit" className={`bg-foreground text-background ${button}`}>Guardar</button>
                        <button type="button" onClick={() => setEditing(false)} className={`bg-secondary ${button}`}>Cancelar</button>
                        {contact && <button type="button" onClick={() => { save(null); setEditing(false); }} className={`text-destructive hover:bg-destructive/10 ${button}`}>Quitar</button>}
                    </div>
                </form>
            )}
        </div>
    );
}
