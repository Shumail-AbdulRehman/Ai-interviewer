type Props = { label: string; tone?: "neutral" | "attention" | "success" | "danger" };
export default function StatusLabel({ label, tone = "neutral" }: Props) { return <span className="ui-status" data-tone={tone}>{label}</span>; }
