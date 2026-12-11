'use strict';

/* Blumi accounts — Supabase Auth over its REST API. No library to load.
   The session is stored in this browser only. Passwords never touch Blumi. */
window.Account = (() => {
  const SESSION = 'vayro-session-v1';
  const PKCE = 'vayro-pkce-v1';
  const PROVIDERS = { google: 'Google', apple: 'Apple', github: 'GitHub' };

  const read = (key) => {
    try { return JSON.parse(localStorage.getItem(key)); } catch (error) { return null; }
  };
  const write = (key, value) => {
    try {
      if (value == null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(value));
    } catch (error) { /* private mode */ }
  };

  const webOK = () => /^https?:$/.test(location.protocol);
  const returnUrl = () => location.origin + location.pathname;

  function config() {
    const source = window.VAYRO_CONFIG || {};
    return {
      url: String(source.supabaseUrl || '').replace(/\/+$/, ''),
      key: String(source.supabaseKey || ''),
      providers: (source.providers || []).filter((provider) => PROVIDERS[provider])
    };
  }

  const configured = () => {
    const current = config();
    return Boolean(current.url && current.key);
  };

  let session = read(SESSION);
  if (!(session && session.refresh_token && session.user && session.user.id)) session = null;

  function friendly(message, status) {
    const text = String(message || '').toLowerCase();
    if (text.includes('invalid login')) return 'That email or password is wrong.';
    if (text.includes('not confirmed')) return 'Please confirm your email first. Check your inbox.';
    if (status === 429 || text.includes('rate limit') || text.includes('too many')) {
      return 'Too many tries. Wait a minute and try again.';
    }
    if (text.includes('expired') || text.includes('invalid or has')) {
      return 'That link has expired or was already used. Request a new one.';
    }
    if (text.includes('provider is not enabled') || text.includes('unsupported provider')) {
      return 'That sign-in option is not switched on yet.';
    }
    return message || 'Something went wrong. Please try again.';
  }

  async function api(path, { method = 'POST', body, token, query = {} } = {}) {
    const current = config();
    if (!current.url || !current.key) {
      throw new Error('Sign-in is not set up in this copy of Blumi.');
    }

    const search = new URLSearchParams(query).toString();
    let response;

    try {
      response = await fetch(current.url + path + (search ? '?' + search : ''), {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
        headers: {
          apikey: current.key,
          'Content-Type': 'application/json',
          ...(token ? { Authorization: 'Bearer ' + token } : {})
        }
      });
    } catch (error) {
      const failure = new Error('Cannot reach the account service. Check your connection.');
      failure.network = true;
      throw failure;
    }

    const text = await response.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (error) { /* not JSON */ }

    if (!response.ok) {
      const failure = new Error(friendly(
        data && (data.msg || data.error_description || data.message || data.error),
        response.status
      ));
      failure.status = response.status;
      throw failure;
    }

    return data;
  }

  function setSession(result) {
    if (!result || !result.access_token || !result.refresh_token || !result.user || !result.user.id) {
      throw new Error('The sign-in response was incomplete. Please try again.');
    }

    session = {
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_at: result.expires_at || Math.floor(Date.now() / 1000) + (result.expires_in || 3600),
      user: {
        id: result.user.id,
        email: result.user.email || '',
        provider: (result.user.app_metadata && result.user.app_metadata.provider) || 'email'
      }
    };

    write(SESSION, session);
  }

  const drop = () => {
    session = null;
    write(SESSION, null);
  };

  addEventListener('storage', (event) => {
    if (event.key === SESSION) {
      session = read(SESSION);
    }
  });

  let refreshing = null;

  function refresh() {
    if (refreshing) return refreshing;

    const used = session.refresh_token;
    refreshing = api('/auth/v1/token', {
      query: { grant_type: 'refresh_token' },
      body: { refresh_token: used }
    })
      .then((result) => {
        setSession(result);
        return session.access_token;
      })
      .catch((error) => {
        const latest = read(SESSION);
        if (latest && latest.refresh_token !== used) {
          session = latest;
          return latest.access_token;
        }
        if (error.status >= 400 && error.status < 500) drop();
        throw error;
      })
      .finally(() => { refreshing = null; });

    return refreshing;
  }

  async function token() {
    if (!session) return null;
    return session.expires_at - Date.now() / 1000 > 60 ? session.access_token : refresh();
  }

  const b64url = (bytes) =>
    btoa(String.fromCharCode(...new Uint8Array(bytes)))
      .replace(/\+/g, '-')
      .replace(/\//g, '_')
      .replace(/=+$/, '');

  async function pkce(flow) {
    const verifier = b64url(crypto.getRandomValues(new Uint8Array(48)));
    const challenge = b64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
    write(PKCE, { verifier, flow, at: Date.now() });
    return challenge;
  }

  const needWeb = () => {
    if (!webOK()) throw new Error('Open Blumi from its web address to sign in.');
  };

  async function init() {
    const url = new URL(location.href);
    const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
    const errorText = url.searchParams.get('error_description') || hash.get('error_description');
    const code = url.searchParams.get('code');
    const hashToken = hash.get('access_token');
    const hashRefresh = hash.get('refresh_token');
    const recovery = hash.get('type') === 'recovery';

    if (!errorText && !code && hashToken && hashRefresh) {
      for (const key of ['access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'type']) {
        url.hash = '';
      }
      history.replaceState(null, '', location.pathname + location.search);

      try {
        const profile = await api('/auth/v1/user', { method: 'GET', token: hashToken });
        setSession({
          access_token: hashToken,
          refresh_token: hashRefresh,
          expires_in: Number(hash.get('expires_in') || 3600),
          user: profile
        });
        return { signedIn: true, recovery };
      } catch (error) {
        return { error: error.message };
      }
    }

    if (!errorText && !code) return {};

    for (const key of ['code', 'error', 'error_code', 'error_description']) {
      url.searchParams.delete(key);
    }

    const keepHash = hash.has('error') || hash.has('error_description') ? '' : location.hash;
    history.replaceState(null, '', url.pathname + url.search + keepHash);

    if (errorText) return { error: friendly(errorText.replace(/\+/g, ' ')) };

    const saved = read(PKCE);
    write(PKCE, null);

    if (!saved || Date.now() - saved.at > 36e5) {
      return { info: 'The link opened in another browser. Request a new sign-in link.' };
    }

    try {
      setSession(await api('/auth/v1/token', {
        query: { grant_type: 'pkce' },
        body: { auth_code: code, code_verifier: saved.verifier }
      }));
      return { signedIn: true, flow: saved.flow };
    } catch (error) {
      return { error: error.message };
    }
  }

  const flowBody = async (flow) =>
    webOK() ? { code_challenge: await pkce(flow), code_challenge_method: 's256' } : {};

  const query = () => (webOK() ? { redirect_to: returnUrl() } : {});

  async function magicLink(email) {
    needWeb();
    await api('/auth/v1/otp', {
      query: query(),
      body: { email, create_user: true, ...(await flowBody('magic')) }
    });
  }

  async function password(email, pass) {
    needWeb();
    const result = await api('/auth/v1/token', {
      query: { grant_type: 'password' },
      body: { email, password: pass }
    });
    setSession(result);
    return result;
  }

  async function signUp(email, pass) {
    needWeb();
    const result = await api('/auth/v1/signup', {
      query: query(),
      body: { email, password: pass }
    });
    if (result && result.access_token) setSession(result);
    return result;
  }

  async function resetPassword(email) {
    needWeb();
    await api('/auth/v1/recover', {
      query: query(),
      body: { email }
    });
  }

  async function updatePassword(pass) {
    const current = await token();
    if (!current) throw new Error('Open the reset link again, then set a new password.');
    await api('/auth/v1/user', {
      method: 'PUT',
      token: current,
      body: { password: pass }
    });
  }

  async function oauth(provider) {
    needWeb();
    if (!PROVIDERS[provider]) throw new Error('Unknown sign-in option.');
    if (!configured()) throw new Error('Sign-in is not set up in this copy of Blumi.');

    const current = config();
    const challenge = await pkce('oauth');

    location.href = current.url + '/auth/v1/authorize?' + new URLSearchParams({
      provider,
      redirect_to: returnUrl(),
      code_challenge: challenge,
      code_challenge_method: 's256'
    });
  }

  async function signOut() {
    try {
      if (session) {
        await api('/auth/v1/logout', {
          token: session.access_token,
          query: { scope: 'local' }
        });
      }
    } catch (error) { /* drop locally even when the network fails */ }
    drop();
  }

  return {
    PROVIDERS,
    config,
    configured,
    webOK,
    init,
    token,
    providers: () => config().providers,
    get signedIn() { return Boolean(session); },
    get user() { return session ? session.user : null; },
    magicLink,
    password,
    signUp,
    resetPassword,
    updatePassword,
    oauth,
    signOut
  };
})();
