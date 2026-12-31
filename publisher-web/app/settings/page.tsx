'use client';
import { useTranslations, type Locale } from '../../lib/i18n';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { BrandsPanel } from '../../components/brands-panel';
import { getAppTheme, toggleAppTheme, type AppTheme } from '../../lib/theme';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Moon, RefreshCw, Sun } from 'lucide-react';
import { SafetyAuditPanel } from './safety-audit-panel';

const subscribeNoop = () => () => {};
const getClientLocale = (): Locale => {
  try {
    return localStorage.getItem('op-locale') === 'es' ? 'es' : 'en';
  } catch {
    return 'en';
  }
};
const getServerLocale = (): Locale => 'en';
const getServerTheme = (): AppTheme => 'dark';

type Token = {
  id: string;
  name: string;
  access: string;
  expires_at: string;
  revoked_at: string | null;
};
type Member = { email: string; role: string };

async function api(path: string, method = 'GET', body?: unknown) {
  const response = await fetch('/api/v1/' + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = (await response.json()) as {
    error?: { message: string };
    items: Token[];
    role: string;
    members: Member[];
    invitations: Member[];
    token: string;
  };
  if (!response.ok)
    throw new Error(
      data.error?.message || 'Could not complete the operation.',
    );
  return data;
}

export default function Settings() {
  const t = useTranslations();
  const [tokens, setTokens] = useState<Token[]>([]),
    [role, setRole] = useState(''),
    [members, setMembers] = useState<Member[]>([]),
    [invitations, setInvitations] = useState<Member[]>([]),
    [error, setError] = useState(''),
    [secret, setSecret] = useState(''),
    [busy, setBusy] = useState(false),
    [refreshing, setRefreshing] = useState(false),
    [refreshKey, setRefreshKey] = useState(0),
    [name, setName] = useState(''),
    [access, setAccess] = useState('read'),
    [email, setEmail] = useState(''),
    [inviteRole, setInviteRole] = useState('editor'),
    [themeOverride, setThemeOverride] = useState<AppTheme | null>(null),
    [localeOverride, setLocaleOverride] = useState<Locale | null>(null);

  const syncedTheme = useSyncExternalStore(subscribeNoop, getAppTheme, getServerTheme);
  const syncedLocale = useSyncExternalStore(subscribeNoop, getClientLocale, getServerLocale);
  const theme = themeOverride ?? syncedTheme;
  const locale = localeOverride ?? syncedLocale;

  const loadWorkspace = useCallback(async () => {
    setRefreshing(true);
    setError('');
    try {
      const session = await api('session');
      setRole(session.role);
      const result = await api('tokens');
      setTokens(result.items);
      if (session.role === 'administrator') {
        const team = await api('team');
        setMembers(team.members);
        setInvitations(team.invitations);
      }
      setRefreshKey((k) => k + 1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load workspace settings.');
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void api('session')
      .then(async (session) => {
        if (!active) return;
        setRole(session.role);
        const result = await api('tokens');
        if (!active) return;
        setTokens(result.items);
        if (session.role === 'administrator') {
          const team = await api('team');
          if (!active) return;
          setMembers(team.members);
          setInvitations(team.invitations);
        }
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : 'Could not load workspace settings.');
      });
    return () => {
      active = false;
    };
  }, []);

  function handleThemeToggle() {
    setThemeOverride(toggleAppTheme());
  }

  function handleLocaleChange(next: Locale) {
    setLocaleOverride(next);
    try {
      localStorage.setItem('op-locale', next);
      window.dispatchEvent(new StorageEvent('storage', { key: 'op-locale', newValue: next }));
    } catch {
      // Keep selection in memory when storage is unavailable.
    }
  }

  async function issue() {
    setBusy(true);
    setError('');
    setSecret('');
    try {
      const result = await api('tokens', 'POST', { name, access });
      setSecret(result.token);
      setName('');
      setTokens((await api('tokens')).items);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not create the token.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setError('');
    try {
      await api('tokens/' + id, 'DELETE');
      setSecret('');
      setTokens((await api('tokens')).items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not revoke the token.');
    } finally {
      setBusy(false);
    }
  }

  async function invite() {
    setBusy(true);
    setError('');
    try {
      await api('team', 'POST', { email, role: inviteRole });
      const team = await api('team');
      setMembers(team.members);
      setInvitations(team.invitations);
      setEmail('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not grant access.');
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(memberEmail: string) {
    if (
      !window.confirm(
        `Remove access for ${memberEmail}? Their tokens will stop working.`,
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await api('team', 'DELETE', { email: memberEmail });
      const team = await api('team');
      setMembers(team.members);
      setInvitations(team.invitations);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Could not remove access.',
      );
    } finally {
      setBusy(false);
    }
  }

  const needsSignIn = error === SIGN_IN_REQUIRED;
  return (
    <div className="op op-page op-studio op-ia-page settings-page" data-settings-page="true">
      <header className="op-heading op-ia-header">
        <div>
          <span className="op-kicker">Workspace</span>
          <h1>{t('Settings')}</h1>
          <p>Manage brands, workspace preferences, team access, and the local credential vault.</p>
        </div>
        <button
          type="button"
          className="op-primary"
          disabled={refreshing}
          onClick={() => void loadWorkspace()}
        >
          <RefreshCw size={14} className={refreshing ? 'op-spin' : ''} aria-hidden="true" />
          {refreshing ? 'Refreshing…' : 'Refresh workspace'}
        </button>
      </header>

      {needsSignIn && <LocalSignIn />}
      {!needsSignIn && error && <output className="settings-error">{error}</output>}

      {!needsSignIn && (
        <>
          <BrandsPanel key={'brands-' + refreshKey} />

          <section className="settings-card op-preferences-card" id="preferences" data-settings-preferences="true">
            <h2>Preferences</h2>
            <p>Customize appearance and interface language for this device.</p>
            <div className="op-preferences-grid">
              <div className="op-preference-row">
                <div>
                  <strong>Appearance</strong>
                  <small>Switch between dark and light studio themes.</small>
                </div>
                <button type="button" onClick={handleThemeToggle} data-preference-theme={theme}>
                  {theme === 'dark' ? <Sun size={14} aria-hidden="true" /> : <Moon size={14} aria-hidden="true" />}
                  {theme === 'dark' ? 'Switch to light' : 'Switch to dark'}
                </button>
              </div>
              <div className="op-preference-row">
                <div>
                  <strong>{t('Language')}</strong>
                  <small>Choose the workspace display language.</small>
                </div>
                <fieldset className="op-row op-locale-fieldset">
                  <legend className="sr-only">{t('Language')}</legend>
                  <button
                    type="button"
                    lang="en"
                    aria-pressed={locale === 'en'}
                    onClick={() => handleLocaleChange('en')}
                  >
                    English
                  </button>
                  <button
                    type="button"
                    lang="es"
                    aria-pressed={locale === 'es'}
                    onClick={() => handleLocaleChange('es')}
                  >
                    Español
                  </button>
                </fieldset>
              </div>
            </div>
          </section>

          <SafetyAuditPanel key={'vault-' + refreshKey} />

          <section className="settings-card" id="tokens" data-workspace-tokens="true">
            <h2>Workspace access tokens</h2>
            <p>
              Create a personal bearer token with your workspace permissions. Tokens expire in 90 days.
            </p>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void issue();
              }}
            >
              <label>
                Name
                <input
                  required
                  maxLength={80}
                  placeholder="Workspace automation"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <label>
                Access
                <select value={access} onChange={(e) => setAccess(e.target.value)}>
                  <option value="read">Read-only</option>
                  <option value="write">Read and write</option>
                </select>
              </label>
              <button className="save-button" data-token-create="true" disabled={busy || !role}>
                {t('Create token')}
              </button>
            </form>
            {secret && (
              <div className="secret-box" data-token-secret="true">
                <strong>Copy this token now. You will only see it once.</strong>
                <textarea
                  readOnly
                  aria-label="New token"
                  value={secret}
                  onFocus={(e) => e.target.select()}
                />
                <button type="button" onClick={() => setSecret('')}>Hide token</button>
              </div>
            )}
            <div className="token-list">
              {tokens.map((tok) => (
                <div className="token-row" key={tok.id} data-token-row={tok.id}>
                  <div>
                    <strong>{tok.name}</strong>
                    <small>
                      {tok.access === 'read' ? 'Read-only' : 'Read and write'}{' '}
                      ·{' '}
                      {tok.revoked_at
                        ? 'Revoked'
                        : 'Expires ' +
                          new Date(tok.expires_at).toLocaleDateString('en')}
                    </small>
                  </div>
                  {!tok.revoked_at && (
                    <button
                      type="button"
                      data-token-revoke={tok.id}
                      disabled={busy}
                      onClick={() => void revoke(tok.id)}
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
            <p className="settings-footnote">
              Tokens cannot manage team members or create other tokens.
            </p>
          </section>

          {role === 'administrator' && (
            <section className="settings-card" id="team">
              <h2>Workspace team</h2>
              <p>
                Grant access to the email address your teammate uses to sign in. This sends no email.
              </p>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void invite();
                }}
              >
                <label>
                  Email
                  <input
                    required
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="teammate@example.com"
                  />
                </label>
                <label>
                  Role
                  <select
                    value={inviteRole}
                    onChange={(e) => setInviteRole(e.target.value)}
                  >
                    <option value="editor">Editor</option>
                    <option value="approver">Approver</option>
                  </select>
                </label>
                <button className="save-button" disabled={busy}>
                  Grant access
                </button>
              </form>
              <div className="token-list">
                {members.map((m) => (
                  <div className="token-row" key={m.email}>
                    <strong>{m.email}</strong>
                    <small>{m.role}</small>
                    {m.role !== 'administrator' && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void removeMember(m.email)}
                      >
                        Remove access
                      </button>
                    )}
                  </div>
                ))}
                {invitations
                  .filter(
                    (i) => !members.some((m) => m.email.toLowerCase() === i.email),
                  )
                  .map((i) => (
                    <div className="token-row" key={i.email}>
                      <strong>{i.email}</strong>
                      <small>{i.role} · Awaiting sign-in</small>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void removeMember(i.email)}
                      >
                        Cancel invitation
                      </button>
                    </div>
                  ))}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
