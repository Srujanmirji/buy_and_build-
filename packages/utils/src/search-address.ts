/**
 * A saved search's address as the server keeps it: the marks
 * `encodeURIComponent` leaves alone are encoded there. Compare two addresses
 * through this, or a saved "Teacher's Colony" reads as not saved.
 */
export const storedSearchAddress = (url: string): string =>
  url.replace(/[!'()*~]/g, (mark) => `%${mark.charCodeAt(0).toString(16).toUpperCase()}`);
