import { Link as RouterLink, type LinkProps } from "react-router-dom";

export default function Link({
  href,
  scroll,
  ...props
}: Omit<LinkProps, "to"> & { href: string; scroll?: boolean }) {
  if (/^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(href) || props.download) {
    return <a href={href} {...props} />;
  }
  return (
    <RouterLink
      to={href}
      state={scroll === false ? { preserveScroll: true } : props.state}
      {...props}
    />
  );
}
