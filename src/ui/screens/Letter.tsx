import { SECTORS } from '@/content/sectors';
import { BRIEFINGS, CHOICES, LETTERS, type ChoiceId } from '@/content/story';
import { app } from '@/game/app';
import { profile } from '@/game/profile';
import { useStore } from '@/game/store';
import type { SectorId } from '@/sim/types';
import { Button } from '../common/Button';
import { Drawing } from './Drawing';
import s from './Letter.module.css';

/** The two answers, each with what it costs or brings. The one that was taken stays marked. */
const Decision = ({ id }: { id: ChoiceId }) => {
  const taken = useStore(profile, (p) => p.choices[id]);
  const { question, options } = CHOICES[id];
  return (
    <section className={s.choice} data-taken={taken ? '' : undefined}>
      <h2>{question}</h2>
      <ul>
        {options.map((o, i) => (
          <li key={o.id} data-on={taken === o.id ? '' : undefined}>
            {taken ? (
              <b>{o.label}</b>
            ) : (
              <Button first={i === 0} onPick={() => app.decide(id, o.id)}>
                {o.label}
              </Button>
            )}
            <p>{o.text}</p>
          </li>
        ))}
      </ul>
    </section>
  );
};

export const LetterPage = ({ sector }: { sector: SectorId }) => {
  const { found, noor, hook, choice } = LETTERS[sector];
  const open = useStore(profile, (p) => choice !== undefined && !p.choices[choice]);
  const again = useStore(app.state, (a) => a.result === null);
  return (
    <main className={s.screen} data-layer="" aria-label="Letter">
      <figure className={s.sheet}>
        <Drawing of={sector} />
        <figcaption>{noor}</figcaption>
        <span>
          Noor, {BRIEFINGS[sector].delay === 'Nobody knows' ? 'no date' : `sent ${BRIEFINGS[sector].delay} ago`}
        </span>
      </figure>
      <div className={s.side}>
        <section className={s.found}>
          <p>{SECTORS[sector].bossName} left something behind</p>
          <h1>{found.name}</h1>
          <p>{found.text}</p>
        </section>
        <blockquote className={s.hook}>
          {hook}
          <cite>Halden</cite>
        </blockquote>
        {choice && <Decision id={choice} />}
        {(!open || again) && (
          <footer>
            <Button tone="go" big first={!open} onPick={() => app.closeLetter()}>
              {again ? 'Star chart' : 'Continue'}
            </Button>
          </footer>
        )}
      </div>
    </main>
  );
};

/** What the boss left behind and what came from home. It comes once after every first win. */
export const Letter = () => {
  const letter = useStore(app.state, (a) => a.letter);
  return letter && <LetterPage key={letter} sector={letter} />;
};
