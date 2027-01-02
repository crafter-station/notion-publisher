import type { RefObject, FormEventHandler } from 'react';

type Props = {
  onSubmit: FormEventHandler<HTMLFormElement>;
  emailRef: RefObject<HTMLInputElement>;
  note: string;
  saved: boolean;
}

export function Waitlist({ onSubmit, emailRef, note, saved }: Props) {
  return (
      <section className="waitlist-block" id="waitlist">
        <header className="section-head">
          <p className="eyebrow">
            Waitlist
          </p>
          <h2>
            Be first when Pro is ready.
          </h2>
          <p className="lede">
            This form stays in your browser. We do not send it anywhere. Star the repo if you want a public signal.
          </p>
        </header>
        <form className="waitlist" id="waitlist-form" noValidate onSubmit={onSubmit}>
          <label className="sr-only" htmlFor="waitlist-email">
            Email
          </label>
          <input id="waitlist-email" name="email" type="email" autoComplete="email" placeholder="you@studio.local" required ref={emailRef} />
          <button className="btn accent lg" type="submit">
            Join the waitlist
          </button>
        </form>
        <p className={saved ? "form-note ok" : "form-note"} id="waitlist-note">
          {note}
        </p>
      </section>
  );
}
