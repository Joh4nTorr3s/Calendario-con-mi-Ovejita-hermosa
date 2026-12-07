
import {
    getProfile,
    registerOvejita
} from './auth.js';

import { supabase } from './supabase-config.js';

const OPEN_DATE =
    Date.parse('2026-12-08T09:00:00-06:00');

const INVITE_KEY = 'hawkins-private-invite';

let inviteCode = null;

/* =================================
   RECUPERAR INVITACION PRIVADA
   ================================= */

try {

    inviteCode = localStorage.getItem(INVITE_KEY);

    const params = new URLSearchParams(
        location.hash.slice(1)
    );

    const code = params.get('hawkins');

    if (
        code &&
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
            .test(code)
    ) {

        inviteCode = code;

        localStorage.setItem(
            INVITE_KEY,
            code
        );

        const url = new URL(location.href);

        url.hash = '';

        history.replaceState(
            history.state,
            '',
            url
        );
    }

} catch (error) {

    console.error(error);
}

/* =================================
   BOMBILLA FLOTANTE PERMANENTE
   ================================= */

async function refreshButton() {

    const button =
        document.getElementById('hawkinsFloat');

    const pending =
        document.getElementById('hawkinsPending');

    if (!button || document.hidden) return;

    if (Date.now() < OPEN_DATE) {

        button.hidden = true;

        return;
    }

    try {

        const profile = await getProfile();

        button.hidden = !profile;

        if (!profile) return;

        const { count, error } =
            await supabase
                .from('hawkins_messages')
                .select('id', {
                    count: 'exact',
                    head: true
                })
                .eq('recipient_id', profile.id)
                .is('read_at', null);

        if (error) throw error;

        pending.hidden = !count;

        pending.textContent =
            count > 99 ? '99+' : String(count || 0);

        button.classList.toggle(
            'has-messages',
            Boolean(count)
        );

        button.setAttribute(
            'aria-label',
            count
                ? `Pared de luces: ${count} señales pendientes`
                : 'Abrir nuestra pared de luces'
        );

    } catch (error) {

        console.error(
            'Error actualizando bombilla:',
            error
        );
    }
}

/* =================================
   PERFIL VINCULADO
   ================================= */

function showConnected(panel, profile) {

    panel.innerHTML = `
        <div class="hawkins-connected">

            <span class="hawkins-heart">♡</span>

            <h3 id="connectedNames"></h3>

            <p>
                Nuestras luces están conectadas.
            </p>

            <p>
                Regresa al calendario.
                Encontrarás una pequeña bombilla
                en el lateral de tu pantalla.
            </p>

            <p>
                Podrás utilizarla siempre que
                quieras comunicarte conmigo.
            </p>

        </div>
    `;

    panel.querySelector(
        '#connectedNames'
    ).textContent =
        profile.member_role === 'lobo'
            ? 'Lobo 🐺'
            : `${profile.nickname} y Lobo`;
}

/* =================================
   REGISTRO DEL PORTAL 8
   ================================= */

async function renderPortal() {

    const panel =
        document.getElementById('hawkinsRegister');

    if (!panel || panel.dataset.rendered) return;

    panel.dataset.rendered = 'true';

    try {

        const profile = await getProfile();

        if (!panel.isConnected) return;

        if (profile) {

             window.location.href = './pared/';

            return;
        }

        if (!inviteCode) {

            panel.textContent =
                'Abre el enlace privado que Lobo te ha enviado para conectar sus luces. ♡';

            return;
        }

        panel.innerHTML = `
            <div class="hawkins-register-content">

                <span class="hawkins-heart">💡</span>

                <h3>Conecta nuestras luces</h3>

                <p>
                    Incluso desde el otro lado,
                    nuestras luces podrán encontrarse.
                </p>

                <form id="hawkinsRegisterForm">

                    <label for="hawkinsNickname">
                        ¿Cuál es tu nombre o apodo?
                    </label>

                    <input
                        id="hawkinsNickname"
                        type="text"
                        maxlength="30"
                        placeholder="Tu nombre o apodo"
                        required
                    >

                    <label for="hawkinsRecipient">
                        ¿Con quién deseas comunicarte?
                    </label>

                    <select
                        id="hawkinsRecipient"
                        required>

                        <option value="">
                            Selecciona una persona
                        </option>

                        <option value="lobo">
                            🐺 Lobo
                        </option>

                    </select>

                    <button
                        type="submit"
                        class="primary">

                        Conectar nuestras luces ♡

                    </button>

                </form>

                <p id="hawkinsRegisterError"
                   role="status"></p>

                <small>
                    Sin correo ni contraseña.
                    Solo necesitas registrarte una vez.
                </small>

            </div>
        `;

        const form = panel.querySelector(
            '#hawkinsRegisterForm'
        );

        form.addEventListener(
            'submit',
            async event => {

                event.preventDefault();

                const nickname = panel.querySelector(
                    '#hawkinsNickname'
                ).value.trim();

                const recipient = panel.querySelector(
                    '#hawkinsRecipient'
                ).value;

                const button = form.querySelector(
                    'button[type="submit"]'
                );

                const errorText = panel.querySelector(
                    '#hawkinsRegisterError'
                );

                if (!nickname || recipient !== 'lobo') {

                    errorText.textContent =
                        'Escribe tu apodo y selecciona a Lobo.';

                    return;
                }

                button.disabled = true;

                button.textContent =
                    'Conectando nuestras luces...';

                errorText.textContent = '';

                try {

                    const profile =
                        await registerOvejita(
                            nickname,
                            inviteCode
                        );

                    if (!profile) {

                        throw new Error(
                            'No se pudo recuperar tu perfil.'
                        );
                    }

                    inviteCode = null;

                        inviteCode = null;

                        try {

                            localStorage.removeItem(
                                INVITE_KEY
                            );

                        } catch {}

                        window.location.href = './pared/';

                } catch (error) {

                    errorText.textContent =
                        error.message ||
                        'No se pudo completar el registro.';

                    button.disabled = false;

                    button.textContent =
                        'Conectar nuestras luces ♡';
                }
            }
        );

    } catch (error) {

        panel.textContent =
            'No se pudo conectar. Vuelve a abrir el portal.';

        console.error(error);
    }
}

/* =================================
   INICIALIZACION
   ================================= */

window.addEventListener(
    'hawkins:portal8',
    renderPortal
);

window.addEventListener(
    'pageshow',
    refreshButton
);

document.addEventListener(
    'visibilitychange',
    () => {

        if (!document.hidden) {

            void refreshButton();
        }
    }
);

setInterval(
    refreshButton,
    15000
);

void renderPortal();

void refreshButton();
