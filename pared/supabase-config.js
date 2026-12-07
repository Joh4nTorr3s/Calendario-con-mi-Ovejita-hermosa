import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

const SUPABASE_URL = 'https://cbsjttnpnbmmrjzcvewo.supabase.co';

const SUPABASE_KEY = 'sb_publishable_Ssgv6jTcRq97bedy1MaqRw_UM7t9ztb';

export const supabase = createClient(
    SUPABASE_URL,
    SUPABASE_KEY,
    {
        auth: {
            persistSession: true,
            autoRefreshToken: true,
            detectSessionInUrl: false,
            storageKey: 'hawkins-auth'
        }
    }
);