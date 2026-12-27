import { picture } from './pictures';

/** A model from the game, cut out from its background. */
export const Portrait = ({
  name,
  className,
  alt = '',
}: {
  name: string;
  className?: string | undefined;
  alt?: string;
}) => <img src={picture(name)} className={className} alt={alt} draggable={false} />;
