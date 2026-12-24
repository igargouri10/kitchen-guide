import type { ReactNode } from "react";

/** Details that grow out of a card and fold back in. Closed, they are hidden from everyone. */
export default function Expand({ id, isOpen, children }: { id: string; isOpen: boolean; children: ReactNode }) {
  return (
    <div id={id} className="mo-expand" data-open={isOpen || undefined}>
      <div>{children}</div>
    </div>
  );
}
