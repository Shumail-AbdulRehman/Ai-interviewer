import { Link } from "react-router-dom";

export function BrandMark() {
  return <span className="mark" aria-hidden="true"><i /><i /></span>;
}

/** Two halves, one filled: whoever has the floor. */
export function Brand({ to = "/" }: { to?: string }) {
  return <Link className="brand" to={to} aria-label="Viva home"><BrandMark />viva</Link>;
}
