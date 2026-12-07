
import {
    getProfile,
    loginLobo
} from './auth.js';

import {
    unlockAudio,
    electricSound,
    isSoundEnabled,
    setSoundEnabled,
    stopSound
} from './sonidos.js';

import {
    connectRealtime
} from './realtime.js';

import {
    setupPush
} from './push.js';

/* =================================
   CONFIGURACION
   ================================= */

const $ = id => document.getElementById(id);

const letters = [
    ...document.querySelectorAll('.letter-key')
];

const letterMap = new Map(
    letters.map(button => [
        button.dataset.letter,
        button
    ])
);

const MAX_CHARACTERS = 40;
const PLAYBACK_DURATION = 60000;

let currentProfile = null;
let realtime = null;

let draft = '';
let activeSignal = null;

let synchronized = false;
let isSending = false;
let isFinishing = false;

let playbackId = null;
let playbackVersion = 0;

let notice = '';

const liveQueue = [];
let liveTimer = null;

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms));

/* =================================
   CONTROL DE BOMBILLAS
   ================================= */

function turnOffLights() {

    letters.forEach(button => {

        button.classList.remove('is-lit');
    });
}

function lightLetter(letter, sound) {

    turnOffLights();

    const button = letterMap.get(letter);

    if (!button) return;

    button.classList.add('is-lit');

    electricSound(sound);
}

/* =================================
   PULSACIONES EN DIRECTO
   ================================= */

function clearLiveLights() {

    clearTimeout(liveTimer);

    liveTimer = null;

    liveQueue.length = 0;

    turnOffLights();
}

function queueLight(letter, sound) {

    if (
        activeSignal ||
        isSending ||
        document.hidden ||
        !synchronized
    ) return;

    if (!letterMap.has(letter)) return;

    if (liveQueue.length >= 40) return;

    liveQueue.push({ letter, sound });

    processLiveLights();
}

function processLiveLights() {

    if (liveTimer !== null) return;

    if (
        activeSignal ||
        isSending ||
        document.hidden
    ) {

        clearLiveLights();

        return;
    }

    const next = liveQueue.shift();

    if (!next) return;

    lightLetter(next.letter, next.sound);

    liveTimer = setTimeout(() => {

        turnOffLights();

        liveTimer = setTimeout(() => {

            liveTimer = null;

            processLiveLights();

        }, 80);

    }, 240);
}

/* =================================
   COMPROBAR SI SE PUEDE ESCRIBIR
   ================================= */

function canWrite() {

    return Boolean(
        currentProfile &&
        realtime &&
        synchronized &&
        !activeSignal &&
        !isSending &&
        !isFinishing
    );
}

function isReceiver() {

    return Boolean(
        activeSignal &&
        currentProfile &&
        activeSignal.recipient_id === currentProfile.id
    );
}

/* =================================
   ACTUALIZAR INTERFAZ
   ================================= */

function updateControls() {

    const locked = !canWrite();

    const receiving = isReceiver();

    const busy = Boolean(activeSignal);

    const preview = $('messagePreview');

    preview.textContent =
        draft || 'Esperando tus letras...';

    preview.classList.toggle(
        'empty',
        draft.length === 0
    );

    $('characterCount').textContent =
        draft.length;

    letters.forEach(button => {

        button.disabled =
            locked ||
            draft.length >= MAX_CHARACTERS;
    });

    $('spaceButton').disabled =
        locked ||
        !draft.length ||
        draft.endsWith(' ') ||
        draft.length >= MAX_CHARACTERS;

    $('deleteButton').disabled =
        locked || !draft.length;

    $('clearButton').disabled =
        locked || !draft.length;

    $('sendButton').disabled =
        locked ||
        !draft.trim() ||
        !realtime?.hasPeer();

    $('sendButton').textContent =
        isSending
            ? 'Enviando señal...'
            : 'Enviar al otro lado ♥';

    /* OCULTAR ESCRITURA DURANTE REPRODUCCION */

    document.querySelectorAll(
        '.message-preview, .message-counter, .message-actions'
    ).forEach(element => {

        element.hidden = busy;
    });

    $('sendButton').hidden = busy;

    /* DETENER SOLO PARA EL DESTINATARIO */

    $('stopButton').hidden = !receiving;

    $('stopButton').disabled = isFinishing;

    $('stopButton').textContent =
        isFinishing
            ? 'Finalizando señal...'
            : '■ Detener señal';

    /* MENSAJE DE ESTADO */

    if (notice) {

        $('boardStatus').textContent = notice;

    } else if (activeSignal) {

        $('boardStatus').textContent =
            receiving
                ? 'Recibiendo una señal del otro lado...'
                : 'Esperando a que la otra persona reciba tu señal...';

    } else if (!synchronized) {

        $('boardStatus').textContent =
            'Conectando con el otro lado...';

    } else if (draft.length) {

        $('boardStatus').textContent =
            'Preparando una señal...';

    } else if (currentProfile) {

        $('boardStatus').textContent =
            'Esperando señales del otro lado...';
    }
}

/* =================================
   ESCRIBIR LETRAS
   ================================= */

function pressLetter(letter) {

    if (!canWrite()) return;

    if (draft.length >= MAX_CHARACTERS) return;

    if (!letterMap.has(letter)) return;

    notice = '';

    draft += letter;

    void unlockAudio();

    queueLight(letter, 'letter');

    realtime.startTyping();

    void realtime.sendLetter(letter)
        .catch(console.error);

    updateControls();
}

letters.forEach(button => {

    button.addEventListener('click', () => {

        pressLetter(button.dataset.letter);
    });
});

/* =================================
   CONTROLES DE ESCRITURA
   ================================= */

$('spaceButton').addEventListener('click', () => {

    if ($('spaceButton').disabled) return;

    notice = '';

    draft += ' ';

    realtime.startTyping();

    updateControls();
});

$('deleteButton').addEventListener('click', () => {

    if ($('deleteButton').disabled) return;

    notice = '';

    draft = draft.slice(0, -1);

    if (!draft.length) {

        realtime.stopTyping();

    } else {

        realtime.startTyping();
    }

    updateControls();
});

$('clearButton').addEventListener('click', () => {

    if ($('clearButton').disabled) return;

    notice = '';

    draft = '';

    clearLiveLights();

    realtime.stopTyping();

    updateControls();
});

/* =================================
   ENVIAR SENAL
   ================================= */

$('sendButton').addEventListener('click', async () => {

    if ($('sendButton').disabled) return;

    const message = draft.trim();

    isSending = true;

    notice = '';

    clearLiveLights();

    updateControls();

    try {

        await realtime.sendMessage(message);

        draft = '';

        electricSound('send');

        // El emisor NO reproduce el mensaje.
        // Espera a que el destinatario termine.

    } catch (error) {

        notice =
            'No se pudo enviar: ' + error.message;

        void realtime.refresh();

    } finally {

        isSending = false;

        updateControls();
    }
});

/* =================================
   CANCELAR REPRODUCCION LOCAL
   ================================= */

function cancelPlayback() {

    playbackVersion++;

    playbackId = null;

    turnOffLights();

    stopSound();
}

/* =================================
   RECIBIR ESTADO DE SUPABASE
   ================================= */

function applySignal(signal) {

    const previousId = activeSignal?.id;

    const nextId = signal?.id;

    if (previousId !== nextId) {

        clearLiveLights();

        cancelPlayback();

        notice = '';

        realtime?.stopTyping();
    }

    activeSignal = signal || null;

    updateControls();

    if (
        activeSignal &&
        isReceiver() &&
        !document.hidden &&
        !isFinishing &&
        realtime &&
        playbackId !== activeSignal.id
    ) {

        void playSignal(activeSignal);
    }
}

/* =================================
   REPRODUCIR SOLO EN EL DESTINATARIO
   ================================= */

async function playSignal(signal) {

    if (!isReceiver()) return;

    if (document.hidden) return;

    if (playbackId === signal.id) return;

    playbackId = signal.id;

    const version = ++playbackVersion;

    const message = signal.message;

    const deadline =
        performance.now() + PLAYBACK_DURATION;

    clearLiveLights();

    function validPlayback() {

        return (
            playbackVersion === version &&
            activeSignal?.id === signal.id &&
            isReceiver() &&
            !document.hidden &&
            !isFinishing
        );
    }

    async function pause(milliseconds) {

        const end = Math.min(
            performance.now() + milliseconds,
            deadline
        );

        while (
            validPlayback() &&
            performance.now() < end
        ) {

            await sleep(
                Math.min(
                    50,
                    Math.max(
                        0,
                        end - performance.now()
                    )
                )
            );
        }

        return validPlayback();
    }

    const passDuration = [...message].reduce(
        (total, letter) =>
            total + (letter === ' ' ? 750 : 600),
        0
    );

    try {

        while (validPlayback()) {

            const remaining =
                deadline - performance.now();

            if (remaining <= 0) break;

            // No comenzar otra repeticion
            // si no cabe completa.

            if (remaining < passDuration) {

                if (!await pause(remaining)) return;

                break;
            }

            for (const letter of message) {

                if (!validPlayback()) return;

                if (letter === ' ') {

                    turnOffLights();

                    if (!await pause(750)) return;

                } else {

                    lightLetter(
                        letter,
                        'received'
                    );

                    if (!await pause(450)) return;

                    turnOffLights();

                    if (!await pause(150)) return;
                }
            }

            turnOffLights();

            if (!await pause(1200)) return;
        }

        if (validPlayback()) {

            await finishCurrentSignal();
        }

    } finally {

        if (playbackVersion === version) {

            turnOffLights();
        }
    }
}

/* =================================
   FINALIZAR Y LIBERAR AMBOS TABLEROS
   ================================= */

async function finishCurrentSignal() {

    if (!isReceiver() || isFinishing) return;

    const messageId = activeSignal.id;

    isFinishing = true;

    notice = '';

    cancelPlayback();

    playbackId = messageId;

    updateControls();

    try {

        await realtime.finishSignal(messageId);

        if (!activeSignal) {

            electricSound('finish');
        }

    } catch (error) {

        notice =
            'No se pudo finalizar. Presiona Detener nuevamente.';

        console.error(error);

    } finally {

        isFinishing = false;

        updateControls();

        // Atender señales antiguas si existen.

        if (
            activeSignal &&
            isReceiver() &&
            playbackId !== activeSignal.id &&
            !document.hidden
        ) {

            void playSignal(activeSignal);
        }
    }
}

/* =================================
   BOTON DETENER
   ================================= */

$('stopButton').addEventListener('click', () => {

    void finishCurrentSignal();
});

/* =================================
   SONIDOS
   ================================= */

function updateSoundButton() {

    const enabled = isSoundEnabled();

    $('soundButton').textContent =
        enabled
            ? '♪ Sonido: sí'
            : '♪ Sonido: no';

    $('soundButton').setAttribute(
        'aria-pressed',
        String(enabled)
    );
}

$('soundButton').addEventListener('click', async () => {

    setSoundEnabled(!isSoundEnabled());

    updateSoundButton();

    if (isSoundEnabled()) {

        await unlockAudio();

        electricSound('letter');
    }
});

document.addEventListener('click', () => {

    void unlockAudio();

}, { capture: true });

/* =================================
   ESTADOS DE CONEXION
   ================================= */

function setStatus(id, state, label) {

    const element = $(id);

    element.className = `status ${state}`;

    const dot = document.createElement('i');

    dot.className = 'status-dot';

    element.replaceChildren(
        dot,
        document.createTextNode(label)
    );
}

function ownStatusId() {

    return currentProfile.member_role === 'lobo'
        ? 'loboStatus'
        : 'ovejitaStatus';
}

function peerStatusId() {

    return currentProfile.member_role === 'lobo'
        ? 'ovejitaStatus'
        : 'loboStatus';
}

/* =================================
   MOSTRAR TABLERO
   ================================= */

async function showBoard(profile) {

    currentProfile = profile;

    $('loginPanel').hidden = true;

    $('boardPanel').hidden = false;

    void setupPush(profile);

    if (profile.member_role === 'ovejita') {

        $('ovejitaName').textContent =
            profile.nickname;
    }

    updateControls();

    realtime = await connectRealtime(profile, {

        onProfiles(profiles) {

            const ovejita = profiles.find(
                user => user.member_role === 'ovejita'
            );

            if (ovejita) {

                $('ovejitaName').textContent =
                    ovejita.nickname;
            }

            updateControls();
        },

        onConnection(connected) {

            setStatus(
                ownStatusId(),
                connected ? 'online' : 'offline',
                connected
                    ? 'En el tablero'
                    : 'Reconectando...'
            );
        },

        onSync(ready) {

            synchronized = ready;

            updateControls();
        },

        onPresence(state) {

            const labels = {
                offline: 'Sin conexión',
                online: 'En el tablero',
                typing: 'Escribiendo...'
            };

            setStatus(
                peerStatusId(),
                state,
                labels[state]
            );
        },

        onOwnTyping(typing) {

            setStatus(
                ownStatusId(),
                typing ? 'typing' : 'online',
                typing
                    ? 'Escribiendo...'
                    : 'En el tablero'
            );
        },

        onLetter(letter) {

            // Ignorar pulsaciones mientras
            // haya una señal activa.

            if (!activeSignal) {

                queueLight(letter, 'received');
            }
        },

        onSignal(signal) {

            applySignal(signal);
        },

        onError(error) {

            console.error(
                'Error de Hawkins:',
                error
            );
        }
    });

    updateSoundButton();

    await realtime.refresh();

    updateControls();
}

/* =================================
   INICIO DE SESION
   ================================= */

$('loginForm').addEventListener(
    'submit',
    async event => {

        event.preventDefault();

        const submit = $('loginForm')
            .querySelector('button[type="submit"]');

        submit.disabled = true;

        $('loginError').textContent = '';

        try {

            const profile = await loginLobo(
                $('loginEmail').value.trim(),
                $('loginPassword').value
            );

            $('loginPassword').value = '';

            await showBoard(profile);

        } catch (error) {

            $('boardPanel').hidden = true;

            $('loginPanel').hidden = false;

            $('loginError').textContent =
                error.message;

        } finally {

            submit.disabled = false;
        }
    }
);

/* =================================
   VISIBILIDAD DEL TABLERO
   ================================= */

document.addEventListener(
    'visibilitychange',
    () => {

        if (document.hidden) {

            clearLiveLights();

            cancelPlayback();

        } else {

            void realtime?.refresh();
        }
    }
);

/* =================================
   INICIALIZACION
   ================================= */

async function init() {

    $('boardPanel').hidden = true;

    updateSoundButton();

    try {

        const profile = await getProfile();

        if (profile) {

            await showBoard(profile);

        } else {

            $('loginPanel').hidden = false;
        }

    } catch (error) {

        $('boardPanel').hidden = true;

        $('loginPanel').hidden = false;

        $('loginError').textContent =
            error.message;
    }

    updateControls();
}

init();
