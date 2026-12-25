import React, { useRef, useState } from 'react';

interface SplitResizerProps {
  direction: 'vertical' | 'horizontal';
  onDrag: (clientPos: number) => void;
  onReset: () => void;
  title?: string;
}

export const SplitResizer: React.FC<SplitResizerProps> = ({
  direction,
  onDrag,
  onReset,
  title,
}) => {
  const [dragging, setDragging] = useState(false);
  const draggingRef = useRef(false);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.preventDefault();
    draggingRef.current = true;
    setDragging(true);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    onDrag(direction === 'vertical' ? e.clientX : e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const cls =
    direction === 'vertical'
      ? `lf-resizer-v${dragging ? ' dragging' : ''}`
      : `lf-resizer-h${dragging ? ' dragging' : ''}`;

  return (
    <div
      className={cls}
      role="separator"
      aria-orientation={direction}
      title={title ?? 'Drag to resize (double-click to reset)'}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onDoubleClick={onReset}
    />
  );
};
