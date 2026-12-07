
import { supabase } from './supabase-config.js';
import { notifyHawkins } from './push.js';

export async function connectRealtime(profile, handlers) {

    let connected = false;
    let peer = null;
    let typing = false;
    let typingTimer;
    let presenceNotified = false;

    let revision = 0;
    let appliedRevision = 0;

    await supabase.realtime.setAuth();

    const channel = supabase.channel('nuestro-hawkins', {
        config: {
            private: true,
            broadcast: { self: false },
            presence: { key: profile.id }
        }
    });

    /* CONSULTAR LOS PERFILES */

    async function syncProfiles() {

        const { data, error } = await supabase
            .from('hawkins_profiles')
            .select('id, nickname, member_role');

        if (error) {
            handlers.onError?.(error);
            return;
        }

        peer = data.find(
            user => user.id !== profile.id
        ) || null;

        handlers.onProfiles?.(data);

        updatePresence();
    }

    /* CONSULTAR LA SENAL ACTIVA */

    async function refresh() {

        const request = ++revision;

        try {

            const { data, error } = await supabase
                .from('hawkins_messages')
                .select('*')
                .is('read_at', null)
                .order('created_at', { ascending: true })
                .order('id', { ascending: true })
                .limit(1)
                .maybeSingle();

            if (request < appliedRevision) return;

            appliedRevision = request;

            if (error) throw error;

            handlers.onSignal?.(data || null);

            handlers.onSync?.(true);

        } catch (error) {

            handlers.onSync?.(false);

            handlers.onError?.(error);
        }
    }

    /* PRESENCIA */

    function updatePresence() {

        const states = channel.presenceState();

        const other = peer
            ? states[peer.id] || []
            : [];

        const state = !connected || !other.length
            ? 'offline'
            : other.some(user => user.state === 'typing')
                ? 'typing'
                : 'online';

        handlers.onPresence?.(state);
    }

    let presenceTask = Promise.resolve();

    function publishPresence() {

        presenceTask = presenceTask
            .catch(() => {})
            .then(async () => {

                if (!connected) return;

                if (document.hidden) {

                    await channel.untrack();

                    return;
                }

                await channel.track({
                    user_id: profile.id,
                    state: typing ? 'typing' : 'online'
                });
            })
            .catch(error => {
                handlers.onError?.(error);
            });
    }

    /* ESTADO ESCRIBIENDO */

    function startTyping() {

        if (!typing) {

            typing = true;

            handlers.onOwnTyping?.(true);

            publishPresence();

            void notifyHawkins('typing');
        }

        clearTimeout(typingTimer);

        typingTimer = setTimeout(
            stopTyping,
            3000
        );
    }

    function stopTyping() {

        clearTimeout(typingTimer);

        if (!typing) return;

        typing = false;

        handlers.onOwnTyping?.(false);

        publishPresence();
    }

    /* TRANSMITIR LETRAS EN DIRECTO */

    async function sendLetter(letter) {

        if (!connected || !peer) return;

        await channel.send({
            type: 'broadcast',
            event: 'letter',
            payload: {
                sender_id: profile.id,
                letter
            }
        });
    }

    /* AVISAR QUE CAMBIO LA SENAL */

    async function announceChange() {

        if (!connected) return;

        await channel.send({
            type: 'broadcast',
            event: 'signal_changed',
            payload: {}
        });
    }

    /* ENVIAR MENSAJE */

    async function sendMessage(message) {

        const { data, error } = await supabase.rpc(
            'hawkins_send_signal',
            {
                p_message: message.trim()
            }
        );

        if (error) {

            void refresh();

            throw error;
        }

        appliedRevision = ++revision;

        stopTyping();

        handlers.onSignal?.(data);

        void announceChange().catch(console.error);

        void notifyHawkins('message', data.id);

        void refresh();

        return data;
    }

    /* FINALIZAR MENSAJE */

    async function finishSignal(messageId) {

        const { error } = await supabase.rpc(
            'hawkins_finish_signal',
            {
                p_message_id: messageId
            }
        );

        if (error) throw error;

        appliedRevision = ++revision;

        void announceChange().catch(console.error);

        await refresh();
    }

    /* EVENTOS EN TIEMPO REAL */

    channel

        .on(
            'presence',
            { event: 'sync' },
            updatePresence
        )

        .on(
            'broadcast',
            { event: 'letter' },
            ({ payload }) => {

                if (!peer || document.hidden) return;

                if (payload.sender_id !== peer.id) return;

                if (!/^[A-ZÑ]$/.test(payload.letter)) return;

                handlers.onLetter?.(payload.letter);
            }
        )

        .on(
            'broadcast',
            { event: 'signal_changed' },
            () => void refresh()
        )

        .on(
            'postgres_changes',
            {
                event: '*',
                schema: 'public',
                table: 'hawkins_messages'
            },
            () => void refresh()
        )

        .on(
            'postgres_changes',
            {
                event: 'INSERT',
                schema: 'public',
                table: 'hawkins_profiles'
            },
            () => void syncProfiles()
        )

        .subscribe((status, error) => {

            connected = status === 'SUBSCRIBED';

            handlers.onConnection?.(connected);

            if (connected) {

                publishPresence();

                void syncProfiles();

                void refresh();

                if (!presenceNotified && !document.hidden) {

                    presenceNotified = true;

                    void notifyHawkins('presence');
                }

            } else {

                updatePresence();

                if (error) console.error(error);
            }
        });

    /* RECUPERAR MENSAJES AUN SI FALLA REALTIME */

    setInterval(() => {

        if (!document.hidden) {

            void refresh();
        }

    }, 2000);

    setInterval(() => {

        if (!document.hidden) {

            void syncProfiles();
        }

    }, 15000);

    document.addEventListener(
        'visibilitychange',
        () => {

            if (document.hidden) {

                stopTyping();

            } else {

                void refresh();

                void syncProfiles();
            }

            publishPresence();
        }
    );

    void syncProfiles();

    void refresh();

    return {
        startTyping,
        stopTyping,
        sendLetter,
        sendMessage,
        finishSignal,
        refresh,

        hasPeer() {
            return Boolean(peer);
        }
    };
}
