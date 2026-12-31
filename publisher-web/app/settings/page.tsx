'use client';
import { useTranslations } from '../../lib/i18n';
import { LocalSignIn, SIGN_IN_REQUIRED } from '../../components/local-sign-in';
import { useEffect, useState } from 'react';
import { AgentConnection } from './agent-connection';
import { SafetyAuditPanel } from './safety-audit-panel';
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
    [name, setName] = useState(''),
    [access, setAccess] = useState('read'),
    [email, setEmail] = useState(''),
    [inviteRole, setInviteRole] = useState('editor');
  useEffect(() => {
    void api('session')
      .then(async (session) => {
        setRole(session.role);
        const result = await api('tokens');
        setTokens(result.items);
        if (session.role === 'administrator') {
          const team = await api('team');
          setMembers(team.members);
          setInvitations(team.invitations);
        }
      })
      .catch((e) => setError(e.message));
  }, []);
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
  async function removeMember(email: string) {
    if (
      !window.confirm(
        `Remove access for ${email}? Their tokens will stop working.`,
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      await api('team', 'DELETE', { email });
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
    <div className="settings-page op-studio">
      <header className="op-heading">
        <span className="op-kicker">Workspace</span>
        <h1>{t('Settings')}</h1>
        <p>Agents and integrations: tokens for MCP and the CLI. Channel apps are connected from Connect apps, not from environment files.</p>
      </header>
      {needsSignIn && <LocalSignIn />}
      {!needsSignIn && error && <output className="settings-error">{error}</output>}
      {!needsSignIn && <SafetyAuditPanel />}
      <section className="settings-card" id="agents">
        <h2>Agents and integrations</h2>
        <p>
          Create a terminal or MCP token with your account permissions. It expires in 90 days. Provider API keys live under Connect apps, not here.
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
              placeholder="Hermes · research"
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
          {tokens.map((t) => (
            <div className="token-row" key={t.id} data-token-row={t.id}>
              <div>
                <strong>{t.name}</strong>
                <small>
                  {t.access === 'read' ? 'Read-only' : 'Read and write'}{' '}
                  ·{' '}
                  {t.revoked_at
                    ? 'Revoked'
                    : 'Expires ' +
                      new Date(t.expires_at).toLocaleDateString('en')}
                </small>
              </div>
              {!t.revoked_at && (
                <button
                  type="button"
                  data-token-revoke={t.id}
                  disabled={busy}
                  onClick={() => void revoke(t.id)}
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
        <section className="settings-card">
          <h2>Team</h2>
          <p>
            Grant access to the email address your teammate uses to sign in. This sends no email. They also need access in Sites.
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
      <AgentConnection />
    </div>
  );
}
