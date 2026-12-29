/** The part of `compression` used here; the package ships no types. */
declare module 'compression' {
  import type { Request, RequestHandler, Response } from 'express';

  type Filter = (request: Request, response: Response) => boolean;
  function compression(options?: { filter?: Filter }): RequestHandler;
  namespace compression {
    const filter: Filter;
  }
  export default compression;
}
