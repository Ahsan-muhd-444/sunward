import { useEffect, type CSSProperties } from 'react';
import { app, type Overlay } from '@/game/app';
import { device } from '@/game/input';
import { settings } from '@/game/settings';
import { useStore } from '@/game/store';
import { connectNavigation, focusFirst } from './common/nav';
import { Hud } from './hud/Hud';
import { Rehearsal } from './hud/Rehearsal';
import { Help } from './overlays/Help';
import { Pause } from './overlays/Pause';
import { Photo } from './overlays/Photo';
import { Settings } from './overlays/Settings';
import { Awards } from './screens/Awards';
import { Bars } from './screens/Bars';
import { Cover } from './screens/Cover';
import { Ending } from './screens/Ending';
import { Hangar } from './screens/Hangar';
import { Letter } from './screens/Letter';
import { Loading } from './screens/Loading';
import { PictureLost } from './screens/PictureLost';
import { Records } from './screens/Records';
import { Results } from './screens/Results';
import { Sideways } from './screens/Sideways';
import { StarChart } from './screens/StarChart';
import { Title } from './screens/Title';

const OVERLAYS: Record<Overlay, () => React.ReactNode> = { pause: Pause, settings: Settings, help: Help, photo: Photo };

export const App = () => {
  const screen = useStore(app.state, (a) => a.screen);
  const overlays = useStore(app.state, (a) => a.overlays);
  const ready = useStore(app.state, (a) => a.ready);
  const rehearsing = useStore(app.state, (a) => a.rehearsing);
  const current = useStore(device, (d) => d.current);
  const lost = useStore(app.state, (a) => a.lost);
  const hudScale = useStore(settings, (x) => x.hudScale);
  const front = overlays[overlays.length - 1];

  useEffect(() => (ready ? connectNavigation() : undefined), [ready]);

  // Whatever has just come to the front gets the focus.
  useEffect(() => {
    const id = requestAnimationFrame(focusFirst);
    return () => cancelAnimationFrame(id);
  }, [screen, front, lost]);

  return (
    <div data-device={current} style={{ '--hud': hudScale } as CSSProperties}>
      {/* A window in front switches the screen behind it off, for the pointer and for the focus. */}
      <div inert={front !== undefined || lost}>
        {screen === 'title' && <Title />}
        {screen === 'map' && <StarChart />}
        {screen === 'hangar' && <Hangar />}
        {screen === 'records' && <Records />}
        {screen === 'results' && <Results />}
        {screen === 'letter' && <Letter />}
        {screen === 'ending' && <Ending />}
        {screen === 'run' && <Hud hidden={front !== undefined} />}
      </div>
      {overlays.map((id) => {
        const Window = OVERLAYS[id];
        return (
          <div key={id} hidden={id !== front} inert={lost}>
            <Window />
          </div>
        );
      })}
      {screen !== 'ending' && <Awards />}
      {rehearsing && <Rehearsal />}
      <Cover thin={rehearsing} />
      {screen === 'loading' && <Loading />}
      {lost && screen !== 'loading' && <PictureLost />}
      <Bars />
      <Sideways />
    </div>
  );
};
