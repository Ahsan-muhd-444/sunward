import { ICONS, type IconId } from '@/content/icons';

/** An icon in the colour of the text around it, as tall as a letter unless told otherwise. */
export const Icon = ({
  id,
  size = '1.15em',
  className,
}: {
  id: IconId;
  size?: string;
  className?: string | undefined;
}) => (
  <svg
    viewBox="0 0 24 24"
    width={size}
    height={size}
    className={className}
    aria-hidden="true"
    style={{ flex: 'none', display: 'block' }}
  >
    <path d={ICONS[id]} fill="currentColor" fillRule="evenodd" />
  </svg>
);
