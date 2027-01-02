import { useEffect, useRef, useState, type FormEvent, type RefObject } from 'react';
import snapshot from './generated/catalog.json';
import type { Catalog } from './catalog-types';
import type { Selection } from './components/Catalog';
import { Navigation } from './components/Navigation';
import { Hero } from './components/Hero';
import { Pillars } from './components/Pillars';
import { Coverage } from './components/Coverage';
import { Surfaces } from './components/Surfaces';
import { Pricing } from './components/Pricing';
import { Waitlist } from './components/Waitlist';
import { Closing } from './components/Closing';
import { Footer } from './components/Footer';

const catalog = snapshot as Catalog;

export default function App() {
  const navRef: RefObject<HTMLElement> = useRef<HTMLElement>(null);
  const emailRef: RefObject<HTMLInputElement> = useRef<HTMLInputElement>(null);
  const [selection, select] = useState<Selection>({ provider: null, channel: null });
  const [note, setNote] = useState('Stored only on this device. No backend.');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const onScroll = () => navRef.current?.classList.toggle('is-stuck', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    try {
      const stored = localStorage.getItem('open-publisher-waitlist');
      if (stored) {
        setNote('Already saved on this device: ' + stored);
        setSaved(true);
      }
    } catch {
      // Private browsing mode.
    }
    const hash = window.location.hash.slice(1);
    if (hash) document.getElementById(hash)?.scrollIntoView({ behavior: 'instant' });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const active = Boolean(selection.provider || selection.channel);
  const hits = catalog.channels.filter(
    (c) =>
      (!selection.provider || c.providers.includes(selection.provider)) &&
      (!selection.channel || c.id === selection.channel),
  );
  let mapStatus = 'Showing all ' + catalog.channels.length + ' channels.';
  if (selection.provider) {
    mapStatus = selection.provider + ' reaches ' + hits.length + ' channel' + (hits.length === 1 ? '' : 's') + '.';
  } else if (selection.channel) {
    const channel = catalog.channels.find((c) => c.id === selection.channel);
    mapStatus = (channel?.name ?? selection.channel) + ' via ' + (channel?.providers.join(',') || 'manual handoff') + '.';
  }

  const onSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const email = emailRef.current;
    const value = email?.value.trim() ?? '';
    if (!value || !email?.validity.valid) {
      email?.focus();
      return;
    }
    try {
      localStorage.setItem('open-publisher-waitlist', value);
    } catch {
      // Ignore unavailable storage or quota limits.
    }
    setNote('Saved on this device. We do not send this anywhere.');
    setSaved(true);
    form.reset();
  };

  return (
    <>
      <div className="grain" aria-hidden="true">
      </div>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Navigation navRef={navRef} />
      <main id="main">
        <Hero />
        <Pillars />
        <Coverage catalog={catalog} selection={selection} select={select} active={active} hits={hits} mapStatus={mapStatus} />
        <Surfaces />
        <Pricing />
        <Waitlist onSubmit={onSubmit} emailRef={emailRef} note={note} saved={saved} />
        <Closing />
      </main>
      <Footer catalog={catalog} />
    </>
  );
}
