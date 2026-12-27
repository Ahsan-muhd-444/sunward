import { useId, type CSSProperties, type ReactNode } from 'react';
import { sfx } from './sfx';
import s from './controls.module.css';

/** One line in the settings: name, optional explanation, control. */
export const Row = ({ name, text, children }: { name: string; text?: string; children: ReactNode }) => (
  <div className={s.row}>
    <div>
      <div className={s.name}>{name}</div>
      {text && <div className={s.text}>{text}</div>}
    </div>
    {children}
  </div>
);

interface SliderProps {
  name: string;
  value: number;
  min?: number;
  max?: number;
  step?: number;
  /** Steps for one press of an arrow key. */
  jump?: number;
  show?: (v: number) => string;
  onChange: (v: number) => void;
}

const percent = (v: number): string => `${Math.round(v * 100)}%`;

export const Slider = ({
  name,
  value,
  min = 0,
  max = 1,
  step = 0.05,
  jump = 1,
  show = percent,
  onChange,
}: SliderProps) => {
  const id = useId();
  return (
    <div className={s.row}>
      <label htmlFor={id} className={s.name}>
        {name}
      </label>
      <div className={s.slider}>
        <input
          id={id}
          type="range"
          min={min}
          max={max}
          step={step}
          value={value}
          data-jump={jump}
          style={{ '--part': (value - min) / (max - min) } as CSSProperties}
          onInput={(e) => {
            sfx('tick', 0.8 + ((Number(e.currentTarget.value) - min) / (max - min)) * 0.6);
            onChange(Number(e.currentTarget.value));
          }}
          onChange={() => undefined}
        />
        <output className={s.value}>{show(value)}</output>
      </div>
    </div>
  );
};

/** Off is a dark disc on the cold side, on is a lit one on the side of the sun. */
export const Switch = ({
  name,
  text,
  on,
  onChange,
}: {
  name: string;
  text?: string;
  on: boolean;
  onChange: (on: boolean) => void;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={on}
    className={`${s.row} ${s.press}`}
    onClick={() => {
      sfx('click', on ? 0.8 : 1);
      onChange(!on);
    }}
  >
    <span>
      <span className={s.name}>{name}</span>
      {text && <span className={s.text}>{text}</span>}
    </span>
    <i className={s.switch} />
  </button>
);

interface ChoiceProps<T extends string> {
  name: string;
  options: readonly { id: T; label: string; locked?: boolean }[];
  value: T;
  onChange: (id: T) => void;
  /** Hides the name, for places where it is written elsewhere. */
  bare?: boolean;
}

/** A few options next to each other. */
export const Choice = <T extends string>({ name, options, value, onChange, bare }: ChoiceProps<T>) => {
  const list = (
    <div className={s.choice} role="radiogroup" aria-label={name}>
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          role="radio"
          aria-checked={o.id === value}
          disabled={o.locked}
          className={s.option}
          onClick={() => {
            if (o.id === value) return;
            sfx('click');
            onChange(o.id);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
  if (bare) return list;
  return (
    <div className={s.row}>
      <div className={s.name}>{name}</div>
      {list}
    </div>
  );
};

export const Key = ({ children }: { children: ReactNode }) => <kbd className={s.key}>{children}</kbd>;
