import type { PrimitiveAdapter } from "../port";

export const Group: PrimitiveAdapter = ({ element, style, children }) => (
  <div data-element={element.id} style={{ borderStyle: "solid", borderWidth: 0, ...style }}>
    {children}
  </div>
);
