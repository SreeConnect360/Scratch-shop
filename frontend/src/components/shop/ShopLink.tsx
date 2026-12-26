import { useRouter } from "@tanstack/react-router";
import type { AnchorHTMLAttributes, MouseEvent } from "react";
import { toShopPath } from "@/lib/shop-links";

type Props = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, "href"> & {
  /** Address typed by an admin: a path, a full reevibes.com address or another site. */
  href: string | undefined;
};

const isPlainClick = (event: MouseEvent) =>
  event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey;

/** Link for admin-entered addresses. Shop pages open without reloading the site. */
export function ShopLink({ href, onClick, target, ...rest }: Props) {
  const router = useRouter();
  const path = toShopPath(href);
  const isInternal = /^\/(?!\/)/.test(path);
  const isSafe = isInternal || /^(https?:|mailto:|tel:)/i.test(path);

  return (
    <a
      {...rest}
      href={isSafe ? path : undefined}
      target={target}
      rel={target === "_blank" ? "noopener noreferrer" : undefined}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !isInternal || target === "_blank" || !isPlainClick(event)) return;
        event.preventDefault();
        router.history.push(path);
      }}
    />
  );
}
