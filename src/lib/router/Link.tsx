// Link component for the hash router.
import { forwardRef, type AnchorHTMLAttributes } from "react";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & { href: string };

const Link = forwardRef<HTMLAnchorElement, Props>(function Link({ href, ...rest }, ref) {
  const h = href.startsWith("/") ? "#" + href : href;
  return <a ref={ref} href={h} {...rest} />;
});
export default Link;
