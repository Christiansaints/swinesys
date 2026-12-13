import { existsSync } from 'node:fs';
import { extname, resolve } from 'node:path';
import express, { type Express } from 'express';

export function serveFrontend(app: Express) {
  if (process.env.SERVE_FRONTEND !== 'true') return;
  const directory = resolve(__dirname, '../../../dist');
  const entry = resolve(directory, 'index.html');
  if (!existsSync(entry)) throw new Error('The compiled SwineSys frontend is missing.');

  app.use('/assets', express.static(resolve(directory, 'assets'), { immutable: true, maxAge: '1y' }));
  app.use(express.static(directory, {
    index: false,
    setHeaders: res => res.set('Cache-Control', 'no-cache'),
  }));
  app.get('/{*route}', (req, res, next) => {
    if (extname(req.path) || !req.accepts('html')) {
      next();
      return;
    }
    res.set('Cache-Control', 'no-cache').sendFile(entry);
  });
}
