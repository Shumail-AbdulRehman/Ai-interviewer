import { initials } from "@/lib/shellModel";

export function Avatar({ name }: { name: string }) {
  return <span aria-hidden="true" className="av">{initials(name)}</span>;
}
