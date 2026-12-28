import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

/** The addresses customers use. The admin panel does not exist there. */
const SHOP_HOSTS = ["reevibes.com", "www.reevibes.com", "scratchshop.netlify.app"];

export const isShopHost = (hostname: string): boolean => SHOP_HOSTS.includes(hostname.toLowerCase());

export const getHostname = createIsomorphicFn()
  .server(() => new URL(getRequest().url).hostname)
  .client(() => window.location.hostname);
