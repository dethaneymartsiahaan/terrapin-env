import {
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
  type TouchEvent,
  type WheelEvent,
} from "react";
import { ChevronDown, ChevronUp } from "lucide-react";

export type SheetSnap = "peek" | "half" | "full";

const SNAP_ORDER: readonly SheetSnap[] = ["peek", "half", "full"];

function snapHeightPx(snap: SheetSnap): number {
  if (snap === "peek") return 196;
  if (typeof window === "undefined") return 420;
  return Math.round(window.innerHeight * (snap === "half" ? 0.56 : 0.88));
}

function nearestSnap(height: number): SheetSnap {
  let best: SheetSnap = SNAP_ORDER[0]!;
  let bestDistance = Infinity;
  for (const snap of SNAP_ORDER) {
    const distance = Math.abs(snapHeightPx(snap) - height);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = snap;
    }
  }
  return best;
}

function stopEvent(event: MouseEvent | PointerEvent | TouchEvent | WheelEvent) {
  event.stopPropagation();
}

export default function BottomSheet({
  snap: controlledSnap,
  onSnapChange,
  defaultSnap = "peek",
  children,
  label = "Panel laporan",
  className = "",
}: {
  snap?: SheetSnap;
  onSnapChange?: (next: SheetSnap) => void;
  defaultSnap?: SheetSnap;
  children: ReactNode;
  label?: string;
  className?: string;
}) {
  const [internalSnap, setInternalSnap] = useState<SheetSnap>(defaultSnap);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const [dragging, setDragging] = useState(false);

  const sheetRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({ startY: 0, startHeight: 0, moved: false });

  const snap = controlledSnap ?? internalSnap;

  const setSnap = (next: SheetSnap) => {
    if (controlledSnap === undefined) setInternalSnap(next);
    onSnapChange?.(next);
  };

  const cycleSnap = () => {
    const index = SNAP_ORDER.indexOf(snap);
    setSnap(SNAP_ORDER[(index + 1) % SNAP_ORDER.length]!);
  };

  const handlePointerDown = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const startHeight = sheetRef.current?.offsetHeight ?? snapHeightPx(snap);
    dragRef.current = { startY: event.clientY, startHeight, moved: false };
    setDragging(true);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  };

  const handlePointerMove = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!dragging) return;
    const delta = dragRef.current.startY - event.clientY;
    if (Math.abs(delta) > 6) dragRef.current.moved = true;
    const max = typeof window === "undefined" ? 800 : window.innerHeight * 0.92;
    const next = Math.min(max, Math.max(148, dragRef.current.startHeight + delta));
    setDragHeight(next);
  };

  const finishDrag = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!dragging) return;
    event.currentTarget.releasePointerCapture?.(event.pointerId);
    setDragging(false);
    const height = dragHeight ?? dragRef.current.startHeight;
    setDragHeight(null);
    if (!dragRef.current.moved) {
      cycleSnap();
      return;
    }
    setSnap(nearestSnap(height));
  };

  const height = dragHeight ?? snapHeightPx(snap);

  return (
    <div
      ref={sheetRef}
      role="dialog"
      aria-label={label}
      style={{ height }}
      onClick={stopEvent}
      onMouseDown={stopEvent}
      onPointerDown={stopEvent}
      onTouchStart={stopEvent}
      onDoubleClick={stopEvent}
      onWheel={stopEvent}
      className={`fixed inset-x-0 bottom-0 z-[1200] flex flex-col rounded-t-2xl border-t border-outline-variant bg-surface shadow-sheet lg:hidden ${
        dragging ? "" : "transition-[height] duration-200 ease-out"
      } ${className}`}
    >
      <button
        type="button"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishDrag}
        onPointerCancel={finishDrag}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            cycleSnap();
          }
        }}
        aria-label="Tarik atau ketuk untuk mengubah tinggi panel"
        className="relative flex shrink-0 cursor-grab touch-none items-center justify-center px-4 pb-1.5 pt-2.5 active:cursor-grabbing focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span className="h-1.5 w-10 rounded-full bg-outline/60" aria-hidden="true" />
        <span
          className="absolute right-4 top-1/2 -translate-y-1/2 text-ink-muted"
          aria-hidden="true"
        >
          {snap === "full" ? (
            <ChevronDown className="h-4 w-4" />
          ) : (
            <ChevronUp className="h-4 w-4" />
          )}
        </span>
      </button>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pb-[calc(env(safe-area-inset-bottom)+16px)]">
        {children}
      </div>
    </div>
  );
}