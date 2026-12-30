// Masks secret query values (?token=..., ?key=...) before a URL is written to a log.
export const redactUrl = (url: string): string =>
  url.replace(/([?&](?:token|key)=)[^&#]*/gi, "$1***");
