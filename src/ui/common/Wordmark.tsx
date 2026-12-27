import s from './Wordmark.module.css';

/** The name of the game. The last letter is half a sun. */
export const Wordmark = ({ size = '7rem', animate = false }: { size?: string; animate?: boolean }) => (
  <h1 className={`${s.mark} ${animate ? s.animate : ''}`} style={{ fontSize: size }} aria-label="Sunward">
    <span className={s.letters} aria-hidden="true">
      SUNWAR
    </span>
    <i className={s.sun} aria-hidden="true" />
  </h1>
);
