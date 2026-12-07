
import { supabase } from './supabase-config.js';

const production =
    location.hostname === 'joh4ntorr3s.github.io';

/* =================================
   COMUNICACION CON SUPABASE
   ================================= */

async function callPush(event, messageId = null) {

    const { data, error } =
        await supabase.functions.invoke(
            'hawkins-notify',
            {
                body: {
                    event,
                    message_id: messageId
                }
            }
        );

    if (error) throw error;

    return data;
}

/* ENVIAR NOTIFICACIONES */

export async function notifyHawkins(
    event,
    messageId = null
) {

    try {

        return await callPush(event, messageId);

    } catch (error) {

        console.error(
            'Error en notificaciones:',
            error
        );

        return null;
    }
}

/* =================================
   ACTIVAR TODAS LAS NOTIFICACIONES
   ================================= */

export async function setupPush(profile) {

    const button =
        document.getElementById('enablePush');

    const status =
        document.getElementById('pushStatus');

    button.disabled = true;

    if (!production) {

        status.textContent =
            'Disponible al publicar en GitHub Pages.';

        return;
    }

    try {

        const { data, error } = await supabase
            .from('hawkins_preferences')
            .select('*')
            .eq('user_id', profile.id)
            .single();

        if (error) throw error;

        let authorized = Boolean(
            data.notify_messages &&
            data.notify_presence &&
            data.notify_typing
        );

        let requested = authorized;
        let saving = false;

        window.OneSignalDeferred =
            window.OneSignalDeferred || [];

        window.OneSignalDeferred.push(
            async function (OneSignal) {

                if (!OneSignal.isPushSupported()) {

                    status.textContent =
                        'Este navegador no admite notificaciones.';

                    return;
                }

                async function activateAll() {

                    if (saving || !requested) return;

                    if (
                        !OneSignal.User
                            .PushSubscription.optedIn
                    ) return;

                    saving = true;

                    button.disabled = true;

                    try {

                        const identity =
                            await callPush('identity');

                        if (!identity?.external_id) {

                            throw new Error(
                                'Identidad no disponible.'
                            );
                        }

                        await OneSignal.login(
                            identity.external_id
                        );

                        const { error } =
                            await supabase
                                .from('hawkins_preferences')
                                .update({
                                    notify_messages: true,
                                    notify_presence: true,
                                    notify_typing: true
                                })
                                .eq('user_id', profile.id);

                        if (error) throw error;

                        authorized = true;

                        status.textContent =
                            '💡 Notificaciones activadas';

                        button.hidden = true;

                    } catch (error) {

                        console.error(error);

                        status.textContent =
                            'No se pudieron activar. Intenta nuevamente.';

                        button.disabled = false;
                        button.hidden = false;

                    } finally {

                        saving = false;
                    }
                }

                /* DETECTAR PERMISO CONCEDIDO */

                OneSignal.User.PushSubscription
                    .addEventListener(
                        'change',
                        () => {

                            if (
                                OneSignal.User
                                    .PushSubscription.optedIn
                            ) {

                                void activateAll();

                            } else {

                                button.hidden = false;
                                button.disabled = false;

                                status.textContent =
                                    'Notificaciones no activadas.';
                            }
                        }
                    );

                /* BOTON UNICO */

                button.addEventListener(
                    'click',
                    async () => {

                        requested = true;

                        button.disabled = true;

                        try {

                            await OneSignal.User
                                .PushSubscription.optIn();

                            await activateAll();

                            if (
                                !OneSignal.User
                                    .PushSubscription.optedIn
                            ) {

                                status.textContent =
                                    'Permite las notificaciones del navegador.';
                            }

                        } catch (error) {

                            console.error(error);

                            status.textContent =
                                'No se concedio el permiso.';

                        } finally {

                            if (!button.hidden && !saving) {

                                button.disabled = false;
                            }
                        }
                    }
                );

                /* RECUPERAR AUTORIZACION ANTERIOR */

                button.disabled = false;

                if (authorized) {

                    await activateAll();
                }
            }
        );

    } catch (error) {

        console.error(error);

        status.textContent =
            'Error al conectar las notificaciones.';
    }
}

