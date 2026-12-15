import type { MouseEventHandler } from "react";
export function BrandMark({
  href,
  onClick,
  heading,
}: {
  heading?: boolean;
  href?: string;
  onClick?: MouseEventHandler<HTMLAnchorElement>;
}) {
  const style = "text-[19px] font-semibold tracking-tight text-nl-ink";
  return heading ? (
    <h1 className={style}>Writings</h1>
  ) : (
    <a className={style} href={href} onClick={onClick}>
      Writings
    </a>
  );
}
