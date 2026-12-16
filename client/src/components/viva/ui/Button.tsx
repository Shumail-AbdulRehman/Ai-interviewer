import type { ComponentPropsWithoutRef } from "react";
import { Link, type LinkProps } from "react-router-dom";

const variants = { primary: "pri", secondary: "", quiet: "quiet", inverse: "inv" };
const sizes = { sm: "s", md: "", lg: "lg" };

type Appearance = { variant?: keyof typeof variants; size?: keyof typeof sizes };
type Props = Appearance & (
  | (ComponentPropsWithoutRef<"button"> & { to?: never })
  | LinkProps
);

export function Button({ variant = "secondary", size = "md", className = "", ...props }: Props) {
  const classes = ["btn", variants[variant], sizes[size], className].filter(Boolean).join(" ");
  if (props.to !== undefined) return <Link {...props} className={classes} />;
  return <button type="button" {...props} className={classes} />;
}
