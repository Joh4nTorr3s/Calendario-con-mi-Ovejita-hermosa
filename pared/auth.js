import { supabase } from './supabase-config.js';

// Obtener el perfil de la sesion actual
export async function getProfile() {
    const { data, error } =
        await supabase.auth.getSession();

    if (error) throw error;
    if (!data.session) return null;

    const { data: profile, error: profileError } =
        await supabase
            .from('hawkins_profiles')
            .select('*')
            .eq('id', data.session.user.id)
            .maybeSingle();

    if (profileError) throw profileError;

    return profile;
}

// Iniciar sesion como Lobo
export async function loginLobo(email, password) {
    const { error } =
        await supabase.auth.signInWithPassword({
            email,
            password
        });

    if (error) throw error;

    const profile = await getProfile();

    if (profile?.member_role !== 'lobo') {
        await supabase.auth.signOut({
            scope: 'local'
        });

        throw new Error('Esta cuenta no pertenece a Lobo.');
    }

    return profile;
}

// Registrar a Ovejita sin correo ni contrasena
export async function registerOvejita(nickname, code) {
    nickname = nickname.trim();

    if (!nickname || nickname.length > 30) {
        throw new Error('Escribe un apodo valido.');
    }

    const existing = await getProfile();

    if (existing) {
        if (existing.member_role === 'ovejita') {
            return existing;
        }

        throw new Error('Ya existe otra cuenta vinculada.');
    }

    if (!code) {
        throw new Error('Se necesita una invitacion privada.');
    }

    const { data, error: sessionError } =
        await supabase.auth.getSession();

    if (sessionError) throw sessionError;

    if (!data.session) {
        const { error } =
            await supabase.auth.signInAnonymously();

        if (error) throw error;
    }

    const { error: joinError } =
        await supabase.rpc('hawkins_join', {
            p_nickname: nickname,
            p_code: code
        });

    if (joinError) throw joinError;

    return await getProfile();
}

// Cerrar sesion
export async function logout() {
    const { error } =
        await supabase.auth.signOut({
            scope: 'local'
        });

    if (error) throw error;
}