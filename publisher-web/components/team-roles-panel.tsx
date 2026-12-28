'use client';
import { useEffect, useState, type SubmitEvent } from 'react';
import { Users } from 'lucide-react';
import { request } from './dispatch-ui';

type Role = 'administrator' | 'approver' | 'editor';
type Session = { email: string; role: string };
type Member = { user_id: string; email: string; role: string };
type Invitation = { email: string; role: string };
type Team = { members: Member[]; invitations: Invitation[] };

const ROLE_LABELS: Record<string, string> = {
  administrator: 'Administrador',
  approver: 'Aprobador',
  editor: 'Editor',
};
const CAPABILITIES: { role: Role; body: string }[] = [
  { role: 'editor', body: 'Crea borradores y solicita A3.' },
  { role: 'approver', body: 'Aprueba o revoca una A3 de un solo uso.' },
  {
    role: 'administrator',
    body: 'Gestiona los roles y las invitaciones del equipo, y también aprueba A3.',
  },
];
const ROLE_RANK: Record<string, number> = {
  administrator: 0,
  approver: 1,
  editor: 2,
};

function roleLabel(role: string) {
  return ROLE_LABELS[role] ?? role;
}

function RoleBadge({ role, session = false }: { role: string; session?: boolean }) {
  return (
    <span
      className={'op-tag op-role op-role-' + role}
      data-role-badge={role}
      {...(session ? { 'data-session-badge': 'true' } : {})}
    >
      {roleLabel(role)}
    </span>
  );
}

export function TeamRolesPanel() {
  const [session, setSession] = useState<Session | null>(null);
  const [team, setTeam] = useState<Team | null>(null);
  const [email, setEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'editor' | 'approver'>('editor');
  const [pendingRemove, setPendingRemove] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    request<Session>('session')
      .then(async (next) => {
        if (!active) return;
        setSession(next);
        if (next.role !== 'administrator') {
          setTeam(null);
          return;
        }
        const listed = await request<Team>('team');
        if (active) setTeam(listed);
      })
      .catch((reason: unknown) => {
        if (!active) return;
        setError(
          reason instanceof Error
            ? reason.message
            : 'No se pudieron cargar los roles.',
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [attempt]);

  const role = session?.role ?? '';
  const members = (team?.members ?? [])
    .slice()
    .sort(
      (a, b) =>
        (ROLE_RANK[a.role] ?? 9) - (ROLE_RANK[b.role] ?? 9) ||
        a.email.localeCompare(b.email),
    );
  const memberEmails = new Set(members.map((member) => member.email.toLowerCase()));
  const invitations = (team?.invitations ?? []).filter(
    (invitation) => !memberEmails.has(invitation.email.toLowerCase()),
  );

  async function invite(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await request('team', 'POST', {
        email: email.trim(),
        role: inviteRole,
      });
      setEmail('');
      setPendingRemove(null);
      setAttempt((value) => value + 1);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : 'No se pudo guardar el rol.',
      );
    } finally {
      setBusy(false);
    }
  }

  async function confirmRemove(target: string) {
    setBusy(true);
    setError('');
    try {
      await request('team', 'DELETE', { email: target });
      setPendingRemove(null);
      setAttempt((value) => value + 1);
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : 'No se pudo retirar el acceso.',
      );
    } finally {
      setBusy(false);
    }
  }

  function removeControls(target: string) {
    if (pendingRemove === target) {
      return (
        <fieldset
          className="op-confirm"
          aria-label={'Confirmar retiro de ' + target}
        >
          <span>¿Retirar a {target}?</span>
          <button
            type="button"
            className="op-danger"
            disabled={busy}
            onClick={() => void confirmRemove(target)}
          >
            Confirmar
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => setPendingRemove(null)}
          >
            Cancelar
          </button>
        </fieldset>
      );
    }
    return (
      <button
        type="button"
        disabled={busy}
        onClick={() => setPendingRemove(target)}
      >
        Retirar
      </button>
    );
  }

  return (
    <section
      className="op op-team op-card"
      data-team-roles="true"
      data-session-role={role}
    >
      <div className="op-between">
        <h2>
          <Users size={20} />
          Roles del equipo
        </h2>
        {role ? <RoleBadge role={role} session /> : null}
      </div>
      <p>
        El rol activo define qué puedes hacer en este espacio. Crear, revisar o
        aprobar no envía nada en vivo.
      </p>
      <div className="op-role-matrix" data-role-matrix="true">
        {CAPABILITIES.map((item) => (
          <article
            key={item.role}
            data-matrix-role={item.role}
            data-active={role === item.role ? 'true' : 'false'}
          >
            <h3>{roleLabel(item.role)}</h3>
            <p>{item.body}</p>
          </article>
        ))}
      </div>
      <small className="op-team-footnote">
        Ningún rol activa un envío en vivo.
      </small>
      {loading && <p>Cargando roles…</p>}
      {!loading && error ? <p role="alert">{error}</p> : null}
      {!loading && role && role !== 'administrator' && (
        <p data-team-readonly="true">
          Vista de solo lectura. Un administrador gestiona los roles y las
          invitaciones del equipo.
        </p>
      )}
      {!loading && role === 'administrator' && team && (
        <>
          <form
            className="op-team-form"
            data-team-manage="true"
            onSubmit={(event) => void invite(event)}
          >
            <label>
              Correo
              <input
                required
                type="email"
                maxLength={254}
                autoComplete="off"
                placeholder="persona@equipo.com"
                aria-label="Correo del miembro"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label>
              Rol
              <select
                aria-label="Rol del miembro"
                value={inviteRole}
                onChange={(event) =>
                  setInviteRole(event.target.value === 'approver' ? 'approver' : 'editor')
                }
              >
                <option value="editor">Editor</option>
                <option value="approver">Aprobador</option>
              </select>
            </label>
            <button className="op-primary" disabled={busy}>
              Invitar o cambiar rol
            </button>
          </form>
          <ul className="op-team-list">
            {members.map((member) => (
              <li
                className="op-team-row"
                data-team-member={member.email}
                key={member.user_id}
              >
                <strong>{member.email}</strong>
                <RoleBadge role={member.role} />
                {member.role !== 'administrator'
                  ? removeControls(member.email)
                  : null}
              </li>
            ))}
            {invitations.map((invitation) => (
              <li
                className="op-team-row"
                data-team-invitation={invitation.email}
                key={invitation.email}
              >
                <strong>{invitation.email}</strong>
                <RoleBadge role={invitation.role} />
                <small>Invitación pendiente</small>
                {removeControls(invitation.email)}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
