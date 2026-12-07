
/* =================================
   NUESTRO HAWKINS
   EFECTOS DE SONIDO REALES
   ================================= */

let audioContext = null;
let loading = null;
let activeSource = null;

let soundEnabled =
    localStorage.getItem('hawkins-sound') !== 'off';

const buffers = {};

/* ARCHIVOS DE AUDIO */

const files = {
    click: '../assets/pared/chasquido.mp3',
    interference: '../assets/pared/interferencia.mp3',
    electricity: '../assets/pared/electricidad.mp3'
};

/* CONFIGURACION DE LOS EFECTOS */

const effects = {

    letter: {
        file: 'click',
        start: 0.4,
        duration: 0.35,
        volume: 0.65
    },

    received: {
        file: 'interference',
        start: 1.3,
        duration: 0.35,
        volume: 0.55
    },

    send: {
        file: 'electricity',
        start: 0.7,
        duration: 0.7,
        volume: 0.75
    },

    finish: {
        file: 'electricity',
        start: 5.6,
        duration: 0.65,
        volume: 0.45
    }
};

/* =================================
   PREFERENCIAS DE SONIDO
   ================================= */

export function isSoundEnabled() {

    return soundEnabled;

}

export function setSoundEnabled(enabled) {

    soundEnabled = enabled;

    localStorage.setItem(
        'hawkins-sound',
        enabled ? 'on' : 'off'
    );

    if (!enabled && activeSource) {
        try {
            activeSource.stop();
        } catch {}

        activeSource = null;
    }
}

/* =================================
   CARGAR LOS ARCHIVOS
   ================================= */

async function loadSounds() {

    await Promise.all(

        Object.entries(files).map(
            async ([name, path]) => {

                try {

                    const url = new URL(
                        path,
                        import.meta.url
                    );

                    const response = await fetch(url);

                    if (!response.ok) {
                        throw new Error(
                            `Audio no encontrado: ${path}`
                        );
                    }

                    const data =
                        await response.arrayBuffer();

                    buffers[name] =
                        await audioContext.decodeAudioData(data);

                } catch (error) {

                    console.error(
                        'Error cargando sonido:',
                        error
                    );

                }
            }
        )

    );
}

/* =================================
   ACTIVAR AUDIO EN EL NAVEGADOR
   ================================= */

export async function unlockAudio() {

    if (!soundEnabled) return false;

    try {

        const AudioContextClass =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContextClass) return false;

        if (!audioContext) {

            audioContext =
                new AudioContextClass();

        }

        if (audioContext.state !== 'running') {

            await audioContext.resume();

        }

        if (!loading) {

            loading = loadSounds();

        }

        await loading;

        return audioContext.state === 'running'
            && soundEnabled;

    } catch (error) {

        console.error(error);

        return false;
    }
}

/* =================================
   REPRODUCIR EFECTO ELECTRICO
   ================================= */

export function electricSound(type = 'letter') {

    if (!soundEnabled ||
        !audioContext ||
        audioContext.state !== 'running') {

        return;

    }

    const config = effects[type];

    if (!config) return;

    const buffer = buffers[config.file];

    if (!buffer) return;

    // Evitar sonidos superpuestos

    if (activeSource) {

        try {
            activeSource.stop();
        } catch {}

    }

    const source =
        audioContext.createBufferSource();

    const gain =
        audioContext.createGain();

    source.buffer = buffer;

    source.connect(gain);

    gain.connect(audioContext.destination);

    const now = audioContext.currentTime;

    const duration = Math.min(
        config.duration,
        buffer.duration - config.start
    );

    if (duration <= 0) return;

    // Entrada y salida suave

    gain.gain.setValueAtTime(0, now);

    gain.gain.linearRampToValueAtTime(
        config.volume,
        now + 0.005
    );

    gain.gain.setValueAtTime(
        config.volume,
        now + duration - 0.04
    );

    gain.gain.linearRampToValueAtTime(
        0,
        now + duration
    );

    activeSource = source;

    source.onended = () => {

        if (activeSource === source) {

            activeSource = null;

        }

        source.disconnect();
        gain.disconnect();
    };

    source.start(
        now,
        config.start,
        duration
    );
}
export function stopSound() {

    if (activeSource) {

        try {
            activeSource.stop();
        } catch {}

        activeSource = null;
    }
}