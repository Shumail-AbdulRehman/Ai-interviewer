import { courseLetters } from "@/lib/shellModel";

/** A course's two letters. */
export function Tile({ name, large = false, active = false }: { name: string; large?: boolean; active?: boolean }) {
  return <span aria-hidden="true" className={`tile${large ? " l" : ""}${active ? " b" : ""}`}>{courseLetters(name)}</span>;
}
