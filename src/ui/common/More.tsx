import { Icon } from './Icon';
import s from './More.module.css';

/** The arrow at the lower edge of a list, as long as the list goes on. It stands in the list or right behind it. */
export const More = () => (
  <span className={s.more} aria-hidden="true">
    <Icon id="back" size="2rem" />
  </span>
);
