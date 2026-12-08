export function mtsHref(path: string) {
  const route = `/mts/${path}`;
  if (!import.meta.env.DEV) return route;

  const url = new URL(route, window.location.origin);
  url.port = "3003";
  return url.href;
}
