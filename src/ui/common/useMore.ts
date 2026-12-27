import { useLayoutEffect, useRef, type RefObject } from 'react';

/** Pixels that may be below the edge before it counts, because sizes are rounded. */
const SLACK = 4;

/**
 * Put the result on a list as its `ref`. The attribute `data-list` then says whether it goes on below the lower edge
 * (`more`) or not (`end`). `More` draws the arrow for it, and the arrow keys find the list by this attribute.
 */
export const useMore = <T extends HTMLElement>(): RefObject<T | null> => {
  const ref = useRef<T>(null);
  useLayoutEffect(() => {
    const list = ref.current;
    if (!list) return;
    const look = (): void => {
      // The empty space at the end is not worth an arrow.
      const end = list.scrollHeight - parseFloat(getComputedStyle(list).paddingBottom);
      list.dataset.list = end - list.scrollTop - list.clientHeight > SLACK ? 'more' : 'end';
    };
    look();
    const sizes = new ResizeObserver(look);
    for (const part of [list, ...list.children]) sizes.observe(part);
    list.addEventListener('scroll', look, { passive: true });
    return () => {
      sizes.disconnect();
      list.removeEventListener('scroll', look);
    };
  }, []);
  return ref;
};
